// shared/assistant-options.mjs — ce qu'un administrateur choisit.
//
// Rôles ouverts à l'assistant, régime d'écriture, mode d'exécution et bornes du
// mode code. Ce fichier ne décrit que le choix ; le Worker décide comment il
// l'applique.

import { USER_ROLE_LABELS, USER_ROLES } from './referentials.mjs';


/** Rôles qu'un administrateur peut ouvrir à l'assistant. */
export const ASSISTANT_ROLE_OPTIONS = Object.freeze(
    USER_ROLES.map(role => ({ id: role, label: USER_ROLE_LABELS[role] ?? role }))
);

/**
 * Régime d'écriture. `lecture_seule` refuse tout outil qui modifie la base :
 * le Worker retire ces outils du schéma envoyé au modèle, il ne compte pas sur
 * la bonne volonté du modèle pour s'abstenir.
 */
export const ASSISTANT_WRITE_MODES = Object.freeze([
    {
        id: 'lecture_seule',
        label: 'Lecture seule',
        note: 'Aucune modification : les outils d’écriture ne sont même pas envoyés au modèle.'
    },
    {
        id: 'confirmation',
        label: 'Écriture avec confirmation',
        note: 'L’assistant propose, l’app affiche la modification et attend un clic avant d’écrire.'
    },
    {
        id: 'libre',
        label: 'Écriture directe',
        note: 'Les outils d’écriture s’exécutent sans confirmation. À réserver à un compte de confiance.'
    }
]);

/**
 * Moteur d'exécution. `tools` envoie un schéma par outil : le modèle choisit
 * un outil par appel. `code` n'envoie qu'un outil, `executer_script` : le
 * modèle écrit un script qui appelle `findduo.<outil>()`, et les charges
 * intermédiaires ne traversent jamais la conversation.
 */
export const ASSISTANT_EXEC_MODES = Object.freeze([
    {
        id: 'tools',
        label: 'Outils, un par appel',
        note: 'Un schéma par outil à chaque tour, un aller-retour par appel. Le comportement historique.'
    },
    {
        id: 'code',
        label: 'Script (mode code)',
        note: 'Un seul outil envoyé : le modèle écrit un script qui appelle les outils et rend une synthèse. Les listes intermédiaires restent hors du contexte.'
    }
]);

/**
 * Bornes du mode code, en un seul endroit : le Worker, l'index et la page les
 * lisent ici. Un script plus long ou un appel de plus est refusé avant
 * d'atteindre la base.
 */
export const ASSISTANT_CODE_LIMITS = Object.freeze({
    script: 6_000,
    calls: 24,
    // Un script lit des dossiers et leurs pièces en quelques appels : 15 s
    // suffisaient à un seul tour de lecture, pas à une boucle sur plusieurs
    // dossiers, qui coupait la question posée au milieu du travail.
    timeout_ms: 30_000,
    // Un résultat plus gros n'aide pas : il est relu à chaque tour suivant. La
    // borne force la synthèse, qui est le but du mode code.
    result: 4_000
});
