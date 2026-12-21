// documents/server/dossier-pdf-cover.mjs
//
// La couverture du PDF complet : reprise de la maquette
// `shared/templates/dossier-sommaire.html` — titre, panneau du montant demandé,
// carte entreprise, puis une section par famille de pièces avec sa barre de
// progression et ses lignes à pastille. Une pièce attendue garde sa ligne, en
// ambre, « Non reçu, en attente ».
//
// Le module ne dessine rien hors des polices qu'on lui donne : `buildCoverItems`
// prépare les blocs et leurs hauteurs, `paginateCover` les répartit sur les
// pages, `drawCoverPage` les peint. Une section coupée reprend son en-tête suivi
// de « (suite) ».
//
// Les tailles sont celles des règles d'impression de la maquette (1 px = 0,75
// pt) : A4 portrait, marges 15 mm / 14 mm.

import { rgb } from '../../app/vendor/pdf-lib/pdf-lib.esm.mjs';
import { fitText, safeText, textWidth, wrapLines } from './dossier-pdf-text.mjs';

export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;

const MARGIN = 39.7; // 14 mm
const TOP = PAGE_HEIGHT - 42.5; // 15 mm
const BOTTOM = 58;
const WIDTH = PAGE_WIDTH - MARGIN * 2;

const INK = rgb(20 / 255, 33 / 255, 58 / 255);
const MUTED = rgb(77 / 255, 88 / 255, 109 / 255);
const LINE = rgb(201 / 255, 209 / 255, 222 / 255);
const WHITE = rgb(1, 1, 1);
const PANEL = rgb(14 / 255, 47 / 255, 86 / 255);
const PANEL_SOFT = rgb(195 / 255, 203 / 255, 213 / 255);
const OK = rgb(23 / 255, 121 / 255, 74 / 255);
const OK_BG = rgb(227 / 255, 244 / 255, 234 / 255);
const WARN = rgb(162 / 255, 74 / 255, 0);
const WARN_BG = rgb(255 / 255, 243 / 255, 220 / 255);
const WARN_LINE = rgb(240 / 255, 180 / 255, 76 / 255);

const TITLE_SIZE = 22;
const TITLE_LEADING = 24.2;
const SUMMARY_PAD_X = 16;
const SUMMARY_PAD_Y = 14;
const SUMMARY_RADIUS = 8;
const LBL_SIZE = 9.75;
const AMOUNT_SIZE = 24.5;
const CUR_SIZE = 12;
const DUR_SIZE = 9.75;
const WHO_SIZE = 10.5;
const BODY = 10.5;
const BODY_LEADING = 15.2;
const SEC_SIZE = 13;
const SEC_LEADING = 14.3;
const SEC_MARGIN = 18;
const SEC_GAP = 7.5;
const BAR_HEIGHT = 4.5;
const BAR_GAP = 4.5;
const ROW_PAD_Y = 9;
const ROW_PAD_X = 14;
const ROW_ICON = 18;
const ROW_GAP = 13.5;
const ROW_RIGHT_GAP = 10.5;
const LIST_RADIUS = 8;
const ROW_LINES = 2;

/** Nombre arrondi à la française, espaces insécables remplacées. */
function formatAmount(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return '';
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(number).replace(/[\u00A0\u202F]/g, ' ');
}

/** « Page 10 » ou « Pages 2 à 3 », comme la maquette. */
function pagesLabel(entry) {
    if (!entry.count || entry.page < 1) return '';
    if (entry.count === 1) return `Page ${entry.page}`;
    return `Pages ${entry.page} à ${entry.page + entry.count - 1}`;
}

/**
 * Rectangle à coins arrondis, dessiné en coordonnées SVG (y vers le bas).
 * Chaque coin peut être droit : une carte coupée par un saut de page garde ses
 * angles francs du côté de la coupure.
 */
