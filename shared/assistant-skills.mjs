// shared/assistant-skills.mjs — les skills de l'assistant : catalogue, choix,
// consommation et validation. Un skill n'entre dans la conversation que si le
// modèle le demande ; ce module dit seulement ce qui est disponible et combien
// de place reste.

import { fold } from './text.mjs';
import { ASSISTANT_MEMORY_LIMITS, ASSISTANT_PROFILE_LIMITS, ASSISTANT_SKILL_LIMITS } from './assistant-limits.mjs';

export function shortenBio(value) {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, ASSISTANT_PROFILE_LIMITS.bio);
    if (text.length <= ASSISTANT_PROFILE_LIMITS.bio_in_prompt) return text;
    const cut = text.slice(0, ASSISTANT_PROFILE_LIMITS.bio_in_prompt);
    const space = cut.lastIndexOf(' ');
    return `${(space > ASSISTANT_PROFILE_LIMITS.bio_in_prompt * 0.6 ? cut.slice(0, space) : cut).trim()}…`;
}

/**
 * Notes de mémoire lisibles : un tableau JSON peut venir de la base ou d'un
 * formulaire. Chaque note est bornée, les doublons écartés.
 * @param {unknown} value
 * @returns {Array<{id:string, note:string}>}
 */
export function normalizeMemoryNotes(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const notes = [];
    for (const entry of value) {
        if (!entry || typeof entry !== 'object') continue;
        const note = String(entry.note ?? '').trim().slice(0, ASSISTANT_MEMORY_LIMITS.note);
        if (!note) continue;
        const key = fold(note);
        if (seen.has(key)) continue;
        seen.add(key);
        notes.push({ id: typeof entry.id === 'string' ? entry.id : '', note });
        if (notes.length >= ASSISTANT_MEMORY_LIMITS.count) break;
    }
    return notes;
}

/**
 * Skills : procédures nommées que l'assistant charge à la demande. La consigne
 * ne porte que leur catalogue (`catalog_total`), et les instructions arrivent
 * dans la conversation seulement si le modèle les demande par `charger_skill` —
 * un skill que la demande ne concerne pas ne coûte alors rien.
 */
export function normalizeSkills(value) {
    if (!Array.isArray(value)) return [];
    return value
        .filter(skill => skill && typeof skill === 'object' && !Array.isArray(skill))
        .map((skill, index) => ({
            id: typeof skill.id === 'string' && skill.id.trim()
                ? skill.id.trim().slice(0, 80)
                : `skill-${index + 1}`,
            name: String(skill.name ?? '').trim().slice(0, ASSISTANT_SKILL_LIMITS.name),
            description: String(skill.description ?? '').trim().slice(0, ASSISTANT_SKILL_LIMITS.description),
            instructions: String(skill.instructions ?? '').trim().slice(0, ASSISTANT_SKILL_LIMITS.instructions)
        }))
        .filter(skill => skill.name && skill.instructions)
        .slice(0, ASSISTANT_SKILL_LIMITS.count);
}

/**
 * Coupe un texte sur un mot, avec une ellipse, pour tenir dans `room`
 * caractères sans couper au milieu d'un mot.
 * @param {string} text
 * @param {number} room
 */
function trimWords(text, room) {
    if (room <= 0) return '';
    if (text.length <= room) return text;
    const cut = text.slice(0, Math.max(0, room - 1));
    const space = cut.lastIndexOf(' ');
    const body = (space > 20 ? cut.slice(0, space) : cut).trimEnd();
    return body ? `${body}…` : '';
}

/**
 * Lignes du catalogue envoyé au modèle : nom et description, sans les
 * instructions — elles ne coûtent des tokens que si le modèle les demande par
 * `charger_skill`. Le budget est réparti à parts égales entre les skills
 * restants : un skill très décrit ne prive pas les suivants, et aucun skill ne
 * disparaît de la liste, ce qui le rendrait inchargeable.
 * @param {unknown} skills
 * @returns {string[]}
 */
