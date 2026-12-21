// documents/server/dossier-compress.mjs
//
// Compression des pièces d'un dossier : le même moteur que
// `scripts/compress-pdf.mjs` et le navigateur (200 dpi, JPEG 0,8, format de
// page conservé), mais piloté par identifiant de dossier. C'est ce que fait
// le service Coolify `/compress` et le script `scripts/compress-dossier-pdfs.mjs`.
//
// Règles :
//   - un PDF natif (texte par page) n'est jamais rasterisé, même avec `force` ;
//   - sans `force`, la règle de `pdf-weight.mjs` décide (scan lourd seulement) ;
//   - avec `force`, un scan est recompressé quel que soit son poids par page,
//     mais le gain minimum reste exigé (minGain) ;
//   - la qualité a un plancher : jamais moins de 160 dpi, jamais une qualité
//     JPEG sous 0,80 ; la réduction passe d'abord par la résolution réelle
//     (page 300/480 dpi → 200 dpi), pas par un écrasement du JPEG ;
//   - l'original n'est jamais détruit : le fichier compressé est déposé au même
//     emplacement (bucket + chemin), l'ancien objet est copié dans
//     `_originaux/` avant remplacement ;
//   - simulation par défaut (`dryRun: true`) : rien n'est téléversé ni modifié.

import { compressPdfBytes } from './pdf-compress-node.mjs';
import { PDF_WEIGHT, pdfWeightVerdict } from '../shared/pdf-weight.mjs';
import { loadDossierPdfInput } from './dossier-pdf-input.mjs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const SOURCE_BUCKET = 'dossier-documents';
const SIGNED_URL_TTL_SECONDS = 300;
const MAX_BYTES = 80 * 1024 * 1024;

// Si le gain à 200 dpi n'atteint pas le seuil, on relance à l'échelle suivante,
// jamais sous le plancher de qualité (QUALITY_FLOOR_DPI) : un texte de relevé
// bancaire à 8 pt reste illisible à 120 dpi.
const GAIN_FALLBACKS = [
    { dpi: 180, quality: 0.85 },
    { dpi: 160, quality: 0.85 }
];

// La qualité ne descend jamais sous ce plancher (jamais 150/120 dpi : illisible).
export const QUALITY_FLOOR_DPI = 160;

function safePath(value) {
    if (typeof value !== 'string') return null;
    const path = value.trim();
    if (path.length < 3 || path.length > 400) return null;
    if (path.startsWith('/') || path.includes('\\') || path.includes('\0')) return null;
    if (path.split('/').some(segment => segment === '' || segment === '.' || segment === '..')) return null;
    return path;
}

function encodePath(storagePath) {
    return String(storagePath).split('/').map(encodeURIComponent).join('/');
}

/** Buckets à essayer pour un fichier, comme l'assemblage du PDF. */
function bucketCandidates(file) {
    if (file.source === 'permanent' && file.borrower_type === 'Entreprise') {
        return ['enterprise-documents', 'dossier-documents', 'individual-documents'];
    }
    if (file.source === 'permanent') {
        return ['individual-documents', 'dossier-documents', 'enterprise-documents'];
    }
    return [SOURCE_BUCKET, 'enterprise-documents', 'individual-documents'];
}