function roundedRect(page, { x, top, width, height, radius, tl = radius, tr = radius, br = radius, bl = radius, color, stroke, strokeWidth = 0.75 }) {
    const r = Math.min(radius, width / 2, height / 2);
    const limit = corner => Math.min(r, corner);
    const a = limit(tl);
    const b = limit(tr);
    const c = limit(br);
    const d = limit(bl);
    const path = [
        `M ${a} 0`,
        `H ${width - b}`,
        b ? `Q ${width} 0 ${width} ${b}` : `L ${width} 0`,
        `V ${height - c}`,
        c ? `Q ${width} ${height} ${width - c} ${height}` : `L ${width} ${height}`,
        `H ${d}`,
        d ? `Q 0 ${height} 0 ${height - d}` : `L 0 ${height}`,
        `V ${a}`,
        a ? `Q 0 0 ${a} 0` : `L 0 0`,
        'Z'
    ].join(' ');
    page.drawSvgPath(path, { x, y: top, color, borderColor: stroke, borderWidth: stroke ? strokeWidth : undefined });
}

/** Bloc titre : le type de crédit, ou « Dossier de crédit ». */
function titleItem(meta, fonts) {
    const lines = wrapLines(fonts.title, meta.title || 'Dossier de crédit', TITLE_SIZE, WIDTH);
    return { kind: 'title', lines, height: Math.max(1, lines.length) * TITLE_LEADING + 16 };
}

/** Les lignes de la mention « Emprunteur » : nom, puis ville si elle tient. */
function whoLines(meta, fonts, width) {
    const label = 'Emprunteur';
    const name = safeText(meta.borrowerName);
    const city = safeText(meta.borrowerCity);
    if (!name) return [];
    const used = textWidth(fonts.body, label, LBL_SIZE) + 7.5 + textWidth(fonts.semi, name, WHO_SIZE);
    const cityWidth = city ? 11 + textWidth(fonts.body, city, WHO_SIZE) : 0;
    if (used + 7.5 + cityWidth <= width) return [{ label, name, city }];
    return [{ label, name, city: '' }, { label: '', name: '', city }];
}

/** Panneau du montant demandé, à gauche de la carte entreprise. */
function requestPanel(meta, fonts, width) {
    const amount = formatAmount(meta.request?.amount) || '—';
    const months = Number(meta.request?.durationMonths);
    const duration = Number.isFinite(months) && months > 0 ? `sur ${months} mois` : '';
    const who = whoLines(meta, fonts, width - SUMMARY_PAD_X * 2);
    const height = SUMMARY_PAD_Y * 2 + LBL_SIZE * 1.45 + AMOUNT_SIZE * 1.1 + 12.75 + Math.max(1, who.length) * BODY_LEADING;
    return { amount, currency: safeText(meta.request?.currency) || 'DH', duration, who, height };
}

/** Carte entreprise, à droite : nom, activité, numéro RC. */
function companyPanel(meta, fonts, width) {
    const name = safeText(meta.company?.name);
    if (!name) return null;
    const inner = width - SUMMARY_PAD_X * 2;
    const lines = wrapLines(fonts.title, name, 15, inner, 2);
    const activity = safeText(meta.company?.activity);
    const rc = safeText(meta.company?.rc);
    const content = lines.length * 17.25
        + (activity ? 0.75 + BODY_LEADING : 0)
        + (rc ? 6 + 5.25 + BODY_LEADING : 0);
    return { lines, activity, rc, height: SUMMARY_PAD_Y * 2 + content };
}

/** Carte du haut : panneau du montant et carte entreprise, côte à côte. */
function summaryItem(meta, fonts) {
    // La grille de la maquette : 1,2 part pour le montant, 1 part pour l'entreprise.
    const partWidth = Math.round((WIDTH * 1.2) / 2.2);
    const company = companyPanel(meta, fonts, WIDTH - partWidth);
    // Sans entreprise, le panneau du montant occupe toute la largeur.
    const leftWidth = company ? partWidth : WIDTH;
    const request = requestPanel(meta, fonts, leftWidth);
    return {
        kind: 'summary',
        height: Math.max(request.height, company?.height ?? 0),
        request,
        company,
        leftWidth,
        rightWidth: WIDTH - leftWidth
    };
}

