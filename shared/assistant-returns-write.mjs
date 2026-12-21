// shared/assistant-returns-write.mjs — forme du retour des écritures et de
// l'interface. Voir `assistant-returns-read.mjs` pour la règle.

export const WRITE_TOOL_RETURNS = Object.freeze({
    creer_emprunteur: {
        ok: 'boolean',
        emprunteur_id: 'string',
        nom: 'string',
        type: 'string'
    },
    modifier_emprunteur: {
        ok: 'boolean',
        emprunteur_id: 'string',
        nom: 'string',
        champs: 'array'
    },
    supprimer_emprunteur: {
        ok: 'boolean',
        supprime: 'object'
    },
    gerer_liaison_entreprise: {
        ok: 'boolean',
        liaison: 'object',
        delie: 'object',
        variantes: 'lier et modifier → liaison {entreprise_id, particulier_id, gerant, associe, participation} ; delier → delie {entreprise_id, particulier_id}'
    },

    /* -------------------------------------------------- écritures dossiers */

    creer_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        emprunteur_id: 'string',
        emprunteur: 'string',
        credit: 'string',
        statut: 'string',
        priorite: 'string',
        montant: 'number',
        apport: 'number',
        duree_mois: 'number'
    },
    modifier_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        champs: 'array'
    },
    supprimer_dossier: {
        ok: 'boolean',
        supprime: 'object'
    },
    maj_statut_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        statut: 'string'
    },
    maj_priorite_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        priorite: 'string'
    },
    maj_statut_piece: {
        ok: 'boolean',
        dossier_id: 'string',
        piece_id: 'string',
        nom: 'string',
        statut: 'string',
        pieces_recues: 'number'
    },
    commenter_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        emprunteur: 'string',
        evenement_id: 'string',
        message: 'string'
    },
    planifier_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        emprunteur: 'string',
        prochaine_action: 'string',
        echeance: 'string'
    },

    /* -------------------------------------------------- offres et pièces */

    gerer_offre: {
        ok: 'boolean',
        offre: 'object',
        acceptee: 'object',
        supprimee: 'object',
        commission: 'object|null',
        avertissement: 'string|null',
        note: 'string',
        variantes: 'une seule des quatre clés d’objet est présente selon l’action'
    },
    gerer_piece: {
        ok: 'boolean',
        piece_id: 'string',
        nom: 'string',
        categorie: 'string|null',
        dossier_id: 'string',
        supprimee: 'object'
    },
    deposer_pieces: {
        ok: 'boolean',
        dossier_id: 'string',
        emprunteur: 'string|null',
        demandees: 'number',
        deposees: 'number',
        pieces: {
            fichier: 'string',
            ok: 'boolean',
            piece_id: 'string|null',
            piece: 'string|null',
            nom_fichier: 'string|null',
            erreurs: 'array'
        }
    },
    renommer_pieces: {
        ok: 'boolean',
        dossier_id: 'string',
        demandees: 'number',
        renommees: 'number',
        pieces: 'array'
    },

    /* ------------------------------------------------------- référentiels */

    referentiels: {
        statuts: 'array',
        statuts_piece: 'array',
        types_emprunteur: 'array',
        statuts_type_credit: 'array',
        priorites: 'array',
        conseillers: 'array',
        categories_credit: 'array',
        categories_documents: 'array',
        categories_banques: 'array',
        types_credit: 'array'
    },
    gerer_conseiller: {
        ok: 'boolean',
        action: 'string',
        conseiller_id: 'string',
        nom: 'string',
        telephone: 'string|null',
        ancien_nom: 'string|null',
        supprime: 'string|null',
        dossiers_detaches: 'number',
        remarque: 'string|null',
        deja: 'boolean'
    },
    gerer_type_credit: {
        ok: 'boolean',
        action: 'string',
        credit_type_id: 'string',
        titre: 'string',
        categorie: 'string',
        sous_categorie: 'string',
        statut: 'string',
        champs: 'array',
        supprime: 'string|null'
    },
    gerer_document_requis: {
        ok: 'boolean',
        action: 'string',
        credit_type_id: 'string',
        document_id: 'string',
        type_document: 'string',
        categorie: 'string',
        obligatoire: 'boolean',
        supprime: 'string|null'
    },
    gerer_type_document: {
        ok: 'boolean',
        action: 'string',
        code: 'string',
        champs: 'array',
        libelle_enregistre: 'string',
        libelle_affiche: 'string',
        actif: 'boolean',
        remarque: 'string|null'
    },
    gerer_banque: {
        ok: 'boolean',
        action: 'string',
        banque_id: 'string',
        nom: 'string',
        categorie: 'string',
        active: 'boolean',
        supprime: 'string|null'
    },

    /* --------------------------------------------------------- interface */

    ui_open_dossier: { ok: 'boolean', ouvert: 'string' },
    ui_open_client: { ok: 'boolean', ouvert: 'string' },
    ui_ouvrir_banque: { ok: 'boolean', banque: 'string', offres: 'number' },
    ui_ouvrir_document: { ok: 'boolean', piece: 'string', fichiers: 'number' },
    ui_close_fiche: { ok: 'boolean', ferme: 'boolean' },
    ui_close_menu: { ok: 'boolean', ferme: 'boolean', note: 'string' },
    ui_nouvelle_conversation: { ok: 'boolean', nouvelle: 'boolean', note: 'string' },
    ui_set_view: { ok: 'boolean', vue: 'string', page: 'string' },
    ui_controler_dossiers: {
        variantes: 'rend le patch appliqué par l’écran : { ok, vue?, filtres?, colonnes?, … }. Les clés dépendent de ce qui a été demandé.'
    },
    ui_controler_tableau_de_bord: {
        variantes: 'rend le patch appliqué par l’écran : { ok, periode?, types?, regroupement?, … }.'
    },

    /* ------------------------------------------------- mémoire et compte */

    memoire: {
        total: 'number',
        notes: 'array',
        ok: 'boolean',
        memoire: 'object',
        supprime: 'string',
        variantes: 'lister → { total, notes[] } ; ajouter → { ok, memoire } ; supprimer → { ok, supprime }'
    },
    demander_precision: {
        ok: 'boolean',
        repondu: 'boolean',
        reponses: 'array',
        note: 'string',
        variantes: 'réponse donnée → reponses[] ; carte close sans réponse → repondu:false'
    },
    mon_profil: {
        nom: 'string',
        prenom: 'string',
        email: 'string',
        role: 'object',
        bio: 'string',
        organisation: 'object|null',
        compte_depuis: 'string',
        champs_enregistres: 'string'
    },
    historique_conversations: {
        ok: 'boolean',
        total: 'number',
        conversations: 'array',
        requete: 'string',
        resultats: 'array',
        conversation: 'object',
        note: 'string|null',
        variantes: 'lister → conversations[] ; chercher → resultats[] ; lire → conversation'
    },
    generer_merge_dossier: {
        ok: 'boolean',
        dossier_id: 'string',
        pages: 'number',
        remplace: 'boolean',
        lien: 'string',
        validite_lien: 'string'
    }
});
