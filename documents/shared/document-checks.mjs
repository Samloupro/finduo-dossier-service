// scripts/lib/checks.mjs — contrôles déterministes, sans appel de modèle.
//
// Ces vérifications attrapent une partie des valeurs inventées sans rien
// demander à l'IA : une clé RIB se recalcule, une date de délivrance ne peut pas
// être future, une validité dépassée se compare. Elles ne suppriment jamais une
// donnée : elles ajoutent une ligne à `anomalies`, que le conseiller relit.

const DIGITS_ONLY = /^\d+$/;

export const digitsOf = value => String(value ?? '').replace(/\D/g, '');

// Clé du RIB marocain : 24 chiffres, les deux derniers valent
// 97 − ((22 premiers × 100) mod 97).
export function ribKeyValid(digits) {
    const clean = digitsOf(digits);
    if (!DIGITS_ONLY.test(clean) || clean.length !== 24) return null;
    const body = BigInt(clean.slice(0, 22));
    const expected = Number(97n - ((body * 100n) % 97n));
    return expected === Number(clean.slice(22));
}

const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isRib = label => /rib|identite bancaire|bank_identity|bank_identity/i.test(String(label ?? ''));

export function checkExtraction({ parsed, typeDocument = null, today = new Date().toISOString().slice(0, 10) } = {}) {
    const anomalies = [];
    const identifiant = parsed?.identifiant;
    const digits = digitsOf(identifiant);

    // Un RIB sans clé valide est presque toujours une lecture fausse : on le
    // signale sans le corriger, parce qu'aucune règle ne dit lequel des 24
    // chiffres est faux.
    if (isRib(typeDocument) || isRib(parsed?.type_document) || digits.length === 24) {
        const verdict = ribKeyValid(digits);
        if (verdict === false) {
            anomalies.push(`Clé du RIB incohérente avec le numéro ${identifiant} (contrôle mod 97)`);
        }
    }

    const delivrance = parsed?.date_document;
    if (isDate(delivrance) && delivrance > today) {
        anomalies.push(`Date de délivrance ${delivrance} postérieure à aujourd’hui (${today})`);
    }

    const validite = parsed?.date_validite;
    if (isDate(validite) && validite < today) {
        anomalies.push(`Date de validité ${validite} dépassée (aujourd’hui ${today})`);
    }

    const debut = parsed?.periode_debut;
    const fin = parsed?.periode_fin;
    if (isDate(debut) && isDate(fin) && debut > fin) {
        anomalies.push(`Période incohérente : début ${debut} après fin ${fin}`);
    }

    return anomalies;
}

// Fusionne les anomalies du modèle et celles des contrôles, sans doublon.
export function mergeAnomalies(fromModel, fromChecks, max = 20) {
    const merged = [];
    const seen = new Set();
    for (const entry of [...(Array.isArray(fromModel) ? fromModel : []), ...fromChecks]) {
        const text = String(entry ?? '').trim();
        if (!text || seen.has(text)) continue;
        seen.add(text);
        merged.push(text);
    }
    return merged.slice(0, max);
}
