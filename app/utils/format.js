// app/utils/format.js
//
// Une seule définition par formatage partagé. Tout texte qui part dans
// `innerHTML` est échappé ici : c'est le seul garde-fou XSS du dépôt, il doit
// donc rester unique — une correction profite alors à toutes les vues.
//
// Avant ce fichier : 12 copies de `escapeHtml` dans `app/`, avec trois variantes
// (apostrophe non échappée, `&#39;` au lieu de `&#039;`, non-chaînes renvoyées
// vides). Le comparateur mesure ce chiffre : `hooks.escapeHtmlDefinitions`.
const HTML_ENTITIES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
};

/**
 * Échappe une valeur pour un contexte HTML : contenu texte ou attribut entre
 * guillemets. Accepte tout type, y compris `null` et `undefined` (rendus vides).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => HTML_ENTITIES[character]);
}

// Séparateurs d'un nom composé : espace, apostrophe droite ou courbe, trait
// d'union. On capitalise la lettre qui les suit, jamais celles du milieu
// (« ABD-ELAZIZ » → « Abd-Elaziz », « N'GUESSAN » → « N'Guessan »).
const NAME_WORD_START = /(^|[\s'’\-])(\p{L})/gu;

/**
 * Nom d'une personne en casse de titre, quelle que soit la casse d'entrée :
 * « ABD-ELAZIZ ERRAHMANY » → « Abd-Elaziz Errahmany », « sami louah » →
 * « Sami Louah ». Les espaces multiples sont réduits.
 * @param {unknown} value
 * @returns {string}
 */
export function formatPersonName(value) {
    const compact = String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!compact) return compact;
    return compact
        .toLocaleLowerCase('fr-FR')
        .replace(NAME_WORD_START, (_, separator, letter) => `${separator}${letter.toLocaleUpperCase('fr-FR')}`);
}

/**
 * Raison sociale en capitales, quelle que soit la casse d'entrée :
 * « Vivavi Promo » → « VIVAVI PROMO ». Accents conservés.
 * @param {unknown} value
 * @returns {string}
 */
export function formatCompanyName(value) {
    return String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleUpperCase('fr-FR');
}

/**
 * Nom d'emprunteur tel qu'il doit s'afficher : capitales pour une entreprise,
 * casse de titre pour un particulier. Un type inconnu laisse le nom intact
 * plutôt que de risquer la mauvaise casse.
 * @param {unknown} value
 * @param {'Particulier'|'Entreprise'|string|null} [type]
 * @returns {string}
 */
export function formatBorrowerName(value, type) {
    const name = String(value ?? '').trim();
    if (!name) return name;
    const normalizedType = String(type ?? '').toLocaleLowerCase('fr-FR');
    if (normalizedType === 'entreprise') return formatCompanyName(name);
    if (normalizedType === 'particulier') return formatPersonName(name);
    return name;
}

/**
 * Montant exact en dirhams, deux décimales. Une traite ne s'arrondit pas en
 * kDh : `formatCurrency` reste le format court des listes, celui-ci sert aux
 * mensualités et aux capitaux d'une offre.
 * @param {unknown} value
 * @returns {string}
 */
export function formatExactCurrency(value) {
    const number = Number(value);
    // Un montant absent ou illisible s'affiche vide, jamais « NaN Dh ».
    if (!Number.isFinite(number)) return '';
    return `${new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(number)} Dh`;
}