/**
 * En-tête d'une section : son titre et son compteur de pièces reçues. Le titre
 * est gardé entier ici, coupé au dessin selon la largeur réelle du compteur.
 */
function headItem(title, count, tone) {
    return {
        kind: 'head',
        text: title,
        count,
        tone,
        height: SEC_MARGIN + SEC_LEADING + SEC_GAP
    };
}

/** Barre de progression : la part reçue en vert, le reste en ambre. */
function barItem(received, total) {
    return { kind: 'bar', ratio: total > 0 ? Math.min(1, received / total) : 0, height: BAR_HEIGHT + BAR_GAP };
}

/** Une ligne de pièce : reçue (verte) ou en attente (ambre). */
function rowItem(entry, fonts, index) {
    const received = entry.count > 0 && entry.page >= 1;
    const right = received ? pagesLabel(entry) : 'Non reçu, en attente';
    const rightFont = received ? fonts.body : fonts.semi;
    const rightWidth = textWidth(rightFont, right, BODY);
    const nameWidth = WIDTH - ROW_PAD_X * 2 - ROW_ICON - ROW_GAP - ROW_RIGHT_GAP - rightWidth;
    const lines = wrapLines(fonts.body, entry.name || 'Pièce sans nom', BODY, nameWidth, ROW_LINES);
    const content = Math.max(ROW_ICON, lines.length * BODY_LEADING);
    return {
        kind: 'row',
        tone: received ? 'ok' : 'warn',
        lines,
        right,
        rightFont,
        rightWidth,
        content,
        index,
        height: content + ROW_PAD_Y * 2
    };
}

/** Groupe de pièces : en-tête, barre, puis une ligne par pièce dans l'ordre. */
function sectionGroup(section, fonts) {
    const entries = Array.isArray(section.entries) ? section.entries : [];
    if (!entries.length) return null;
    const received = entries.filter(entry => entry.count > 0 && entry.page >= 1).length;
    const heading = section.ownerName ? `${section.title} · ${section.ownerName}` : section.title;
    return {
        kind: 'group',
        key: `${section.title}|${section.ownerName}`,
        head: headItem(heading, `${received} sur ${entries.length} reçus`, received < entries.length ? 'warn' : 'ok'),
        bar: barItem(received, entries.length),
        rows: entries.map((entry, index) => rowItem(entry, fonts, index))
    };
}

/** Fichiers écartés : une ligne par fichier, la raison à droite. */
function skippedGroup(skipped, fonts) {
    if (!skipped.length) return null;
    const rows = skipped.map((entry, index) => {
        const reason = safeText(entry.reason) || 'fichier écarté';
        const rightWidth = textWidth(fonts.body, reason, BODY);
        const nameWidth = WIDTH - ROW_PAD_X * 2 - ROW_ICON - ROW_GAP - ROW_RIGHT_GAP - rightWidth;
        const lines = wrapLines(fonts.body, entry.name || 'Fichier', BODY, nameWidth, ROW_LINES);
        const content = Math.max(ROW_ICON, lines.length * BODY_LEADING);
        return {
            kind: 'row',
            tone: 'note',
            lines,
            right: reason,
            rightFont: fonts.body,
            rightWidth,
            content,
            index,
            height: content + ROW_PAD_Y * 2
        };
    });
    return {
        kind: 'group',
        key: 'skipped',
        head: headItem('Fichiers non inclus', `${rows.length} écarté${rows.length > 1 ? 's' : ''}`, 'warn'),
        bar: null,
        rows
    };
}

