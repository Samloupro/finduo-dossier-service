// shared/assistant-tools-ecritures.mjs
//
// Écritures : clients, dossiers, offres, pièces, référentiels. Chaque outil nomme sa cible et sa conséquence — c'est ce que la carte d'accord affiche avant d'écrire.
//
// Le catalogue complet, ses notes d'index et la liste à plat vivent dans
// `assistant-tools.mjs`. Un outil s'ajoute ici, dans son groupe.
//
// `mode` : `lecture` lit, `ecriture` modifie la base (retiré en lecture seule),
// `interface` agit sur l'écran sans écrire en base. `parameters` est le schéma
// JSON publié au modèle.
import { BORROWER_IDENTITY_DESCRIPTION, BORROWER_IDENTITY_PROPERTIES } from './assistant-fragments.mjs';

import { DOCUMENT_STATUSES, OFFER_STATUSES, RATE_TYPES } from './referentials.mjs';

export const WRITES_GROUP = Object.freeze(
    {
        id: 'ecritures',
        label: 'Écritures courantes',
        tools: Object.freeze([
            {
                name: 'maj_statut_dossier',
                label: 'Changer le statut',
                mode: 'ecriture',
                note: 'Pipeline : Montage → Débloqué → Main levée…',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        statut: { type: 'string', description: 'Statut exact, tel que rendu par `referentiels`' }
                    },
                    required: ['dossier_id', 'statut'],
                    additionalProperties: false
                }
            },
            {
                name: 'maj_priorite_dossier',
                label: 'Changer la priorité',
                mode: 'ecriture',
                note: 'none, red, yellow, gray, green',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        priorite: { type: 'string', enum: ['none', 'red', 'yellow', 'gray', 'green'] }
                    },
                    required: ['dossier_id', 'priorite'],
                    additionalProperties: false
                }
            },
            {
                name: 'maj_statut_piece',
                label: 'Changer le statut d’une pièce',
                mode: 'ecriture',
                note: 'Relit la pièce après écriture ; une pièce expirée ne se valide pas, le statut est rendu tel qu’il est en base',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        piece_id: { type: 'string', description: 'Identifiant rendu par `resume_pieces_dossier`' },
                        piece: { type: 'string', description: 'Libellé de la pièce, quand `piece_id` n’est pas connu ; échoue si plusieurs pièces portent ce nom' },
                        statut: {
                            type: 'string',
                            enum: DOCUMENT_STATUSES,
                            description: 'Statut de pièce exact, tel que rendu par `referentiels`'
                        }
                    },
                    required: ['dossier_id', 'statut'],
                    additionalProperties: false
                }
            },
            {
                name: 'creer_dossier',
                label: 'Créer un dossier',
                mode: 'ecriture',
                note: 'Client existant ou nouveau, type de crédit et demande en un appel',
                parameters: {
                    type: 'object',
                    properties: {
                        emprunteur_id: {
                            type: 'string',
                            description: 'Identifiant d’un client existant rendu par `chercher_emprunteur`. À laisser vide pour créer un client.'
                        },
                        emprunteur: {
                            type: 'object',
                            description: BORROWER_IDENTITY_DESCRIPTION,
                            properties: BORROWER_IDENTITY_PROPERTIES,
                            required: ['nom', 'type'],
                            additionalProperties: false
                        },
                        credit: { type: 'string', description: 'Titre exact du type de crédit, tel que rendu par `referentiels`' },
                        objet: { type: 'string', description: 'Objet du besoin de financement' },
                        montant: { type: 'number', description: 'Montant recherché en MAD' },
                        apport: { type: 'number', description: 'Apport de l’emprunteur en MAD' },
                        duree_mois: { type: 'integer', minimum: 1, maximum: 480 },
                        statut: { type: 'string', description: 'Statut initial, tel que rendu par `referentiels` (Montage par défaut)' },
                        priorite: { type: 'string', enum: ['none', 'red', 'yellow', 'gray', 'green'], description: '« gray » par défaut' },
                        conseiller: { type: 'string', description: 'Identifiant ou nom exact du conseiller, tel que rendu par `referentiels`' }
                    },
                    required: ['credit'],
                    additionalProperties: false
                }
            },
            {
                name: 'modifier_dossier',
                label: 'Modifier un dossier',
                mode: 'ecriture',
                note: 'Demande, type de crédit, statut, conseiller, note, priorité, entreprise liée',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        type_credit: { type: 'string', description: 'Titre ou identifiant du type de crédit' },
                        objet: { type: 'string', description: 'Objet du besoin' },
                        montant: { type: 'number', description: 'Montant recherché en MAD' },
                        apport: { type: 'number', description: 'Apport en MAD' },
                        duree_mois: { type: 'integer', minimum: 1, maximum: 480 },
                        statut: { type: 'string', description: 'Statut exact du pipeline' },
                        conseiller: { type: 'string', description: 'Identifiant ou nom exact du conseiller ; vide pour retirer' },
                        note: { type: 'string', description: 'Note libre du dossier ; une chaîne vide l’efface' },
                        priorite: { type: 'string', enum: ['none', 'red', 'yellow', 'gray', 'green'] },
                        entreprise_liee_id: { type: 'string', description: 'Identifiant de l’entreprise concernée ; vide pour retirer' },
                        contact_id: { type: 'string', description: 'Identifiant du contact principal ; vide pour retirer' }
                    },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'commenter_dossier',
                label: 'Commenter un dossier',
                mode: 'ecriture',
                note: 'Ajoute une note dans le parcours du dossier, signée « Assistant IA »',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        message: { type: 'string', description: 'Texte de la note, 480 caractères au plus' }
                    },
                    required: ['dossier_id', 'message'],
                    additionalProperties: false
                }
            },
            {
                name: 'planifier_dossier',
                label: 'Planifier la suite d’un dossier',
                mode: 'ecriture',
                note: 'Prochaine action et échéance, comme le suivi de la fiche ; une chaîne vide efface le champ',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        prochaine_action: { type: 'string', description: 'Action attendue ; vide pour l’effacer' },
                        echeance: { type: 'string', description: 'Date jj/mm/aaaa ou aaaa-mm-jj ; vide pour l’effacer' }
                    },
                    required: ['dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'supprimer_dossier',
                label: 'Supprimer un dossier',
                mode: 'ecriture',
                note: 'Définitif, fichiers compris ; exige le nom de l’emprunteur',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        confirmation: { type: 'string', description: 'Répète le nom exact de l’emprunteur pour confirmer' }
                    },
                    required: ['dossier_id', 'confirmation'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_offre',
                label: 'Gérer une offre bancaire',
                mode: 'ecriture',
                note: 'Ajouter, modifier, supprimer ou accepter une offre, commission comprise',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['ajouter', 'modifier', 'supprimer', 'accepter'] },
                        dossier_id: { type: 'string' },
                        offre_id: { type: 'string', description: 'Requis pour modifier, supprimer et accepter' },
                        banque: { type: 'string', description: 'Nom exact, code partenaire ou identifiant de la banque' },
                        montant_propose: { type: 'number', minimum: 0 },
                        duree_mois: { type: 'integer', minimum: 1, maximum: 600 },
                        taux_nominal: { type: 'number', minimum: 0, maximum: 100 },
                        type_taux: { type: 'string', enum: RATE_TYPES },
                        frais_dossier: { type: 'number', minimum: 0 },
                        garanties: { type: 'string' },
                        mensualite: { type: 'number', minimum: 0 },
                        premiere_echeance: { type: 'string', description: 'AAAA-MM-JJ' },
                        capital_restant: { type: 'number', minimum: 0 },
                        differe_mois: { type: 'integer', minimum: 0, maximum: 60 },
                        statut_offre: { type: 'string', enum: OFFER_STATUSES },
                        commission_total_pct: { type: 'number', minimum: 0, maximum: 100 },
                        commission_avance: { type: 'number', minimum: 0 },
                        commission_bureau_pct: { type: 'number', minimum: 0, maximum: 100 }
                    },
                    required: ['action', 'dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_piece',
                label: 'Gérer une pièce du dossier',
                mode: 'ecriture',
                note: 'Ajouter, modifier ou supprimer une pièce ; le statut se change avec maj_statut_piece',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['ajouter', 'modifier', 'supprimer'] },
                        dossier_id: { type: 'string' },
                        piece_id: { type: 'string', description: 'Requis pour modifier et supprimer' },
                        nom: { type: 'string', description: 'Nom de la pièce' },
                        categorie_id: { type: 'string', description: 'Sous-catégorie de la pièce ; la première du dossier par défaut' },
                        type: { type: 'string', description: 'Type affiché de la pièce' },
                        obligatoire: { type: 'boolean' },
                        description: { type: 'string' }
                    },
                    required: ['action', 'dossier_id'],
                    additionalProperties: false
                }
            },
            {
                name: 'renommer_pieces',
                label: 'Renommer des pièces en lot',
                mode: 'ecriture',
                note: 'Un appel pour plusieurs pièces : libellé de la pièce dans le CRM et nom du fichier stocké, avec un résultat par entrée',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string' },
                        pieces: {
                            type: 'array',
                            minItems: 1,
                            maxItems: 20,
                            description: 'Pièces à renommer, telles que rendues par `resume_pieces_dossier`',
                            items: {
                                type: 'object',
                                properties: {
                                    piece_id: { type: 'string', description: 'Identifiant de la pièce' },
                                    nom: { type: 'string', description: 'Nouveau libellé de la pièce, 200 caractères au plus' },
                                    fichiers: {
                                        type: 'array',
                                        maxItems: 10,
                                        description: 'Fichiers stockés à renommer pour cette pièce',
                                        items: {
                                            type: 'object',
                                            properties: {
                                                file_id: { type: 'string', description: 'Identifiant rendu par `resume_pieces_dossier`' },
                                                nom: { type: 'string', description: 'Nouveau nom du fichier, extension comprise, 200 caractères au plus' }
                                            },
                                            required: ['file_id', 'nom'],
                                            additionalProperties: false
                                        }
                                    }
                                },
                                required: ['piece_id'],
                                additionalProperties: false
                            }
                        }
                    },
                    required: ['dossier_id', 'pieces'],
                    additionalProperties: false
                }
            },
            {
                name: 'deposer_pieces',
                label: 'Déposer les pièces d’une archive',
                mode: 'ecriture',
                note: 'Range dans un dossier les fichiers d’une archive reçue dans le chat : chaque pièce porte une référence p1, p2… rendue par le message ; la pièce du dossier est retrouvée par son nom ou créée, et le fichier porte le nom proposé par l’analyse',
                parameters: {
                    type: 'object',
                    properties: {
                        dossier_id: { type: 'string', description: 'Identifiant rendu par `lister_dossiers` ou `chercher_emprunteur`' },
                        depots: {
                            type: 'array',
                            minItems: 1,
                            maxItems: 40,
                            description: 'Une entrée par fichier de l’archive, dans l’ordre de la liste du message',
                            items: {
                                type: 'object',
                                properties: {
                                    fichier: { type: 'string', description: 'Référence de la pièce dans l’archive : p1, p2…' },
                                    piece_id: { type: 'string', description: 'Pièce existante du dossier, rendue par `resume_pieces_dossier`' },
                                    nom_piece: { type: 'string', description: 'Libellé de la pièce quand `piece_id` n’est pas connu : la pièce est retrouvée par ce nom, sinon créée' },
                                    nom_fichier: { type: 'string', description: 'Nom du fichier déposé, extension comprise ; vide = nom proposé par l’analyse' },
                                    categorie_id: { type: 'string', description: 'Sous-catégorie de la pièce créée ; la première du dossier par défaut' }
                                },
                                required: ['fichier'],
                                additionalProperties: false
                            }
                        }
                    },
                    required: ['dossier_id', 'depots'],
                    additionalProperties: false
                }
            },
            {
                name: 'gerer_liaison_entreprise',
                label: 'Gérer une liaison entreprise',
                mode: 'ecriture',
                note: 'Lier, modifier ou délier une entreprise et un particulier',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['lier', 'modifier', 'delier'] },
                        entreprise_id: { type: 'string', description: 'Identifiant de l’entreprise' },
                        particulier_id: { type: 'string', description: 'Identifiant du particulier' },
                        gerant: { type: 'boolean', description: 'Le particulier est gérant de l’entreprise' },
                        associe: { type: 'boolean', description: 'Le particulier est associé de l’entreprise' },
                        participation: { type: 'number', minimum: 0, maximum: 100, description: 'Part de l’associé, en pourcentage' }
                    },
                    required: ['action', 'entreprise_id', 'particulier_id'],
                    additionalProperties: false
                }
            }
        ])
    },
);