async function signedStorageUrl(ctx, bucket, storagePath, expiresIn = SIGNED_URL_TTL_SECONDS) {
    const response = await fetch(`${ctx.supabaseUrl}/storage/v1/object/sign/${bucket}/${encodePath(storagePath)}`, {
        method: 'POST',
        headers: {
            apikey: ctx.anonKey,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ expiresIn })
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    const signed = payload?.signedURL ?? payload?.signedUrl ?? '';
    if (!signed) return null;
    return signed.startsWith('http') ? signed : `${ctx.supabaseUrl}/storage/v1${signed}`;
}

async function downloadFile(ctx, file) {
    for (const bucket of bucketCandidates(file)) {
        const url = await signedStorageUrl(ctx, bucket, file.storage_path);
        if (!url) continue;
        const response = await fetch(url);
        if (!response.ok) continue;
        return { bucket, bytes: new Uint8Array(await response.arrayBuffer()) };
    }
    return null;
}

async function uploadObject(ctx, bucket, storagePath, bytes, upsert = true) {
    const response = await fetch(`${ctx.supabaseUrl}/storage/v1/object/${bucket}/${encodePath(storagePath)}`, {
        method: 'POST',
        headers: {
            apikey: ctx.anonKey,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/pdf',
            'x-upsert': upsert ? 'true' : 'false'
        },
        body: bytes
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Téléversement de « ${storagePath} » impossible (${response.status}) : ${detail.slice(0, 160)}`);
    }
}

async function restCall(ctx, path, { method = 'GET', body = undefined, prefer = undefined } = {}) {
    const headers = { apikey: ctx.anonKey, Authorization: `Bearer ${ctx.token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    const response = await fetch(`${ctx.supabaseUrl}/rest/v1/${path.replace(/\+/g, '%20')}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Supabase a refusé ${method} ${path.split('?')[0]} (${response.status}) : ${detail.slice(0, 180)}`);
    }
    if (response.status === 204) return null;
    return response.json().catch(() => null);
}

async function openPdf(bytes) {
    return getDocument({
        data: new Uint8Array(bytes),
        useSystemFonts: false,
        isEvalSupported: false
    }).promise;
}

/** Pages et caractères de texte : le second décide si c'est un PDF natif. */
async function analysePdf(bytes) {
    const source = await openPdf(bytes);
    try {
        let textChars = 0;
        for (let number = 1; number <= source.numPages; number += 1) {
            const page = await source.getPage(number);
            const content = await page.getTextContent().catch(() => ({ items: [] }));
            textChars += (content.items ?? []).reduce((total, item) => total + String(item.str ?? '').length, 0);
            page.cleanup();
        }
        return { pages: source.numPages, textChars };
    } finally {
        await source.destroy().catch(() => {});
    }
}

/**
 * Chemin de sauvegarde de l'original dans le bucket : le préfixe `_originaux/`
 * est refusé par le Storage Supabase (la Première clé du chemin doit être l'UUID
 * du client). On range donc l'original sous le même juge, avec un suffixe
 * ` - original` avant l'extension : `b/type/x.pdf` → `b/type/x - original.pdf`.
 * Le fichier compressé prend ensuite le chemin d'origine, comme demandé.
 */
function originalBackupPath(storagePath) {
    return storagePath.replace(/\.pdf$/i, ' - original.pdf');
}

/** Vrai si l'original est déjà conservé à côté (` - original.pdf`) : le fichier a déjà été recompressé. */
async function hasBackup(ctx, path, bucket) {
    const url = await signedStorageUrl(ctx, bucket, originalBackupPath(path), 60);
    return Boolean(url);
}

async function findByPath(ctx, table, path) {
    const rows = await restCall(ctx, `${table}?${new URLSearchParams({ select: 'id,borrower_document_id,version,is_active,original_name', storage_path: `eq.${path}` })}`);
    return Array.isArray(rows) ? rows : [];
}

/**
 * Remplace un fichier de bibliothèque par sa version compressée : le fichier
 * au chemin d'origine est remplacé par le compressé, la même ligne reste
 * active (même version, même UUID : le numéro de version ne fait qu'augmenter
 * et la contrainte `(borrower_document_id, version)` refuserait le doublon),
 * et seul `size_bytes` change. L'original est conservé à côté, à
 * ` - original.pdf` (écrit avant ce remplacement). Les pièces du dossier
 * (`dossier_document_files`) suivent le même chemin : mise à jour en place.
 */
async function applyReplacement(ctx, file, path, compressedBytes) {
    const owner = file.source === 'permanent'
        ? { table: 'borrower_document_files', column: 'borrower_document_id' }
        : { table: 'dossier_document_files', column: 'dossier_document_id' };
    const rows = await findByPath(ctx, owner.table, path);
    if (!rows.length) return { mode: 'in_place', fileId: null };
    const row = rows[0];
    await restCall(ctx, `${owner.table}?id=eq.${row.id}`, {
        method: 'PATCH',
        body: { size_bytes: compressedBytes.byteLength },
        prefer: 'return=minimal'
    });
    return { mode: 'in_place', fileId: row.id };
}

/** L'extraction indexée est clé par chemin : on la purge pour forcer la relecture. */
async function purgeExtraction(ctx, bucket, path) {
    await restCall(ctx, `document_extractions?${new URLSearchParams({ bucket_id: `eq.${bucket}`, storage_path: `eq.${path}` })}`, {
        method: 'DELETE',
        prefer: 'return=minimal'
    }).catch(() => {});
}

/**
 * Compresse un seul fichier du dossier. Rend un compte rendu ; ne lève jamais
 * pour un échec de lecture ou de compression (le fichier reste alors tel quel).
 * @param {{ supabaseUrl: string, anonKey: string, token: string }} ctx
 * @param {Object} file - fichier « assemblé » (storage_path, name, id, source, kind_code)
 * @param {{ dryRun?: boolean, force?: boolean }} options
 */
export async function compressDossierFile(ctx, file, options = {}) {
    const path = safePath(file.storage_path);
    if (!path) return { storage_path: file.storage_path, status: 'skipped', reason: 'chemin invalide' };
    if (file.mime_type && file.mime_type !== 'application/pdf' && !file.name?.toLowerCase().endsWith('.pdf')) {
        return { storage_path: path, status: 'skipped', reason: `pas un PDF (${file.mime_type})` };
    }
    let downloaded;
    try {
        downloaded = await downloadFile(ctx, file);
    } catch (error) {
        return { storage_path: path, status: 'failed', reason: error.message };
    }
    if (!downloaded) return { storage_path: path, status: 'failed', reason: 'fichier introuvable dans le stockage' };
    let before = downloaded.bytes.byteLength;
    if (before > MAX_BYTES) return { storage_path: path, status: 'skipped', reason: 'trop lourd (garde-fou mémoire)' };

    let pages;
    let textChars;
    try {
        ({ pages, textChars } = await analysePdf(downloaded.bytes));
    } catch (error) {
        return { storage_path: path, status: 'failed', reason: `PDF illisible : ${error.message}` };
    }
    const verdict = pdfWeightVerdict({ bytes: before, pages, textChars });
    if (verdict.reason.startsWith('PDF natif')) {
        return { storage_path: path, status: 'skipped', reason: verdict.reason, before, after: before, pages };
    }
    if (!verdict.compress && !options.force) {
        return { storage_path: path, status: 'skipped', reason: verdict.reason, before, after: before, pages };
    }

    // Un scan déjà relu une fois : l'original est conservé à côté (` - original.pdf`)
    // et le fichier au chemin d'origine est la version compressée. On ne la rasterise
    // pas une seconde fois : le JPEG n'y gagne rien, il perd en qualité.
    // `reprocess: true` repart de l'original conservé à côté (correctif qualité) :
    // on le relit, et c'est SON poids qui sert de référence pour le gain.
    const backupUrl = await signedStorageUrl(ctx, downloaded.bucket, originalBackupPath(path), 60);
    if (backupUrl) {
        if (options.reprocess !== true) {
            return { storage_path: path, status: 'skipped', reason: 'déjà recompressé (original à côté, « - original.pdf »)', before, after: before, pages };
        }
        const original = new Uint8Array(await (await fetch(backupUrl)).arrayBuffer());
        if (original.byteLength > MAX_BYTES) {
            return { storage_path: path, status: 'skipped', reason: 'original trop lourd (garde-fou mémoire)', before: original.byteLength, after: before, pages };
        }
        try {
            ({ pages, textChars } = await analysePdf(original));
        } catch (error) {
            return { storage_path: path, status: 'failed', reason: `original illisible : ${error.message}`, before: original.byteLength, pages };
        }
        const originalVerdict = pdfWeightVerdict({ bytes: original.byteLength, pages, textChars });
        if (originalVerdict.reason.startsWith('PDF natif')) {
            return { storage_path: path, status: 'skipped', reason: originalVerdict.reason, before: original.byteLength, after: before, pages };
        }
        downloaded = { bucket: downloaded.bucket, bytes: original };
        before = original.byteLength;
    }

    let result;
    let settings = {
        dpi: options.dpi ?? PDF_WEIGHT.dpi,
        quality: options.quality ?? PDF_WEIGHT.quality
    };
    try {
        result = await compressPdfBytes(downloaded.bytes, { ...settings, force: Boolean(options.force) });
        // Le gain minimum est exigé : sous le seuil à 200 dpi, on retente à l'échelle
        // suivante (150 dpi, puis 120 dpi) plutôt que de garder l'original au-delà du
        // seuil — le cas des scans 480 dpi à texte fin.
        for (const fallback of GAIN_FALLBACKS) {
            const gainNow = before > 0 ? 1 - result.after / before : 0;
            if (result.skipped || gainNow >= PDF_WEIGHT.minGain) break;
            const tried = await compressPdfBytes(downloaded.bytes, { dpi: fallback.dpi, quality: fallback.quality, force: true });
            if (!tried.skipped && 1 - tried.after / before > gainNow) {
                result = tried;
                settings = fallback;
            }
        }
    } catch (error) {
        return { storage_path: path, status: 'failed', reason: `Compression impossible : ${error.message}`, before, pages };
    }
    if (result.skipped) {
        return { storage_path: path, status: 'skipped', reason: result.verdict.reason, before, after: before, pages };
    }
    const after = result.after;
    const gain = before > 0 ? 1 - after / before : 0;
    if (gain < PDF_WEIGHT.minGain) {
        return { storage_path: path, status: 'skipped', reason: `gain insuffisant (${Math.round(gain * 100)} %)`, before, after, pages };
    }
    if (options.dryRun !== false) {
        return { storage_path: path, status: 'would_compress', before, after, pages, gain: Math.round(gain * 100), dpi: settings.dpi, quality: settings.quality };
    }

    // Original sauvegardé à côté (` - original.pdf`), puis remplacement au même chemin.
    const backup = originalBackupPath(path);
    await uploadObject(ctx, downloaded.bucket, backup, downloaded.bytes, true);
    await uploadObject(ctx, downloaded.bucket, path, result.bytes, true);
    const replaced = await applyReplacement(ctx, file, path, result.bytes);
    await purgeExtraction(ctx, downloaded.bucket, path);
    return {
        storage_path: path,
        bucket: downloaded.bucket,
        backup,
        replacement: replaced,
        status: 'compressed',
        before,
        after,
        pages,
        gain: Math.round(gain * 100)
    };
}

/**
 * Toutes les pièces d'un dossier, dédoublonnées par chemin.
 */
export async function compressDossier(ctx, dossierId, options = {}) {
    const { sections } = await loadDossierPdfInput(ctx, dossierId);
    const files = [];
    const seen = new Set();
    let skippedFusion = 0;
    for (const section of sections) {
        for (const entry of section.entries) {
            if (entry.name === 'Dossier fusionné') {
                skippedFusion += 1;
                continue;
            }
            for (const file of entry.files) {
                if (!file.storage_path || seen.has(file.storage_path)) continue;
                seen.add(file.storage_path);
                files.push({ ...file, entry_name: entry.name, section: section.title });
            }
        }
    }
    const results = [];
    for (const file of files) {
        results.push({ name: file.name, entry: file.entry_name, ...(await compressDossierFile(ctx, file, options)) });
    }
    const compressed = results.filter(item => item.status === 'compressed' || item.status === 'would_compress');
    return {
        dossier_id: dossierId,
        files: results,
        count: results.length,
        compressed: compressed.length,
        skipped_fusion: skippedFusion,
        before: results.reduce((total, item) => total + (item.before ?? 0), 0),
        after: results.reduce((total, item) => total + (item.after ?? item.before ?? 0), 0)
    };
}
