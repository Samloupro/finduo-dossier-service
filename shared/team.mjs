// shared/team.mjs
//
// Règles pures de Paramètres → Équipe : forme d'un membre, refus d'une
// modification, filtres de la liste. Aucun accès DOM ni Supabase : l'écran et
// son test importent les mêmes fonctions, et le vocabulaire des rôles vient de
// `shared/referentials.mjs`, comme la base.

import { USER_ROLE_LABELS, USER_ROLES } from './referentials.mjs';

/** PostgREST rend une relation plusieurs-à-un tantôt en objet, tantôt en tableau. */
function firstOf(value) {
    return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

/**
 * Nom affiché d'un compte : le nom choisi, sinon prénom + nom, sinon l'email.
 * @param {Object|null|undefined} profile - Ligne `profiles`.
 * @returns {string}
 */
export function teamMemberName(profile) {
    const full = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim();
    return (profile?.display_name ?? '').trim() || full || profile?.email || 'Compte sans nom';
}

/**
 * Deux initiales pour l'avatar de la liste.
 * @param {string} name
 * @returns {string}
 */
export function teamMemberInitials(name) {
    const initials = String(name ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map(part => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
    return initials || '?';
}

/**
 * Adresse e-mail normalisée pour l'ajout d'un membre.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeTeamEmail(value) {
    return String(value ?? '').trim().toLowerCase();
}

/**
 * Vrai si l'adresse peut servir à inviter un membre.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidTeamEmail(value) {
    return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizeTeamEmail(value));
}

/**
 * Vrai si le rôle existe dans le référentiel partagé.
 * @param {string} role
 * @returns {boolean}
 */
export function isKnownRole(role) {
    return USER_ROLES.includes(role);
}

/**
 * Libellé français d'un rôle.
 * @param {string} role
 * @returns {string}
 */
export function roleLabel(role) {
    return USER_ROLE_LABELS[role] ?? role ?? '—';
}

/** Longueur minimale d'un mot de passe temporaire confié à un nouveau compte. */
export const MIN_TEAM_PASSWORD_LENGTH = 8;

/**
 * Vrai si le mot de passe peut être confié à un nouveau compte : longueur
 * minimale, une lettre et un chiffre. Volontairement simple : le serveur
 * applique sa propre politique, ceci attrape surtout les fautes de frappe.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidTemporaryPassword(value) {
    const password = String(value ?? '');
    return password.length >= MIN_TEAM_PASSWORD_LENGTH
        && /[A-Za-z]/.test(password)
        && /\d/.test(password);
}

const PASSWORD_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PASSWORD_DIGITS = '23456789';
const PASSWORD_ALPHABET = `abcdefghjkmnpqrstuvwxyz${PASSWORD_LETTERS}${PASSWORD_DIGITS}`;

/**
 * Suggère un mot de passe temporaire lisible : sans 0/O ni 1/l/I, avec au
 * moins une majuscule et un chiffre pour passer la politique minimale.
 * @param {number} [length]
 * @returns {string}
 */
export function suggestTemporaryPassword(length = 12) {
    const size = Math.max(MIN_TEAM_PASSWORD_LENGTH, Math.floor(Number(length)) || 12);
    const values = new Uint32Array(size);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(values);
    else for (let index = 0; index < size; index++) values[index] = Math.floor(Math.random() * 0xffffffff);

    const characters = Array.from(values, value => PASSWORD_ALPHABET[value % PASSWORD_ALPHABET.length]);
    characters[0] = PASSWORD_LETTERS[values[0] % PASSWORD_LETTERS.length];
    characters[1] = PASSWORD_DIGITS[values[1] % PASSWORD_DIGITS.length];
    return characters.join('');
}

/**
 * Adhésion `organization_members` (profil et organisation joints) → objet
 * d'affichage stable pour la vue.
 * @param {Object} member - Ligne PostgREST avec `profiles` et `organizations`.
 * @returns {{userId:string, organizationId:string, organization:string|null, email:string, name:string, initials:string, role:string, roleLabel:string, active:boolean, pending:boolean, invitationEmail:string, addedAt:string|null}}
 */
export function formatTeamMember(member = {}) {
    const profile = firstOf(member?.profiles) ?? {};
    const organization = firstOf(member?.organizations) ?? {};
    const name = teamMemberName(profile);
    const role = member?.role ?? profile.role ?? 'member';
    return {
        userId: member?.user_id ?? profile.id ?? '',
        organizationId: member?.organization_id ?? organization.id ?? '',
        organization: organization.name ?? null,
        email: profile.email ?? '',
        name,
        initials: teamMemberInitials(name),
        role,
        roleLabel: roleLabel(role),
        active: member?.is_active === true,
        pending: false,
        invitationEmail: '',
        addedAt: member?.created_at ?? null
    };
}

/**
 * Invitation `organization_invitations` (organisation jointe) → objet
 * d'affichage de la liste. Le compte n'existe pas encore : `userId` reste vide
 * et la ligne est en attente, donc sans changement de rôle ni d'activation.
 * @param {Object} invitation - Ligne PostgREST avec `organizations`.
 * @returns {{userId:string, organizationId:string, organization:string|null, email:string, name:string, initials:string, role:string, roleLabel:string, active:boolean, pending:boolean, invitationEmail:string, addedAt:string|null}}
 */
export function formatTeamInvitation(invitation = {}) {
    const organization = firstOf(invitation?.organizations) ?? {};
    const email = normalizeTeamEmail(invitation?.email);
    const name = [invitation?.first_name, invitation?.last_name].filter(Boolean).join(' ').trim() || email;
    const role = invitation?.role ?? 'member';
    return {
        userId: '',
        organizationId: invitation?.organization_id ?? organization.id ?? '',
        organization: organization.name ?? null,
        email,
        name,
        initials: teamMemberInitials(name),
        role,
        roleLabel: roleLabel(role),
        active: false,
        pending: true,
        invitationEmail: email,
        firstName: invitation?.first_name ?? null,
        lastName: invitation?.last_name ?? null,
        addedAt: invitation?.created_at ?? null
    };
}

/**
 * Refus d'une modification, en clair, ou `null` quand elle est permise.
 * Les mêmes garde-fous que le serveur MCP : personne ne se désactive ni ne
 * retire son propre rôle d'administrateur, sinon l'organisation se retrouve
 * sans personne pour rouvrir la page.
 * @param {{userId:string}} member - Membre visé.
 * @param {{userId?:string, role?:string, active?:boolean}} change - Auteur et changement.
 * @returns {string|null}
 */
export function refusalForChange(member, { userId, role, active } = {}) {
    if (!member?.userId) return 'Compte introuvable dans l’organisation.';
    if (member.role === 'host') return 'Le compte Host est intouchable : son rôle et son activation ne changent pas.';
    if (role !== undefined && role !== null && role === 'host') return 'Le rôle Host ne s’attribue pas depuis l’équipe.';
    if (role !== undefined && role !== null && !isKnownRole(role)) return `Rôle inconnu : ${role}.`;
    if (member.userId !== userId) return null;
    if (active === false) return 'Tu ne peux pas désactiver ton propre compte.';
    if (role && role !== 'admin') return 'Tu ne peux pas retirer ton propre rôle d’administrateur.';
    return null;
}

/**
 * Comptes visibles selon la recherche et les filtres de la barre d'outils.
 * @param {Array<Object>} members - Membres formatés.
 * @param {{search?:string, role?:string, status?:string}} filters
 * @returns {Array<Object>}
 */
/**
 * Refus du retrait d'un membre de l'organisation, ou `null` quand il est
 * permis. Personne ne se retire soi-même, et une invitation en attente n'est
 * pas un membre.
 * @param {{userId:string, pending?:boolean}} member
 * @param {{userId?:string}} [context] - Auteur du retrait.
 * @returns {string|null}
 */
export function refusalForRemoval(member, { userId } = {}) {
    if (!member?.userId) return 'Compte introuvable dans l’organisation.';
    if (member.role === 'host') return 'Le compte Host est intouchable : il ne se retire pas.';
    if (member.pending) return 'Une invitation en attente ne se retire pas comme un membre.';
    if (member.userId === userId) return 'Tu ne peux pas retirer ton propre compte de l’équipe.';
    return null;
}

/**
 * Refus d'une réinitialisation de mot de passe, ou `null` quand elle est
 * permise. Le mot de passe existant n'est jamais lisible : seule une nouvelle
 * valeur temporaire peut être générée et remise à la personne.
 * @param {{userId:string, role?:string|null, pending?:boolean}} member
 * @param {{userId?:string}} [context] - Auteur de la réinitialisation.
 * @returns {string|null}
 */
export function refusalForPasswordReset(member, { userId } = {}) {
    if (!member?.userId) return 'Compte introuvable dans l’organisation.';
    if (member.pending) return 'Une invitation en attente n’a pas encore de mot de passe à réinitialiser.';
    if (member.role === 'host') return 'Le compte Host est intouchable : son mot de passe ne se réinitialise pas ici.';
    if (member.userId === userId) return 'Tu ne peux pas réinitialiser ton propre mot de passe ici : utilise tes informations personnelles.';
    return null;
}

/**
 * Refus d'une connexion « comme ce membre », ou `null` quand elle est permise.
 * Le Host est intouchable, on ne se connecte pas comme soi-même, et un compte
 * en attente ou désactivé n'a pas de session à ouvrir.
 * @param {{userId:string, role?:string|null, active?:boolean, pending?:boolean}} member
 * @param {{userId?:string}} [context] - Auteur de la connexion.
 * @returns {string|null}
 */
export function refusalForImpersonation(member, { userId } = {}) {
    if (!member?.userId) return 'Compte introuvable dans l’organisation.';
    if (member.pending) return 'Une invitation en attente n’a pas de compte à ouvrir.';
    if (member.role === 'host') return 'Le compte Host est intouchable.';
    if (member.active !== true) return 'Ce compte est désactivé : il n’y a rien à ouvrir.';
    if (member.userId === userId) return 'Tu es déjà connecté à ce compte.';
    return null;
}

/**
 * Comptes visibles selon la recherche et les filtres de la barre d'outils.
 * @param {Array<Object>} members - Membre ou invitation formatés.
 * @param {{search?:string, role?:string, status?:string}} filters
 * @returns {Array<Object>}
 */
export function filterTeamMembers(members = [], { search = '', role = '', status = '' } = {}) {
    const needle = String(search ?? '').trim().toLowerCase();
    return members.filter(member => {
        if (role && member.role !== role) return false;
        if (status === 'pending' && !member.pending) return false;
        if (status === 'active' && (member.pending || !member.active)) return false;
        if (status === 'inactive' && (member.pending || member.active)) return false;
        if (!needle) return true;
        return `${member.name} ${member.email}`.toLowerCase().includes(needle);
    });
}

/**
 * Chiffres du bandeau de la liste. Les invitations en attente comptent dans le
 * total mais ni parmi les actifs ni parmi les désactivés.
 * @param {Array<Object>} members
 * @returns {{total:number, active:number, inactive:number, pending:number}}
 */
export function teamSummary(members = []) {
    const total = members.length;
    const pending = members.filter(member => member.pending).length;
    const active = members.filter(member => !member.pending && member.active).length;
    return { total, active, inactive: total - active - pending, pending };
}

/**
 * Date lisible d'une adhésion, jamais « Invalid Date ».
 * @param {string|null|undefined} value - Date ISO.
 * @param {string} [locale]
 * @returns {string}
 */
export function formatTeamDate(value, locale = 'fr-FR') {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    }).format(date);
}
