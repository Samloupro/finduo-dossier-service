// documents/ui/viewer/bank-statement-merges.js
//
// Fusion annuelle des relevés bancaires : un PDF par année, une page par mois,
// dans l'ordre chronologique. Les fusions vivent dans le dossier de stockage
// `_fusions/{année}` du type de pièce ; ce préfixe les distingue des relevés
// mensuels et les exclut de la série source. Fonctions pures, sans réseau.

import { MERGED_SEGMENT, documentPeriodKey } from '../../../app/utils/document-order.js';

/** Types de pièce dont les relevés mensuels sont fusionnés en une liasse annuelle. */
export const BANK_STATEMENT_KINDS = ['enterprise_bank_statements', 'individual_bank_statements'];
/** Réexporte le segment de chemin qui marque un dossier de fusion. */
export { MERGED_SEGMENT };
// Deux seuils, pas un :
//  - MERGED_TARGET_BYTES (10 Mo) est le format de confort d'une liasse, celui
//    qu'on peut envoyer par WhatsApp ou par mail sans réfléchir. Au-delà, elle
//    est recompressée, car une année de scans bruts pèse 20 à 80 Mo ;
//  - MAX_MERGED_BYTES (50 Mo) est le plafond dur du bucket Supabase : même
//    recompressée, une liasse qui le dépasse est refusée.
export const MERGED_TARGET_BYTES = 10 * 1024 * 1024;
/** Plafond dur du bucket Supabase (50 Mo) : une liasse plus lourde est refusée. */
export const MAX_MERGED_BYTES = 50 * 1024 * 1024;

/**
 * @param {string|null|undefined} kindCode
 * @returns {boolean}
 */
export function isBankStatementKind(kindCode) {
    return BANK_STATEMENT_KINDS.includes(kindCode);
}

/**
 * Une fusion annuelle se reconnaît à son dossier de stockage, stable même si
 * l'utilisateur renomme le fichier affiché.
 * @param {{ storage_path?: string }|null} file
 * @returns {boolean}
 */
export function isMergedFile(file) {
    return String(file?.storage_path ?? '').includes(`/${MERGED_SEGMENT}/`);
}

/**
 * Année d'une fusion, lue dans son chemin de stockage.
 * @param {{ storage_path?: string }|null} file
 * @returns {number|null}
 */
export function mergedFileYear(file) {
    const match = String(file?.storage_path ?? '').match(new RegExp(`/${MERGED_SEGMENT}/(\\d{4})/`));
    return match ? Number(match[1]) : null;
}

/**
 * Année couverte par un relevé, d'après la période lue dans son nom.
 * @param {{ original_name?: string, created_at?: string }|null} file
 * @returns {number|null}
 */
export function statementYear(file) {
    const period = documentPeriodKey(file);
    return period === null ? null : Math.floor((period - 1) / 12);
}

/**
 * Mois couvert (1-12), pour ne garder qu'une page par mois dans la fusion.
 * @param {{ original_name?: string, created_at?: string }|null} file
 * @returns {number|null}
 */
export function statementMonth(file) {
    const period = documentPeriodKey(file);
    return period === null ? null : ((period - 1) % 12) + 1;
}

/**
 * Nom affiché de la fusion : la famille, les mois couverts du plus ancien au
 * plus récent puis l'année, et le titulaire en dernier — « Relevé Entreprise -
 * 05-06-07-08/2026 - ANYTIR LOGISTIC.pdf ». Les liasses d'un même client se
 * rangent côte à côte, et le nom du client ferme la ligne : il repère la sienne
 * d'un coup d'œil sans casser l'ordre chronologique.
 * @param {{ kindCode: string, year: number, months?: number[], borrowerName?: string }} input
 * @returns {string}
 */
export function mergedStatementFileName({ kindCode, year, months = [], borrowerName = '' }) {
    const family = kindCode === 'enterprise_bank_statements' ? 'Relevé Entreprise' : 'Relevé Perso';
    const listed = [...months]
        .filter(month => Number.isInteger(month) && month >= 1 && month <= 12)
        .sort((left, right) => left - right)
        .map(month => String(month).padStart(2, '0'))
        .join('-');
    const owner = String(borrowerName ?? '').replace(/\s+/g, ' ').trim();
    const period = listed ? `${listed}/${year}` : String(year);
    return [family, period, owner].filter(Boolean).join(' - ') + '.pdf';
}

/**
 * Dossier de stockage d'une fusion : il isole les fichiers dérivés de la série
 * des relevés mensuels.
 * @param {string} borrowerId
 * @param {string} kindCode
 * @param {number} year
 * @returns {string}
 */
export function mergedStorageDirectory(borrowerId, kindCode, year) {
    return `${borrowerId}/${kindCode}/${MERGED_SEGMENT}/${year}`;
}

function uploadedAt(file) {
    const time = Date.parse(file?.created_at ?? '');
    return Number.isNaN(time) ? 0 : time;
}

/**
 * Regroupe les relevés par année. Un seul fichier par mois : la version la plus
 * récemment déposée (un relevé corrigé remplace l'ancien). Ordre décroissant
 * dans chaque année : le mois le plus récent ouvre la liasse fusionnée.
 * @param {Object[]} files
 * @returns {{ years: Array<{ year: number, files: Object[] }>, skipped: Object[] }}
 */
export function groupStatementsByYear(files) {
    const skipped = [];
    const byYear = new Map();

    for (const file of files ?? []) {
        if (!file || isMergedFile(file)) continue;
        if (file.mime_type !== 'application/pdf') {
            skipped.push(file);
            continue;
        }
        const year = statementYear(file);
        if (year === null) {
            skipped.push(file);
            continue;
        }
        const month = statementMonth(file);
        if (!byYear.has(year)) byYear.set(year, new Map());
        const months = byYear.get(year);
        const existing = months.get(month);
        if (!existing || uploadedAt(file) > uploadedAt(existing)) months.set(month, file);
    }

    const years = [...byYear.entries()]
        .sort(([left], [right]) => left - right)
        .map(([year, months]) => ({
            year,
            files: [...months.entries()]
                .sort(([left], [right]) => right - left)
                .map(([, file]) => file)
        }));

    return { years, skipped };
}

/**
 * Année d'un fichier fraîchement choisi, avant son enregistrement : le nom
 * fait foi, la date de modification sert de repli pour un nom sans année.
 * @param {{ name: string, lastModified?: number }} file
 * @returns {number|null}
 */
export function uploadYearOfFile(file) {
    const createdAt = file?.lastModified ? new Date(file.lastModified).toISOString() : new Date().toISOString();
    return statementYear({ original_name: file?.name ?? '', created_at: createdAt });
}

/**
 * Années à reconstruire après un dépôt : celles des fichiers déposés.
 * @param {Array<{name: string, lastModified?: number}>} files
 * @returns {number[]}
 */
export function uploadYearsOfFiles(files) {
    return [...new Set((files ?? []).map(uploadYearOfFile).filter(year => year !== null))];
}
