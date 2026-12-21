// server/measure.mjs
//
// Mesure d'une phase de traitement, sans effet quand personne n'écoute : les
// appelants qui n'ont pas besoin de chiffres passent `null` et rien n'est
// compté. Les services de fusion, eux, passent un objet et lisent le résultat.

/**
 * Ajoute à `metrics` la durée écoulée depuis `startedAt`.
 * @param {Object|null} metrics - Compteur, ou null pour ne rien mesurer.
 * @param {string} key - Nom de la phase (`signMs`, `downloadMs`…).
 * @param {number} startedAt - Valeur de `Date.now()` au début de la phase.
 * @returns {void}
 */
export function addMs(metrics, key, startedAt) {
    if (metrics) metrics[key] = (metrics[key] ?? 0) + (Date.now() - startedAt);
}
