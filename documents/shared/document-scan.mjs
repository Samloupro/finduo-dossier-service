// documents/shared/document-scan.mjs — règles du scan documentaire, partagées.
//
// Un PDF de statuts fait 40 pages, un relevé en fait 3 : le scan doit donc lire
// par lots et recoudre les résultats, sans jamais perdre la fin du document.
// Ce module ne fait aucun appel réseau : le Worker, l'app et les tests
// l'importent tel quel.

import { fold } from '../../shared/text.mjs';

/** Pages texte par appel : assez pour un article de statuts, sous la limite de sortie. */
export const SCAN_TEXT_PAGES = 6;
/** Pages image par appel : la vision coûte plus cher que le texte. */
export const SCAN_IMAGE_PAGES = 4;
/** Au-delà, on annonce un scan partiel plutôt que de consommer sans fin. */
export const SCAN_MAX_PAGES = 80;
/** Sous ce nombre de caractères pour tout le PDF, c'est un scan sans couche texte. */
export const SCAN_TEXT_THRESHOLD = 120;
/** Texte conservé dans `document_extractions.texte`, en caractères. */
export const SCAN_TEXT_MAX = 60_000;

/**
 * Découpe un document en lots de pages.
 * @param {number} total Nombre de pages du document.
 * @param {number} size Pages par lot.
 * @returns {Array<{debut:number, fin:number}>} Bornes 1-based incluses.
 */
export function pageBatches(total, size = SCAN_TEXT_PAGES) {
    const pages = Math.min(Math.max(1, Math.floor(Number(total) || 0)), SCAN_MAX_PAGES);
    const step = Math.max(1, Math.floor(Number(size) || SCAN_TEXT_PAGES));
    const batches = [];
    for (let debut = 1; debut <= pages; debut += step) {
        batches.push({ debut, fin: Math.min(pages, debut + step - 1) });
    }
    return batches;
}

/**
 * Vrai quand le PDF n'a pas de couche texte : il faut le rendre en images.
 * @param {Array<{texte?:string}>} pages
 * @returns {boolean}
 */
export function needsVision(pages) {
    const text = (Array.isArray(pages) ? pages : [])
        .map(page => String(page?.texte ?? ''))
        .join('')
        .trim();
    return text.length < SCAN_TEXT_THRESHOLD;
}

function uniqueList(previous, next, max) {
    const seen = new Set();
    const kept = [];
    for (const value of [...(Array.isArray(previous) ? previous : []), ...(Array.isArray(next) ? next : [])]) {
        if (value === null || value === undefined || value === '') continue;
        const key = typeof value === 'string' ? value : JSON.stringify(value);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(value);
    }
    return kept.slice(0, max);
}

/**
 * Recoud un lot sur le résultat des lots précédents. Les faits de la première
 * page (identification) ne sont jamais écrasés par une page de suite, et tout
 * ce qui est propre au lot (texte, anomalies) s'ajoute.
 * @param {Object} previous Ligne `document_extractions` ou résultat précédent.
 * @param {Object} next Résultat analysé du nouveau lot.
 * @param {{debut:number, fin:number, pagesTotal:number}} range
 * @returns {Object} Le résultat fusionné, aux noms de colonnes.
 */
