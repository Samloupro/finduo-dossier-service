// shared/assistant-fragments.mjs — fragments de schéma partagés par les groupes.
//
// Une description qui revient dans deux groupes d'outils vit ici : recopiée,
// elle finirait par diverger, et le modèle lirait deux consignes différentes
// pour le même champ.

import { EMPLOYMENT_STATUSES, EMPLOYMENT_STATUS_LABELS } from './referentials.mjs';

/**
 * Identité d'un nouveau client : les champs d'un particulier et ceux d'une
 * entreprise, sans jamais mélanger les deux. Le modèle recopie ce que
 * l'utilisateur a donné ; il n'invente rien.
 */
export const BORROWER_IDENTITY_DESCRIPTION = 'Nouveau client. Pour un particulier, fournis nom, type, prenom, nom_famille, genre, ville, telephone et email. Pour une entreprise, fournis nom, type, identifiant (ICE), rc, date_rc, forme_juridique, secteur, siege, ville, telephone et email. Recopie seulement les champs donnés par l’utilisateur ; n’invente rien et n’ajoute pas un champ d’entreprise à un particulier.';

/**
 * Identité d'un nouvel emprunteur, partagée par `creer_emprunteur` et
 * `creer_dossier` : les deux chemins créent le même client.
 */
export const BORROWER_IDENTITY_PROPERTIES = Object.freeze({
    nom: { type: 'string', description: 'Raison sociale, ou prénom et nom d’un particulier' },
    prenom: { type: 'string', description: 'Particulier uniquement' },
    nom_famille: { type: 'string', description: 'Particulier uniquement' },
    type: { type: 'string', enum: ['Entreprise', 'Particulier'] },
    ville: { type: 'string', description: 'Les deux types' },
    telephone: { type: 'string', description: 'Les deux types' },
    email: { type: 'string', description: 'Les deux types' },
    identifiant: { type: 'string', description: 'CIN pour un particulier, ICE ou RC pour une entreprise' },
    rc: { type: 'string', description: 'Entreprise uniquement : numéro du registre de commerce' },
    date_rc: { type: 'string', description: 'Entreprise uniquement : date du registre de commerce, AAAA-MM-JJ' },
    forme_juridique: { type: 'string', description: 'Entreprise uniquement : SARL, SA, personne physique…' },
    secteur: { type: 'string', description: 'Entreprise uniquement : secteur d’activité' },
    siege: { type: 'string', description: 'Entreprise uniquement : siège social' },
    preuve_siege: {
        type: 'string',
        enum: ['property_deed', 'commercial_lease', 'domiciliation_contract', 'provision_certificate'],
        description: 'Entreprise uniquement : justificatif du siège ; ne pas utiliser pour un particulier'
    },
    capital: { type: 'number', description: 'Entreprise uniquement : capital social' },
    devise_capital: { type: 'string', enum: ['MAD', 'EUR', 'USD'], description: 'Entreprise uniquement : devise du capital (MAD par défaut)' },
    chiffre_affaires: { type: 'number', description: 'Entreprise uniquement : chiffre d’affaires annuel en MAD' },
    ebitda: { type: 'number', description: 'Entreprise uniquement : EBITDA annuel en MAD' },
    situation: {
        type: 'string',
        enum: [...EMPLOYMENT_STATUSES, ...Object.values(EMPLOYMENT_STATUS_LABELS)],
        description: 'Particulier uniquement : situation professionnelle'
    },
    genre: { type: 'string', enum: ['Homme', 'Femme'], description: 'Particulier uniquement' },
    date_naissance: { type: 'string', description: 'Particulier uniquement, AAAA-MM-JJ' },
    nationalite: { type: 'string', description: 'Particulier uniquement' },
    adresse: { type: 'string', description: 'Particulier uniquement : adresse personnelle' },
    profession: { type: 'string', description: 'Particulier uniquement' },
    revenu_mensuel: { type: 'number', description: 'Particulier uniquement : revenu mensuel net en MAD' }
});
