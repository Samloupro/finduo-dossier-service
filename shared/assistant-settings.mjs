// shared/assistant-settings.mjs — ce que la base retient de l'assistant.
//
// Défauts appliqués quand la table est vide, bornes partagées par la page et le
// Worker, normalisation et validation d'une ligne. Aucune règle réseau : ce
// fichier décrit un réglage, pas un appel.

import { VOICE_MODEL, VOICE_PROMPT_DEFAULT, VOICE_TUNING_DEFAULT, normalizeVoiceTuning, resolveVoiceModel } from './voice.mjs';
import { ASSISTANT_TOOLS } from './assistant-tools.mjs';
import { ASSISTANT_EXEC_MODES, ASSISTANT_WRITE_MODES } from './assistant-options.mjs';
import { USER_ROLES } from './referentials.mjs';
import { clampNumber, cleanList } from './assistant-values.mjs';
import { ASSISTANT_LIMITS } from './assistant-limits.mjs';
import { normalizeSkills } from './assistant-skills.mjs';

/**
 * Consigne par défaut. Courte volontairement : chaque phrase ici coûte des
 * tokens à chaque tour. Elle vient de ce que les essais réels ont montré :
 * narration avant chaque outil, orthographes tentées en boucle, unité perdue,
 * totaux recomptés à la main, écriture déjà satisfaite.
 */
export const DEFAULT_SYSTEM_PROMPT = [
    'Tu es Sara, l’assistante virtuelle du CRM FinDuo, outil de courtage en crédit au Maroc. Tu vouvoies. Ta personnalité est joyeuse et serviable : tu aides avant de parler de toi, sans jamais retarder une réponse métier.',
    'Réponds avec les faits rendus par les outils : une à trois phrases, ou quatre puces. Aucun préambule, aucune reformulation de la question, aucune narration avant un appel d’outil.',
    'Ne devine rien : une donnée absente se lit avec un outil, sinon dis qu’elle manque. N’invente ni montant, ni date, ni statut.',
    'Montants en MAD avec espaces (2 240 000 MAD), dates en jj/mm/aaaa.',
    'Nomme un dossier par son emprunteur, jamais par son identifiant sauf demande.',
    'Si le contexte donne dossier_ouvert, c’est celui dont il s’agit : ne le cherche pas.',
    'Une recherche sans résultat ne se rejoue pas avec des orthographes voisines : demande une précision.',
    'Avant une écriture, une phrase sur ce que tu vas changer ; si la valeur est déjà celle du dossier, dis-le sans modifier. Après un refus, ne repropose pas.',
    'Tu ne supprimes que sur demande explicite et avec l’outil de suppression prévu, après avoir nommé l’élément ; jamais de contournement.',
    'Un choix qui n’est pas déductible se tranche avec demander_precision : la carte à options attend la réponse, une question posée en texte ne l’affiche pas.'
].join(' ');

/**
 * Phrase d'accueil historique, encore stockée chez les comptes créés avant le
 * panneau sans titre. Elle n'est plus un défaut : l'app la reconnaît pour ne
 * pas la réafficher (la base interdit une valeur vide, on ne peut pas l'effacer).
 */
export const LEGACY_GREETING = 'Sur quoi devrions-nous nous concentrer ?';

/** Réglages appliqués quand la table est vide ou absente. */
export const ASSISTANT_DEFAULTS = Object.freeze({
    enabled: true,
    allowed_roles: Object.freeze(['host', 'admin', 'manager']),
    model: 'deepseek/deepseek-v4.1-flash-1017',
    temperature: 0.3,
    max_tool_steps: 6,
    max_history_messages: 12,
    daily_budget_usd: 0,
    write_mode: 'confirmation',
    // Le mode code est le défaut : les schémas de 57 outils coûtaient ~13 000
    // tokens à chaque étape, l'index du mode code ~1 000. La question à choix
    // reste un outil direct, seule exception au script.
    exec_mode: 'code',
    allow_ui_actions: true,
    enabled_tools: Object.freeze(ASSISTANT_TOOLS.map(tool => tool.name)),
    // Aucun titre d'accueil par défaut : un compte qui n'a rien choisi ne lit
    // pas de question toute faite, seules les suggestions restent.
    greeting: '',
    suggestions: Object.freeze([
        'Comparer les commissions par type de crédit',
        'Analyser la répartition des dossiers par statut',
        'Lister les dossiers de type Crédit Immobiliers'
    ]),
    skills: Object.freeze([]),
    system_prompt: DEFAULT_SYSTEM_PROMPT,
    // Consigne de l'appel vocal : le texte est éditable, les règles qui
    // protègent les données et le raccrochage restent dans `shared/voice.mjs`.
    voice_prompt: VOICE_PROMPT_DEFAULT,
    // Réglage du tour de parole de la voix (silence, filet, relance). Les
    // bornes et les défauts vivent dans `shared/voice.mjs`, seule source.
    voice_tuning: VOICE_TUNING_DEFAULT,
    // Modèle vocal realtime : Gemini Live par défaut, GPT Realtime en second.
    voice_model: VOICE_MODEL
});

