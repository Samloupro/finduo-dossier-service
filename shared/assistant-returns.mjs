// shared/assistant-returns.mjs — la table des formes de retour, par outil.
//
// Le mode code écrit du JavaScript : il déstructure la réponse d'un outil au
// lieu de la lire en texte. Une forme devinée de travers tue tout le script
// (`pieces.recues.map is not a function`), là où le mode outils se rattrape en
// un aller-retour. Ces descriptions ne coûtent aucun token : elles vivent dans
// le Worker et ne partent que si le script les demande.
//
// Clé = nom d'outil, valeur de chaque clé de premier niveau. Un outil dont le
// retour dépend des arguments le dit dans `variantes`.
//
// Deux moitiés : les lectures, puis les écritures et l'interface.

import { READ_TOOL_RETURNS } from './assistant-returns-read.mjs';
import { WRITE_TOOL_RETURNS } from './assistant-returns-write.mjs';

export const ASSISTANT_TOOL_RETURNS = Object.freeze({
    ...READ_TOOL_RETURNS,
    ...WRITE_TOOL_RETURNS
});

export function assistantToolReturns(name) {
    const entry = ASSISTANT_TOOL_RETURNS[String(name ?? '')];
    return entry ? { ...entry } : null;
}
