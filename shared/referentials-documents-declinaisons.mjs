// shared/referentials-documents-declinaisons.mjs
//
// Déclinaisons d'un type de document : une forme est un type à part entière
// (même code, même schéma, même checklist) rattaché à son principal. Fusionné
// dans `referentials-documents.mjs`, avec les sources et les vérifications.
//
// Un type a parfois plusieurs formes, et le dossier doit dire laquelle : le
// registre du commerce est un extrait modèle 7 « personne physique »,
// « personne morale », ou l'équivalent du registre central pour une société
// étrangère ou un groupement.
// Clé = code du type principal ; valeur = les formes, dans l'ordre d'affichage.
// La base les porte dans borrower_document_kinds (`parent_code`,
// `variante_code`).

/** Formes connues d'un type, dans l'ordre d'affichage. */
export const DOCUMENT_TYPE_VARIANTS = {
    enterprise_trade_register: [
        { code: 'physique', label: 'Personne physique' },
        { code: 'morale', label: 'Personne morale' },
        { code: 'etranger', label: 'Société étrangère ou groupement' }
    ]
};

/**
 * Déclinaisons connues d'un type, ou tableau vide.
 * @param {string} code
 * @returns {{code: string, label: string}[]}
 */
export function documentTypeVariants(code) {
    return DOCUMENT_TYPE_VARIANTS[code] ?? [];
}

/** Une forme porte-t-elle un code de déclinaison connu pour son parent ? */
export function isDocumentVariantOf(code, varianteCode) {
    return documentTypeVariants(code).some(variante => variante.code === varianteCode);
}
