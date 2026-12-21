// shared/assistant.mjs — réglages de l'assistant conversationnel FinDuo.
//
// Une seule définition, lue par la page Paramètres → Assistant IA, par le
// panneau de chat et par la route `/api/chat` du Worker. Comme
// `referentials.mjs`, ces modules sont sans dépendance réseau : navigateur et
// Node les chargent, la base ne recopie aucune liste.
//
// Le panneau est découpé par responsabilité, et ce fichier ne fait que réunir :
//   assistant-options       rôles, régimes, modes, bornes du mode code
//   assistant-tools         le catalogue, un groupe par module
//   assistant-returns       forme du retour de chaque outil (deux moitiés)
//   assistant-index         index par nom, filtres, schémas envoyés au modèle
//   assistant-settings      défauts, bornes et validation des réglages
//   assistant-skills        catalogue et consommation des skills
//   assistant-prompt        la consigne système
//   assistant-fragments     schémas partagés par plusieurs groupes d'outils
// Le chemin d'import ne change pas : `shared/assistant.mjs`.

export {
    ASSISTANT_CODE_LIMITS,
    ASSISTANT_EXEC_MODES,
    ASSISTANT_ROLE_OPTIONS,
    ASSISTANT_WRITE_MODES
} from './assistant-options.mjs';
export {
    ASSISTANT_INDEX_NOTES,
    ASSISTANT_TOOL_GROUPS,
    ASSISTANT_TOOLS
} from './assistant-tools.mjs';
export { ASSISTANT_TOOL_RETURNS, assistantToolReturns } from './assistant-returns.mjs';
export {
    ASSISTANT_CODE_TOOL,
    ASSISTANT_SKILL_TOOL,
    ASSISTANT_TOOL_BY_NAME,
    UI_TOOL_PREFIX,
    assistantToolIndex,
    assistantToolSchemas,
    assistantToolsForDisplay,
    assistantToolsForMode
} from './assistant-index.mjs';
export { ASSISTANT_LIMITS, ASSISTANT_MEMORY_LIMITS, ASSISTANT_PROFILE_LIMITS } from './assistant-limits.mjs';
export {
    ASSISTANT_DEFAULTS,
    DEFAULT_SYSTEM_PROMPT,
    LEGACY_GREETING,
    normalizeAssistantSettings,
    promptTokenEstimate,
    validateAssistantSettings
} from './assistant-settings.mjs';
export { ASSISTANT_SKILL_LIMITS } from './assistant-limits.mjs';
export {
    normalizeMemoryNotes,
    normalizeSkills,
    shortenBio,
    skillCallResult,
    skillCatalog,
    skillInstructions,
    validateSkill
} from './assistant-skills.mjs';
export { buildSystemMessage } from './assistant-prompt.mjs';
