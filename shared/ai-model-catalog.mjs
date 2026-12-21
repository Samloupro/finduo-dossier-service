// shared/ai-model-catalog.mjs — ce que le chat peut choisir comme modèle.
//
// Deux étages, séparés volontairement :
//   - `AI_MODEL_CHOICES` (shared/ai.mjs) : la poignée de modèles conseillés,
//     vérifiés à la main, avec une note qui dit à quoi ils servent ;
//   - `OPENROUTER_MODELS` (shared/ai-models-openrouter.mjs) : le catalogue
//     complet publié par OpenRouter, filtré sur les modèles qui acceptent les
//     appels d'outils — sans quoi la conversation ne peut rien faire.
//
// Ce module ne fait que lire et formater : aucun réseau, aucun état. Le
// catalogue est régénéré par `npm run index:models-openrouter`, et il est
// importé seulement par les pages de réglages, jamais par le Worker.

import { AI_MODEL_CHOICES, aiModelLabel } from './ai.mjs';
import { fold } from './text.mjs';
import { OPENROUTER_MODELS, OPENROUTER_MODELS_UPDATED } from './ai-models-openrouter.mjs';

export { OPENROUTER_MODELS, OPENROUTER_MODELS_UPDATED };

/** Index paresseux : un identifiant se cherche en O(1), le tableau reste plat. */
// État de module : ce qui survit entre deux appels, réuni ici pour que les
// mises à jour se lisent au même endroit.
const moduleState = {
    index: null,
};

function byId() {
    if (!moduleState.index) moduleState.index = new Map(OPENROUTER_MODELS.map(model => [model.id, model]));
    return moduleState.index;
}

/**
 * Un modèle du catalogue, ou null s'il n'y figure pas (retiré du fournisseur,
 * identifiant recopié à la main…).
 * @param {string} id
 * @returns {{id:string, label:string, context:number, vision:boolean,
 *   prompt:number|null, completion:number|null}|null}
 */
export function catalogModel(id) {
    if (!id) return null;
    return byId().get(String(id).trim()) ?? null;
}

/** Contexte lisible : « 1 M », « 262 k », « 32 k ». */
export function formatContext(tokens) {
    const value = Number(tokens);
    if (!Number.isFinite(value) || value <= 0) return 'contexte inconnu';
    if (value >= 1_000_000) {
        const millions = Math.round(value / 100_000) / 10;
        return `${String(millions).replace('.', ',')} M de contexte`;
    }
    return `${Math.round(value / 1000)} k de contexte`;
}

/** Prix par million de tokens, en dollars : « 0,30 $ / 1,00 $ par M ». */
export function formatModelPrice(prompt, completion) {
    const perMillion = value => {
        if (value === null || value === undefined) return null;
        const number = Number(value);
        if (!Number.isFinite(number)) return null;
        const dollars = number * 1_000_000;
        if (dollars === 0) return '0';
        if (dollars < 0.01) return dollars.toFixed(4).replace('.', ',');
        return dollars.toFixed(2).replace('.', ',');
    };
    const input = perMillion(prompt);
    const output = perMillion(completion);
    if (input === null && output === null) return 'prix variable';
    return `${input ?? '?'} $ / ${output ?? '?'} $ par M`;
}

/** Résumé d'un modèle pour l'aide sous le champ : vision, contexte, prix. */
export function modelFacts(id) {
    const model = catalogModel(id);
    if (!model) return null;
    const reading = model.vision ? 'lit les images' : 'texte seul';
    return `${reading} · ${formatContext(model.context)} · ${formatModelPrice(model.prompt, model.completion)}`;
}

/**
 * Libellé d'un modèle : conseillé, sinon catalogue, sinon identifiant nettoyé.
 * @param {string} id
 * @returns {string}
 */
export function modelLabel(id) {
    const known = AI_MODEL_CHOICES.find(choice => choice.id === id);
    if (known) return known.label;
    const catalogued = catalogModel(id);
    if (catalogued) return catalogued.label;
    return aiModelLabel(id);
}

/**
 * Suggestions à proposer dans un champ libre : les conseillés d'abord, puis le
 * catalogue sans doublon. `vision` restreint aux modèles qui lisent les images,
 * seul usage qui en dépend (l'extraction des pièces).
 * @param {{vision?:boolean, recommended?:boolean}} [options]
 * @returns {Array<{id:string, label:string, note:string, vision:boolean}>}
 */
export function modelSuggestions({ vision = false, recommended = true } = {}) {
    const chosen = recommended ? AI_MODEL_CHOICES : [];
    const seen = new Set(chosen.map(choice => choice.id));
    const rest = [];
    for (const model of OPENROUTER_MODELS) {
        if (seen.has(model.id)) continue;
        if (vision && model.vision !== true) continue;
        seen.add(model.id);
        // Pas de note sur le catalogue : quatre cents lignes annotées rendent
        // la liste illisible, et la fiche du modèle choisi s'affiche sous le
        // champ une fois la valeur posée.
        rest.push({
            id: model.id,
            label: model.label,
            note: '',
            vision: model.vision === true
        });
    }
    const strong = chosen.filter(choice => !vision || choice.vision !== false);
    return [...strong, ...rest];
}

/**
 * Le modèle convient-il à un usage qui lit des images ? Un identifiant absent
 * du catalogue n'est pas jugé : on ne bloque pas une valeur saisie à la main.
 * @param {string} id
 * @returns {boolean}
 */
export function modelReadsImages(id) {
    const model = catalogModel(id);
    if (!model) return true;
    return model.vision === true;
}

/**
 * Modèle d'un tour de chat, borné à ce que le chat sait utiliser : les
 * conseillés, ou n'importe quel modèle du catalogue — celui-ci ne contient que
 * des modèles à outils, donc un tour peut toujours aboutir. Le panneau propose
 * ce choix depuis le composer ; le serveur ne prend jamais l'identifiant du
 * client pour argent comptant : hors liste, le réglage en base reprend la main.
 * @param {string|null|undefined} requested - Ce que le client demande.
 * @param {string} fallback - Modèle des réglages, déjà validé par la base.
 * @returns {string}
 */
export function resolveChatModel(requested, fallback) {
    const asked = typeof requested === 'string' ? requested.trim() : '';
    const known = asked && (AI_MODEL_CHOICES.some(choice => choice.id === asked) || Boolean(catalogModel(asked)));
    if (known) return asked;
    return String(fallback ?? '').trim() || AI_MODEL_CHOICES[0].id;
}

/**
 * Recherche de modèle pour le composer : conseillés d'abord, puis le catalogue,
 * filtrés sur le libellé et l'identifiant. Insensible à la casse et aux accents,
 * parce qu'on tape « llama » ou « maverick », pas un identifiant OpenRouter.
 * @param {string} query
 * @param {{vision?:boolean, limit?:number}} [options]
 * @returns {Array<{id:string, label:string, note:string, vision:boolean}>}
 */
export function searchModels(query = '', { vision = false, limit = 50 } = {}) {
    const terms = fold(query).trim().split(/\s+/).filter(Boolean);
    const all = modelSuggestions({ vision });
    const matched = terms.length === 0
        ? all
        : all.filter(choice => {
            const haystack = fold(`${choice.label} ${choice.id}`);
            return terms.every(term => haystack.includes(term));
        });
    return matched.slice(0, Math.max(1, Number(limit) || 50));
}

