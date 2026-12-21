// app/views/dossiers/utils/dossierPdfSources.js
//
// Ce que le PDF complet d'un dossier doit contenir, décidé une seule fois ici :
// les pièces dans l'ordre de l'écran, une pièce par section, les fichiers qui
// font foi (la version active et les relevés mensuels), sans les liasses
// annuelles déjà fusionnées et sans la pièce « Dossier fusionné », qui reçoit
// ce PDF et ne se recopie jamais. Fonctions pures : le test peut les vérifier
// sans réseau ni Supabase.

import { isBankStatementKind, isMergedFile } from '../../../../documents/ui/viewer/bank-statement-merges.js';
import { MAIN_CATEGORIES, OPENING_FUSION_DOCUMENT_NAME } from '../../../../shared/referentials.mjs';
import { pickActiveFile, resolveDossierDocumentFiles } from './dossierDocumentFilesStore.js';

/** Catégorie principale de la rubrique qui garde le PDF complet du dossier. */
export const FUSION_MAIN_CATEGORY = 'opening';

/** Sections du sommaire, dans l'ordre de la fiche. */
export const PDF_MAIN_SECTIONS = MAIN_CATEGORIES
    // « Documents Mandat » (code `opening`) n'entre pas dans le sommaire du PDF
    // complet : c'est la rubrique qui garde la fusion elle-même et le mandat,
    // jamais des pages à recopier. La rubrique reste dans la checklist à l'écran.
    .filter(category => category.code !== FUSION_MAIN_CATEGORY)
    .map(category => ({ code: category.code, title: category.label }));

/** Le PDF du dossier lui-même : jamais une source du PDF du dossier. */
export function isFusionDocument(document) {
    if (!document) return false;
    return document.main_category_code === FUSION_MAIN_CATEGORY
        && document.nom_document === OPENING_FUSION_DOCUMENT_NAME;
}

/** Fichiers de la bibliothèque client qui correspondent à une pièce du dossier. */
function permanentFilesFor(document, permanentDocumentFiles, permanentDocumentTargets) {
    const borrowerType = document.main_category_code === 'enterprise'
        ? 'Entreprise'
        : document.main_category_code === 'personal'
            ? 'Particulier'
            : null;
    const target = permanentDocumentTargets?.[document.main_category_code] || null;
    if (!borrowerType || !target || !document.permanent_document_kind_code) return { borrowerType, files: [] };
    const files = (permanentDocumentFiles ?? []).filter(file => file.kind_code === document.permanent_document_kind_code
        && file.borrower_type === borrowerType
        && file.borrower_id === target.borrowerId);
    return { borrowerType, files };
}

/** Fichier le plus récent d'une pièce : les dépôts n'ont pas de version active. */
function latestFile(files) {
    return [...(files ?? [])].sort((left, right) => String(right.created_at ?? '').localeCompare(String(left.created_at ?? '')))[0] ?? null;
}

/**
 * Fichiers retenus pour une pièce : la version active, plus les mois d'un
 * relevé bancaire. Une liasse annuelle est écartée (elle recopie ces mois).
 * Un fichier déposé sur un autre dossier du même client sert quand la
 * bibliothèque du porteur n'en apporte aucun : la pièce reste visible.
 * @returns {{ files: Object[], borrowerType: string|null }}
 */
function sourceFilesFor(document, permanentDocumentFiles, permanentDocumentTargets, clientDossierFiles = []) {
    const kindCode = document.permanent_document_kind_code ?? '';
    const elsewhere = kindCode
        ? clientDossierFiles
            .filter(file => file.kind_code === kindCode)
            .filter(file => !(document.files ?? []).some(entry => entry.id === file.id))
        : [];
    const { borrowerType, files: permanentFiles } = permanentFilesFor(document, permanentDocumentFiles, permanentDocumentTargets);
    const linkedFile = document.client_file ?? null;
    const files = resolveDossierDocumentFiles({
        linkedFile,
        permanentFiles,
        usesPermanentDocuments: borrowerType !== null,
        dossierFiles: document.files || [],
        clientDossierFiles: elsewhere
    });
    // Une pièce déposée sur le dossier n'a pas de version active : son dernier
    // fichier tient ce rôle.
    const active = pickActiveFile(linkedFile, files) ?? latestFile(files);
    const kind = kindCode || active?.kind_code || '';
    const chosen = [];
    const keep = file => {
        // Un fichier partagé avec un autre dossier n'a pas de chemin propre :
        // l'écran l'affiche, mais l'assemblage du PDF ne le télécharge pas.
        if (!file?.storage_path || !file?.id || isMergedFile(file)) return;
        if (file.source === 'sibling') return;
        if (chosen.some(entry => entry.storage_path === file.storage_path)) return;
        chosen.push(file);
    };
    if (isBankStatementKind(kind)) files.forEach(keep);
    else keep(active);
    return { files: chosen, borrowerType };
}

