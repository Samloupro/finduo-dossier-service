// shared/voice-amounts.mjs — les montants rendus à l'oreille.
//
// Le cerveau écrit « 2 240 000 MAD » pour l'écran ; la bouche doit dire « 2
// millions 240 mille dirhams ». Cette conversion vit ici, hors du texte
// affiché : `stripForSpeech` l'appelle, rien d'autre ne la voit.
//
// Aucun accès au DOM ni au réseau.

/**
 * Un montant entier en unités parlées : 1 000 → « mille », 100 000 → « 100
 * mille », 1 000 000 → « 1 million », 2 240 000 → « 2 millions 240 mille ».
 * Les chiffres restent pour le premier groupe : c'est la forme courte et
 * naturelle à l'oreille d'un courtier marocain.
 * @param {number} number entier positif
 * @returns {string} forme parlée, ou '' sous le seuil de transformation
 */
function spokenAmount(number) {
    if (!Number.isSafeInteger(number) || number < 1000) return '';
    if (number === 1000) return 'mille';
    if (number < 10_000) return '';
    const milliards = Math.floor(number / 1_000_000_000);
    const millions = Math.floor((number % 1_000_000_000) / 1_000_000);
    const milliers = Math.floor((number % 1_000_000) / 1000);
    const reste = number % 1000;
    const parts = [];
    if (milliards) parts.push(`${milliards} milliard${milliards > 1 ? 's' : ''}`);
    if (millions) parts.push(`${millions} million${millions > 1 ? 's' : ''}`);
    if (milliers) parts.push(milliers === 1 ? 'mille' : `${milliers} mille`);
    if (reste) parts.push(String(reste));
    return parts.join(' ');
}

/**
 * Un nombre trouvé dans le texte, mis en forme pour l'oreille.
 *
 * Les garde-fous comptent plus que la conversion : une référence, une date,
 * un téléphone ou un pourcentage ne doivent jamais être réécrits. Un montant
 * avec centimes non nuls reste tel quel, faute de règle simple pour les dire.
 * @param {string} match nombre reconnu, séparateurs et centimes compris
 * @param {string|undefined} cents centimes capturés
 * @returns {string} forme parlée, ou le texte d'origine
 */
function speakableNumber(match, cents) {
    if (cents && cents !== '00') return match;
    const whole = match.replace(/,\d{2}$/, '');
    const grouped = /[^0-9]/.test(whole);
    const digits = whole.replace(/[^0-9]/g, '');
    // Sans séparateur, on s'arrête à sept chiffres : au-delà, c'est un
    // identifiant, un compte ou une référence, pas un montant.
    if (!grouped && digits.length > 7) return match;
    if (digits.length > 12) return match;
    return spokenAmount(Number(digits)) || match;
}

/**
 * Montants et devises rendus à l'oreille : « 100 000 MAD » se dit « 100 mille
 * dirhams ». Seul le texte parlé passe ici : l'écran garde les chiffres.
 * @param {string} text texte déjà nettoyé du Markdown
 * @returns {string}
 */
export function speechAmounts(text) {
    const amount = /(\d{1,3}(?:[\u00a0\u202f\u2009 ]\d{3})+|\d{5,7})(?:,(\d{2}))?/g;
    const spoken = text.replace(amount, (match, _number, cents, offset, source) => {
        const before = source[offset - 1] ?? '';
        const after = source[offset + match.length] ?? '';
        // Collé à une lettre, un tiret, un point ou une barre : référence ou
        // identifiant, on n'y touche pas. Un point suivi d'un chiffre est une
        // décimale, pas une fin de phrase.
        if (/[A-Za-z0-9_,./\\-]/.test(before) || /[A-Za-z0-9_,/\\-]/.test(after)) return match;
        if (after === '.' && /\d/.test(source[offset + match.length + 1] ?? '')) return match;
        return speakableNumber(match, cents);
    });
    return spoken
        .replace(/\bMAD\b|\bDHS?\b/g, 'dirhams')
        .replace(/\bEUR\b/g, 'euros')
        .replace(/\bUSD\b/g, 'dollars')
        .replace(/\s{2,}/g, ' ')
        .trim();
}
