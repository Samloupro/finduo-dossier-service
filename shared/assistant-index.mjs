// shared/assistant-index.mjs — les outils vus par le panneau et le Worker :
// index par nom, filtrage par régime d'écriture, index du mode code et schémas
// envoyés au modèle. Le catalogue lui-même est dans `assistant-tools.mjs`.

import { ASSISTANT_INDEX_NOTES, ASSISTANT_TOOLS } from './assistant-tools.mjs';
import { ASSISTANT_TOOL_RETURNS } from './assistant-returns.mjs';
import { normalizeSkills } from './assistant-skills.mjs';

export function assistantToolReturns(name) {
    const entry = ASSISTANT_TOOL_RETURNS[String(name ?? '')];
    return entry ? { ...entry } : null;
}

/**
 * Outil de chargement d'un skill. Il ne fait pas partie de `ASSISTANT_TOOLS` :
 * ce n'est pas un outil FinDuo, il ne se coche pas dans les réglages et
 * n'entre pas dans les défauts `enabled_tools`. Le serveur ne l'expose que
 * lorsqu'au moins un skill existe, et le panneau l'exécute localement.
 */
export const ASSISTANT_SKILL_TOOL = Object.freeze({
    name: 'charger_skill',
    label: 'Charger un skill',
    mode: 'lecture',
    note: 'Instructions d’un skill de la liste fournie, à demander avant de l’appliquer',
    parameters: {
        type: 'object',
        properties: {
            skill: {
                type: 'string',
                description: 'Nom du skill, tel qu’il apparaît dans la liste des skills disponibles'
            }
        },
        required: ['skill'],
        additionalProperties: false
    }
});

/**
 * Outil unique du mode code. Il n'appartient pas à `ASSISTANT_TOOLS` : ce n'est
 * pas un outil FinDuo, il ne se coche pas dans les réglages et n'entre pas
 * dans `enabled_tools`. Le modèle n'en reçoit que celui-là en mode `code`, et
 * l'exécuteur limite les fonctions `findduo` aux outils réellement autorisés.
 */
export const ASSISTANT_CODE_TOOL = Object.freeze({
    name: 'executer_script',
    label: 'Exécuter un script',
    mode: 'lecture',
    note: 'Corps d’une fonction async qui appelle les outils dans `findduo` et rend une valeur JSON ; les charges intermédiaires restent hors de la conversation',
    parameters: {
        type: 'object',
        properties: {
            script: {
                type: 'string',
                description: 'Corps d’une fonction async. Exemple : `const d = await findduo.lister_dossiers({ limite: 5 }); return { total: d.total, dossiers: d.dossiers.map(x => x.emprunteur) };`. `findduo.<outil>(args)` rend l’objet JSON de l’outil ; `findduo.aide("outil")` rend ses paramètres et la forme de son retour (clé `retour`). Aucun accès réseau, aucun DOM, aucun fichier.'
            },
            objectif: {
                type: 'string',
                description: 'Ce que le script doit établir, en une phrase ; affiché avec la confirmation'
            }
        },
        required: ['script'],
        additionalProperties: false
    }
});

/** Nom → outil, pour l'affichage et la validation. */
export const ASSISTANT_TOOL_BY_NAME = Object.freeze({
    ...Object.fromEntries(ASSISTANT_TOOLS.map(tool => [tool.name, tool])),
    [ASSISTANT_SKILL_TOOL.name]: ASSISTANT_SKILL_TOOL,
    [ASSISTANT_CODE_TOOL.name]: ASSISTANT_CODE_TOOL
});

/** Outils qu'un régime d'écriture donné autorise à envoyer au modèle. */
export function assistantToolsForMode(writeMode) {
    return ASSISTANT_TOOLS.filter(tool => writeMode !== 'lecture_seule' || tool.mode !== 'ecriture');
}

/** Préfixe des outils qui agissent sur l'écran : fiche, menu, vue, filtres. */
export const UI_TOOL_PREFIX = 'ui_';