/**
 * Blocs de la couverture, dans l'ordre d'impression.
 * @param {{ meta?: Object, sections?: Object[], skipped?: Object[], fonts: Object, pageOffset?: number }} input
 * @returns {Object[]}
 */
export function buildCoverItems({ meta = {}, sections = [], skipped = [], fonts, pageOffset = 0 }) {
    const items = [titleItem(meta, fonts), summaryItem(meta, fonts)];
    for (const section of sections) {
        // Le numéro de page d'une pièce dépend du nombre de pages de couverture,
        // connu seulement après une première pagination (pageOffset).
        const entries = (section.entries ?? []).map(entry => ({
            ...entry,
            page: entry.start >= 0 ? pageOffset + entry.start + 1 : 0
        }));
        const group = sectionGroup({ ...section, entries }, fonts);
        if (group) items.push(group);
    }
    const files = skippedGroup(skipped ?? [], fonts);
    if (files) items.push(files);
    return items;
}

/** En-tête d'une section qui continue sur la page suivante. */
function continuationHead(head) {
    return { ...head, text: `${head.text} (suite)` };
}

/**
 * Répartit les blocs sur les pages, sans jamais séparer un en-tête de sa
 * première ligne. Rend une liste d'items à plat par page.
 * @param {Object[]} items
 * @returns {{ pages: Object[][] }}
 */
export function paginateCover(items) {
    const pages = [[]];
    let y = TOP;
    const current = () => pages[pages.length - 1];
    const push = (item, height) => {
        current().push(item);
        y -= height;
    };
    const newPage = () => {
        pages.push([]);
        y = TOP;
    };
    const opened = new Set();
    for (const item of items) {
        if (item.kind !== 'group') {
            if (current().length && y - item.height < BOTTOM) newPage();
            push(item, item.height);
            continue;
        }
        let onPage = false;
        for (const row of item.rows) {
            // Un en-tête ne reste jamais seul en bas de page : il part avec sa
            // première ligne, même si cela coûte une page.
            const lead = onPage ? 0 : item.head.height + (item.bar ? item.bar.height : 0);
            if (current().length && y - lead - row.height < BOTTOM) {
                newPage();
                onPage = false;
            }
            if (!onPage) {
                const head = opened.has(item.key) ? continuationHead(item.head) : item.head;
                push(head, head.height);
                if (item.bar) push(item.bar, item.bar.height);
            }
            push({ ...row, groupKey: item.key }, row.height);
            onPage = true;
            opened.add(item.key);
        }
    }
    return { pages };
}

/** Pastille verte avec la coche de la maquette. */
function drawCheckIcon(page, x, top, size) {
    const centerX = x + size / 2;
    const centerY = top - size / 2;
    page.drawCircle({ x: centerX, y: centerY, size: size / 2, color: OK_BG });
    const stroke = 1.4;
    page.drawLine({ start: { x: centerX - 3.6, y: centerY }, end: { x: centerX - 0.9, y: centerY - 2.7 }, thickness: stroke, color: OK });
    page.drawLine({ start: { x: centerX - 0.9, y: centerY - 2.7 }, end: { x: centerX + 4, y: centerY + 2.8 }, thickness: stroke, color: OK });
}

/** Pastille ambre avec le point d'exclamation de la maquette. */
function drawWarnIcon(page, x, top, size) {
    const centerX = x + size / 2;
    const centerY = top - size / 2;
    page.drawCircle({ x: centerX, y: centerY, size: size / 2, color: WARN_LINE });
    page.drawLine({ start: { x: centerX, y: centerY + 4 }, end: { x: centerX, y: centerY - 0.8 }, thickness: 1.4, color: WHITE });
    page.drawCircle({ x: centerX, y: centerY - 3.6, size: 0.8, color: WHITE });
}

