// shared/assistant-returns-read.mjs — forme du retour des outils de lecture.
//
// Le mode code déstructure la réponse d'un outil au lieu de la lire en texte :
// ces formes sont la pièce qui le rend fiable, et elles ne partent que si le
// script les demande. Les écritures et l'interface sont dans
// `assistant-returns-write.mjs`.

export const READ_TOOL_RETURNS = Object.freeze({
    lister_dossiers: {
        total: 'number',
        debut: 'number',
        montant_recherche: 'number',
        dossiers: {
            dossier_id: 'string',
            emprunteur: 'string',
            type: 'string|null',
            credit: 'string',
            statut: 'string',
            priorite: 'string',
            montant: 'number',
            ville: 'string|null',
            conseiller: 'string|null',
            telephone: 'string|null',
            cree_le: 'string|null',
            pieces: 'string|null',
            banques: 'array',
            preteur: 'string|null'
        },
        suivant: 'number|null'
    },
    lister_credits: {
        total: 'number',
        montant_propose_total: 'number',
        lignes: 'array',
        suivant: 'number|null'
    },
    lister_emprunteurs: {
        total: 'number',
        emprunteurs: {
            emprunteur_id: 'string',
            nom: 'string',
            prenom: 'string|null',
            type: 'string',
            ville: 'string|null',
            telephone: 'string|null',
            contact_telephone: 'string|null',
            gerant: 'string|null',
            gerant_telephone: 'string|null',
            identifiant: 'string|null',
            secteur: 'string|null',
            nb_dossiers: 'number',
            dernier_dossier: 'object|null'
        }
    },
    chercher_emprunteur: {
        total: 'number',
        approximatif: 'boolean',
        emprunteurs: {
            emprunteur_id: 'string',
            nom: 'string',
            prenom: 'string|null',
            type: 'string',
            ville: 'string|null',
            telephone: 'string|null',
            contact_telephone: 'string|null',
            gerant: 'string|null',
            gerant_telephone: 'string|null',
            identifiant: 'string|null',
            secteur: 'string|null',
            correspondance: 'number',
            nb_dossiers: 'number',
            dernier_dossier: 'object|null'
        }
    },
    chercher_dans_base: {
        sections: 'array',
        pieces: 'array',
        consigne: 'string'
    },
    detail_dossier: {
        demande: {
            objet: 'string',
            montant: 'number',
            apport: 'number',
            duree_mois: 'number',
            note: 'string|null'
        },
        emprunteur: {
            id: 'string|null',
            nom: 'string',
            type: 'string|null',
            ville: 'string|null',
            telephone: 'string|null'
        },
        commissions: {
            total: 'number',
            agence: 'number',
            interne: 'number'
        },
        offres: {
            offre_id: 'string',
            banque: 'string',
            banque_code: 'string',
            montant: 'number',
            duree_mois: 'number|null',
            taux: 'number',
            statut: 'string'
        }
    },
    resume_pieces_dossier: {
        dossiers: 'array',
        pieces: 'array',
        recherche: 'string',
        total: 'number',
        consigne: 'string',
        variantes: 'le retour dépend des arguments : par dossier → dossiers[].pieces[] ; pièce nommée → pieces[] ; plusieurs dossiers → dossiers[]'
    },
    manquants_dossier: {
        dossier_id: 'string',
        emprunteur: 'string',
        credit: 'string',
        statut: 'string',
        pieces_stats: 'object',
        nb_manquants: 'number',
        manquants: 'array',
        message_client: 'string'
    },
    lire_piece: {
        analyse: 'object',
        pages: 'number',
        type_document: 'string',
        titulaire: 'string',
        date_document: 'string',
        resume: 'string',
        faits_cles: 'array',
        anomalies: 'array',
        extrait: 'string'
    },
    lister_banques: {
        total: 'number',
        banques: 'array',
        suivant: 'number|null'
    },
    lister_offres_dossier: {
        dossier_id: 'string',
        offres: 'array'
    },
    synthese_commissions: {
        devise: 'string',
        nb_dossiers: 'number',
        commission_totale: 'number',
        part_bureau: 'number',
        part_interne: 'number',
        avance: 'number',
        reste_a_payer: 'number',
        regroupement: 'string',
        lignes: 'array',
        non_retenues: 'object'
    },
    indicateurs_tableau_de_bord: {
        periode: 'object',
        dossiers_periode: 'number',
        indicateurs: 'object',
        commissions: 'object'
    },
    lister_types_credit: {
        total: 'number',
        types: 'array',
        suivant: 'number|null'
    },
    lister_types_documents: {
        total: 'number',
        types: 'array',
        suivant: 'number|null'
    },
    chronologie_dossier: {
        dossier_id: 'string',
        evenements: 'array'
    },
    resume_evenements: {
        evenements: 'array'
    },
    telecharger_merge_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        lien: 'string',
        document_id: 'string',
        validite_lien: 'string'
    },
    mon_organisation: {
        organisation_id: 'string',
        nom: 'string',
        secteur: 'string',
        role: 'string',
        membres_actifs: 'number',
        dossiers_visibles: 'number'
    },

    /* --------------------------------------------------- écritures clients */
});