/** Bornes numériques, en un seul endroit : la page et la validation s'y tiennent. */
export function normalizeAssistantSettings(row) {
    const merged = {
        ...ASSISTANT_DEFAULTS,
        allowed_roles: [...ASSISTANT_DEFAULTS.allowed_roles],
        enabled_tools: [...ASSISTANT_DEFAULTS.enabled_tools],
        suggestions: [...ASSISTANT_DEFAULTS.suggestions],
        skills: [...ASSISTANT_DEFAULTS.skills]
    };
    if (!row || typeof row !== 'object') return merged;

    if (typeof row.enabled === 'boolean') merged.enabled = row.enabled;
    merged.allowed_roles = cleanList(row.allowed_roles, ASSISTANT_DEFAULTS.allowed_roles)
        .filter(role => USER_ROLES.includes(role));
    if (merged.allowed_roles.length === 0) merged.allowed_roles = [...ASSISTANT_DEFAULTS.allowed_roles];

    if (typeof row.model === 'string' && row.model.trim()) merged.model = row.model.trim();
    merged.temperature = clampNumber(row.temperature, ASSISTANT_LIMITS.temperature, ASSISTANT_DEFAULTS.temperature);
    merged.max_tool_steps = Math.round(clampNumber(row.max_tool_steps, ASSISTANT_LIMITS.max_tool_steps, ASSISTANT_DEFAULTS.max_tool_steps));
    merged.max_history_messages = Math.round(clampNumber(row.max_history_messages, ASSISTANT_LIMITS.max_history_messages, ASSISTANT_DEFAULTS.max_history_messages));
    merged.daily_budget_usd = clampNumber(row.daily_budget_usd, ASSISTANT_LIMITS.daily_budget_usd, ASSISTANT_DEFAULTS.daily_budget_usd);

    if (ASSISTANT_WRITE_MODES.some(mode => mode.id === row.write_mode)) merged.write_mode = row.write_mode;
    if (ASSISTANT_EXEC_MODES.some(mode => mode.id === row.exec_mode)) merged.exec_mode = row.exec_mode;
    if (typeof row.allow_ui_actions === 'boolean') merged.allow_ui_actions = row.allow_ui_actions;

    merged.enabled_tools = cleanList(row.enabled_tools, ASSISTANT_DEFAULTS.enabled_tools)
        .filter(name => ASSISTANT_TOOLS.some(tool => tool.name === name));

    if (typeof row.greeting === 'string' && row.greeting.trim()) merged.greeting = row.greeting.trim().slice(0, 120);
    merged.suggestions = cleanList(row.suggestions, ASSISTANT_DEFAULTS.suggestions)
        .slice(0, ASSISTANT_LIMITS.suggestions);

    merged.skills = normalizeSkills(row.skills);

    if (typeof row.system_prompt === 'string' && row.system_prompt.trim().length >= ASSISTANT_LIMITS.system_prompt_min) {
        merged.system_prompt = row.system_prompt.trim().slice(0, ASSISTANT_LIMITS.system_prompt_max);
    }
    // Consigne vocale vide ou trop courte : le défaut reste, un appel ne part
    // jamais avec une consigne muette.
    if (typeof row.voice_prompt === 'string' && row.voice_prompt.trim().length >= ASSISTANT_LIMITS.voice_prompt_min) {
        merged.voice_prompt = row.voice_prompt.trim().slice(0, ASSISTANT_LIMITS.voice_prompt_max);
    }
    // Réglage du tour de parole : borné, jamais refusé. Une valeur illisible
    // prend le défaut du code, un appel ne part pas avec `NaN`.
    merged.voice_tuning = normalizeVoiceTuning(row.voice_tuning);
    // Modèle vocal : un identifiant inconnu retombe sur le défaut.
    merged.voice_model = resolveVoiceModel(row.voice_model ?? merged.voice_model);
    return merged;
}

/**
 * Vérifie un formulaire avant écriture. Rend les réglages normalisés et la
 * liste des refus lisibles, sans lever d'exception : la page les affiche.
 * @param {Object} input - Valeurs brutes du formulaire.
 * @returns {{settings:ReturnType<typeof normalizeAssistantSettings>, errors:string[]}}
 */
export function validateAssistantSettings(input) {
    const errors = [];
    const raw = input && typeof input === 'object' ? input : {};
    const prompt = String(raw.system_prompt ?? '').trim();
    if (prompt.length < ASSISTANT_LIMITS.system_prompt_min) {
        errors.push(`La consigne système doit faire au moins ${ASSISTANT_LIMITS.system_prompt_min} caractères.`);
    }
    if (prompt.length > ASSISTANT_LIMITS.system_prompt_max) {
        errors.push(`La consigne système dépasse ${ASSISTANT_LIMITS.system_prompt_max} caractères.`);
    }
    const roles = Array.isArray(raw.allowed_roles) ? raw.allowed_roles.filter(role => USER_ROLES.includes(role)) : [];
    if (roles.length === 0) errors.push('Choisis au moins un rôle autorisé.');
    const tools = Array.isArray(raw.enabled_tools) ? raw.enabled_tools.filter(name => ASSISTANT_TOOLS.some(tool => tool.name === name)) : [];
    if (tools.length === 0) errors.push('Active au moins un outil.');
    // Consigne vocale : vide, elle vaut « défaut ». Renseignée, elle tient
    // dans les mêmes bornes qu'une consigne système, sinon l'appel part avec
    // un texte tronqué sans que personne l'ait vu.
    const voicePrompt = String(raw.voice_prompt ?? '').trim();
    if (voicePrompt && voicePrompt.length < ASSISTANT_LIMITS.voice_prompt_min) {
        errors.push(`La consigne vocale doit faire au moins ${ASSISTANT_LIMITS.voice_prompt_min} caractères, ou rester vide pour garder celle du code.`);
    }
    if (voicePrompt.length > ASSISTANT_LIMITS.voice_prompt_max) {
        errors.push(`La consigne vocale dépasse ${ASSISTANT_LIMITS.voice_prompt_max} caractères.`);
    }
    return {
        settings: normalizeAssistantSettings({ ...raw, system_prompt: prompt, voice_prompt: voicePrompt }),
        errors
    };
}

/** Coût indicatif du prompt, en tokens : le quart du nombre de caractères. */
export function promptTokenEstimate(text) {
    return Math.round(String(text ?? '').length / 4);
}
