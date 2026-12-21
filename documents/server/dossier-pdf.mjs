// documents/server/dossier-pdf.mjs
//
// PDF complet d'un dossier : le serveur télécharge les pièces avec la session
// de l'utilisateur (URLs signées, donc les règles RLS s'appliquent), assemble un
// seul fichier avec un sommaire en tête et un folio par page. Le navigateur
// n'envoie que la liste des pièces à inclure ; aucun fichier ne transite par le
// poste avant l'assemblage.
//
// Le même module sert le Worker (`worker.js`) et le serveur de développement
// (`scripts/serve-finduo-dev.mjs`).

import { MAX_PAGES, createDossierPdfLayout, safeText } from './dossier-pdf-layout.mjs';
import { addMs } from '../../server/measure.mjs';

const DOSSIER_BUCKET = 'dossier-documents';
const ENTERPRISE_BUCKET = 'enterprise-documents';
const INDIVIDUAL_BUCKET = 'individual-documents';
const SIGNED_URL_TTL_SECONDS = 300;
const MAX_ENTRIES = 300;
const MAX_FILES = 400;
const MAX_TOTAL_BYTES = 120 * 1024 * 1024;
const IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png']);

export const DOSSIER_PDF_ROUTE = '/api/dossier-pdf';

/** Erreur destinée au client : le message est affiché tel quel. */
export class DossierPdfRequestError extends Error {
    constructor(message, status = 400, options = undefined) {
        super(message, options);
        this.name = 'DossierPdfRequestError';
        this.status = status;
    }
}

function fail(message, status = 400) {
    return new DossierPdfRequestError(message, status);
}

/** Un chemin de stockage acceptable, jamais absolu, jamais remontant. */
function safePath(value) {
    if (typeof value !== 'string') return null;
    const path = value.trim();
    if (path.length < 3 || path.length > 400) return null;
    if (path.startsWith('/') || path.includes('\\') || path.includes('\0')) return null;
    if (path.split('/').some(segment => segment === '' || segment === '.' || segment === '..')) return null;
    return path;
}

/**
 * Buckets à essayer pour un fichier : d'abord celui d'où il vient, puis les
 * autres — un même dossier mêle des pièces déposées et des pièces de la
 * bibliothèque client.
 * @param {Object} file
 * @returns {string[]}
 */
function bucketCandidates(file) {
    if (file.source === 'permanent' && file.borrower_type === 'Entreprise') {
        return [ENTERPRISE_BUCKET, DOSSIER_BUCKET, INDIVIDUAL_BUCKET];
    }
    if (file.source === 'permanent') {
        return [INDIVIDUAL_BUCKET, DOSSIER_BUCKET, ENTERPRISE_BUCKET];
    }
    return [DOSSIER_BUCKET, ENTERPRISE_BUCKET, INDIVIDUAL_BUCKET];
}

function encodePath(storagePath) {
    return String(storagePath).split('/').map(encodeURIComponent).join('/');
}

/**
 * Signe une URL de stockage puis rend les octets du fichier, ou null si le
 * fichier n'existe pas dans ce bucket.
 * @returns {Promise<Uint8Array|null>}
 */
async function fetchStoredFile(ctx, bucket, storagePath, metrics = null) {
    const signStart = Date.now();
    const signResponse = await fetch(`${ctx.supabaseUrl}/storage/v1/object/sign/${bucket}/${encodePath(storagePath)}`, {
        method: 'POST',
        headers: {
            apikey: ctx.anonKey,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ expiresIn: SIGNED_URL_TTL_SECONDS })
    });
    addMs(metrics, 'signMs', signStart);
    if (!signResponse.ok) return null;
    const payload = await signResponse.json().catch(() => null);
    const signedUrl = payload?.signedURL ?? payload?.signedUrl ?? '';
    if (!signedUrl) return null;
    const downloadStart = Date.now();
    const response = await fetch(`${ctx.supabaseUrl}/storage/v1${signedUrl}`);
    if (!response.ok) {
        addMs(metrics, 'downloadMs', downloadStart);
        return null;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    addMs(metrics, 'downloadMs', downloadStart);
    return bytes;
}

