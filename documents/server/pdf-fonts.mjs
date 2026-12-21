// documents/server/pdf-fonts.mjs
//
// Polices de la maquette du sommaire servies au moteur PDF : IBM Plex Sans pour
// le texte, les titres et les montants (c'est elle que la maquette applique
// partout, Bricolage Grotesque ne servant qu'à « DH »), Bricolage Grotesque pour
// la devise. pdf-lib n'embarque que les polices standard ; fontkit lui apprend à
// lire un TTF, et le sous-ensemble (subset) ne garde que les glyphes dessinés —
// quelques kilo-octets par PDF.
//
// Les octets viennent de `server/fonts/ttf-data.mjs` (généré) : un Worker n'a
// pas de disque à l'exécution. Le décodage se fait une fois, au chargement.

import fontkit from '../../server/vendor/fontkit.cjs';
import { TTF } from '../../server/fonts/ttf-data.mjs';

/** base64 → octets, sans dépendre de Buffer. */
function decodeBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
}

const BYTES = Object.freeze(Object.fromEntries(
    Object.entries(TTF).map(([key, value]) => [key, decodeBase64(value)])
));

/** Rôle de dessin → fichier de `server/fonts`. */
const FACES = Object.freeze({
    title: 'ibm-plex-700',
    body: 'ibm-plex-400',
    semi: 'ibm-plex-600',
    display: 'bricolage-700'
});

/**
 * Embarde les polices de la maquette dans un document PDF.
 * @param {import('../../app/vendor/pdf-lib/pdf-lib.esm.mjs').PDFDocument} document
 * @returns {Promise<Record<'title'|'body'|'semi'|'display', Object>>}
 */
export async function embedDossierFonts(document) {
    document.registerFontkit(fontkit);
    const fonts = {};
    for (const [role, key] of Object.entries(FACES)) {
        fonts[role] = await document.embedFont(BYTES[key], { subset: true });
    }
    return fonts;
}
