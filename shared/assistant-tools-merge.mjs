// shared/assistant-tools-merge.mjs
//
// Le PDF complet d'un dossier : le générer (assemblage + rangement dans le
// récapitulatif) ou rendre le lien du récapitulatif déjà présent.
//
// Ces deux outils sont rangés dans le groupe « Dossiers » par
// `assistant-tools-dossiers.mjs`, mais déclarés ici pour que ce module reste
// sous le budget de lecture.

export const MERGE_TOOLS = Object.freeze([
    {
        name: 'generer_merge_dossier',
        label: 'Générer le PDF complet du dossier',
        mode: 'ecriture',
        note: 'Toutes les pièces en un PDF, rangé dans le récapitulatif, lien signé',
        parameters: {
            type: 'object',
            properties: {
                dossier_id: { type: 'string', description: 'Identifiant du dossier.' }
            },
            required: ['dossier_id'],
            additionalProperties: false
        }
    },
    {
        name: 'telecharger_merge_dossier',
        label: 'Lien du PDF déjà généré',
        mode: 'lecture',
        note: 'Lien signé vers le récapitulatif existant, sans relancer l’assemblage',
        parameters: {
            type: 'object',
            properties: {
                dossier_id: { type: 'string', description: 'Identifiant du dossier.' }
            },
            required: ['dossier_id'],
            additionalProperties: false
        }
    }
]);
