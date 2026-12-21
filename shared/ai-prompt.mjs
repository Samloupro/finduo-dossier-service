// shared/ai-prompt.mjs — consignes d'extraction d'une pièce.
//
// Une seule définition, lue par scripts/index-documents.mjs (indexation locale)
// et par le Worker `/api/ai/extract` (ré-analyse en ligne). Le texte est figé
// ici pour que les deux chemins produisent la même analyse.

export const EXTRACTION_PROMPT = `Tu indexes les pièces d'un dossier de crédit au Maroc pour un conseiller.
Analyse les images et réponds UNIQUEMENT par un objet JSON valide, sans texte autour, sans balise de code.

Schéma exact :
{
  "type_document": "relevé bancaire | RIB | CIN | passeport | carte grise | bulletin de paie | bilan | liasses fiscales | statuts | contrat | facture | attestation | plan cadastral | titre de propriété | autre",
  "titulaire": "nom complet ou raison sociale tel qu'écrit, ou null",
  "identifiant": "numéro de compte, CIN, ICE, RC, châssis, numéro de facture, selon le document, ou null",
  "emetteur": "banque, administration ou société émettrice, ou null",
  "date_document": "AAAA-MM-JJ — date de délivrance imprimée par l'émetteur (cachet, signature, en-tête), ou null",
  "date_validite": "AAAA-MM-JJ — date de validité explicitement imprimée sur la pièce, ou null",
  "periode_debut": "AAAA-MM-JJ ou null",
  "periode_fin": "AAAA-MM-JJ ou null",
  "montants": [{ "libelle": "court", "valeur": 0, "devise": "MAD" }],
  "texte": "transcription fidèle et compacte du contenu utile en markdown, 400 mots maximum. Reprends les libellés, les dates et les chiffres réels. Aucune invention.",
  "resume": "2 à 3 phrases factuelles en français",
  "faits_cles": ["faits vérifiables courts, chiffrés quand c'est possible"],
  "anomalies": ["incohérence, date dépassée, pièce au nom d'un tiers, zone illisible"],
  "champs_incertains": ["nom du champ si la lecture est douteuse"],
  "lisible": true,
  "champs": { "identification": { "denomination": "…" }, "montants": { "capital": 0 } }
}

Règles :
- "titulaire" est la personne ou la société qui possède la pièce, jamais une adresse ni une forme juridique seule : carte grise → champ Propriétaire ; RIB ou relevé → titulaire du compte ; CIN ou passeport → nom et prénom ; facture → client ; bulletin de paie → salarié. Si le titulaire n'apparaît pas sur les images fournies, mets null.
- "date_document" est la date de délivrance de la pièce, jamais la date d'un événement qu'elle raconte. Cherche-la systématiquement : en-tête, cachet de l'administration, signature, mention « fait le », « délivré le », « copie certifiée le ». Un RC, une attestation fiscale, un RIB sans date de délivrance ne permettent pas de savoir si la pièce est encore valable : si aucune date n'est imprimée, mets null et écris-le dans champs_incertains.
- "date_validite" seulement quand la pièce porte une échéance écrite (CIN, permis, autorisation, attestation valable jusqu'au).
- Un document scanné mal cadré reste lisible=false mais tu transcris ce que tu vois.
- Ne devine jamais un chiffre : si un montant est flou, mets-le dans champs_incertains.
- Ne qualifie une date de « future » ou « dépassée » qu'en la comparant à la date du jour fournie plus bas.
- Si la pièce est au nom d'une personne différente du dossier, signale-le dans anomalies.`;

/**
 * Bloc de consignes propre au type de pièce (champs attendus, catégories).
 * @param {Object|null} schema - Ligne `borrower_document_kinds` adaptée.
 * @param {string|null} fallbackKind - Libellé quand aucun schéma n'est trouvé.
 * @param {{fieldCategories?:Map<string,string>, categoryLabels?:Array<{code:string,libelle:string}>}|null} index
 * @returns {string}
 */
export function buildSchemaPrompt(schema, fallbackKind, index) {
    if (!schema) {
        return `Pièce attendue dans la checklist : ${fallbackKind ?? 'inconnue'}`;
    }
    const champs = schema.champs?.champs ?? {};
    const entries = Object.entries(champs);
    if (entries.length === 0) {
        return `Type de document attendu : « ${schema.libelle} ». Mets "type_document" exactement à "${schema.type_code}".`;
    }

    const labels = new Map((index?.categoryLabels ?? []).map(row => [row.code, row.libelle]));
    const order = (index?.categoryLabels ?? []).map(row => row.code);
    const grouped = new Map();
    for (const [name, field] of entries) {
        const code = index?.fieldCategories?.get(name) ?? 'identification';
        if (!grouped.has(code)) grouped.set(code, []);
        grouped.get(code).push([name, field]);
    }
    const codes = [...grouped.keys()].sort((a, b) => {
        const posA = order.indexOf(a);
        const posB = order.indexOf(b);
        return (posA === -1 ? 99 : posA) - (posB === -1 ? 99 : posB);
    });

    const example = codes
        .map(code => `  "${code}": { ${grouped.get(code).slice(0, 2).map(([name]) => `"${name}": …`).join(', ')} }`)
        .join(',\n');

    const detail = codes.map(code => {
        const lines = grouped.get(code).map(([name, field]) => {
            const type = field.type ?? 'string';
            const required = field.obligatoire ? 'obligatoire' : 'facultatif';
            const description = field.description ? ` — ${field.description}` : '';
            return `  - ${name} (${type}, ${required})${description}`;
        });
        return `- ${code} — ${labels.get(code) ?? code}\n${lines.join('\n')}`;
    }).join('\n');

    return [
        `Type de document attendu : « ${schema.libelle} ».`,
        `Mets "type_document" exactement à "${schema.type_code}".`,
        `Renseigne "champs" comme un objet rangé par catégorie, une clé par catégorie :\n{\n${example}\n}`,
        `Champs attendus, par catégorie :\n${detail}`,
        `Omets une catégorie entière si aucun de ses champs n'apparaît sur les images.`,
        schema.consigne ? `Consigne de vigilance : ${schema.consigne}` : ''
    ].filter(Boolean).join('\n');
}
