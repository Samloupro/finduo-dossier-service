// documents/server/dossier-pdf-job.mjs
//
// Le PDF complet d'un dossier, commandé par son identifiant : le serveur lit le
// dossier, assemble le fichier, le range dans la pièce « Dossier fusionné »
// (remplacement en place) et rend un lien signé. C'est le même chemin pour le
// chat et le MCP, sans passer par l'écran du dossier.

import { assembleDossierPdf } from './dossier-pdf.mjs';
import { loadDossierPdfInput } from './dossier-pdf-input.mjs';
import { signExistingFusion, signStoredFusion, storeDossierFusion } from './dossier-pdf-store.mjs';

/**
 * Régénère et range le PDF du dossier.
 * @param {{ supabaseUrl: string, anonKey: string, token: string }} ctx
 * @param {string} dossierId
 * @returns {Promise<{ url: string, pages: number, replaced: boolean, documentId: string }>}
 */
export async function generateDossierPdfJob(ctx, dossierId) {
    const { meta, sections } = await loadDossierPdfInput(ctx, dossierId);
    const result = await assembleDossierPdf(ctx, { dossier: meta, sections });
    const stored = await storeDossierFusion(ctx, dossierId, result.bytes, meta.clientName);
    const url = await signStoredFusion(ctx, stored.storagePath);
    return { url, pages: result.pages, replaced: stored.replaced, documentId: stored.documentId };
}

/**
 * Lien du PDF déjà présent dans le stockage, ou null.
 * @param {{ supabaseUrl: string, anonKey: string, token: string }} ctx
 * @param {string} dossierId
 * @returns {Promise<{ url: string, documentId: string } | null>}
 */
export function existingDossierPdfLink(ctx, dossierId) {
    return signExistingFusion(ctx, dossierId);
}
