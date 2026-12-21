// shared/referentials-team.mjs
//
// Vocabulaire de l'équipe : catégories de partenaires, rôles, statuts
// d'emploi et teintes des badges. Aucune dépendance.
//
// Réexporté par `referentials.mjs` : les importeurs gardent le même chemin.

// public.partenaires_financiers.categorie — contrainte CHECK en base, recopiée
// ici pour que les pages, le chat et le MCP nomment la même valeur.
export const PARTNER_CATEGORIES = [
    'Banque commerciale et universelle',
    'Banque participative',
    'Banque spécialisée, publique et offshore',
    'Crédit immobilier',
    'Crédit à la consommation',
    'Crédit-bail (Leasing)',
    'Affacturage et cautionnement',
    'Microcrédit',
    'Financement agricole'
];

// public.profiles.role et public.organization_members.role.
//
// `host` est le super administrateur, créé avec le tout premier compte : tous
// les droits d'administration, et intouchable (voir les migrations SQL).
export const USER_ROLES = ['host', 'admin', 'manager', 'advisor', 'member'];

// Rôles qu'un administrateur peut attribuer depuis l'application. `host` n'en
// fait pas partie : il se crée avec le compte, il ne se distribue pas.
export const ASSIGNABLE_ROLES = ['admin', 'manager', 'advisor', 'member'];

export const USER_ROLE_LABELS = {
    host: 'Host',
    admin: 'Administrateur',
    manager: 'Responsable',
    advisor: 'Conseiller',
    member: 'Membre'
};

/**
 * Vrai si le rôle administre l'organisation : un Host a tous les droits d'un
 * administrateur, sans exception.
 * @param {string|null|undefined} role
 * @returns {boolean}
 */
export function isAdminRole(role) {
    return role === 'admin' || role === 'host';
}

/**
 * Vrai si le rôle est le Host, seul autorisé à voir et gérer l'équipe.
 * @param {string|null|undefined} role
 * @returns {boolean}
 */
export function isHostRole(role) {
    return role === 'host';
}

// public.borrower_individuals.employment_status (codes fermés, libellés français).
export const EMPLOYMENT_STATUSES = [
    'salaried',
    'civil_servant',
    'self_employed',
    'merchant',
    'retired',
    'unemployed'
];

export const EMPLOYMENT_STATUS_LABELS = {
    salaried: 'Salarié',
    civil_servant: 'Fonctionnaire',
    self_employed: 'Indépendant',
    merchant: 'Commerçant',
    retired: 'Retraité',
    unemployed: 'Sans emploi'
};

export const TONES = ['primary', 'success', 'warning', 'neutral', 'danger', 'violet'];
