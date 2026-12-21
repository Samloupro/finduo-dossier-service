// shared/commissions.mjs — la commission retenue d'un dossier et ses totaux.
//
// Une seule règle, lue par la liste, le tableau de bord, l'assistant
// conversationnel et le serveur MCP : un dossier compte pour une commission,
// celle de l'offre acceptée — sinon la commission en attente d'un dossier sans
// offre, sinon celle de la première offre. La base de calcul reste le montant
// proposé par l'offre (voir `app/utils/commission.js`).

import { DOSSIER_STATUS_DEFINITIONS, DOSSIER_STATUSES } from './referentials.mjs';

/**
 * Commission totale du dossier, pour la liste : celle de l'offre acceptée —
 * la même que la fiche. Sans offre acceptée, la commission en attente d'un
 * dossier sans offre, sinon celle de la première offre : la grille par défaut
 * (10 % / 5 %) reste ainsi lisible sur tous les dossiers.
 * @param {Array} offers - Offres du dossier (`dossier_offers`).
 * @param {Array} commissions - Commissions du dossier (`dossier_commissions`).
 * @returns {Object|null} Commission choisie, ou null s'il n'y en a aucune.
 */
export function resolveDossierCommission(offers, commissions) {
    const offerList = Array.isArray(offers) ? offers : [];
    const commissionList = Array.isArray(commissions) ? commissions : [];
    if (!commissionList.length) return null;

    const accepted = offerList.find(offer => offer?.status === 'Acceptée par le client') ?? null;
    return (accepted
        ? commissionList.find(item => item?.offer_id === accepted.id)
        : null)
        ?? commissionList.find(item => item?.offer_id == null)
        ?? commissionList.find(item => offerList.some(offer => offer?.id === item?.offer_id))
        ?? null;
}

// Statuts dont la commission n'est pas retenue : le dossier s'arrête là, la
// commission ne sera jamais facturée.
export const LOST_COMMISSION_STATUSES = new Set([
    DOSSIER_STATUSES.REFUSE,
    DOSSIER_STATUSES.ANNULE,
    'Sans suite'
]);

/** Totaux de commission à zéro, pour un dossier sans commission comme pour un groupe. */
export function emptyCommissionTotals() {
    return { dossiers: 0, commission: 0, agency: 0, internal: 0, advance: 0, balance: 0 };
}

function addCommission(target, dossier) {
    target.dossiers += 1;
    target.commission += Number(dossier.commissionTotalAmount) || 0;
    target.agency += Number(dossier.commissionAgencyAmount) || 0;
    target.internal += Number(dossier.commissionInternalAmount) || 0;
    target.advance += Number(dossier.commissionAdvanceAmount) || 0;
    target.balance += Number(dossier.commissionBalanceAmount)
        || Math.max(0, (Number(dossier.commissionTotalAmount) || 0) - (Number(dossier.commissionAdvanceAmount) || 0));
}

/**
 * Commissions retenues d'une liste de dossiers, ventilées par groupe.
 *
 * Un dossier compte pour une commission — celle de l'offre acceptée, sinon
 * l'offre en cours, sinon la commission en attente (voir `resolveDossierCommission`).
 * Les dossiers refusés, annulés ou sans suite sont comptés à part : leur
 * commission ne sera jamais facturée et ne doit pas gonfler le total.
 * @param {Array<Object>} dossiers - Dossiers du repository, avec leurs champs de commission.
 * @param {(dossier:Object)=>string} [groupOf] - Clé de regroupement (statut par défaut).
 * @returns {{ dossiers: number, commission: number, agency: number, internal: number,
 *   advance: number, balance: number, rows: Array<Object>,
 *   lost: { dossiers: number, commission: number } }}
 */
export function getCommissionTotals(dossiers, groupOf = dossier => dossier?.status ?? '') {
    const list = Array.isArray(dossiers) ? dossiers : [];
    const retained = emptyCommissionTotals();
    const lost = { dossiers: 0, commission: 0 };
    const byGroup = new Map();

    for (const dossier of list) {
        if (dossier?.commissionTotalAmount == null) continue;
        if (LOST_COMMISSION_STATUSES.has(dossier.status)) {
            lost.dossiers += 1;
            lost.commission += Number(dossier.commissionTotalAmount) || 0;
            continue;
        }
        addCommission(retained, dossier);
        const key = groupOf(dossier) ?? '';
        const bucket = byGroup.get(key) ?? { ...emptyCommissionTotals(), cle: key };
        addCommission(bucket, dossier);
        byGroup.set(key, bucket);
    }

    return { ...retained, rows: [...byGroup.values()], lost };
}

/**
 * Commissions du tableau de bord : total retenu et détail par statut de dossier.
 * @param {Array<Object>} dossiers - Dossiers du repository.
 * @returns {ReturnType<typeof getCommissionTotals> & { rows: Array<Object> }}
 */
export function getCommissionMetrics(dossiers) {
    const totals = getCommissionTotals(dossiers);
    // Ordre du pipeline, puis un statut hérité à la fin.
    const ranks = new Map(DOSSIER_STATUS_DEFINITIONS.map((definition, index) => [definition.value, index]));
    const tones = new Map(DOSSIER_STATUS_DEFINITIONS.map(definition => [definition.value, definition.tone]));
    const rows = totals.rows
        .sort((left, right) => (ranks.get(left.cle) ?? ranks.size + 1) - (ranks.get(right.cle) ?? ranks.size + 1))
        .map(row => ({ ...row, status: row.cle, tone: tones.get(row.cle) ?? 'neutral' }));

    return { ...totals, rows };
}
