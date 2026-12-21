// shared/text.mjs
//
// Normalisation de texte partagée par l'app, le MCP et les scripts.
// Lue par le navigateur et par Node, sans dépendance.
//
// `fold` était recopié à l'identique dans `mcp/lib/domaine.mjs`,
// `scripts/lib/pieces.mjs` et `scripts/index-documents.mjs`, avec une variante
// qui ne compactait pas les espaces. Deux scripts en gardaient une copie :
// `normalize-document-names.mjs` (sans apostrophes unifiées) et
// `audit-documents.mjs` (avec la ponctuation remplacée par une espace, pour
// comparer des adresses). Comparer deux textes ne doit pas dépendre du module
// qui appelle : une définition par comportement, ici.

/**
 * Ramène un texte à une forme comparable : sans accent, en minuscules, apostrophes
 * unifiées, espaces compactés. `null` et `undefined` deviennent une chaîne vide.
 * L'apostrophe se saisit droite, courbe ou typographique : la même donnée ne
 * doit pas manquer pour un caractère.
 * @param {unknown} value
 * @returns {string}
 */
export function fold(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Forme comparable d'un nom de personne ou de société : `fold`, puis les
 * variantes de translittération d'un nom marocain. « Jawad » et « Jaouad »,
 * « Naji » et « Najih », « Mohamed » et « Mohammed » désignent la même fiche :
 * sans cette mise à plat, une recherche de nom rendait 0 alors que la fiche
 * existait. Une seule définition, partagée par le chat, le MCP et les tests.
 * @param {unknown} value
 * @returns {string}
 */
export function foldName(value) {
    return fold(value)
        .split(/[^a-z0-9]+/)
        .filter(Boolean)
        .map(word => word
            .replace(/ph/g, 'f')
            .replace(/w/g, 'ou')
            .replace(/y/g, 'i')
            .replace(/([b-df-hj-np-tv-z])\1+/g, '$1')
            .replace(/(.)h$/, '$1'))
        .join(' ');
}

/**
 * `fold` dont la ponctuation devient une espace : pour comparer une adresse,
 * une ville ou un nom de fichier, où « N°12 » et « n 12 » sont la même chose.
 * Les chiffres sont conservés, le reste du comportement est celui de `fold`.
 * @param {unknown} value
 * @returns {string}
 */
export function foldWords(value) {
    return fold(value)
        .replace(/[^a-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
