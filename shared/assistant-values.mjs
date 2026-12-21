// shared/assistant-values.mjs — les deux conversions de valeur que partagent
// les réglages et les skills : un nombre ramené dans ses bornes, une liste de
// textes nettoyée. Une seule définition, sinon deux bornes finissent par
// diverger.

export function clampNumber(value, { min, max }, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
}

/** Liste de textes nettoyée, sans doublon ni vide. */
export function cleanList(value, fallback) {
    if (!Array.isArray(value)) return [...fallback];
    const cleaned = value
        .filter(item => typeof item === 'string')
        .map(item => item.trim())
        .filter(Boolean);
    return cleaned.length > 0 ? [...new Set(cleaned)] : [...fallback];
}
