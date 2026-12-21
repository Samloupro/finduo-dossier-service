// shared/document-validity.mjs
//
// Une pièce datée périme : soit à l'échéance imprimée sur le document, soit
// après le délai admis par son type (registre du commerce : 3 mois). Cette
// règle ne vivait que dans l'affichage, elle décide maintenant de la date
// enregistrée au dépôt, donc du statut que la fiche montre.
//
// Trois appelants, une seule formule : la liasse (documents/server), le dépôt
// de l'app (documents/data) et le MCP (documents/mcp).

/** Une date au format des colonnes `date` de Postgres, ou null. */
export function isoDay(value) {
    if (!value) return null;
    const text = String(value).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

/**
 * Échéance d'une pièce.
 * La date imprimée fait foi ; sinon la délivrance plus le délai du type ; sinon
 * rien — une pièce sans date ne périme pas toute seule.
 * @param {{delivered?: string|null, printedExpiry?: string|null, months?: number|null}} input
 * @returns {string|null} AAAA-MM-JJ
 */
export function computeExpiry({ delivered = null, printedExpiry = null, months = null } = {}) {
    const printed = isoDay(printedExpiry);
    if (printed) return printed;
    const start = isoDay(delivered);
    const span = Number(months);
    if (!start || !Number.isFinite(span) || span <= 0) return null;
    const date = new Date(`${start}T00:00:00Z`);
    // Un 31 janvier plus un mois n'existe pas en février : on retombe sur le
    // dernier jour du mois visé plutôt que de glisser en mars.
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + span);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
    return date.toISOString().slice(0, 10);
}

/**
 * La date est-elle dépassée ? La colonne porte un jour, la pièce tient jusqu'à
 * la fin de ce jour.
 * @param {string|null} expiresAt AAAA-MM-JJ
 * @param {string} [today]
 * @returns {boolean}
 */
export function isExpired(expiresAt, today = new Date().toISOString().slice(0, 10)) {
    const day = isoDay(expiresAt);
    return day ? day < today : false;
}