/** Épingle de localisation, réduite à la taille de la mention. */
function drawPin(page, x, baseline) {
    const centerY = baseline + 3.4;
    page.drawCircle({ x, y: centerY, size: 2.2, color: PANEL_SOFT });
    page.drawCircle({ x, y: centerY, size: 0.9, color: PANEL });
}

/** Panneau bleu : montant demandé, durée et emprunteur. */
function drawRequestPanel(page, item, x, top, width, fonts, withCompany) {
    const right = withCompany ? 0 : SUMMARY_RADIUS;
    roundedRect(page, {
        x,
        top,
        width,
        height: item.height,
        radius: SUMMARY_RADIUS,
        tr: right,
        br: right,
        color: PANEL
    });
    const inner = x + SUMMARY_PAD_X;
    let y = top - SUMMARY_PAD_Y;
    page.drawText('Montant demandé', { x: inner, y: y - LBL_SIZE * 0.78, size: LBL_SIZE, font: fonts.body, color: PANEL_SOFT });
    y -= LBL_SIZE * 1.45;
    const amountY = y - AMOUNT_SIZE * 0.78;
    const amountWidth = textWidth(fonts.title, item.amount, AMOUNT_SIZE);
    page.drawText(item.amount, { x: inner, y: amountY, size: AMOUNT_SIZE, font: fonts.title, color: WHITE });
    const currencyWidth = textWidth(fonts.display, item.currency, CUR_SIZE);
    page.drawText(item.currency, {
        x: inner + amountWidth + 7.5,
        y: amountY,
        size: CUR_SIZE,
        font: fonts.display,
        color: PANEL_SOFT
    });
    if (item.duration) {
        // La pastille de durée s'aligne sur la ligne de base du montant, comme
        // dans la maquette : même base, hauteur de texte plus ses marges.
        const pillX = inner + amountWidth + 7.5 + currencyWidth + 4.5;
        const pillHeight = DUR_SIZE * 1.5 + 5;
        const pillWidth = textWidth(fonts.body, item.duration, DUR_SIZE) + 13.5;
        const pillTop = amountY + 11.6;
        roundedRect(page, {
            x: pillX,
            top: pillTop,
            width: pillWidth,
            height: pillHeight,
            radius: pillHeight / 2,
            stroke: PANEL_SOFT
        });
        page.drawText(item.duration, {
            x: pillX + 6.75,
            y: amountY,
            size: DUR_SIZE,
            font: fonts.body,
            color: WHITE
        });
    }
    y -= AMOUNT_SIZE * 1.1;
    y -= 6;
    page.drawLine({ start: { x: inner, y }, end: { x: inner + width - SUMMARY_PAD_X * 2, y }, thickness: 0.75, color: PANEL_SOFT });
    y -= 6.75;
    for (const line of item.who) {
        let cursor = inner;
        if (line.label) {
            page.drawText(line.label, { x: cursor, y: y - LBL_SIZE * 0.78, size: LBL_SIZE, font: fonts.body, color: PANEL_SOFT });
            cursor += textWidth(fonts.body, line.label, LBL_SIZE) + 7.5;
        }
        if (line.name) {
            page.drawText(line.name, { x: cursor, y: y - WHO_SIZE * 0.78, size: WHO_SIZE, font: fonts.semi, color: WHITE });
            cursor += textWidth(fonts.semi, line.name, WHO_SIZE) + 7.5;
        }
        if (line.city) {
            drawPin(page, cursor + 2.4, y - WHO_SIZE * 0.78);
            page.drawText(line.city, { x: cursor + 11, y: y - WHO_SIZE * 0.78, size: WHO_SIZE, font: fonts.body, color: PANEL_SOFT });
        }
        y -= BODY_LEADING;
    }
}

