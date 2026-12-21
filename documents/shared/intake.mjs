// documents/shared/intake.mjs — état d'une liasse de pièces reçue (chat, trombone, répertoire, dépôt).
//
// Une liasse est une file d'items : chaque item avance inventaire → attente →
// scan → renommage → placement, et finit `fait`, `a_trancher` (un humain doit
// choisir le dossier) ou `refuse` (format illisible, chiffré, trop lourd).
//
// Ce module ne touche ni au réseau ni à la base : la règle de progression, les
// bornes et la décision de placement automatique vivent ici, partagées par le
// Worker (`documents/server/intake.mjs`), le serveur de développement et l'app.

import { fold } from '../../shared/text.mjs';

export const INTAKE_STATES = Object.freeze({
    inventaire: 'inventaire',
    // `depose` : les fichiers sont en base et dans l'inbox, mais rien n'a été
    // payé. Seul « Traiter » fait passer la liasse en `attente`.
    depose: 'depose',
    attente: 'attente',
    // Pilotage par étape : `compression` lance la recompression d'un scan,
    // `*_ok` gardent l'étape faite en attendant la validation d'un humain.
    compression: 'compression',
    compression_ok: 'compression_ok',
    scan: 'scan',
    scan_ok: 'scan_ok',
    renommage: 'renommage',
    renommage_ok: 'renommage_ok',
    placement: 'placement',
    fait: 'fait',
    a_trancher: 'a_trancher',
    refuse: 'refuse',
    // `doublon` : le même contenu existe déjà dans une autre liasse non posée.
    // Il attend « Ignorer » et ne part jamais en scan.
    doublon: 'doublon'
});

/** États d'où un item ne repart pas tout seul. */
export const INTAKE_SETTLED = new Set([INTAKE_STATES.fait, INTAKE_STATES.refuse]);

/** États qu'un tick peut reprendre. Un dépôt ou un doublon ne s'auto-traitent pas. */
export const INTAKE_WORKABLE = new Set([
    INTAKE_STATES.attente,
    INTAKE_STATES.scan,
    INTAKE_STATES.renommage,
    INTAKE_STATES.placement
]);

/** États d'une liasse encore vivante : un tick y a quelque chose à faire. */
export const INTAKE_ACTIVE = new Set([
    INTAKE_STATES.depose,
    INTAKE_STATES.attente,
    INTAKE_STATES.scan,
    INTAKE_STATES.renommage,
    INTAKE_STATES.placement
]);

export const INTAKE_ACTIONS = Object.freeze({
    deposer: 'deposer',
    traiter: 'traiter',
    ignorer: 'ignorer',
    joindre: 'joindre',
    annuler: 'annuler'
});

/**
 * Bornes d'une liasse. Un dossier complet tient dessous ; au-delà, c'est un
 * dépôt par lot. Les mêmes chiffres servent au navigateur et au Worker.
 */
export const INTAKE_LIMITS = Object.freeze({
    /** Pièces gardées dans une liasse. */
    entries: 60,
    /** Poids d'une pièce brute. */
    entryBytes: 25 * 1024 * 1024,
    /** Poids de la liasse décompressée. */
    totalBytes: 100 * 1024 * 1024,
    /** Au-delà de ce rapport, une entrée est traitée comme une bombe zip. */
    ratio: 400,
    /** Items traités par tick : un appel vision par item, séquentiel. */
    tickItems: 2,
    /** Coût moyen observé d'un scan, en USD : sert à annoncer un ordre de grandeur. */
    costPerItemUsd: 0.0015,
    /** Une liasse déposée et jamais traitée est purgée après ce délai. */
    depositTtlDays: 14
});

const STAGE_LABELS = Object.freeze({
    inventaire: 'Inventaire',
    depose: 'Déposé',
    attente: 'En file',
    compression: 'Compression',
    compression_ok: 'Compression faite',
    scan: 'Lecture',
    scan_ok: 'Lecture faite',
    renommage: 'Renommage',
    renommage_ok: 'Renommage fait',
    placement: 'Placement',
    fait: 'Placé',
    a_trancher: 'À trancher',
    refuse: 'Refusé',
    doublon: 'Doublon'
});

/** Libellé d'une étape, pour la carte du chat. */
export function intakeStageLabel(state) {
    return STAGE_LABELS[String(state ?? '')] ?? String(state ?? '');
}

/** États d'un item, une ligne par étape du parcours. */
export function intakeSteps(state) {
    const order = ['scan', 'renommage', 'placement'];
    const rank = order.indexOf(String(state ?? ''));
    const settled = state === INTAKE_STATES.fait;
    // Un dépôt n'a encore rien commencé : toutes les étapes attendent le clic.
    const deposited = state === INTAKE_STATES.depose || state === INTAKE_STATES.doublon;
    return order.map((key, index) => ({
        key,
        label: STAGE_LABELS[key],
        state: deposited ? 'waiting'
            : settled || (rank >= 0 && index < rank) ? 'done'
                : rank === index ? 'current'
                    : 'waiting'
    }));
}