/**
 * Octets d'une pièce, tous buckets confondus.
 * @returns {Promise<Uint8Array>}
 */
async function downloadFile(ctx, file, metrics = null) {
    for (const bucket of bucketCandidates(file)) {
        const bytes = await fetchStoredFile(ctx, bucket, file.storage_path, metrics);
        if (bytes) return bytes;
    }
    throw fail(`« ${file.name} » est introuvable dans le stockage.`, 404);
}

/** Nettoie le texte reçu du client : jamais vide, jamais sans limite. */
function text(value, maxLength = 200) {
    return safeText(value).slice(0, maxLength);
}

function normalizeFile(raw) {
    const storagePath = safePath(raw?.storage_path);
    if (!storagePath) return null;
    return {
        storage_path: storagePath,
        name: text(raw?.name ?? raw?.original_name, 160) || 'Document',
        mime_type: String(raw?.mime_type ?? '').toLowerCase(),
        source: raw?.source === 'permanent' ? 'permanent' : 'dossier',
        borrower_type: raw?.borrower_type === 'Entreprise' ? 'Entreprise' : raw?.borrower_type === 'Particulier' ? 'Particulier' : null
    };
}

/** Sections et pièces reçues du navigateur, bornées et nettoyées. */
function normalizeSections(rawSections) {
    if (!Array.isArray(rawSections) || !rawSections.length) {
        throw fail('Aucune pièce à assembler.');
    }
    const sections = [];
    let entries = 0;
    let files = 0;
    for (const rawSection of rawSections) {
        const rawEntries = Array.isArray(rawSection?.entries) ? rawSection.entries : [];
        const section = {
            title: text(rawSection?.title, 80) || 'Pièces',
            ownerName: text(rawSection?.ownerName, 120),
            entries: []
        };
        for (const rawEntry of rawEntries) {
            entries += 1;
            if (entries > MAX_ENTRIES) throw fail(`Trop de pièces pour un seul PDF (${MAX_ENTRIES} au maximum).`, 413);
            if (!rawEntry || typeof rawEntry !== 'object') continue;
            const chosen = [];
            for (const rawFile of Array.isArray(rawEntry.files) ? rawEntry.files : []) {
                const file = normalizeFile(rawFile);
                if (!file) continue;
                files += 1;
                if (files > MAX_FILES) throw fail(`Trop de fichiers pour un seul PDF (${MAX_FILES} au maximum).`, 413);
                chosen.push(file);
            }
            section.entries.push({
                name: text(rawEntry.name, 160) || 'Pièce sans nom',
                category: text(rawEntry.category, 80),
                start: -1,
                count: 0,
                files: chosen
            });
        }
        if (section.entries.length) sections.push(section);
    }
    if (!sections.length) throw fail('Aucune pièce à assembler.');
    return sections;
}

/** Bandeau du dossier, tel qu'il est imprimé en tête du sommaire. */
function normalizeMeta(rawDossier) {
    const raw = rawDossier ?? {};
    const amount = Number(raw.request?.amount);
    const durationMonths = Number(raw.request?.durationMonths);
    return {
        dossierId: text(raw.dossierId, 60),
        title: text(raw.title, 120) || 'Dossier de crédit',
        borrowerName: text(raw.borrowerName, 120),
        borrowerCity: text(raw.borrowerCity, 80),
        request: {
            amount: Number.isFinite(amount) && amount > 0 ? amount : null,
            currency: text(raw.request?.currency, 8) || 'DH',
            durationMonths: Number.isFinite(durationMonths) && durationMonths > 0 ? durationMonths : null
        },
        company: {
            name: text(raw.company?.name, 120),
            activity: text(raw.company?.activity, 120),
            rc: text(raw.company?.rc, 80)
        }
    };
}

/**
 * Ajoute les fichiers d'une pièce au compositeur et retient son point de départ.
 * @returns {Promise<{ added: number, skipped: Object[] }>}
 */
