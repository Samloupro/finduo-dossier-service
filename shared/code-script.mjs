// shared/code-script.mjs — compilation et emballage d'un script du mode code.
//
// Le script est du JavaScript écrit par le modèle : il ne reçoit que l'objet
// `finduo`, construit par l'exécuteur, et rien d'autre. Ce module ne touche ni
// au navigateur ni à Node, il est partagé par le Worker du panneau et par les
// tests : une seule définition du contrat.

import { ASSISTANT_CODE_LIMITS } from './assistant.mjs';

/**
 * Globales neutralisées dans le script. Elles sont passées comme paramètres de
 * la fonction compilée, à `undefined` : un script ne peut pas les atteindre par
 * leur nom, même quand le navigateur refuse leur suppression (`indexedDB`).
 * L'évasion par `Function(...)` reste possible, d'où l'absence de données
 * sensibles dans le Worker et l'interdiction de sortie réseau.
 */
export const SCRIPT_BLOCKED_GLOBALS = Object.freeze([
    'self',
    'globalThis',
    'window',
    'top',
    'parent',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'importScripts',
    'Worker',
    'SharedWorker',
    'indexedDB',
    'caches',
    'localStorage',
    'sessionStorage'
]);

/**
 * Transforme le texte du modèle en fonction async. Le corps est exécuté tel
 * quel : un `return` rend la valeur du script, un `throw` remonte son message.
 * @param {unknown} script
 * @param {{limit?:number}} [options]
 * @returns {(findduo:Object)=>Promise<unknown>}
 */
export function compileScript(script, { limit = ASSISTANT_CODE_LIMITS.script } = {}) {
    const code = String(script ?? '').replace(/\r\n/g, '\n').trim();
    if (!code) throw new Error('Script vide : écris le corps de la fonction.');
    if (code.length > limit) {
        throw new Error(`Script trop long : ${code.length} caractères pour ${limit} au plus.`);
    }
    // Le `return` du modèle est celui de la fonction : le wrapper ne fait que
    // l'attente et la portée. Les globales interdites sont des paramètres non
    // fournis, donc `undefined` dans tout le corps.
    const parameters = ['findduo', ...SCRIPT_BLOCKED_GLOBALS].join(', ');
    return new Function(parameters, `"use strict";\nreturn (async () => {\n${code}\n})();`);
}

/**
 * Contenu rendu au modèle : le JSON du script, ou un emballage explicite quand
 * il dépasse la borne. Un texte coupé en plein JSON produirait une charge
 * invalide, donc la troncature est annoncée au lieu d'être subie.
 * @param {unknown} value
 * @param {number} [limit]
 * @returns {string}
 */
export function packScriptResult(value, limit = ASSISTANT_CODE_LIMITS.result) {
    let text;
    try {
        text = JSON.stringify(value === undefined ? null : value);
    } catch (error) {
        return JSON.stringify({
            ok: false,
            erreur: `Résultat non sérialisable en JSON (${error?.message ?? 'valeur circulaire'}) ; rends des nombres et des chaînes.`
        });
    }
    if (text === undefined) text = 'null';
    if (text.length <= limit) return text;
    // L'extrait reste court : un JSON coupé au milieu n'est pas relisible, et
    // une liste entière relue à chaque tour coûte plus que la question.
    const extrait = text.slice(0, Math.min(800, Math.max(0, limit - 160)));
    return JSON.stringify({
        ok: true,
        tronque: true,
        taille: text.length,
        extrait,
        note: 'Résultat trop volumineux : rends une synthèse (totaux, comptes, cinq lignes au plus) au lieu de la structure entière.'
    });
}