/**
 * Les étapes d'une pièce, dans l'ordre du parcours. Le dépôt est fait à
 * l'arrivée du fichier ; la compression ouvre le pilotage manuel.
 */
export const INTAKE_STEPS = Object.freeze([
    { key: INTAKE_STATES.compression, label: 'Compression' },
    { key: INTAKE_STATES.scan, label: 'Lecture' },
    { key: INTAKE_STATES.renommage, label: 'Renommage' },
    { key: INTAKE_STATES.placement, label: 'Placement' }
]);

/** Une étape lancée, faite, et pas encore validée par un humain. */
export const INTAKE_VALIDATED_STATES = new Set([
    INTAKE_STATES.compression_ok,
    INTAKE_STATES.scan_ok,
    INTAKE_STATES.renommage_ok
]);

/** Une liste de validations arrive d'IndexedDB, de PostgREST ou d'un tableau. */
function normaliseSteps(value) {
    if (Array.isArray(value)) return value.map(String);
    if (typeof value === 'string' && value.trim()) {
        // `{a,b}` de Postgres, ou une liste séparée par des virgules.
        return value.replace(/[{}]/g, '').split(',').map(part => part.trim()).filter(Boolean);
    }
    return [];
}

/**
 * L'étape a-t-elle déjà été faite ? Le serveur la range dans
 * `validated_steps` ; cette liste vient de la base, jamais du navigateur.
 * @param {Object|null} item
 * @returns {Set<string>}
 */
export function intakeDoneSteps(item) {
    return new Set(normaliseSteps(item?.validated_steps));
}

/**
 * L'étape d'une pièce, dépouillée de sa validation : `scan_ok` désigne `scan`.
 * @param {string} state
 * @returns {string}
 */
export function intakeStepKey(state) {
    const key = String(state ?? '');
    return key.endsWith('_ok') ? key.slice(0, -3) : key;
}

/**
 * Les étapes d'une pièce, dans l'ordre, avec l'autorisation de chacune.
 *
 * Pas de validation à cliquer : un clic lance l'étape et ouvre la suivante.
 * Une étape est faite dès que la pièce a dépassé son état (`compression_ok`,
 * `scan_ok`, `renommage_ok`, ou l'étape suivante). La compression doit passer
 * avant la lecture ; le placement, lui, replacera la pièce à « Placer… ».
 * @param {{state?:string, mime_type?:string, mimeType?:string}|null} item
 * @returns {Array<{key:string, label:string, state:'faite'|'disponible'|'bloquee', reason:string}>}
 */
export function intakeStepButtons(item) {
    const state = String(item?.state ?? INTAKE_STATES.depose);
    const settled = state === INTAKE_STATES.fait;
    // Une étape s'ouvre quand le serveur l'a enregistrée faite, ou quand la
    // pièce est déjà à l'étape suivante : l'état d'une étape précède celui de
    // la suivante, et `scan_ok` vaut « lecture faite ».
    const doneSteps = intakeDoneSteps(item);
    const current = INTAKE_STEPS.findIndex(step => step.key === intakeStepKey(state));
    // Une étape est faite si le serveur l'a enregistrée, ou si la pièce est
    // déjà plus loin : `scan_ok` vaut « lecture faite », `renommage` aussi.
    const reached = index => settled || doneSteps.has(INTAKE_STEPS[index].key) || (current > index);
    const compressionIndex = INTAKE_STEPS.findIndex(step => step.key === INTAKE_STATES.compression);
    const compressionDone = reached(compressionIndex);
    return INTAKE_STEPS.map((step, index) => {
        if (reached(index)) return { key: step.key, label: step.label, state: 'faite', reason: '' };
        // La compression n'ouvre jamais la lecture : la pièce passe par elle
        // avant d'être lue.
        if (index > compressionIndex && !compressionDone) {
            return { key: step.key, label: step.label, state: 'bloquee', reason: 'Compression à finir d’abord' };
        }
        return { key: step.key, label: step.label, state: 'disponible', reason: '' };
    });
}

/** Compte des items par état. */
export function intakeCounts(items = []) {
    const counts = {};
    for (const item of items) {
        const state = String(item?.state ?? INTAKE_STATES.attente);
        counts[state] = (counts[state] ?? 0) + 1;
    }
    return counts;
}

/**
 * Avancement d'une liasse. `done` compte ce qui n'a plus rien à faire : placé,
 * refusé, ou arrêté en attente d'une décision humaine. Une pièce encore en
 * `attente` dans un job `depose` compte comme déposée : `jobState` le dit.
 * @param {Array<Object>} items
 * @param {string} [jobState] - État du job ; `depose` prime sur l'item.
 * @returns {{total:number, done:number, placed:number, refused:number, toDecide:number,
 *   running:number, percent:number, stage:string, costUsd:number, deposited:number,
 *   duplicates:number}}
 */