/**
 * Outils réellement disponibles pour un tour. En plein écran, le panneau
 * recouvre l'écran : une fiche ouverte derrière lui ne se voit pas, donc les
 * outils d'interface sont retirés. Le modèle répond alors avec les cartes.
 * @param {string} writeMode
 * @param {{fullscreen?:boolean}} [options]
 * @returns {Array<Object>}
 */
export function assistantToolsForDisplay(writeMode, { fullscreen = false } = {}) {
    return assistantToolsForMode(writeMode)
        .filter(tool => !fullscreen || !tool.name.startsWith(UI_TOOL_PREFIX));
}

/**
 * Index compact du mode code : une ligne par outil, signature comprise. C'est
 * ce texte, et non 45 schémas JSON, qui part dans la consigne.
 * @param {ReturnType<typeof normalizeAssistantSettings>} settings
 * @param {{fullscreen?:boolean}} [options]
 * @returns {string[]}
 */
export function assistantToolIndex(settings, { fullscreen = false } = {}) {
    return assistantToolsForDisplay(settings.write_mode, { fullscreen })
        .filter(tool => settings.enabled_tools.includes(tool.name))
        .map(tool => {
            const properties = Object.keys(tool.parameters?.properties ?? {});
            const required = new Set(tool.parameters?.required ?? []);
            // Quatre champs au plus dans l'index : les obligatoires d'abord, puis
            // les premiers facultatifs. Le reste se lit avec `findduo.aide(nom)`.
            // Le budget de l'index est un test : passer de 45 à 52 outils a
            // forcé ce plafond, sinon la consigne dépassait son plafond de
            // tokens et les derniers outils sortaient du contexte.
            const shown = properties.filter(name => required.has(name));
            for (const name of properties) {
                if (shown.length >= 4) break;
                if (!shown.includes(name)) shown.push(name);
            }
            const signature = shown.map(name => required.has(name) ? `${name}*` : name).join(', ')
                + (shown.length < properties.length ? ', …' : '');
            const note = String(ASSISTANT_INDEX_NOTES[tool.name] ?? tool.note ?? '').trim().slice(0, 48);
            return `${tool.name}(${signature}) - ${note}`;
        });
}

/**
 * Schémas au format OpenAI, prêts pour `tools` de chat/completions. Le Worker
 * les construit lui-même : le client ne choisit pas les outils qu'il reçoit.
 * En mode `code`, un seul schéma part, `executer_script` : le catalogue des
 * outils voyage dans la consigne sous forme d'index. `charger_skill` s'ajoute
 * en fin de liste dès qu'un skill existe : il est le seul moyen pour le modèle
 * d'obtenir des instructions, qui ne partent plus dans la consigne à chaque tour.
 * @param {ReturnType<typeof normalizeAssistantSettings>} settings
 * @param {{fullscreen?:boolean}} [options] - Plein écran : pas d'outils d'interface.
 * @returns {Array<{type:'function', function:{name:string, description:string, parameters:Object}}>}
 */
export function assistantToolSchemas(settings, { fullscreen = false } = {}) {
    const schemas = settings.exec_mode === 'code'
        ? [{
            type: 'function',
            function: {
                name: ASSISTANT_CODE_TOOL.name,
                description: `${ASSISTANT_CODE_TOOL.label} — ${ASSISTANT_CODE_TOOL.note}`,
                parameters: ASSISTANT_CODE_TOOL.parameters
            }
        }]
        : assistantToolsForDisplay(settings.write_mode, { fullscreen })
            .filter(tool => settings.enabled_tools.includes(tool.name))
            .map(tool => ({
                type: 'function',
                function: {
                    name: tool.name,
                    description: `${tool.label} — ${tool.note}`,
                    parameters: tool.parameters
                }
            }));
    if (normalizeSkills(settings.skills).length > 0) {
        schemas.push({
            type: 'function',
            function: {
                name: ASSISTANT_SKILL_TOOL.name,
                description: `${ASSISTANT_SKILL_TOOL.label} — ${ASSISTANT_SKILL_TOOL.note}`,
                parameters: ASSISTANT_SKILL_TOOL.parameters
            }
        });
    }
    return schemas;
}
