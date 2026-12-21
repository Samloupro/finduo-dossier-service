// shared/assistant-limits.mjs — les bornes de l'assistant, en un seul endroit :
// longueurs de consigne, mémoire, profil, skills. La page et le Worker lisent
// les mêmes valeurs ; une borne recopiée finit toujours par diverger.

export const ASSISTANT_LIMITS = Object.freeze({
    temperature: Object.freeze({ min: 0, max: 1, step: 0.05 }),
    max_tool_steps: Object.freeze({ min: 1, max: 20 }),
    max_history_messages: Object.freeze({ min: 2, max: 50 }),
    daily_budget_usd: Object.freeze({ min: 0, max: 1000 }),
    suggestions: 3,
    system_prompt_min: 40,
    system_prompt_max: 4000,
    // La consigne vocale part une fois par appel, pas à chaque tour : sa marge
    // n'a pas le coût d'un prompt tournant.
    voice_prompt_min: 40,
    voice_prompt_max: 4000
});

/**
 * Mémoire personnelle : ce que l'assistant retient du compte connecté. Une note
 * est une préférence de travail (format, ton, priorités), jamais une donnée
 * d'emprunteur : la consigne le redit au modèle à chaque tour.
 */
export const ASSISTANT_MEMORY_LIMITS = Object.freeze({
    note: 280,
    count: 24,
    in_prompt: 12
});

/**
 * Profil du compte et secteur de son entreprise : ce qui situe la personne qui
 * parle. La bio peut être longue ; la consigne n'en garde qu'un extrait.
 */
export const ASSISTANT_PROFILE_LIMITS = Object.freeze({
    bio: 400,
    bio_in_prompt: 240,
    secteur: 80
});

/**
 * Bio telle qu'elle entre dans la consigne : espaces normalisés, coupée sur un
 * mot à la limite, suivie d'une ellipse quand elle est tronquée.
 * @param {unknown} value
 * @returns {string}
 */

/**
 * Complète une ligne de `ai_assistant_settings` avec les défauts et ramène
 * chaque valeur dans ses bornes. Une ligne illisible ne casse pas la page.
 * @param {Object|null} row
 * @returns {typeof ASSISTANT_DEFAULTS}
 */

export const ASSISTANT_SKILL_LIMITS = Object.freeze({
    count: 12,
    name: 80,
    description: 240,
    instructions: 4000,
    catalog_total: 2400
});