async function addEntryFiles(layout, entry, ctx, budget, metrics = null) {
    const skipped = [];
    let added = 0;
    for (const file of entry.files) {
        if (metrics) metrics.filesRequested = (metrics.filesRequested ?? 0) + 1;
        let bytes;
        try {
            bytes = await downloadFile(ctx, file, metrics);
        } catch (error) {
            if (metrics) metrics.filesFailed = (metrics.filesFailed ?? 0) + 1;
            skipped.push({ name: file.name, reason: 'fichier introuvable dans le stockage' });
            continue;
        }
        if (metrics) {
            metrics.filesDownloaded = (metrics.filesDownloaded ?? 0) + 1;
            metrics.bytesIn = (metrics.bytesIn ?? 0) + bytes.byteLength;
        }
        budget.bytes += bytes.byteLength;
        if (budget.bytes > MAX_TOTAL_BYTES) {
            throw fail(`Le dossier dépasse ${Math.round(MAX_TOTAL_BYTES / 1048576)} Mo de pièces : PDF complet impossible.`, 413);
        }
        const start = layout.pageCount;
        const copyStart = Date.now();
        try {
            if (file.mime_type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
                added += await layout.addPdf(bytes, file.name, entry.name);
            } else if (IMAGE_MIME.has(file.mime_type)) {
                added += await layout.addImagePage(bytes, file.mime_type === 'image/png' ? 'image/png' : 'image/jpeg', file.name, entry.name);
            } else {
                skipped.push({ name: file.name, reason: `format non imprimable (${file.mime_type || 'inconnu'})` });
                continue;
            }
            if (entry.start < 0) entry.start = start;
        } catch (error) {
            if (error?.status === 413) throw fail(error.message, 413);
            skipped.push({ name: file.name, reason: error?.message || 'fichier illisible' });
        } finally {
            addMs(metrics, 'copyMs', copyStart);
        }
    }
    entry.count = Math.max(0, layout.pageCount - (entry.start < 0 ? layout.pageCount : entry.start));
    return { added, skipped };
}

/**
 * Assemble le PDF complet d'un dossier.
 * @param {{ supabaseUrl: string, anonKey: string, token: string }} ctx
 * @param {Object} input - { dossier, sections }
 * @param {Object|null} [metrics] - Objet rempli de durées et de compteurs, pour l'analyse.
 * @returns {Promise<{ bytes: Uint8Array, pages: number, entries: number, missing: number, skipped: Object[] }>}
 */
export async function assembleDossierPdf(ctx, input = {}, metrics = null) {
    const startedAt = Date.now();
    if (metrics) {
        metrics.filesRequested = 0;
        metrics.filesDownloaded = 0;
        metrics.filesFailed = 0;
        metrics.bytesIn = 0;
    }
    const meta = normalizeMeta(input.dossier);
    const sections = normalizeSections(input.sections);
    const layout = await createDossierPdfLayout();
    const budget = { bytes: 0 };
    const missing = [];
    const skipped = [];

    for (const section of sections) {
        for (const entry of section.entries) {
            if (!entry.files.length) {
                missing.push({ name: entry.name, category: entry.category });
                continue;
            }
            const result = await addEntryFiles(layout, entry, ctx, budget, metrics);
            skipped.push(...result.skipped);
            if (entry.count === 0 && entry.start < 0) {
                missing.push({ name: entry.name, category: entry.category });
            }
        }
    }

    if (layout.pageCount === 0) {
        throw fail("Aucune pièce déposée n'est lisible : rien à assembler.", 422);
    }
    if (layout.pageCount > MAX_PAGES) {
        throw fail(`Le PDF dépasserait ${MAX_PAGES} pages : le découper en deux.`, 413);
    }

    const finishStart = Date.now();
    const rendered = await layout.finish({ meta, sections, skipped });
    addMs(metrics, 'finishMs', finishStart);
    const entries = sections.reduce((total, section) => total + section.entries.filter(entry => entry.count > 0).length, 0);
    if (metrics) {
        metrics.totalMs = Date.now() - startedAt;
        metrics.entries = entries;
        metrics.pages = rendered.pages;
    }
    return { bytes: rendered.bytes, pages: rendered.pages, entries, missing: missing.length, skipped };
}
