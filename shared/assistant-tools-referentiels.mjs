// shared/assistant-tools-referentiels.mjs
//
// Référentiels : types de crédit, types de documents, banques partenaires. Trois listes fermées que le modèle peut lire et tenir à jour.
//
// Le catalogue complet, ses notes d'index et la liste à plat vivent dans
// `assistant-tools.mjs`. Un outil s'ajoute ici, dans son groupe.
//
// `mode` : `lecture` lit, `ecriture` modifie la base (retiré en lecture seule),
// `interface` agit sur l'écran sans écrire en base. `parameters` est le schéma
// JSON publié au modèle.

import { BORROWER_TYPES, CREDIT_TYPE_STATUSES, DOCUMENT_CATEGORIES, PARTNER_CATEGORIES } from './referentials.mjs';

export const REFERENTIALS_GROUP = Object.freeze(
    {
        id: 'referentiels',
        label: 'Référentiels',
        tools: Object.freeze([
            {
                name: 'mon_organisation',
                label: 'Mon entreprise',
                mode: 'lecture',
                note: 'Nom et identifiant de l’organisation du compte, rôle, membres actifs (administrateurs seulement), dossiers visibles',
                parameters: { type: 'object', properties: {}, additionalProperties: false }
            },
            {
                name: 'referentiels',
                label: 'Référentiels',
                mode: 'lecture',
                note: 'Statuts de dossier et de pièce, priorités, conseillers, catégories, types de crédit, types d’emprunteur',
                parameters: { type: 'object', properties: {}, additionalProperties: false }
            },
            {
                name: 'lister_types_credit',
                label: 'Types de crédit détaillés',
                mode: 'lecture',
                note: 'Catégories, sous-catégories, statut, documents requis et nombre de dossiers par type',
                parameters: {
                    type: 'object',
                    properties: {
                        texte: { type: 'string', description: 'Filtre sur le titre du type, de la sous-catégorie ou de la catégorie' },
                        categorie: { type: 'string', description: 'Catégorie : code ou titre (Entreprise, Particuliers…)' },
                        sous_categorie: { type: 'string', description: 'Sous-catégorie : code ou titre' },
                        avec_documents: { type: 'boolean', description: 'Joindre les pièces exigées par chaque type' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang du premier type rendu' },
                        limite: { type: 'integer', minimum: 1, maximum: 60, description: 'Vingt types par défaut' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'lister_types_documents',
                label: 'Types de documents',
                mode: 'lecture',
                note: 'Code, libellé, catégorie, type d’emprunteur, validité, alias, activation',
                parameters: {
                    type: 'object',
                    properties: {
                        texte: { type: 'string', description: 'Filtre sur le libellé, le code ou un alias' },
                        categorie: { type: 'string', enum: DOCUMENT_CATEGORIES.map(category => category.code), description: 'Famille de la page Types de documents' },
                        actif: { type: 'boolean', description: 'false pour ne voir que les types désactivés' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang du premier type rendu' },
                        limite: { type: 'integer', minimum: 1, maximum: 80, description: 'Quarante types par défaut' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'lister_banques',
                label: 'Banques partenaires',
                mode: 'lecture',
                note: 'Code, catégorie, groupe, spécialité, site, activation ; filtre et pagination',
                parameters: {
                    type: 'object',
                    properties: {
                        recherche: { type: 'string', description: 'Filtre sur le nom, le code, le groupe ou la spécialité' },
                        categorie: { type: 'string', enum: PARTNER_CATEGORIES, description: 'Catégorie de la banque' },
                        actif: { type: 'boolean', description: 'false pour ne voir que les banques désactivées' },
                        banque: { type: 'string', description: 'Code ou nom : rend la fiche complète, réseaux et types de dossiers compris' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang de la première banque rendue' },
                        limite: { type: 'integer', minimum: 1, maximum: 60, description: 'Vingt banques par défaut' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'lister_offres_dossier',
                label: 'Lister les offres',
                mode: 'lecture',
                note: 'Avec leur offre_id et leurs conditions',
                parameters: {
                    type: 'object',
                    properties: { dossier_id: { type: 'string' } },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_conseiller',
                label: 'Gérer un apporteur d’affaires',
                mode: 'ecriture',
                note: 'Ajouter, renommer, changer le téléphone ou supprimer ; un apporteur d’affaires supprimé détache ses dossiers',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['ajouter', 'renommer', 'modifier', 'supprimer'] },
                        conseiller_id: { type: 'string', description: 'Identifiant rendu par referentiels, pour renommer, modifier ou supprimer' },
                        nom: { type: 'string', description: 'Nom de l’apporteur d’affaires, pour ajouter ou renommer' },
                        telephone: { type: 'string', description: 'Téléphone, pour ajouter ou modifier ; une chaîne vide l’efface' },
                        confirmation: { type: 'string', description: 'Pour supprimer : le nom exact de l’apporteur d’affaires' }
                    },
                    required: ['action'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_type_credit',
                label: 'Gérer un type de crédit',
                mode: 'ecriture',
                note: 'Créer, modifier ou supprimer ; suppression refusée si des dossiers l’utilisent',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['creer', 'modifier', 'supprimer'] },
                        credit_type_id: { type: 'string', description: 'Identifiant du type, pour modifier ou supprimer' },
                        titre: { type: 'string', description: 'Titre du type de crédit' },
                        description: { type: 'string', description: 'Description libre du type' },
                        categorie: { type: 'string', description: 'Catégorie existante : code ou titre' },
                        sous_categorie: { type: 'string', description: 'Sous-catégorie existante : code ou titre ; créée sous la catégorie si elle manque' },
                        statut: { type: 'string', enum: CREDIT_TYPE_STATUSES, description: 'active ou inactive' },
                        confirmation: { type: 'string', description: 'Pour supprimer : le titre exact du type' }
                    },
                    required: ['action'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_document_requis',
                label: 'Gérer une pièce exigée',
                mode: 'ecriture',
                note: 'Ajouter, modifier ou supprimer une pièce dans la checklist d’un type de crédit',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['ajouter', 'modifier', 'supprimer'] },
                        credit_type_id: { type: 'string', description: 'Identifiant du type de crédit' },
                        document_id: { type: 'string', description: 'Identifiant de la pièce exigée, pour modifier ou supprimer' },
                        kind_code: { type: 'string', description: 'Code du type de document : voir lister_types_documents' },
                        categorie: { type: 'string', description: 'Catégorie de la checklist ; créée si elle manque' },
                        description: { type: 'string', description: 'Précision affichée sous la pièce' },
                        obligatoire: { type: 'boolean', description: 'Pièce obligatoire, vrai par défaut' },
                        confirmation: { type: 'string', description: 'Pour supprimer : le libellé exact de la pièce' }
                    },
                    required: ['action', 'credit_type_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_type_document',
                label: 'Gérer un type de document',
                mode: 'ecriture',
                note: 'Modifier, activer ou désactiver ; jamais le schéma d’extraction',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['modifier', 'activer', 'desactiver'] },
                        code: { type: 'string', description: 'Code du type de document, tel que rendu par lister_types_documents' },
                        libelle: { type: 'string', description: 'Libellé ; sans effet quand le catalogue partagé porte déjà ce code' },
                        categorie: { type: 'string', enum: DOCUMENT_CATEGORIES.map(category => category.code), description: 'Famille du type' },
                        type_emprunteur: { type: 'string', enum: BORROWER_TYPES, description: 'Entreprise ou Particulier' },
                        validite_mois: { type: 'integer', minimum: 1, maximum: 600, description: 'Durée de validité en mois' },
                        alias: { type: 'array', items: { type: 'string' }, maxItems: 20, description: 'Autres libellés reconnus au scan' },
                        actif: { type: 'boolean', description: 'Activation du type' }
                    },
                    required: ['action', 'code'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_banque',
                label: 'Gérer une banque partenaire',
                mode: 'ecriture',
                note: 'Créer, modifier, activer ou supprimer ; suppression refusée si des offres existent',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['creer', 'modifier', 'activer', 'desactiver', 'supprimer'] },
                        banque: { type: 'string', description: 'Code ou nom de la banque, pour modifier, activer, désactiver ou supprimer' },
                        code: { type: 'string', description: 'Code unique de la nouvelle banque, à la création' },
                        nom: { type: 'string', description: 'Nom de la banque' },
                        categorie: { type: 'string', enum: PARTNER_CATEGORIES, description: 'Catégorie de la banque' },
                        groupe: { type: 'string', description: 'Groupe bancaire ou actionnariat' },
                        specialite: { type: 'string', description: 'Spécialité en une phrase' },
                        types_dossiers: { type: 'array', items: { type: 'string' }, maxItems: 20, description: 'Types de dossiers acceptés' },
                        site_web: { type: 'string', description: 'Adresse du site' },
                        linkedin_url: { type: 'string', description: 'Page LinkedIn' },
                        facebook_url: { type: 'string', description: 'Page Facebook' },
                        instagram_url: { type: 'string', description: 'Page Instagram' },
                        x_url: { type: 'string', description: 'Compte X' },
                        youtube_url: { type: 'string', description: 'Chaîne YouTube' },
                        ordre_affichage: { type: 'integer', minimum: 0, description: 'Rang d’affichage dans les listes' },
                        est_actif: { type: 'boolean', description: 'Activation de la banque' },
                        confirmation: { type: 'string', description: 'Pour supprimer : le nom exact de la banque' }
                    },
                    required: ['action'],
                    additionalProperties: false
                }
            }
        ])
    },
);