/** Carte entreprise : nom, activité, numéro RC, centrée dans sa colonne. */
function drawCompanyPanel(page, item, x, top, width, height, fonts) {
    const inner = x + SUMMARY_PAD_X;
    const innerWidth = width - SUMMARY_PAD_X * 2;
    let y = top - (height - (item.height - SUMMARY_PAD_Y * 2)) / 2;
    for (const line of item.lines) {
        page.drawText(line, { x: inner, y: y - 15 * 0.78, size: 15, font: fonts.title, color: INK });
        y -= 17.25;
    }
    if (item.activity) {
        y -= 0.75;
        page.drawText(fitText(fonts.body, item.activity, 9.75, innerWidth), {
            x: inner,
            y: y - 9.75 * 0.78,
            size: 9.75,
            font: fonts.body,
            color: MUTED
        });
        y -= BODY_LEADING;
    }
    if (item.rc) {
        y -= 6;
        page.drawLine({ start: { x: inner, y }, end: { x: inner + innerWidth, y }, thickness: 0.75, color: LINE });
        y -= 5.25;
        page.drawText('RC', { x: inner, y: y - LBL_SIZE * 0.78, size: LBL_SIZE, font: fonts.body, color: MUTED });
        page.drawText(fitText(fonts.semi, item.rc, BODY, innerWidth - 26), {
            x: inner + 26,
            y: y - BODY * 0.78,
            size: BODY,
            font: fonts.semi,
            color: INK
        });
    }
}

/** Carte du haut : deux panneaux et leur contour. */
function drawSummary(page, item, top, fonts) {
    const x = MARGIN;
    drawRequestPanel(page, item.request, x, top, item.leftWidth, fonts, Boolean(item.company));
    if (item.company) {
        drawCompanyPanel(page, item.company, x + item.leftWidth, top, item.rightWidth, item.height, fonts);
    }
    roundedRect(page, { x, top, width: WIDTH, height: item.height, radius: SUMMARY_RADIUS, stroke: LINE });
}

/** En-tête de section : titre à gauche, compteur à droite. */
function drawHead(page, item, top, fonts) {
    const baseline = top - SEC_MARGIN - SEC_SIZE * 0.78;
    const countWidth = textWidth(fonts.semi, item.count, BODY);
    const label = fitText(fonts.title, item.text, SEC_SIZE, WIDTH - countWidth - 16);
    page.drawText(label, { x: MARGIN, y: baseline, size: SEC_SIZE, font: fonts.title, color: INK });
    page.drawText(item.count, {
        x: MARGIN + WIDTH - countWidth,
        y: baseline,
        size: BODY,
        font: fonts.semi,
        color: item.tone === 'warn' ? WARN : OK
    });
}

/** Barre de progression d'une section. */
function drawBar(page, item, top) {
    const done = Math.max(0, Math.min(WIDTH, WIDTH * item.ratio));
    const radius = BAR_HEIGHT / 2;
    if (done >= WIDTH) {
        roundedRect(page, { x: MARGIN, top, width: WIDTH, height: BAR_HEIGHT, radius, color: OK });
        return;
    }
    // La part reçue en vert, le reste en ambre : la coupure est nette, seule
    // l'extrémité gauche garde l'arrondi.
    roundedRect(page, { x: MARGIN, top, width: WIDTH, height: BAR_HEIGHT, radius, color: WARN_LINE });
    if (done > 0) {
        roundedRect(page, { x: MARGIN, top, width: done, height: BAR_HEIGHT, radius, tr: 0, br: 0, color: OK });
    }
}

