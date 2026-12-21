// app/views/dossiers/utils/dossierDocumentFilesStore.js
//
// Ce que la liste des pièces sait d'un document et que le lecteur doit
// retrouver : ses fichiers, son statut affiché et le contexte de la pièce
// client (emprunteur, type, kind). Une seule vérité pour la liste et le
// lecteur : sans ça, changer le statut dans l'aperçu n'aurait rien à afficher.

import { DEFAULT_DOCUMENT_STATUS, DOCUMENT_STATUSES } from '../../../../shared/referentials.mjs';
import { fold } from '../../../../shared/text.mjs';
import { compareDocumentsByPeriod } from '../../../utils/document-order.js';

const dossierDocuments = new Map();
// État de module : ce qui survit entre deux appels, réuni ici pour que les
// mises à jour se lisent au même endroit.
const moduleState = {
    borrowerName: '',
};

/**
 * Statut affiché d'une pièce client : l'expiration prime sur le statut stocké.
 * @param {Object|null} file
 * @returns {string}
 */
export function getPermanentDocumentStatus(file) {
    if (!file) return DEFAULT_DOCUMENT_STATUS;
    // Un statut choisi à la main prime sur la date : une personne a vu la pièce
    // et l'a jugée. La date reste portée par le fichier, elle n'est plus le
    // juge. Déposer un justificatif neuf remet la marque à « auto ».
    const manual = file.status_source === 'manuel';
    if (!manual && isPast(file.expires_at)) return 'Expiré';
    return DOCUMENT_STATUSES.includes(file.status) ? file.status : DEFAULT_DOCUMENT_STATUS;
}

/**
 * Date d'expiration dépassée ? La comparaison porte sur le jour même : la
 * colonne est une date, et une pièce expire le lendemain de `expires_at`.
 * @param {string|null} expiresAt AAAA-MM-JJ
 * @param {string} [today]
 * @returns {boolean}
 */
export function isPast(expiresAt, today = new Date().toISOString().slice(0, 10)) {
    return Boolean(expiresAt) && expiresAt < today;
}

/**
 * Fichiers à montrer pour un document du dossier.
 * Le lien en base ne désigne qu'un seul fichier : pour un relevé mensuel, les
 * autres mois vivent en versions archivées sous le même type de pièce. On garde
 * donc la pièce liée **et** ses sœurs, la version active en tête. Sans ça, cinq
 * relevés n'en affichent qu'un dans la Vue.
 * Les fichiers déposés sur un autre dossier du même client complètent la liste
 * quand la bibliothèque du porteur n'en a pas : un dossier neuf ne repart pas de
 * zéro parce que la pièce a été déposée la veille sur le dossier précédent.
 * @param {{ linkedFile?: Object|null, permanentFiles?: Object[], usesPermanentDocuments?: boolean, dossierFiles?: Object[], clientDossierFiles?: Object[] }} input
 * @returns {Object[]}
 */
export function resolveDossierDocumentFiles({ linkedFile = null, permanentFiles = [], usesPermanentDocuments = false, dossierFiles = [], clientDossierFiles = [] }) {
    const known = (permanentFiles ?? []).filter(Boolean);
    // Les pièces des autres dossiers gardent leur identifiant de fichier et leur
    // chemin : un même fichier peut être la pièce de deux dossiers, et l'index
    // du stockage refuse deux lignes pour un seul chemin.
    const others = (clientDossierFiles ?? [])
        .filter(Boolean)
        .filter(file => (file.source === 'sibling' ? file.storage_path : file.id) && file.source === 'sibling')
        .map(file => ({ ...file, storage_path: null, sibling_path: file.storage_path }))
        .filter(file => !known.some(entry => entry.id === file.id));
    if (linkedFile) {
        const merged = known.some(file => file.id === linkedFile.id)
            ? known
            : [linkedFile, ...known];
        // Toujours du mois le plus récent au plus ancien, comme la bibliothèque
        // du client ; à période égale, la version active passe devant.
        return [...merged].sort(compareDocumentsByPeriod);
    }
    if (!usesPermanentDocuments) return [...(dossierFiles ?? [])].sort(compareDocumentsByPeriod);
    // Une pièce Entreprise/Personnel déposée directement sur le dossier, sans
    // être passée par la bibliothèque du client (import, outil, dépôt groupé),
    // garde ses fichiers : sinon l'œil de consultation et le compteur
    // disparaissent alors que le stockage contient bien la pièce.
    const deposits = (dossierFiles ?? [])
        .filter(file => file && file.id)
        .filter(file => !known.some(entry => entry.id === file.id));
    // Le lecteur et la liste montrent toujours le mois le plus récent d'abord,
    // dans les deux cas : sans ce tri, un dépôt groupé arrive dans l'ordre
    // alphabétique des noms de fichiers, donc 06/2026 avant 11/2026.
    return [...known, ...deposits, ...others].sort(compareDocumentsByPeriod);
}

