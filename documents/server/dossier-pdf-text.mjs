// documents/server/dossier-pdf-text.mjs
//
// Le texte du PDF, mesuré avant d'être dessiné : coupe à la largeur, retour à
// la ligne, et retrait de ce qu'une police ne sait pas tracer. Le même code
// sert aux polices embarquées et au repli Helvetica, pour que la mise en page
// ne dépende pas de la police retenue.

/** Caractères que l'encodage WinAnsi des polices standard sait dessiner. */
const WIN_ANSI_EXTRA = '\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178';
const UNSUPPORTED = new RegExp(`[^\\u0009\\u000A\\u0020-\\u007E\\u00A0-\\u00FF${WIN_ANSI_EXTRA}]`, 'g');

/** Retire ce qu'une police ne sait pas dessiner, sans jeter. */
export function safeText(value) {
    return String(value ?? '').normalize('NFC').replace(UNSUPPORTED, '').replace(/\s+/g, ' ').trim();
}

/** Largeur d'un texte déjà nettoyé, en points. */
export function textWidth(font, text, size) {
    if (!text) return 0;
    return font.widthOfTextAtSize(text, size);
}

/**
 * Coupe un texte à la largeur disponible, points de suspension compris.
 * @returns {string}
 */
export function fitText(font, text, size, maxWidth) {
    const clean = safeText(text);
    if (textWidth(font, clean, size) <= maxWidth) return clean;
    let cut = clean;
    while (cut.length > 1 && textWidth(font, `${cut}…`, size) > maxWidth) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
}

/**
 * Découpe un texte en lignes qui tiennent dans la largeur donnée. Au-delà du
 * nombre de lignes autorisé, la dernière est coupée avec des points de
 * suspension : une pièce garde une ligne lisible plutôt que trois tronquées.
 * @returns {string[]}
 */
export function wrapLines(font, text, size, maxWidth, maxLines = 3) {
    const clean = safeText(text);
    if (!clean) return [];
    const words = clean.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (textWidth(font, candidate, size) <= maxWidth) {
            line = candidate;
            continue;
        }
        if (line) lines.push(line);
        line = word;
        if (lines.length === maxLines) break;
    }
    if (line && lines.length < maxLines) lines.push(line);
    if (!lines.length) return [];
    // Le dernier mot peut déborder seul : la coupe s'applique à la dernière ligne.
    const last = lines[lines.length - 1];
    if (textWidth(font, last, size) > maxWidth) lines[lines.length - 1] = fitText(font, last, size, maxWidth);
    return lines;
}
