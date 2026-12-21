// shared/assistant-tools-dossiers.mjs
//
// Dossiers et emprunteurs : lecture du pipeline, recherche, tableau de bord, commissions. Les schémas sont volontairement étroits : un identifiant oblige le modèle à le chercher plutôt qu'à le deviner.
//
// Le catalogue complet, ses notes d'index et la liste à plat vivent dans
// `assistant-tools.mjs`. Un outil s'ajoute ici, dans son groupe.
//
// `mode` : `lecture` lit, `ecriture` modifie la base (retiré en lecture seule),
// `interface` agit sur l'écran sans écrire en base. `parameters` est le schéma
// JSON publié au modèle.
import { BORROWER_IDENTITY_DESCRIPTION, BORROWER_IDENTITY_PROPERTIES } from './assistant-fragments.mjs';
import { MERGE_TOOLS } from './assistant-tools-merge.mjs';

import { BORROWER_TYPES, DOSSIER_STATUS_VALUES, EMPLOYMENT_STATUSES, EMPLOYMENT_STATUS_LABELS, OFFER_STATUSES } from './referentials.mjs';

export const DOSSIERS_GROUP = Object.freeze(
    {
        id: 'dossiers',
        label: 'Dossiers et emprunteurs',
        tools: Object.freeze([
            {
                name: 'lister_dossiers',
                label: 'Lister le pipeline',
                mode: 'lecture',
                note: 'Tous les filtres de la liste : statut, priorité, banque, apporteur d’affaires, type de crédit, ville, montant, date, pièces ; recherche libre, tri, pagination (debut, limite)',
                parameters: {
                    type: 'object',
                    properties: {
                        statut: { type: 'string', description: 'Statut exact du pipeline, tel que rendu par `referentiels`' },
                        priorite: { type: 'string', enum: ['none', 'red', 'yellow', 'gray', 'green'] },
                        recherche: { type: 'string', description: 'Nom d’emprunteur, ville ou type de crédit' },
                        filtres: {
                            type: 'array',
                            maxItems: 12,
                            description: 'Conditions cumulées (ET), les mêmes que la barre de filtres de la liste. Banque et apporteur d’affaires se nomment par leur nom exact ; un apporteur d’affaires vide se demande avec operateur is_empty.',
                            items: {
                                type: 'object',
                                properties: {
                                    propriete: {
                                        type: 'string',
                                        enum: ['status', 'priority', 'creditType', 'bank', 'apporteur', 'borrowerType', 'borrower', 'city', 'purpose', 'amount', 'createdAt'],
                                        description: 'Propriété filtrée : Statut, Priorité, Type de crédit, Banque, Apporteur d’affaires, Type de client, Emprunteur, Ville, Objet du besoin, Montant recherché, Date de création.'
                                    },
                                    operateur: {
                                        type: 'string',
                                        enum: ['is', 'is_not', 'contains', 'not_contains', 'is_empty', 'not_empty', 'eq', 'gt', 'lt', 'after', 'before'],
                                        description: 'Opérateur ; par défaut is (choix), contains (texte), eq (nombre), after (date)'
                                    },
                                    valeurs: {
                                        description: 'Valeur, ou liste de valeurs ; vide pour ne pas restreindre',
                                        anyOf: [
                                            { type: 'string' },
                                            { type: 'number' },
                                            { type: 'array', items: { type: 'string' }, maxItems: 20 }
                                        ]
                                    }
                                },
                                required: ['propriete'],
                                additionalProperties: false
                            }
                        },
                        tri: {
                            type: 'string',
                            enum: ['recent', 'ancien', 'montant_desc', 'montant_asc', 'emprunteur', 'statut', 'priorite'],
                            description: 'Ordre des lignes ; recent (date de création décroissante) par défaut'
                        },
                        limite: { type: 'integer', minimum: 1, maximum: 40, description: 'Nombre de dossiers rendus (20 par défaut)' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang du premier dossier rendu, pour lire la page suivante' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'lister_credits',
                label: 'Crédits et offres de la base',
                mode: 'lecture',
                note: 'Une ligne par offre bancaire de tous les dossiers, avec la banque, le statut de l’offre et du dossier, l’apporteur d’affaires, la mensualité et le capital restant ; filtre par banque, statut, apporteur d’affaires, type de crédit, ville, montant',
                parameters: {
                    type: 'object',
                    properties: {
                        banque: { type: 'string', description: 'Nom ou code d’une banque partenaire, même partiel ; `lister_banques` rend les noms exacts' },
                        statut_offre: {
                            type: 'string',
                            enum: OFFER_STATUSES,
                            description: 'Statut exact de l’offre : c’est lui qui dit si un crédit est accepté'
                        },
                        statut_dossier: {
                            type: 'string',
                            enum: DOSSIER_STATUS_VALUES,
                            description: 'Statut exact du pipeline, tel que rendu par `referentiels` (par exemple Débloqué)'
                        },
                        representant: {
                            type: 'string',
                            description: 'Nom de l’apporteur d’affaires qui suit le dossier ; « aucun » pour les dossiers sans apporteur d’affaires'
                        },
                        representant_exclu: {
                            type: 'string',
                            description: 'Nom d’un apporteur d’affaires dont les dossiers sont écartés (« qui ne sont pas suivis par… »)'
                        },
                        type_credit: { type: 'string', description: 'Titre du type de crédit, tel que rendu par `referentiels`' },
                        ville: { type: 'string', description: 'Ville de l’emprunteur' },
                        montant_min: { type: 'number', description: 'Montant proposé minimal, en dirhams' },
                        montant_max: { type: 'number', description: 'Montant proposé maximal, en dirhams' },
                        tri: {
                            type: 'string',
                            enum: ['recent', 'ancien', 'montant_desc', 'montant_asc', 'emprunteur'],
                            description: 'Ordre des lignes ; recent par défaut'
                        },
                        limite: { type: 'integer', minimum: 1, maximum: 40, description: 'Nombre de lignes rendues (20 par défaut)' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang de la première ligne rendue, pour lire la page suivante' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'lister_emprunteurs',
                label: 'Lister les clients',
                mode: 'lecture',
                note: 'Toutes les fiches clients, avec leurs dossiers, banques et apporteurs d’affaires ; filtre par type, ville, banque, apporteur d’affaires, ou sans dossier',
                parameters: {
                    type: 'object',
                    properties: {
                        recherche: { type: 'string', description: 'Nom, téléphone, CIN, ICE, RC ou e-mail' },
                        type: { type: 'string', enum: BORROWER_TYPES, description: 'Type de client' },
                        ville: { type: 'string', description: 'Ville de l’emprunteur' },
                        banque: { type: 'string', description: 'Nom d’une banque présente dans ses dossiers' },
                        representant: { type: 'string', description: 'Nom de l’apporteur d’affaires qui suit ses dossiers ; « aucun » pour les clients sans apporteur d’affaires' },
                        sans_dossier: { type: 'boolean', description: 'Seulement les clients qui n’ont encore aucun dossier' },
                        limite: { type: 'integer', minimum: 1, maximum: 40, description: 'Nombre de fiches rendues (20 par défaut)' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang de la première fiche rendue, pour lire la page suivante' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'chercher_dans_base',
                label: 'Chercher dans toute la base',
                mode: 'lecture',
                note: 'Clients, dossiers et pièces, par nom, libellé ou sigle (CIN, RC, RIB, CNSS, bilan), faute de frappe comprise : une pièce trouvée s’affiche en carte avec son statut et son fichier, sans lister le dossier',
                parameters: {
                    type: 'object',
                    properties: {
                        requete: { type: 'string', description: 'La demande telle quelle : nom de client, libellé ou sigle de pièce (CIN, RC, CNSS, bilan), nom de fichier' },
                        types: {
                            type: 'array',
                            items: { type: 'string', enum: ['client', 'partner', 'apporteur', 'dossier', 'document', 'passage'] },
                            maxItems: 6,
                            description: 'Sections cherchées ; toutes si absent'
                        },
                        limite: { type: 'integer', minimum: 1, maximum: 20, description: 'Résultats par section (5 par défaut)' }
                    },
                    required: ['requete'],
                    additionalProperties: false
                }
            },
            {
                name: 'indicateurs_tableau_de_bord',
                label: 'Indicateurs du tableau de bord',
                mode: 'lecture',
                note: 'Les chiffres d’une période, sans toucher l’écran : pipeline, débloqué, pièces manquantes et expirées, taux de transformation, commissions par type de dossier, répartition, dossiers à traiter et activité',
                parameters: {
                    type: 'object',
                    properties: {
                        periode: {
                            type: 'string',
                            enum: ['all', 'today', 'yesterday', 'todayYesterday', '7d', '14d', '28d', '30d', 'week', 'lastWeek', 'month', 'lastMonth', 'custom'],
                            description: 'Raccourci de période, celui du tableau de bord ; toute la période par défaut'
                        },
                        du: { type: 'string', description: 'Début de la période personnalisée, AAAA-MM-JJ' },
                        au: { type: 'string', description: 'Fin de la période personnalisée, AAAA-MM-JJ' },
                        types_credit: {
                            type: 'array',
                            items: { type: 'string' },
                            maxItems: 20,
                            description: 'Types de dossier retenus pour les commissions, libellés tels que le tableau de bord les rend ; tous si absent'
                        },
                        regroupement: {
                            type: 'string',
                            enum: ['status', 'creditType', 'borrowerType', 'city', 'apporteur', 'priority'],
                            description: 'Axe de la répartition des dossiers (statut par défaut)'
                        }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'synthese_commissions',
                label: 'Total des commissions',
                mode: 'lecture',
                note: 'Somme des commissions retenues, reste à payer, part bureau et interne, avec le détail par statut, type de crédit ou conseiller',
                parameters: {
                    type: 'object',
                    properties: {
                        statut: { type: 'string', description: 'Statut exact du pipeline, tel que rendu par `referentiels`' },
                        recherche: { type: 'string', description: 'Nom d’emprunteur, type de crédit, ville ou conseiller' },
                        par: {
                            type: 'string',
                            enum: ['statut', 'type_credit', 'conseiller'],
                            description: 'Axe des totaux détaillés (statut par défaut)'
                        }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'detail_dossier',
                label: 'Détail d’un dossier',
                mode: 'lecture',
                note: 'Demande, emprunteur, offres, commissions',
                parameters: {
                    type: 'object',
                    properties: { dossier_id: { type: 'string', description: 'Identifiant rendu par `lister_dossiers`' } },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'resume_pieces_dossier',
                label: 'Pièces d’un dossier',
                mode: 'lecture',
                note: 'Toutes les pièces avec piece_id, libellé, catégorie, statut et expiration, par page de 20 (debut). Un dossier, plusieurs (dossier_ids), ou un client (emprunteur) ; `recherche` ne rend que les pièces demandées',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        dossier_ids: {
                            type: 'array',
                            items: { type: 'string' },
                            maxItems: 20,
                            description: 'Plusieurs dossiers à comparer en un seul appel, plutôt qu’un appel par dossier'
                        },
                        emprunteur: { type: 'string', description: 'Nom du client : lit ses dossiers quand aucun identifiant n’est connu' },
                        recherche: { type: 'string', description: 'Libellé ou sigle de pièce (CIN, RC, bilan) : une carte par pièce trouvée, sans lister le reste' },
                        debut: { type: 'integer', minimum: 0, description: 'Rang de la première pièce rendue, pour lire la page suivante' }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'manquants_dossier',
                label: 'Manquants d’un dossier',
                mode: 'lecture',
                note: 'La liste exacte qu’insère le bouton « Manquants » de la note : pièces absentes et mois de relevés non déposés, avec le message prêt pour le client',
                parameters: {
                    type: 'object',
                    properties: { dossier_id: { type: 'string', description: 'Identifiant rendu par `lister_dossiers` ou `chercher_emprunteur`' } },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'lire_piece',
                label: 'Lire une pièce',
                mode: 'lecture',
                note: 'Texte, résumé, faits et anomalies déjà extraits de la pièce, sans relire le PDF',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        piece_id: { type: 'string', description: 'Identifiant rendu par `resume_pieces_dossier`' },
                        piece: { type: 'string', description: 'Libellé de la pièce quand `piece_id` n’est pas connu' }
                    },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'chercher_emprunteur',
                label: 'Chercher un emprunteur',
                mode: 'lecture',
                note: 'Nom (même partiel, faute de frappe et prénom séparé acceptés), téléphone, CIN/ICE/RC ; rend le nombre de dossiers et le dernier de chaque fiche',
                parameters: {
                    type: 'object',
                    properties: {
                        recherche: { type: 'string', description: 'Nom, téléphone ou identifiant ; « aziz rahmani » trouve « ABD-ELAZIZ ERRAHMANY »' },
                        limite: { type: 'integer', minimum: 1, maximum: 20 }
                    },
                    required: ['recherche'],
                    additionalProperties: false
                }
            },
            {
                name: 'creer_emprunteur',
                label: 'Créer un emprunteur',
                mode: 'ecriture',
                note: 'Client seul, sans dossier',
                parameters: {
                    type: 'object',
                    properties: {
                        emprunteur: {
                            type: 'object',
                            description: BORROWER_IDENTITY_DESCRIPTION,
                            properties: BORROWER_IDENTITY_PROPERTIES,
                            required: ['nom', 'type'],
                            additionalProperties: false
                        }
                    },
                    required: ['emprunteur'],
                    additionalProperties: false
                }
            },
            {
                name: 'modifier_emprunteur',
                label: 'Modifier un emprunteur',
                mode: 'ecriture',
                note: 'Champ par champ ; une chaîne vide efface le champ',
                parameters: {
                    type: 'object',
                    properties: {
                        emprunteur_id: { type: 'string' },
                        nom: { type: 'string', description: 'Raison sociale d’une entreprise' },
                        forme_juridique: { type: 'string' },
                        identifiant_legal: { type: 'string', description: 'CIN, ICE ou numéro RC' },
                        rc: { type: 'string', description: 'Numéro RC (entreprise)' },
                        date_immatriculation: { type: 'string', description: 'Date du RC, AAAA-MM-JJ (entreprise)' },
                        secteur_activite: { type: 'string', description: 'Entreprise' },
                        adresse: { type: 'string', description: 'Siège social (entreprise) ou adresse personnelle (particulier)' },
                        justificatif_local: {
                            type: 'string',
                            enum: ['property_deed', 'commercial_lease', 'domiciliation_contract', 'provision_certificate'],
                            description: 'Entreprise : justificatif du siège'
                        },
                        capital: { type: 'number', description: 'Entreprise : capital social' },
                        devise_capital: { type: 'string', enum: ['MAD', 'EUR', 'USD'] },
                        chiffre_affaires: { type: 'number', description: 'Entreprise : chiffre d’affaires annuel' },
                        ebitda: { type: 'number', description: 'Entreprise : EBITDA annuel' },
                        prenom: { type: 'string', description: 'Particulier' },
                        nom_famille: { type: 'string', description: 'Particulier' },
                        date_naissance: { type: 'string', description: 'Particulier, AAAA-MM-JJ' },
                        nationalite: { type: 'string', description: 'Particulier' },
                        genre: { type: 'string', enum: ['Homme', 'Femme'], description: 'Particulier' },
                        situation_professionnelle: {
                            type: 'string',
                            enum: [...EMPLOYMENT_STATUSES, ...Object.values(EMPLOYMENT_STATUS_LABELS)],
                            description: 'Particulier'
                        },
                        profession: { type: 'string', description: 'Particulier' },
                        revenu_mensuel: { type: 'number', description: 'Particulier : revenu mensuel net' },
                        ville: { type: 'string' },
                        telephone: { type: 'string' },
                        email: { type: 'string' }
                    },
                    required: ['emprunteur_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'supprimer_emprunteur',
                label: 'Supprimer un emprunteur',
                mode: 'ecriture',
                note: 'Définitif, refusé si des dossiers y sont rattachés',
                parameters: {
                    type: 'object',
                    properties: {
                        emprunteur_id: { type: 'string' },
                        confirmation: { type: 'string', description: 'Répète le nom exact de l’emprunteur pour confirmer' }
                    },
                    required: ['emprunteur_id', 'confirmation'],
                    additionalProperties: false
                }
            },
            {
                name: 'chronologie_dossier',
                label: 'Chronologie d’un dossier',
                mode: 'lecture',
                note: 'Vie complète du dossier, dans l’ordre',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        limite: { type: 'integer', minimum: 1, maximum: 40 }
                    },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'resume_evenements',
                label: 'Activité récente',
                mode: 'lecture',
                note: 'Événements métier, tous dossiers confondus',
                parameters: {
                    type: 'object',
                    properties: { limite: { type: 'integer', minimum: 1, maximum: 40 } },
                    additionalProperties: false
                }
            },
            ...MERGE_TOOLS
        ])
    },
);
