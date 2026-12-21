// documents/shared/pdf-weight.mjs
//
// Faut-il recompresser un PDF ? La règle est la même dans le navigateur, côté
// Node et dans les tests : on ne touche qu'aux scans lourds.
//
// Un PDF natif (relevé bancaire numérique, facture électronique) porte du texte
// par page : le rasteriser le dégraderait, et souvent le grossirait. Un scan
// rendu à 200 dpi pèse 450 à 480 Ko par page ; au-delà du double, c'est de la
// résolution inutile — le cas typique d'une photo de téléphone stockée telle
// quelle.

export const PDF_WEIGHT = {
    /** Sous ce poids par page, on ne touche pas au fichier. 600 Ko laisse
     *  tranquilles les scans déjà raisonnables, y compris ceux que nous venons
     *  de produire à 200 dpi (450 à 480 Ko), qui n'ont rien à gagner à repasser. */
    minKoPerPage: 600,
    /** Au-dessus de ce nombre de caractères par page, c'est un PDF natif. */
    textCharsPerPage: 120,
    /** DPI et qualité de la recompression. */
    dpi: 200,
    quality: 0.8,
    /** Sous ce gain, on garde l'original : dégrader pour 10 % n'a pas de sens. */
    minGain: 0.25,
    /** Garde-fou : au-delà, on laisse le fichier tranquille. */
    maxPages: 400
};

/**
 * Décide du sort d'un PDF.
 * @param {{ bytes: number, pages: number, textChars: number }} input
 * @returns {{ compress: boolean, reason: string, koPerPage: number|null }}
 */
export function pdfWeightVerdict({ bytes = 0, pages = 0, textChars = 0 } = {}) {
    if (!(pages > 0)) return { compress: false, reason: 'nombre de pages inconnu', koPerPage: null };
    if (pages > PDF_WEIGHT.maxPages) {
        return { compress: false, reason: `${pages} pages : trop long pour une recompression`, koPerPage: null };
    }
    const koPerPage = Math.round(bytes / pages / 1024);
    if (textChars / pages >= PDF_WEIGHT.textCharsPerPage) {
        return { compress: false, reason: `PDF natif (${Math.round(textChars / pages)} caractères par page)`, koPerPage };
    }
    if (koPerPage <= PDF_WEIGHT.minKoPerPage) {
        return { compress: false, reason: `${koPerPage} Ko par page, déjà léger`, koPerPage };
    }
    return { compress: true, reason: `scan de ${koPerPage} Ko par page, sans texte`, koPerPage };
}