export function mergeScan(previous = {}, next = {}, { debut = 1, fin = debut, pagesTotal = fin } = {}) {
    const first = value => (value === undefined || value === null || value === '' ? null : value);
    const textOf = value => String(value ?? '').trim();
    const previousPages = Array.isArray(previous?.extraction?.page_texts) ? previous.extraction.page_texts : [];
    const pageTexts = [
        ...previousPages.filter(entry => !(Number(entry?.debut) === debut && Number(entry?.fin) === fin)),
        { debut, fin, texte: textOf(next.texte) }
    ].sort((left, right) => Number(left.debut) - Number(right.debut));

    // `texte` est toujours la recousure des lots : une page ne peut donc ni
    // manquer ni être comptée deux fois quand l'analyse est relancée.
    const texte = pageTexts.map(entry => entry.texte).filter(Boolean).join('\n\n');

    return {
        texte: texte.slice(0, SCAN_TEXT_MAX),
        resume: first(previous.resume) ?? first(next.resume),
        type_document: first(previous.type_document) ?? first(next.type_document),
        titulaire: first(previous.titulaire) ?? first(next.titulaire),
        identifiant: first(previous.identifiant) ?? first(next.identifiant),
        emetteur: first(previous.emetteur) ?? first(next.emetteur),
        date_document: first(previous.date_document) ?? first(next.date_document),
        date_validite: first(previous.date_validite) ?? first(next.date_validite),
        periode_debut: first(previous.periode_debut) ?? first(next.periode_debut),
        periode_fin: first(previous.periode_fin) ?? first(next.periode_fin),
        montants: uniqueList(previous.montants, next.montants, 30),
        faits_cles: uniqueList(previous.faits_cles, next.faits_cles, 30),
        anomalies: uniqueList(previous.anomalies, next.anomalies, 20),
        champs_incertains: uniqueList(previous.champs_incertains, next.champs_incertains, 20),
        lisible: first(previous.lisible) ?? first(next.lisible),
        pages: Math.max(1, Math.floor(Number(pagesTotal) || fin)),
        extraction: {
            ...((previous.extraction && typeof previous.extraction === 'object') ? previous.extraction : {}),
            ...((next.extraction && typeof next.extraction === 'object') ? next.extraction : {}),
            page_texts: pageTexts.map(entry => ({ debut: entry.debut, fin: entry.fin, texte: entry.texte.slice(0, 8000) }))
        }
    };
}

const ILLEGAL = /[\\/:*?"<>|\u0000-\u001f]/g;

/** Fragment de nom de fichier : sans caractère interdit, sans double espace. */
export function cleanFileNamePart(value, maxLength = 80) {
    const text = String(value ?? '')
        .replace(ILLEGAL, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > maxLength ? `${text.slice(0, maxLength).trim()}` : text;
}

function extensionOf(name) {
    const match = String(name ?? '').match(/\.[A-Za-z0-9]{1,8}$/);
    return match ? match[0].toLowerCase() : '';
}

/**
 * Nom lisible d'un document, tiré de ce qu'il contient :
 * `<type> - <titulaire> - <année ou identifiant>.<ext>`.
 * @param {{typeLabel?:string, titulaire?:string, dateDocument?:string, identifiant?:string,
 *   originalName?:string, maxLength?:number}} facts
 * @returns {string|null} null quand il n'y a pas de quoi nommer sans inventer.
 */
export function suggestFileName({
    typeLabel = '',
    titulaire = '',
    dateDocument = '',
    identifiant = '',
    originalName = '',
    maxLength = 120
} = {}) {
    const parts = [typeLabel, titulaire].map(value => cleanFileNamePart(value)).filter(Boolean);
    const year = /^(\d{4})/.exec(String(dateDocument ?? ''))?.[1] ?? '';
    const marker = cleanFileNamePart(year || identifiant, 40);
    if (marker) parts.push(marker);
    if (parts.length === 0) return null;
    const extension = extensionOf(originalName);
    const room = Math.max(20, maxLength - extension.length);
    const base = parts.join(' - ').slice(0, room).trim();
    return `${base}${extension}`;
}

const TECHNICAL = [
    /^(img|image|scan|photo|capture|screenshot|whatsapp|document|doc|piece|pj|fichier)[-_ ]?\d/i,
    /^[0-9a-f]{8,}([-_][0-9a-f]+)*$/i,
    /^[0-9][0-9 ._-]{5,}$/,
    /^[0-9]{2}[-_][0-9a-f]{6,}/i,
    /^(sans nom|piece sans nom|document|pdf|scan)$/i
];

/**
 * Vrai quand le nom actuel est un nom technique de dépôt (IMG_2431, export
 * bancaire, hash) et qu'il peut donc être remplacé sans perdre d'information.
 * Un nom qui porte déjà le titulaire ou le type de pièce n'est jamais touché.
 * @param {string} name
 * @param {{typeLabel?:string, titulaire?:string}} [context]
 * @returns {boolean}
 */
export function looksTechnical(name, { typeLabel = '', titulaire = '' } = {}) {
    const base = String(name ?? '').replace(/\.[A-Za-z0-9]{1,8}$/, '').trim();
    if (!base) return true;
    const folded = fold(base);
    if (folded.length < 6) return true;
    const readable = [typeLabel, titulaire].map(value => fold(value)).filter(value => value.length >= 4);
    if (readable.some(value => folded.includes(value))) return false;
    return TECHNICAL.some(pattern => pattern.test(folded));
}