/** Forme envoyée au serveur : de quoi signer l'URL et nommer la page. */
function describeFile(file, borrowerType) {
    return {
        storage_path: file.storage_path,
        name: file.original_name ?? file.storage_path.split('/').pop() ?? 'Document',
        mime_type: file.mime_type ?? '',
        source: file.source === 'permanent' ? 'permanent' : 'dossier',
        borrower_type: file.borrower_type ?? borrowerType ?? null
    };
}

/** Ordre des pièces dans leur section : sous-catégorie, puis ordre de la fiche. */
function compareDocuments(left, right) {
    const category = (left.category_sort_order ?? 0) - (right.category_sort_order ?? 0);
    if (category !== 0) return category;
    const order = (left.document_sort_order ?? Number.MAX_SAFE_INTEGER) - (right.document_sort_order ?? Number.MAX_SAFE_INTEGER);
    if (order !== 0) return order;
    return String(left.nom_document ?? '').localeCompare(String(right.nom_document ?? ''), 'fr', { sensitivity: 'base' });
}

/**
 * Sections et pièces du PDF complet.
 * @param {Object} input
 * @param {Object[]} input.docs - Pièces du dossier.
 * @param {Object[]} [input.permanentDocumentFiles] - Fichiers de la bibliothèque client.
 * @param {Object} [input.permanentDocumentTargets] - Porteurs entreprise / particulier.
 * @param {Object[]} [input.clientDossierFiles] - Fichiers déposés sur les autres dossiers du client.
 * @param {Object} [input.ownerNames] - Libellés de titulaire par section.
 * @returns {{ sections: Object[], missing: Object[], fileCount: number }}
 */
export function collectDossierPdfSources({ docs, permanentDocumentFiles = [], permanentDocumentTargets = {}, clientDossierFiles = [], ownerNames = {} }) {
    const sections = PDF_MAIN_SECTIONS.map(section => ({
        code: section.code,
        title: section.title,
        ownerName: ownerNames[section.code] ?? '',
        entries: []
    }));
    const byCode = new Map(sections.map(section => [section.code, section]));
    const missing = [];
    let fileCount = 0;

    const usable = (docs ?? [])
        .filter(document => document && !isFusionDocument(document))
        // Une pièce de la rubrique « Documents Mandat » (le mandat client signé,
        // optionnel) ne fait pas partie du PDF complet du dossier : comme la
        // fusion elle-même, elle est retirée du sommaire et des pages.
        .filter(document => document.main_category_code !== FUSION_MAIN_CATEGORY)
        .sort(compareDocuments);

    for (const document of usable) {
        const section = byCode.get(document.main_category_code) ?? byCode.get('other');
        const { files, borrowerType } = sourceFilesFor(document, permanentDocumentFiles, permanentDocumentTargets, clientDossierFiles);
        const entry = {
            name: document.nom_document ?? 'Pièce sans nom',
            category: document.type_document || document.document_category || '',
            files: files.map(file => describeFile(file, borrowerType))
        };
        fileCount += entry.files.length;
        if (!entry.files.length) missing.push({ name: entry.name, category: entry.category });
        section.entries.push(entry);
    }

    return { sections: sections.filter(section => section.entries.length), missing, fileCount };
}

/** Vrai si au moins une pièce a un fichier : sans ça, rien à assembler. */
export function hasPdfSources(collection) {
    return (collection?.fileCount ?? 0) > 0;
}