export function skillCatalog(skills) {
    const list = normalizeSkills(skills);
    const lines = [];
    // Les sauts de ligne comptent dans la consigne : on les réserve d'abord.
    let remaining = Math.max(0, ASSISTANT_SKILL_LIMITS.catalog_total - Math.max(0, list.length - 1));
    for (let index = 0; index < list.length; index += 1) {
        const skill = list[index];
        const prefix = `- ${skill.name}`;
        const allowance = Math.max(0, Math.floor(remaining / (list.length - index)));
        const description = trimWords(skill.description.replace(/\s+/g, ' '), allowance - prefix.length - 3);
        const line = description ? `${prefix} : ${description}` : prefix;
        if (line.length > remaining) break;
        remaining -= line.length;
        lines.push(line);
    }
    return lines;
}

/**
 * Skill demandé, par son nom (ce que la consigne donne au modèle) ou par son
 * identifiant (page Réglages). Comparaison sans accent ni casse sur le nom.
 * @param {unknown} skills
 * @param {unknown} reference
 * @returns {{id:string, name:string, description:string, instructions:string}|null}
 */
export function skillInstructions(skills, reference) {
    const raw = String(reference ?? '').trim();
    if (!raw) return null;
    const list = normalizeSkills(skills);
    const wanted = fold(raw);
    return list.find(skill => skill.id === raw)
        ?? list.find(skill => fold(skill.name) === wanted)
        ?? null;
}

/** Un message d'outil est borné à 8 000 caractères par le serveur. */
const SKILL_RESULT_MAX_CHARS = 7_000;

/**
 * Coupe les instructions juste assez pour que le résultat JSON arrive entier
 * plutôt que tronqué au milieu par le serveur.
 * @param {{skill:string, description:string|null, instructions:string}} result
 */
function fitSkillResult(result) {
    const serialized = JSON.stringify(result);
    if (serialized.length <= SKILL_RESULT_MAX_CHARS) return result;
    const overflow = serialized.length - SKILL_RESULT_MAX_CHARS;
    const instructions = String(result.instructions ?? '');
    return { ...result, instructions: instructions.slice(0, Math.max(0, instructions.length - overflow)) };
}

/**
 * Réponse à un appel `charger_skill` : instructions du skill demandé, ou une
 * erreur explicite avec les noms connus. Rien n'est inventé ; un skill renommé
 * ou retiré entre-temps échoue proprement.
 * @param {unknown} skills
 * @param {unknown} reference - nom du skill (ou son identifiant)
 * @returns {{ok:boolean, result:Object}}
 */
export function skillCallResult(skills, reference) {
    const raw = String(reference ?? '').trim();
    if (!raw) return { ok: false, result: { erreur: 'Nom de skill manquant.' } };
    const skill = skillInstructions(skills, raw);
    if (!skill) {
        return {
            ok: false,
            result: {
                erreur: `Skill inconnu : ${raw}`,
                disponibles: normalizeSkills(skills).map(entry => entry.name)
            }
        };
    }
    return {
        ok: true,
        result: fitSkillResult({
            skill: skill.name,
            description: skill.description || null,
            instructions: skill.instructions
        })
    };
}

/**
 * Vérifie la saisie d'un skill avant enregistrement. L'identifiant reste celui
 * fourni : la page en crée un pour un nouveau skill.
 * @param {Object} input
 * @returns {{skill:{id:string,name:string,description:string,instructions:string}, errors:string[]}}
 */
export function validateSkill(input) {
    const raw = input && typeof input === 'object' ? input : {};
    const name = String(raw.name ?? '').trim();
    const description = String(raw.description ?? '').trim();
    const instructions = String(raw.instructions ?? '').trim();
    const errors = [];
    if (!name) errors.push('Donne un nom au skill.');
    if (name.length > ASSISTANT_SKILL_LIMITS.name) {
        errors.push(`Le nom dépasse ${ASSISTANT_SKILL_LIMITS.name} caractères.`);
    }
    if (description.length > ASSISTANT_SKILL_LIMITS.description) {
        errors.push(`La description dépasse ${ASSISTANT_SKILL_LIMITS.description} caractères.`);
    }
    if (!instructions) errors.push('Écris les instructions du skill.');
    if (instructions.length > ASSISTANT_SKILL_LIMITS.instructions) {
        errors.push(`Les instructions dépassent ${ASSISTANT_SKILL_LIMITS.instructions} caractères.`);
    }
    return {
        skill: {
            id: typeof raw.id === 'string' ? raw.id.trim() : '',
            name,
            description,
            instructions
        },
        errors
    };
}

