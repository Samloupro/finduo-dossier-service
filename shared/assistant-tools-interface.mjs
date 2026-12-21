// shared/assistant-tools-interface.mjs
//
// Pont vers l'écran : ouvrir une fiche, une banque, un document, changer de vue, piloter la liste ou le tableau de bord. Ces outils n'écrivent rien en base.
//
// Le catalogue complet, ses notes d'index et la liste à plat vivent dans
// `assistant-tools.mjs`. Un outil s'ajoute ici, dans son groupe.
//
// `mode` : `lecture` lit, `ecriture` modifie la base (retiré en lecture seule),
// `interface` agit sur l'écran sans écrire en base. `parameters` est le schéma
// JSON publié au modèle.

import { DOSSIER_STATUS_VALUES } from './referentials.mjs';
import { PAGE_KEYS } from '../shared/pages.mjs';

export const INTERFACE_GROUP = Object.freeze(
    {
        id: 'interface',
        label: 'Interface',
        tools: Object.freeze([
            {
                name: 'ui_open_dossier',
                label: 'Ouvrir un dossier',
                mode: 'interface',
                note: 'Ouvre la fiche du dossier à l’écran',
                parameters: {
                    type: 'object',
                    properties: { dossier_id: { type: 'string' } },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'ui_open_client',
                label: 'Ouvrir une fiche client',
                mode: 'interface',
                note: 'Ouvre la fiche d’un particulier ou d’une entreprise',
                parameters: {
                    type: 'object',
                    properties: { client_id: { type: 'string', description: 'Identifiant rendu par `chercher_emprunteur`' } },
                    required: ['client_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'ui_ouvrir_document',
                label: 'Ouvrir une pièce',
                mode: 'interface',
                note: 'Affiche le lecteur d’une pièce du dossier : ses fichiers, son statut, le renommage',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        piece: {
                            type: 'string',
                            description: 'Libellé exact de la pièce (« Registre du commerce (modèle 7) ») ou son identifiant'
                        }
                    },
                    required: ['dossier_id', 'piece'],
                    additionalProperties: false
                }
            },
            {
                name: 'ui_ouvrir_banque',
                label: 'Ouvrir une fiche banque',
                mode: 'interface',
                note: 'Affiche la fiche d’un partenaire financier : catégorie, groupe, spécialité, coordonnées, réseaux, offres en cours',
                parameters: {
                    type: 'object',
                    properties: {
                        banque: {
                            type: 'string',
                            description: 'Nom exact du partenaire (« Banque Centrale Populaire »), son code (bnq-7) ou son identifiant'
                        }
                    },
                    required: ['banque'],
                    additionalProperties: false
                }
            },
            {
                name: 'ui_close_fiche',
                label: 'Fermer la fiche',
                mode: 'interface',
                note: 'Referme la fiche client, entreprise ou dossier ouverte',
                parameters: { type: 'object', properties: {}, additionalProperties: false }
            },
            {
                name: 'ui_close_menu',
                label: 'Fermer le menu latéral',
                mode: 'interface',
                note: 'Referme le tiroir du menu, ou le replie sur grand écran',
                parameters: { type: 'object', properties: {}, additionalProperties: false }
            },
            {
                name: 'ui_nouvelle_conversation',
                label: 'Nouvelle conversation',
                mode: 'interface',
                note: 'Vide le panneau et ouvre une conversation neuve à la fin de ce tour ; la précédente reste dans l’historique du compte. Sur demande explicite seulement',
                parameters: { type: 'object', properties: {}, additionalProperties: false }
            },
            {
                name: 'ui_set_view',
                label: 'Changer d’écran',
                mode: 'interface',
                note: 'Ouvre n’importe quelle page du menu autorisée pour ce compte : dossiers, clients, paramètres, référentiels. Une page verrouillée est refusée',
                parameters: {
                    type: 'object',
                    properties: {
                        vue: {
                            type: 'string',
                            enum: PAGE_KEYS,
                            description: 'Clé de la page, telle que le menu la nomme'
                        }
                    },
                    required: ['vue'],
                    additionalProperties: false
                }
            },
            {
                name: 'ui_controler_dossiers',
                label: 'Piloter la liste des dossiers',
                mode: 'interface',
                note: 'Vue Table/Kanban, filtres, tri, groupement, colonnes, totaux ; sans argument, rend l’état affiché',
                parameters: {
                    type: 'object',
                    properties: {
                        vue: {
                            type: 'string',
                            enum: ['table', 'kanban'],
                            description: 'Bascule la liste entre le tableau et le kanban'
                        },
                        filtres: {
                            type: 'array',
                            maxItems: 12,
                            description: 'Conditions cumulées (ET). Sans ajouter_filtres, elles remplacent les filtres actifs. Une valeur de liste accepte le libellé exact (statut, banque, apporteur d’affaires, type de crédit).',
                            items: {
                                type: 'object',
                                properties: {
                                    propriete: {
                                        type: 'string',
                                        enum: ['status', 'priority', 'creditType', 'bank', 'apporteur', 'borrowerType', 'borrower', 'city', 'purpose', 'amount', 'createdAt'],
                                        description: 'Propriété filtrée. Noms lisibles : Statut, Priorité, Type de crédit, Banque, Apporteur d’affaires, Type de client, Emprunteur, Ville, Objet du besoin, Montant recherché, Date de création.'
                                    },
                                    operateur: {
                                        type: 'string',
                                        enum: ['is', 'is_not', 'contains', 'not_contains', 'is_empty', 'not_empty', 'eq', 'gt', 'lt', 'after', 'before'],
                                        description: 'Opérateur ; par défaut : is (choix), contains (texte), eq (nombre), after (date)'
                                    },
                                    valeurs: {
                                        description: 'Valeur, ou liste de valeurs pour un filtre à choix ; vide pour ne pas restreindre',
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
                        ajouter_filtres: {
                            type: 'boolean',
                            description: 'Ajoute les filtres aux actifs au lieu de les remplacer (false par défaut)'
                        },
                        tri: {
                            type: 'array',
                            maxItems: 3,
                            description: 'Tri par colonnes, dans l’ordre donné ; un tableau vide retire le tri',
                            items: {
                                type: 'object',
                                properties: {
                                    colonne: { type: 'string', enum: ['borrower', 'phone', 'links', 'creditType', 'purpose', 'amount', 'commission', 'commissionAgency', 'commissionInternal', 'priority', 'documents', 'status', 'city', 'bank', 'apporteur'] },
                                    sens: { type: 'string', enum: ['asc', 'desc'] }
                                },
                                required: ['colonne'],
                                additionalProperties: false
                            }
                        },
                        groupement: {
                            type: 'object',
                            description: 'Groupement des lignes ou des cartes ; propriete « aucun » le retire',
                            properties: {
                                propriete: {
                                    type: 'string',
                                    enum: ['aucun', 'borrower', 'phone', 'links', 'creditType', 'purpose', 'amount', 'commission', 'commissionAgency', 'commissionInternal', 'priority', 'documents', 'status', 'city', 'bank', 'apporteur', 'borrowerType', 'client']
                                },
                                ordre: { type: 'string', enum: ['manual', 'alpha', 'alpha-desc'] },
                                masquer_vides: { type: 'boolean', description: 'Masque les groupes sans dossier' },
                                sous_groupes_clients: { type: 'boolean', description: 'Découpe chaque groupe par client, une entreprise se rangeant sous le client qui la porte' },
                                ordre_groupes: {
                                    type: 'array',
                                    items: { type: 'string' },
                                    maxItems: 60,
                                    description: 'Clés de groupes dans l’ordre voulu, telles que rendues par cet outil'
                                },
                                groupes_masques: {
                                    type: 'array',
                                    items: { type: 'string' },
                                    maxItems: 60,
                                    description: 'Clés de groupes à masquer, telles que rendues par cet outil'
                                }
                            },
                            additionalProperties: false
                        },
                        colonnes_visibles: {
                            type: 'array',
                            items: { type: 'string', enum: ['borrower', 'phone', 'links', 'creditType', 'purpose', 'amount', 'commission', 'commissionAgency', 'commissionInternal', 'priority', 'documents', 'status', 'city', 'bank', 'apporteur'] },
                            minItems: 1,
                            maxItems: 15,
                            description: 'Colonnes du tableau et leur ordre, en remplacement des colonnes visibles'
                        },
                        masquer_colonnes: {
                            type: 'array',
                            items: { type: 'string', enum: ['borrower', 'phone', 'links', 'creditType', 'purpose', 'amount', 'commission', 'commissionAgency', 'commissionInternal', 'priority', 'documents', 'status', 'city', 'bank', 'apporteur'] },
                            maxItems: 15,
                            description: 'Colonnes du tableau à masquer'
                        },
                        afficher_colonnes: {
                            type: 'array',
                            items: { type: 'string', enum: ['borrower', 'phone', 'links', 'creditType', 'purpose', 'amount', 'commission', 'commissionAgency', 'commissionInternal', 'priority', 'documents', 'status', 'city', 'bank', 'apporteur'] },
                            maxItems: 15,
                            description: 'Colonnes du tableau à réafficher, ajoutées à la fin'
                        },
                        ordre_colonnes: {
                            type: 'array',
                            items: { type: 'string', enum: ['borrower', 'phone', 'links', 'creditType', 'purpose', 'amount', 'commission', 'commissionAgency', 'commissionInternal', 'priority', 'documents', 'status', 'city', 'bank', 'apporteur'] },
                            maxItems: 15,
                            description: 'Ordre des colonnes visibles ; une colonne omise garde sa place après celles qui sont nommées'
                        },
                        totaux: {
                            type: 'boolean',
                            description: 'Affiche ou masque les sommes sous les en-têtes du tableau'
                        },
                        statuts_kanban: {
                            type: 'array',
                            items: { type: 'string', enum: DOSSIER_STATUS_VALUES },
                            maxItems: DOSSIER_STATUS_VALUES.length,
                            description: 'Colonnes de statut du kanban à afficher, en remplacement de la sélection'
                        },
                        masquer_colonnes_vides: {
                            type: 'boolean',
                            description: 'Masque les colonnes de statut sans carte dans le kanban non groupé'
                        }
                    },
                    additionalProperties: false
                }
            },
            {
                name: 'ui_controler_tableau_de_bord',
                label: 'Piloter le tableau de bord',
                mode: 'interface',
                note: 'Période (raccourci ou dates), types de dossier des commissions, regroupement du graphique ; sans argument, rend l’état affiché. L’écran s’ouvre s’il n’est pas déjà affiché',
                parameters: {
                    type: 'object',
                    properties: {
                        periode: {
                            type: 'string',
                            enum: ['all', 'today', 'yesterday', 'todayYesterday', '7d', '14d', '28d', '30d', 'week', 'lastWeek', 'month', 'lastMonth', 'custom'],
                            description: 'Raccourci de période du tableau de bord'
                        },
                        du: { type: 'string', description: 'Début de la période personnalisée, AAAA-MM-JJ' },
                        au: { type: 'string', description: 'Fin de la période personnalisée, AAAA-MM-JJ' },
                        types_credit: {
                            type: 'array',
                            items: { type: 'string' },
                            maxItems: 20,
                            description: 'Types de dossier à cocher dans les commissions, libellés exacts rendus par l’état ; tableau vide pour tous les types'
                        },
                        regroupement: {
                            type: 'string',
                            enum: ['status', 'creditType', 'borrowerType', 'city', 'apporteur', 'priority'],
                            description: 'Paramètre du graphique de répartition'
                        },
                        reinitialiser: {
                            type: 'boolean',
                            description: 'Remet toute la période, tous les types et le regroupement par statut'
                        }
                    },
                    additionalProperties: false
                }
            }
        ])
    },
);
