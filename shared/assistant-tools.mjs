// shared/assistant-tools.mjs — le catalogue d'outils de l'assistant, assemblé.
//
// Ce catalogue est la seule définition : la page Paramètres l'affiche, le Worker
// en tire les schémas envoyés au modèle, et `app/agent/tools/` porte l'exécution.
// Un groupe = un module ; ce fichier ne fait que les réunir, aplatir la liste et
// porter les notes courtes de l'index du mode code.

import { DOSSIERS_GROUP } from './assistant-tools-dossiers.mjs';
import { REFERENTIALS_GROUP } from './assistant-tools-referentiels.mjs';
import { WRITES_GROUP } from './assistant-tools-ecritures.mjs';
import { INTERFACE_GROUP } from './assistant-tools-interface.mjs';
import { PERSONAL_GROUP } from './assistant-tools-personnel.mjs';

export const ASSISTANT_TOOL_GROUPS = Object.freeze([
    DOSSIERS_GROUP,
    REFERENTIALS_GROUP,
    WRITES_GROUP,
    INTERFACE_GROUP,
    PERSONAL_GROUP
]);

/** Tous les outils à plat, dans l'ordre des groupes. */
export const ASSISTANT_TOOLS = Object.freeze(
    ASSISTANT_TOOL_GROUPS.flatMap(group => group.tools.map(tool => ({ ...tool, group: group.id })))
);

/**
 * Notes de l'index du mode code : trois à six mots par outil, la règle utile
 * quand il y en a une. Elles remplacent les notes longues de la page Paramètres,
 * qui coûtaient 1 659 tokens à chaque tour. Le détail complet se demande avec
 * `findduo.aide('outil')` dans le script, hors conversation.
 */
export const ASSISTANT_INDEX_NOTES = Object.freeze({
    lister_dossiers: 'liste filtrable, tri, pagination',
    lister_credits: 'une ligne par offre bancaire',
    lister_emprunteurs: 'fiches clients et leurs dossiers',
    chercher_dans_base: 'recherche large : noms, pièces',
    indicateurs_tableau_de_bord: 'chiffres d’une période',
    synthese_commissions: 'totaux de commissions',
    detail_dossier: 'demande, offres, commissions',
    resume_pieces_dossier: 'pièces d’un dossier, d’un client, ou cherchées par libellé',
    manquants_dossier: 'pièces et mois manquants',
    lire_piece: 'texte et faits d’une pièce',
    chercher_emprunteur: 'nom, téléphone, identifiant',
    creer_emprunteur: 'client seul, sans dossier',
    modifier_emprunteur: 'champ par champ, vide efface',
    supprimer_emprunteur: 'définitif, nom exigé',
    chronologie_dossier: 'vie du dossier, dans l’ordre',
    resume_evenements: 'activité récente du compte',
    mon_organisation: 'entreprise, rôle, membres',
    referentiels: 'statuts, priorités, conseillers',
    lister_types_credit: 'hiérarchie et documents requis',
    lister_types_documents: 'catalogue des pièces',
    lister_banques: 'partenaires et activation',
    lister_offres_dossier: 'offres et offre_id',
    gerer_conseiller: 'ajouter, renommer, supprimer',
    gerer_type_credit: 'créer, modifier, supprimer',
    gerer_document_requis: 'checklist d’un type',
    gerer_type_document: 'libellé, validité, activation',
    gerer_banque: 'fiche du partenaire',
    maj_statut_dossier: 'statut du pipeline',
    maj_priorite_dossier: 'priorité couleur',
    maj_statut_piece: 'statut ; une pièce expirée refuse',
    creer_dossier: 'client existant ou nouveau',
    modifier_dossier: 'demande, conseiller, note',
    commenter_dossier: 'note signée Assistant IA',
    planifier_dossier: 'prochaine action et échéance',
    supprimer_dossier: 'définitif, nom exigé',
    gerer_offre: 'ajouter, modifier, accepter',
    gerer_piece: 'ajouter, modifier, supprimer',
    renommer_pieces: 'renommage en lot',
    deposer_pieces: 'archive reçue → pièces du dossier',
    gerer_liaison_entreprise: 'lier, délier entreprise/particulier',
    ui_open_dossier: 'ouvre la fiche du dossier',
    ui_open_client: 'ouvre la fiche client',
    ui_ouvrir_document: 'lecteur d’une pièce',
    ui_ouvrir_banque: 'fiche du partenaire',
    ui_close_fiche: 'referme la fiche',
    ui_close_menu: 'referme le menu',
    ui_nouvelle_conversation: 'sur demande explicite',
    ui_set_view: 'ouvre une page du menu',
    ui_controler_dossiers: 'vue, filtres, colonnes, totaux',
    ui_controler_tableau_de_bord: 'période et graphique',
    memoire: 'préférences de travail',
    demander_precision: 'pose une question à choix ; la carte attend',
    mon_profil: 'profil du compte connecté',
    historique_conversations: 'conversations passées'
});