/** Une ligne de pièce : pastille, libellé, pagination. */
function drawRow(page, item, top, fonts) {
    const inner = MARGIN + ROW_PAD_X;
    const center = top - item.height / 2;
    // La ligne de base de la première ligne de texte, bloc centré dans la rangée.
    const firstBaseline = center + ((item.lines.length - 1) * BODY_LEADING) / 2 + BODY * 0.36;
    const iconTop = center + ROW_ICON / 2;
    if (item.tone === 'warn') drawWarnIcon(page, inner, iconTop, ROW_ICON);
    else if (item.tone === 'ok') drawCheckIcon(page, inner, iconTop, ROW_ICON);
    const nameX = inner + ROW_ICON + ROW_GAP;
    item.lines.forEach((line, index) => {
        page.drawText(line, {
            x: nameX,
            y: firstBaseline - index * BODY_LEADING,
            size: BODY,
            font: item.tone === 'warn' ? fonts.semi : fonts.body,
            color: INK
        });
    });
    page.drawText(item.right, {
        x: MARGIN + WIDTH - ROW_PAD_X - item.rightWidth,
        y: center + BODY * 0.36,
        size: BODY,
        font: item.rightFont,
        color: item.tone === 'warn' ? WARN : MUTED
    });
}

/** Fond de liste et filets : une carte arrondie par section, une ligne par pièce. */
function drawRowChrome(page, layout) {
    const runs = [];
    for (const entry of layout) {
        if (entry.item.kind !== 'row') continue;
        const key = entry.item.groupKey;
        const last = runs[runs.length - 1];
        if (last && last.key === key) last.entries.push(entry);
        else runs.push({ key, entries: [entry] });
    }
    for (const run of runs) {
        const first = run.entries[0];
        const last = run.entries[run.entries.length - 1];
        roundedRect(page, {
            x: MARGIN,
            top: first.top,
            width: WIDTH,
            height: first.top - last.bottom,
            radius: LIST_RADIUS,
            color: WHITE,
            stroke: LINE
        });
        run.entries.forEach((entry, indexInRun) => {
            const isFirst = indexInRun === 0;
            const isLast = indexInRun === run.entries.length - 1;
            if (entry.item.tone === 'warn') {
                roundedRect(page, {
                    x: MARGIN,
                    top: entry.top,
                    width: WIDTH,
                    height: entry.item.height,
                    radius: LIST_RADIUS,
                    tl: isFirst ? LIST_RADIUS : 0,
                    tr: isFirst ? LIST_RADIUS : 0,
                    bl: isLast ? LIST_RADIUS : 0,
                    br: isLast ? LIST_RADIUS : 0,
                    color: WARN_BG
                });
            }
            if (!isFirst) {
                page.drawLine({
                    start: { x: MARGIN, y: entry.top },
                    end: { x: MARGIN + WIDTH, y: entry.top },
                    thickness: 0.75,
                    color: entry.item.tone === 'warn' ? WARN_LINE : LINE
                });
            }
        });
        // Le contour repasse devant les fonds de ligne pour garder ses bords nets.
        roundedRect(page, {
            x: MARGIN,
            top: first.top,
            width: WIDTH,
            height: first.top - last.bottom,
            radius: LIST_RADIUS,
            stroke: LINE
        });
    }
}

/** Peint une page de couverture, déjà paginée. */
export function drawCoverPage({ page, items, fonts }) {
    let y = TOP;
    const layout = items.map(item => {
        const top = y;
        y -= item.height;
        return { item, top, bottom: y };
    });
    drawRowChrome(page, layout);
    for (const { item, top } of layout) {
        if (item.kind === 'title') {
            item.lines.forEach((line, index) => {
                page.drawText(line, {
                    x: MARGIN,
                    y: top - TITLE_SIZE * 0.78 - index * TITLE_LEADING,
                    size: TITLE_SIZE,
                    font: fonts.title,
                    color: INK
                });
            });
        } else if (item.kind === 'summary') {
            drawSummary(page, item, top, fonts);
        } else if (item.kind === 'head') {
            drawHead(page, item, top, fonts);
        } else if (item.kind === 'bar') {
            drawBar(page, item, top);
        } else if (item.kind === 'row') {
            drawRow(page, item, top, fonts);
        }
    }
}

/** Repères de la couverture, pour les tests de pagination. */
export const COVER_METRICS = Object.freeze({ MARGIN, TOP, BOTTOM, WIDTH });
