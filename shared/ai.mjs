// shared/ai.mjs — modèles et réglages de l'IA embarquée.
//
// Une seule définition, lue par l'application navigateur (page Paramètres → IA)
// et par `scripts/index-documents.mjs`, comme `referentials.mjs` l'est par l'app
// et le serveur MCP. Une valeur changée ici vaut donc pour les deux.
//
// Module sans dépendance : il est chargé par le navigateur et par Node.

/** Fournisseur unique. La clé reste hors base, côté serveur. */
export const AI_PROVIDER = 'openrouter';

/**
 * Réglages appliqués quand la table `ai_settings` est vide ou illisible.
 * Chaque champ garde le nom de sa colonne : la fusion ne traduit rien.
 */
export const AI_DEFAULT_SETTINGS = Object.freeze({
    provider: AI_PROVIDER,
    extraction_model: 'deepseek/deepseek-v4.1-flash-1017',
    text_model: 'deepseek/deepseek-v4.1-flash-1017',
    embedding_model: 'Xenova/multilingual-e5-small',
    monthly_budget_usd: 0,
    alert_threshold_pct: 80
});

/**
 * Modèles connus, proposés en suggestion. Le champ reste libre : un modèle
 * publié après cette liste n'exige ni migration ni redéploiement.
 * `vision` dit si le modèle lit les images d'une pièce — le catalogue complet
 * vit dans `ai-models-openrouter.mjs`, généré depuis OpenRouter.
 * Vérifiés présents le 16 décembre 2026.
 */
export const AI_MODEL_CHOICES = Object.freeze([
    { id: 'deepseek/deepseek-v4.1-flash-1017', label: 'DeepSeek V4.1 Flash', note: 'Vision, outils, défaut stable', vision: true },
    { id: 'deepseek/deepseek-v4.1-flash-1214', label: 'DeepSeek V4.1 Flash 1214', note: 'Vision, outils, dernière version', vision: true },
    { id: 'qwen/qwen4-35b-a3b', label: 'Qwen 4 35B A3B', note: 'Vision, outils, le moins cher du banc', vision: true },
    { id: 'openai/gpt-6-luna', label: 'GPT-6 Luna', note: 'Vision, outils, rapide et bon marché', vision: true },
    { id: 'qwen/qwen3.7-flash', label: 'Qwen 3.7 Flash', note: 'Vision, outils, très bon marché', vision: true },
    { id: 'meta/muse-ember-1.1', label: 'Muse Ember 1.1', note: 'Vision, outils, économique', vision: true },
    { id: 'qwen/qwen3.8-flash-next', label: 'Qwen 3.8 Flash Next', note: 'Vision, outils, contexte 262 k', vision: true },
    { id: 'reflection/beam-1.0-501b-a23b', label: 'Reflection Beam 1.0 (501B)', note: 'Texte seul, outils, contexte 1 M', vision: false },
    { id: 'z-ai/glm-5.4', label: 'GLM 5.4', note: 'Vision, outils, contexte 1 M', vision: true },
    { id: 'anthropic/claude-sonnet-4.6', label: 'Claude Sonnet 4.6', note: 'Vision, outils, très fiable, plus cher', vision: true }
]);

/**
 * Modèles suggérés pour un usage donné. L'extraction de pièces a besoin de la
 * vision ; une conversation peut se contenter du texte.
 * @param {{vision?:boolean}} [options]
 * @returns {Array<{id:string, label:string, note:string, vision:boolean}>}
 */
export function aiModelChoices({ vision = false } = {}) {
    return AI_MODEL_CHOICES.filter(choice => !vision || choice.vision !== false);
}

export const AI_EMBEDDING_CHOICES = Object.freeze([
    { id: 'Xenova/multilingual-e5-small', label: 'Multilingual E5 small (local, 384 dimensions)' }
]);

/**
 * Ce que la vectorisation coûte réellement : rien. Le modèle tourne sur le
 * poste, seule la vision est facturée. La page le dit pour éviter de chercher
 * une ligne de coût qui n'existe pas.
 */
export const AI_EMBEDDING_NOTE = 'Calculée en local sur le poste : aucun coût, aucun appel réseau.';

/**
 * Complète une ligne de `ai_settings` avec les défauts, et convertit les
 * nombres que PostgREST rend en chaînes.
 * @param {Object|null} row
 * @returns {typeof AI_DEFAULT_SETTINGS}
 */
export function normalizeAiSettings(row) {
    const merged = { ...AI_DEFAULT_SETTINGS };
    if (!row || typeof row !== 'object') return merged;
    for (const key of Object.keys(AI_DEFAULT_SETTINGS)) {
        const value = row[key];
        if (value === null || value === undefined || value === '') continue;
        merged[key] = value;
    }
    merged.monthly_budget_usd = Number(merged.monthly_budget_usd) || 0;
    merged.alert_threshold_pct = Number(merged.alert_threshold_pct) || AI_DEFAULT_SETTINGS.alert_threshold_pct;
    return merged;
}

/**
 * Libellé lisible d'un identifiant de modèle, connu ou non.
 * @param {string} id
 * @returns {string}
 */
export function aiModelLabel(id) {
    if (!id) return 'inconnu';
    const known = AI_MODEL_CHOICES.find(choice => choice.id === id);
    if (known) return known.label;
    const short = String(id).split('/').pop() ?? String(id);
    return short.replace(/[-_]/g, ' ');
}