/**
 * Version qui fait foi pour le statut : la pièce active, jamais une version
 * archivée à laquelle un ancien lien pointerait encore.
 * @param {Object|null} linkedFile
 * @param {Object[]} files - Fichiers résolus du document.
 * @returns {Object|null}
 */
export function pickActiveFile(linkedFile, files) {
    return (files ?? []).find(file => file.is_active) ?? linkedFile ?? null;
}

/**
 * Statut affiché d'une pièce du dossier, avec la même règle que la liste : une
 * pièce client active (ou son fichier expiré) prime sur le statut stocké de la
 * ligne. Sert au rendu et aux mises à jour en place.
 * @param {Object} document - Document normalisé du dossier.
 * @param {Object[]} permanentDocumentFiles - Fichiers de la bibliothèque client.
 * @param {Object} permanentDocumentTargets - Porteurs entreprise / particulier.
 * @param {Object[]} [clientDossierFiles] - Fichiers déposés sur les autres dossiers du client.
 * @returns {string}
 */
export function resolveDocumentDisplayStatus(document, permanentDocumentFiles = [], permanentDocumentTargets = {}, clientDossierFiles = []) {
    const permanentBorrowerType = document.main_category_code === 'enterprise' ? 'Entreprise' : document.main_category_code === 'personal' ? 'Particulier' : null;
    const permanentTarget = permanentDocumentTargets[document.main_category_code] || null;
    const linkedFile = document.client_file ?? null;
    const permanentFiles = permanentBorrowerType && permanentTarget && document.permanent_document_kind_code
        ? permanentDocumentFiles.filter(file => file.kind_code === document.permanent_document_kind_code && file.borrower_type === permanentBorrowerType && file.borrower_id === permanentTarget.borrowerId)
        : [];
    // Les pièces des autres dossiers des porteurs ne portent pas de version
    // active : elles complètent la bibliothèque, qui passe toujours en tête.
    const elsewhere = document.permanent_document_kind_code
        ? clientDossierFiles.filter(file => file.kind_code === document.permanent_document_kind_code && file.source !== 'permanent')
        : [];
    const files = resolveDossierDocumentFiles({
        linkedFile,
        permanentFiles,
        usesPermanentDocuments: permanentBorrowerType !== null,
        dossierFiles: document.files || [],
        clientDossierFiles: elsewhere
    });
    const activeFile = pickActiveFile(linkedFile, files);
    return activeFile ? getPermanentDocumentStatus(activeFile) : document.statut_collecte;
}

