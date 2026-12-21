// documents/server/pdf-compress-node.mjs
// Recompression d'un PDF scanné, côté Node : pdf.js dessine chaque page,
// pdf-lib la recompose en JPEG. Le format de page d'origine est conservé,
// la couche texte n'existe pas dans un scan.
//
// Un PDF aux pages numériques (texte par page) n'est pas rendu : le rasteriser
// dégraderait le document sans rien gagner.
//
// Échelle de rendu : c'est la définition RÉELLE de la page qui décide, pas sa
// largeur en points. Beaucoup de scans sont des images A4 enregistrées à
// 2480 × 3508 pt (480 dpi) : un facteur « 200 dpi / 72 » les rendrait à
// ~6900 px de large, trois fois plus grands que la source, et le fichier
// grossirait au lieu de maigrir. On relit donc à 200 dpi sur la taille A4
// (1654 × 2339 px) ces pages surdimensionnées, et à leur propre résolution
// les pages déjà à 200 dpi ou moins (sans jamais dépasser 4000 px de large).
//
// Jamais importé par le Worker : le canevas natif n'y existe pas. Les modules
// @napi-rs/canvas et pdf.js sont chargés à la demande pour qu'un simple import
// ne casse rien dans un environnement sans Node.

import { PDFDocument } from '../../app/vendor/pdf-lib/pdf-lib.esm.mjs';
import { PDF_WEIGHT, pdfWeightVerdict } from '../shared/pdf-weight.mjs';

// Une page A4 logique en points : 595,28 × 841,89. Une page de scan monte
// jusqu'à ~480 dpi réels ; au-delà de cette largeur, on ne relit jamais plus
// grand, quel que soit le DPI demandé.
const MAX_RENDER_WIDTH = 4000;

/** Dimensions A4 en points, sur lesquelles la cible à 200 dpi est calculée. */
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

let rendererCache;

/** Canevas natif et pdf.js, ou null si l'environnement ne les a pas. */
export async function loadNodeRenderer() {
    if (rendererCache !== undefined) return rendererCache;
    try {
        const canvas = await import('@napi-rs/' + 'canvas');
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        globalThis.DOMMatrix ??= canvas.DOMMatrix;
        globalThis.ImageData ??= canvas.ImageData;
        globalThis.Path2D ??= canvas.Path2D;
        rendererCache = { createCanvas: canvas.createCanvas, getDocument: pdfjs.getDocument };
    } catch {
        rendererCache = null;
    }
    return rendererCache;
}

/**
 * Pages, texte et format de chaque page.
 * @param {Uint8Array} bytes
 * @param {Object} renderer
 * @returns {Promise<{ pages: number, textChars: number, sizes: Object[] }>}
 */
export async function analysePdfBytes(bytes, renderer) {
    const source = await renderer.getDocument({
        data: new Uint8Array(bytes),
        useSystemFonts: false,
        isEvalSupported: false
    }).promise;
    try {
        const sizes = [];
        let textChars = 0;
        for (let number = 1; number <= source.numPages; number += 1) {
            const page = await source.getPage(number);
            const viewport = page.getViewport({ scale: 1 });
            const content = await page.getTextContent();
            const chars = (content.items ?? []).reduce((total, item) => total + String(item.str ?? '').length, 0);
            textChars += chars;
            sizes.push({ width: viewport.width, height: viewport.height, chars });
            page.cleanup();
        }
        return { pages: source.numPages, textChars, sizes };
    } finally {
        await source.destroy().catch(() => {});
    }
}

/**
 * Largeur de rendu d'une page, en pixels.
 * Cible : `dpi` sur une page A4 — ou sur la page elle-même si elle est plus
 * petite que A4 en points (une photo de carte d'identité reste à sa taille).
 * On ne dépasse jamais la largeur réelle de la page source : une page déjà
 * en 200 dpi ou moins n'est pas suréchantillonnée.
 */
function renderWidthFor(widthPt, dpi) {
    const logicalWidth = Math.min(Math.max(1, widthPt), A4_WIDTH_PT);
    const wanted = logicalWidth * (dpi / 72);
    return Math.min(MAX_RENDER_WIDTH, Math.max(1, widthPt), wanted);
}

/** Échelle de rendu effective d'une page pour un DPI donné. */
export function renderScaleForPage(widthPt, dpi = PDF_WEIGHT.dpi) {
    const target = renderWidthFor(widthPt, dpi);
    return target / Math.max(1, widthPt);
}

/** Une page rendue en JPEG, à la taille d'origine de la page. */
async function renderPage(renderer, page, output, { dpi, quality }) {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: renderScaleForPage(base.width, dpi) });
    const canvas = renderer.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const jpeg = await canvas.encode('jpeg', Math.round(quality * 100));
    const image = await output.embedJpg(jpeg);
    const target = output.addPage([base.width, base.height]);
    target.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
    return Math.ceil(viewport.width);
}

/**
 * Recompresse un PDF scanné, ou le rend tel quel si la règle refuse.
 * @param {Uint8Array} bytes
 * @param {{ dpi?: number, quality?: number, force?: boolean }} [options]
 * @returns {Promise<{ skipped: boolean, verdict: Object, bytes: Uint8Array, before: number, after: number, pages: number }>}
 */
export async function compressPdfBytes(bytes, options = {}) {
    const dpi = options.dpi ?? PDF_WEIGHT.dpi;
    const quality = options.quality ?? PDF_WEIGHT.quality;
    const renderer = await loadNodeRenderer();
    if (!renderer) throw new Error('Rendu PDF indisponible : @napi-rs/canvas et pdfjs-dist sont requis.');

    const analysis = await analysePdfBytes(bytes, renderer);
    const verdict = pdfWeightVerdict({ bytes: bytes.byteLength, pages: analysis.pages, textChars: analysis.textChars });
    const before = bytes.byteLength;
    if (!verdict.compress && !options.force) {
        return { skipped: true, verdict, bytes, before, after: before, pages: analysis.pages };
    }

    const source = await renderer.getDocument({
        data: new Uint8Array(bytes),
        useSystemFonts: false,
        isEvalSupported: false
    }).promise;
    const output = await PDFDocument.create();
    try {
        for (let number = 1; number <= source.numPages; number += 1) {
            const page = await source.getPage(number);
            await renderPage(renderer, page, output, { dpi, quality });
            page.cleanup();
        }
    } finally {
        await source.destroy().catch(() => {});
    }
    const compressed = await output.save();
    return { skipped: false, verdict, bytes: compressed, before, after: compressed.byteLength, pages: analysis.pages };
}

export { A4_WIDTH_PT, A4_HEIGHT_PT, MAX_RENDER_WIDTH };
