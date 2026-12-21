// documents/server/dossier-pdf-layout.mjs
//
// Composition du PDF complet d'un dossier : les pages des pièces, une
// couverture en tête (la maquette `dossier-sommaire.html`), puis un folio
// « page n / N » en haut à droite de chaque page. Les pages sources ne sont pas
// retouchées : ni bande, ni en-tête ajouté, et un scan garde sa qualité.
// pdf-lib copie les pages sans les redessiner, et la couverture se cale sur les
// pages réellement ajoutées.
//
// Le module ne lit aucun fichier : il reçoit des octets et rend des octets.
// Les erreurs portent leur statut HTTP pour que l'appelant réponde juste.

import { PDFDocument, StandardFonts, degrees, rgb } from '../../app/vendor/pdf-lib/pdf-lib.esm.mjs';
import { embedDossierFonts } from './pdf-fonts.mjs';
import { buildCoverItems, drawCoverPage, paginateCover } from './dossier-pdf-cover.mjs';
import { safeText } from './dossier-pdf-text.mjs';

const PAGE_SIZE = [595.28, 841.89]; // A4 portrait
const MARGIN = 48;
const PAGE_NUMBER_TOP = 20;
const MAX_PAGES = 500;
const GRAY = rgb(0.35, 0.37, 0.42);

/**
 * Position page (coordonnées PDF) d'un point visuel, pour qu'un texte posé en
 * marge d'une page tournée se lise à l'endroit.
 * @param {import('../../app/vendor/pdf-lib/pdf-lib.esm.mjs').PDFPage} page
 * @param {number} vx - Abscisse visuelle, depuis le bord gauche affiché.
 * @param {number} vy - Ordonnée visuelle, depuis le bord bas affiché.
 * @returns {{ x: number, y: number, rotate: number }}
 */
function visualToPage(page, vx, vy) {
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const { width, height } = page.getSize();
    if (angle === 90) return { x: width - vy, y: vx, rotate: 90 };
    if (angle === 180) return { x: width - vx, y: height - vy, rotate: 180 };
    if (angle === 270) return { x: vy, y: height - vx, rotate: -90 };
    return { x: vx, y: vy, rotate: 0 };
}

/** Largeur et hauteur affichées, rotation comprise. */
function visualSize(page) {
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const { width, height } = page.getSize();
    return angle % 180 === 0 ? { width, height } : { width: height, height: width };
}

/**
 * Embarde les polices de la couverture ; sans fontkit ou sans données, le folio
 * et le titre gardent les polices standard, seules disponibles partout.
 */
async function embedFonts(document) {
    try {
        return await embedDossierFonts(document);
    } catch {
        const body = await document.embedFont(StandardFonts.Helvetica);
        const bold = await document.embedFont(StandardFonts.HelveticaBold);
        return { title: bold, body, semi: bold, display: bold };
    }
}

/**
 * Prépare un compositeur vide.
 * @returns {Promise<Object>} Compositeur : ajout de pages, compte, assemblage final.
 */
export async function createDossierPdfLayout() {
    const merged = await PDFDocument.create();
    const coverFonts = await embedFonts(merged);
    const labels = []; // nom de la pièce, une entrée par page du corps

    function assertRoom(count, name) {
        if (merged.getPageCount() + count > MAX_PAGES) {
            throw Object.assign(
                new Error(`« ${name} » ferait dépasser ${MAX_PAGES} pages : PDF complet refusé.`),
                { status: 413 }
            );
        }
    }

    /** Copie les pages d'un PDF source, en gardant son format d'origine. */
    async function addPdf(bytes, name, label) {
        let source;
        try {
            source = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        } catch (cause) {
            throw Object.assign(new Error(`« ${name} » n'est pas un PDF lisible.`), { status: 422, cause });
        }
        assertRoom(source.getPageCount(), name);
        const pages = await merged.copyPages(source, source.getPageIndices());
        for (const page of pages) {
            merged.addPage(page);
            labels.push(label);
        }
        return pages.length;
    }

    /** Ajoute une image (scan JPEG ou PNG) comme une page A4 complète. */
    async function addImagePage(bytes, mime, name, label) {
        assertRoom(1, name);
        let image;
        try {
            image = mime === 'image/png' ? await merged.embedPng(bytes) : await merged.embedJpg(bytes);
        } catch (cause) {
            throw Object.assign(new Error(`« ${name} » n'est pas une image lisible.`), { status: 422, cause });
        }
        const [pageWidth, pageHeight] = PAGE_SIZE;
        const scale = Math.min((pageWidth - MARGIN * 2) / image.width, (pageHeight - MARGIN * 2) / image.height, 1);
        const width = image.width * scale;
        const height = image.height * scale;
        const page = merged.addPage(PAGE_SIZE);
        page.drawImage(image, {
            x: (pageWidth - width) / 2,
            y: (pageHeight - height) / 2,
            width,
            height
        });
        labels.push(label);
        return 1;
    }

    return {
        get pageCount() {
            return merged.getPageCount();
        },
        addPdf,
        addImagePage,
        /** Couverture, folios, puis rendu des octets. */
        finish(options) {
            return render({ merged, coverFonts, labels }, options);
        }
    };
}

/**
 * Couverture, puis folio sur chaque page. Le nombre de pages de couverture
 * dépend des numéros qu'elle imprime : la pagination est refaite tant qu'il
 * bouge, puis figée.
 */
async function render(context, { meta, sections, skipped }) {
    const { merged, coverFonts, labels } = context;
    const bodyPages = merged.getPageCount();
    const coverPayload = { meta, sections, skipped, fonts: coverFonts };
    let pages = [];
    let offset = 0;
    for (let pass = 0; pass < 8; pass += 1) {
        const result = paginateCover(buildCoverItems({ ...coverPayload, pageOffset: offset }));
        pages = result.pages;
        if (pages.length === offset) break;
        offset = pages.length;
    }
    const totalPages = pages.length + bodyPages;

    pages.forEach((items, index) => {
        const page = merged.insertPage(index, PAGE_SIZE);
        drawCoverPage({ page, items, fonts: coverFonts });
        drawPageNumber(page, coverFonts.body, index + 1, totalPages);
    });

    // Le nom de la pièce reste sur la couverture ; les pages sources gardent
    // leur tête intacte. Seul le folio est ajouté, au pied.
    labels.forEach((_label, index) => {
        const page = merged.getPage(pages.length + index);
        drawPageNumber(page, coverFonts.body, pages.length + index + 1, totalPages);
    });

    return { bytes: await merged.save(), pages: totalPages };
}

/** Folio « page n / N », en haut à droite de la page. */
function drawPageNumber(page, font, number, total) {
    const { width, height } = visualSize(page);
    const text = `page ${number} / ${total}`;
    const size = 8;
    const textWidth = font.widthOfTextAtSize(text, size);
    const anchor = visualToPage(page, width - MARGIN - textWidth, height - PAGE_NUMBER_TOP);
    page.drawText(text, { x: anchor.x, y: anchor.y, size, font, color: GRAY, rotate: degrees(anchor.rotate) });
}

export { PAGE_SIZE, MAX_PAGES, safeText };
