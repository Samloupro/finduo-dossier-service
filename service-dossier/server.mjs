// service-dossier/server.mjs
//
// Service Coolify du dossier complet : compression des pièces, fusion du PDF
// et enchaînement des deux, sur le même serveur (les octets ne repartent pas
// chez un tiers entre l'import et la fusion).
//
// Trois endroits :
//   POST /compress  { dossierId, dryRun?, force?, dpi?, quality? }
//   POST /merge     { dossierId, linkOnly? }
//   POST /process   { dossierId, dryRun?, force?, dpi?, quality? }
//
// Authentification : en-tête `X-Service-Token` (SERVICE_TOKEN) + jeton
// Supabase de l'utilisateur (`Authorization: Bearer …`), vérifié auprès de
// Supabase comme le reste des services. Sans les deux, rien n'est lu ni écrit.
//
// Le dossier fusionné est toujours rangé dans la pièce « Dossier fusionné » de
// la rubrique « Documents Mandat » du dossier (`storeDossierFusion`), comme le
// fait le Worker : même emplacement, même remplacement en place.

import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

import { compressDossier, QUALITY_FLOOR_DPI } from '../documents/server/dossier-compress.mjs';
import { generateDossierPdfJob, existingDossierPdfLink } from '../documents/server/dossier-pdf-job.mjs';
import { signedUser } from '../server/session.mjs';

const SERVICE = 'service-dossier';
const ROUTES = new Set(['/compress', '/merge', '/process']);
const MAX_BODY_BYTES = 1_000_000;
const PORT = Number(process.env.PORT) || 8787;

const env = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY
};
const SERVICE_TOKEN = String(process.env.SERVICE_TOKEN ?? '');

function now() {
    return Date.now();
}

function sendJson(response, status, body) {
    const text = JSON.stringify(body);
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(text),
        'Cache-Control': 'no-store'
    });
    response.end(text);
}

function readBody(request) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        request.on('data', chunk => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                reject(Object.assign(new Error('Corps trop volumineux.'), { status: 413 }));
                request.destroy();
                return;
            }
            chunks.push(chunk);
        });
        request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        request.on('error', reject);
    });
}

function logEntry(entry) {
    console.log(JSON.stringify({ service: SERVICE, ...entry }));
}

function validDossierId(value) {
    return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value.trim());
}

/** Vérifie le jeton de service puis la session Supabase. */
async function authorize(request) {
    if (!SERVICE_TOKEN) return { status: 503, error: 'SERVICE_TOKEN absent de la configuration.' };
    const given = Buffer.from(String(request.headers['x-service-token'] ?? ''));
    const expected = Buffer.from(SERVICE_TOKEN);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        return { status: 401, error: 'Jeton de service requis ou invalide.' };
    }
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
        return { status: 503, error: 'SUPABASE_URL / SUPABASE_ANON_KEY absents.' };
    }
    const session = await signedUser(
        new Request(`http://${SERVICE}${request.url}`, { headers: request.headers }),
        env
    );
    if (!session) return { status: 401, error: 'Session Supabase requise ou invalide.' };
    return { session, ctx: { supabaseUrl: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY, token: session.token } };
}

async function handleCompress(ctx, body) {
    const requestedDpi = Number.isFinite(Number(body.dpi)) ? Number(body.dpi) : undefined;
    const options = {
        dryRun: body.dryRun !== false,
        force: body.force === true,
        // Plancher de qualité : jamais sous 160 dpi, même si l'appelant demande moins.
        dpi: requestedDpi !== undefined ? Math.max(QUALITY_FLOOR_DPI, requestedDpi) : undefined,
        quality: Number.isFinite(Number(body.quality)) ? Number(body.quality) : undefined,
        // `reprocess: true` repart de l'original conservé à côté (` - original.pdf`)
        // quand la pièce a déjà été compressée par une version précédente.
        reprocess: body.reprocess === true
    };
    return compressDossier(ctx, body.dossierId.trim(), options);
}

async function handleMerge(ctx, body) {
    const dossierId = body.dossierId.trim();
    if (body.linkOnly === true) {
        const link = await existingDossierPdfLink(ctx, dossierId);
        if (!link) return { notFound: true };
        return { dossier_id: dossierId, document_id: link.documentId, lien: link.url, validite_lien: '1 heure' };
    }
    const result = await generateDossierPdfJob(ctx, dossierId);
    return {
        dossier_id: dossierId,
        pages: result.pages,
        remplace: result.replaced,
        lien: result.url,
        validite_lien: '1 heure',
        piece: 'Dossier fusionné',
        rubrique: 'Documents Mandat'
    };
}

async function handleProcess(ctx, body, merge) {
    const compression = await handleCompress(ctx, body);
    const fusion = await merge(ctx, body);
    return { dossier_id: body.dossierId.trim(), compression, fusion };
}

async function writeServiceResponse(response, result) {
    if (result?.notFound) {
        sendJson(response, 404, { error: 'Aucune fusion dans ce dossier.' });
        return;
    }
    const { ms, ...payload } = result;
    sendJson(response, 200, { ...payload, ms });
}

async function handleRoute(pathname, ctx, body) {
    if (pathname === '/compress') return handleCompress(ctx, body);
    if (pathname === '/merge') return handleMerge(ctx, body);
    return handleProcess(ctx, body, handleMerge);
}

const server = createServer(async (request, response) => {
    const startedAt = now();
    const pathname = new URL(request.url ?? '/', `http://${SERVICE}`).pathname;
    const action = pathname.slice(1) || 'inconnue';

    if (pathname === '/health') {
        sendJson(response, 200, { service: SERVICE, ok: true });
        return;
    }
    if (!ROUTES.has(pathname)) {
        sendJson(response, 404, { error: 'Route inconnue.' });
        return;
    }
    if (request.method !== 'POST') {
        sendJson(response, 405, { error: 'Méthode non autorisée.' });
        return;
    }

    const auth = await authorize(request);
    if (auth.error) {
        logEntry({ action, outcome: 'error', status: auth.status, totalMs: now() - startedAt, error: auth.error });
        sendJson(response, auth.status, { error: auth.error });
        return;
    }

    let body;
    try {
        body = JSON.parse((await readBody(request)) || '{}');
    } catch (error) {
        const status = error?.status === 413 ? 413 : 400;
        sendJson(response, status, { error: error?.status === 413 ? error.message : 'Corps JSON attendu.' });
        return;
    }
    if (!validDossierId(body?.dossierId)) {
        sendJson(response, 400, { error: 'Identifiant de dossier invalide.' });
        return;
    }

    try {
        const result = await handleRoute(pathname, auth.ctx, body);
        const ms = now() - startedAt;
        logEntry({
            action,
            outcome: 'ok',
            status: 200,
            totalMs: ms,
            metrics: {
                pages: result?.pages ?? result?.fusion?.pages ?? null,
                compressed: result?.compressed ?? null
            }
        });
        await writeServiceResponse(response, { ...result, ms });
    } catch (error) {
        logEntry({
            action,
            outcome: 'error',
            status: 500,
            totalMs: now() - startedAt,
            error: error.message
        });
        sendJson(response, 500, { error: error.message });
    }
});

server.listen(PORT, () => {
    console.log(`${SERVICE} écoute sur le port ${PORT} : /compress, /merge, /process`);
});