/** Remplit le magasin : statut, titulaire et fichiers de chaque pièce du dossier. */
export function setDossierDocumentFiles(documents, currentBorrowerName = '', permanentDocumentFiles = [], permanentDocumentTargets = {}, personalDocumentName = '') {
    dossierDocuments.clear();
    moduleState.borrowerName = currentBorrowerName;
    documents.forEach(document => {
        const permanentBorrowerType = document.main_category_code === 'enterprise' ? 'Entreprise' : document.main_category_code === 'personal' ? 'Particulier' : null;
        const permanentTarget = permanentDocumentTargets[document.main_category_code] || null;
        const linkedFile = document.client_file ?? null;

        // La pièce client liée au dossier est la source la plus fiable : elle vient
        // du lien en base, pas d'une correspondance par type.
        const permanentFiles = permanentBorrowerType && permanentTarget && document.permanent_document_kind_code
            ? permanentDocumentFiles.filter(file => file.kind_code === document.permanent_document_kind_code && file.borrower_type === permanentBorrowerType && file.borrower_id === permanentTarget.borrowerId)
            : [];
        const usesPermanentDocuments = permanentBorrowerType !== null;
        const files = resolveDossierDocumentFiles({ linkedFile, permanentFiles, usesPermanentDocuments, dossierFiles: document.files || [] });
        const permanent = {
            borrowerId: linkedFile?.borrower_id ?? permanentTarget?.borrowerId ?? '',
            borrowerType: linkedFile?.borrower_type ?? permanentTarget?.borrowerType ?? '',
            // Une pièce personnelle d'un dossier société appartient au gérant,
            // pas à la société : son nom de dépôt doit suivre le bon titulaire.
            borrowerName: document.main_category_code === 'enterprise'
                ? currentBorrowerName
                : document.main_category_code === 'personal'
                    ? (personalDocumentName || currentBorrowerName)
                    : '',
            kindCode: document.permanent_document_kind_code ?? '',
            isPermanent: usesPermanentDocuments
        };
        const status = resolveDocumentDisplayStatus(document, permanentDocumentFiles, permanentDocumentTargets);

        dossierDocuments.set(document.id, {
            name: document.nom_document,
            status,
            permanent,
            files: files.map(file => file.source === 'permanent'
                ? {
                    ...file,
                    source: 'permanent',
                    dossier_id: document.dossier_id,
                    kind_code: file.kind_code ?? document.permanent_document_kind_code
                }
                : file)
        });
    });
}

/** Rend les fichiers enregistrés pour ce document, vide s'il est inconnu. */
export function getDossierDocumentFiles(documentId) {
    return dossierDocuments.get(documentId)?.files || [];
}

/** Rend le nom du document et celui du porteur, pour nommer un fichier déposé. */
export function getDossierDocumentNamingContext(documentId) {
    return {
        documentName: dossierDocuments.get(documentId)?.name || '',
        borrowerName: moduleState.borrowerName
    };
}

/** Nom du client dont la fiche est ouverte, pour nommer un dépôt hors document. */
export function getCurrentBorrowerName() {
    return moduleState.borrowerName;
}

/**
 * Statut et contexte de pièce client d'un document, pour l'en-tête du lecteur.
 * @param {string} documentId
 * @returns {{ name: string, status: string, permanent: Object }|null}
 */
export function getDossierDocumentContext(documentId) {
    const entry = dossierDocuments.get(documentId);
    if (!entry) return null;
    return { name: entry.name, status: entry.status, permanent: entry.permanent };
}

/**
 * Pièce de la fiche ouverte, retrouvée par son libellé ou son identifiant.
 * L'assistant donne le nom qu'il a lu dans la liste ; la comparaison ignore
 * casse et accents, puis accepte un libellé contenu dans le nom complet
 * (« registre du commerce » pour « Registre du commerce (modèle 7) »).
 * @param {string} needle
 * @returns {{ id: string, name: string, status: string }|null}
 */
export function findDossierDocument(needle) {
    const wanted = fold(String(needle ?? '')).trim();
    if (!wanted) return null;
    let partial = null;
    for (const [id, entry] of dossierDocuments) {
        const name = fold(entry.name);
        if (name === wanted) return { id, name: entry.name, status: entry.status };
        if (!partial && (name.includes(wanted) || wanted.includes(name))) {
            partial = { id, name: entry.name, status: entry.status };
        }
    }
    return partial;
}
