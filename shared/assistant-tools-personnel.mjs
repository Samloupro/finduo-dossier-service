// shared/assistant-tools-personnel.mjs
//
// Vie du compte et de l'assistant : mémoire personnelle, profil, historique, organisation.
//
// Le catalogue complet, ses notes d'index et la liste à plat vivent dans
// `assistant-tools.mjs`. Un outil s'ajoute ici, dans son groupe.
//
// `mode` : `lecture` lit, `ecriture` modifie la base (retiré en lecture seule),
// `interface` agit sur l'écran sans écrire en base. `parameters` est le schéma
// JSON publié au modèle.

export const PERSONAL_GROUP = Object.freeze(
    {
        id: 'personnel',
        label: 'Personnel',
        tools: Object.freeze([
            {
                name: 'memoire',
                label: 'Mémoire personnelle',
                mode: 'ecriture',
                note: 'Préférences de travail du compte connecté : lister, en retenir une, en supprimer une. Jamais une donnée d’emprunteur',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['lister', 'ajouter', 'supprimer'] },
                        note: {
                            type: 'string',
                            description: 'Préférence à retenir, 280 caractères au plus : format, ton, priorités, habitudes de travail'
                        },
                        memoire_id: { type: 'string', description: 'Identifiant rendu par `lister`, requis pour supprimer' }
                    },
                    required: ['action'],
                    additionalProperties: false
                }
            },
            {
                name: 'demander_precision',
                label: 'Poser une question à choix',
                mode: 'lecture',
                note: 'Pose une question à choix et bloque le tour : la carte s’affiche dans le fil, la réponse revient comme résultat. À appeler dès qu’un choix n’est pas déductible — deux clients ou deux pièces au même nom, deux dossiers du même client, une saisie libre — avec 1 à 4 options tirées des cibles lues (libellé court + description) ; jamais une question posée en texte. Hors script.',
                parameters: {
                    type: 'object',
                    properties: {
                        questions: {
                            type: 'array',
                            minItems: 1,
                            maxItems: 3,
                            description: 'Une à trois questions posées d’un coup, chacune avec ses choix',
                            items: {
                                type: 'object',
                                properties: {
                                    question: { type: 'string', description: 'La question, une phrase courte et complète' },
                                    header: { type: 'string', description: 'Titre court de la question, six mots au plus' },
                                    multiple: { type: 'boolean', description: 'Plusieurs choix possibles' },
                                    free_label: {
                                        type: 'string',
                                        description: 'Libellé du choix « réponse libre » quand la réponse est une saisie : « Nom du client », « Montant ». Il devient un choix cliquable sous la question.'
                                    },
                                    options: {
                                        type: 'array',
                                        minItems: 2,
                                        maxItems: 4,
                                        description: 'Choix proposés, tirés des données déjà lues ; l’utilisateur peut toujours saisir sa propre réponse',
                                        items: {
                                            type: 'object',
                                            properties: {
                                                label: { type: 'string', description: 'Libellé court du choix' },
                                                description: { type: 'string', description: 'Ce que ce choix implique, en une phrase' }
                                            },
                                            required: ['label'],
                                            additionalProperties: false
                                        }
                                    }
                                },
                                required: ['question', 'options'],
                                additionalProperties: false
                            }
                        }
                    },
                    required: ['questions'],
                    additionalProperties: false
                }
            },
            {
                name: 'mon_profil',
                label: 'Mon profil',
                mode: 'lecture',
                note: 'Nom, prénom, rôle, e-mail, bio, organisation et secteur de l’entreprise du compte connecté, et de lui seul. Aucun argument',
                parameters: { type: 'object', properties: {}, additionalProperties: false }
            },
            {
                name: 'historique_conversations',
                label: 'Historique des conversations',
                mode: 'lecture',
                note: 'Conversations passées du compte connecté (les douze plus récentes) : lister, chercher un mot dans leur texte, lire celle qui correspond. Jamais les conversations d’un autre compte',
                parameters: {
                    type: 'object',
                    properties: {
                        action: { type: 'string', enum: ['lister', 'chercher', 'lire'] },
                        requete: {
                            type: 'string',
                            description: 'Terme à chercher dans le titre et le texte des conversations, deux caractères au moins (action `chercher`)'
                        },
                        conversation_id: {
                            type: 'string',
                            description: 'Identifiant rendu par `lister` ou `chercher`, ou le titre exact de la conversation (action `lire`)'
                        }
                    },
                    required: ['action'],
                    additionalProperties: false
                }
            }
        ])
    }
);