export function intakeSummary(items = [], jobState = '') {
    const total = items.length;
    const counts = intakeCounts(items);
    const placed = counts[INTAKE_STATES.fait] ?? 0;
    const refused = counts[INTAKE_STATES.refuse] ?? 0;
    const toDecide = counts[INTAKE_STATES.a_trancher] ?? 0;
    const duplicates = counts[INTAKE_STATES.doublon] ?? 0;
    // Un job encore déposé n'a rien commencé : ses pièces en `attente` sont des
    // dépôts aussi, même si le client les a lues avant la première migration.
    const waiting = counts[INTAKE_STATES.attente] ?? 0;
    const deposited = (counts[INTAKE_STATES.depose] ?? 0) + (jobState === INTAKE_STATES.depose ? waiting : 0);
    const settled = placed + refused + toDecide;
    const running = total - settled - deposited - duplicates;
    const current = items.find(item => INTAKE_WORKABLE.has(String(item?.state ?? '')) || item?.state === INTAKE_STATES.scan);
    const costUsd = items.reduce((sum, item) => sum + Number(item?.cost_usd ?? 0), 0);
    const waitingDeposit = deposited > 0 || (duplicates > 0 && duplicates === total);
    return {
        total,
        done: settled,
        placed,
        refused,
        toDecide,
        running: Math.max(0, running),
        deposited,
        duplicates,
        percent: total === 0 ? 0 : Math.round((settled / total) * 100),
        stage: waitingDeposit ? STAGE_LABELS.depose
            : current ? intakeStageLabel(current.state)
                : (total === 0 ? 'Vide' : 'Terminé'),
        costUsd: Number(costUsd.toFixed(6))
    };
}

/**
 * Un item de liasse a-t-il déjà été payé ? Sert à ne pas facturer deux fois
 * le même contenu quand il revient (même empreinte, liasse à relancer).
 * @param {Object} item
 * @returns {boolean}
 */
export function intakeItemCharged(item) {
    return Number(item?.cost_usd ?? 0) > 0 || Boolean(item?.extraction_id);
}

/**
 * Ordre de grandeur du coût d'un scan, avant tout appel payant.
 * @param {number|Array<Object>} count - Nombre de pièces, ou leurs items.
 */
export function intakeEstimateUsd(count) {
    const items = Array.isArray(count)
        ? count.filter(item => !intakeItemCharged(item) && item?.state !== INTAKE_STATES.refuse).length
        : Math.max(0, Math.floor(Number(count) || 0));
    return Number((items * INTAKE_LIMITS.costPerItemUsd).toFixed(4));
}

function nameKey(value) {
    return fold(value).replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Deux noms désignent-ils la même personne ou la même société ? Égalité après
 * normalisation, ou inclusion quand le plus court porte au moins deux mots :
 * « MOHAMED HARMOUCH » reconnaît « Mr MOHAMED HARMOUCH », et « SH LEVAGE »
 * reconnaît « STE SH LEVAGE ».
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function namesMatch(a, b) {
    const left = nameKey(a);
    const right = nameKey(b);
    if (!left || !right) return false;
    if (left === right) return true;
    const leftWords = left.split(' ').filter(Boolean);
    const rightWords = right.split(' ').filter(Boolean);
    const [small, big] = leftWords.length <= rightWords.length
        ? [leftWords, rightWords]
        : [rightWords, leftWords];
    // Un nom complet reconnaît une civilité (« Mr ») ou un suffixe de société
    // (« STE »). Un seul mot ne suffit que s'il est le nom de famille, dernier
    // mot du nom complet : « HARMOUCH » désigne bien « MOHAMED HARMOUCH ».
    if (small.length >= 2) return small.every(word => big.includes(word));
    return big[big.length - 1] === small[0];
}

/**
 * Dossier unique où poser une pièce sans demander. Le placement est automatique
 * quand un seul dossier porte le titulaire lu ; tout le reste attend une
 * décision humaine.
 * @param {{titulaire?:string|null, candidates?:Array<{dossierId:string, borrowerName:string}>}} input
 * @returns {{dossierId:string}|{reason:string, options:Array<Object>}}
 */
export function autoPlacement({ titulaire = null, candidates = [] } = {}) {
    const owner = String(titulaire ?? '').trim();
    if (!owner) return { reason: 'titulaire absent du document', options: [] };
    const list = Array.isArray(candidates) ? candidates.filter(item => item?.dossierId) : [];
    const matches = list.filter(item => namesMatch(owner, item.borrowerName));
    if (matches.length === 1) return { dossierId: matches[0].dossierId };
    if (matches.length === 0) return { reason: `aucun dossier au nom de ${owner}`, options: [] };
    return { reason: `${matches.length} dossiers correspondent à ${owner}`, options: matches };
}

/** Un item est-il terminé ? `a_trancher` est un arrêt, pas une action en cours. */
export function intakeItemSettled(item) {
    const state = String(item?.state ?? '');
    return INTAKE_SETTLED.has(state) || state === INTAKE_STATES.a_trancher;
}