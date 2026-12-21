// shared/pages.mjs — liste unique des pages de l'application.
//
// Le menu, le routeur et la fiche d'un membre lisent tous ce registre : une
// page ajoutée ici apparaît dans la matrice d'accès sans être recopiée dans
// l'écran. Les clés sont celles de `data-view` dans la barre latérale et des
// routes de `app/core/pathRouter.js`.
//
// Module sans dépendance : chargé par le navigateur et par Node (tests).
//
// Ajouter une page ici ne suffit pas : une ligne de `member_page_access` est
// une liste blanche écrite au moment du verrouillage. Tant qu'un compte a une
// ligne, il faut une migration de données qui ajoute la nouvelle clé aux lignes
// existantes, sinon la page apparaît verrouillée pour ces comptes.

/**
 * @typedef {{key:string, label:string}} PageEntry
 * @typedef {{key:string, label:string, pages:PageEntry[]}} PageGroup
 */

/** Toutes les pages navigables, regroupées comme dans le menu. */
export const PAGE_GROUPS = Object.freeze([
    {
        key: 'navigation',
        label: 'Navigation',
        pages: [
            { key: 'dashboard', label: 'Tableau de bord' },
            { key: 'dossiers', label: 'Dossiers' },
            { key: 'clients', label: 'Clients' }
        ]
    },
    {
        key: 'referentiels',
        label: 'Référentiels',
        pages: [
            { key: 'banques', label: 'Banques partenaires' },
            { key: 'representants', label: 'Apporteurs d’affaires' }
        ]
    },
    {
        key: 'configuration',
        label: 'Configuration',
        pages: [
            { key: 'settings-general', label: 'Paramètres généraux' },
            { key: 'settings-team', label: 'Équipe' },
            { key: 'settings-ai', label: 'Intelligence artificielle' },
            { key: 'settings-assistant', label: 'Assistant IA' },
            { key: 'settings-connectors', label: 'Connecteurs' },
            { key: 'settings-credit-entreprise', label: 'Crédits Entreprise' },
            { key: 'settings-credit-particuliers', label: 'Crédits aux Particuliers' },
            { key: 'settings-document-schemas', label: 'Types de documents' }
        ]
    },
    {
        key: 'activite',
        label: 'Activité',
        pages: [
            { key: 'settings-logs', label: 'Journal' },
            { key: 'settings-logs-ai', label: 'Journal IA' },
            { key: 'corbeille', label: 'Corbeille' }
        ]
    },
    {
        key: 'compte',
        label: 'Compte',
        pages: [
            { key: 'user-profile', label: 'Informations utilisateur' }
        ]
    }
]);

/** Toutes les pages à plat, dans l'ordre du menu. */
export const PAGES = Object.freeze(PAGE_GROUPS.flatMap(group => group.pages));

/** Clés de page, dans l'ordre du menu. */
export const PAGE_KEYS = Object.freeze(PAGES.map(page => page.key));

/** Libellé d'une page par sa clé. */
export const PAGE_LABELS = Object.freeze(
    Object.fromEntries(PAGES.map(page => [page.key, page.label]))
);

// Pages qu'un compte ne peut jamais perdre : son propre profil, et la page
// Équipe pour un administrateur (sinon l'organisation peut se retrouver sans
// personne capable de rouvrir les accès).
export const SELF_PAGE = 'user-profile';
export const TEAM_PAGE = 'settings-team';

// Rôles qui ouvrent une page réservée. Une page absente de cette table est
// ouverte à tous les rôles. Source unique : le menu porte les mêmes
// `data-requires-role`, le routeur refuse la page et la liste des sorties
// proposées évite les pages qu'un rôle ne voit pas.
export const PAGE_ROLES = Object.freeze({
    [TEAM_PAGE]: Object.freeze(['host']),
    'settings-ai': Object.freeze(['admin', 'manager', 'host']),
    'settings-assistant': Object.freeze(['admin', 'manager', 'host']),
    'settings-connectors': Object.freeze(['admin', 'host']),
    'settings-logs': Object.freeze(['admin', 'manager', 'host']),
    // Même public que le journal : c'est le même lecteur, avec un angle IA.
    'settings-logs-ai': Object.freeze(['admin', 'manager', 'host'])
});

/**
 * Vrai si le rôle peut ouvrir la page, indépendamment du verrou par compte.
 * @param {string} pageKey
 * @param {string|null} role
 * @returns {boolean}
 */
export function isPageAllowedForRole(pageKey, role) {
    const roles = PAGE_ROLES[pageKey];
    if (!roles) return true;
    return roles.includes(role ?? '');
}

/**
 * Vrai si la clé est une page connue du registre.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isKnownPage(value) {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PAGE_LABELS, value);
}

/**
 * Libellé français d'une page, ou la clé brute si elle est inconnue.
 * @param {string} key
 * @returns {string}
 */
export function pageLabel(key) {
    return PAGE_LABELS[key] ?? String(key ?? '');
}

/**
 * Normalise une liste de pages lue en base ou en mémoire.
 * `null` / `undefined` / valeur non tableau = accès complet ; un tableau vide
 * reste un tableau vide (tout est verrouillé).
 * @param {unknown} value
 * @returns {string[]|null}
 */
export function normalizeAllowedPages(value) {
    if (value === null || value === undefined) return null;
    if (!Array.isArray(value)) return null;
    const unique = [];
    for (const entry of value) {
        if (isKnownPage(entry) && !unique.includes(entry)) unique.push(entry);
    }
    return unique;
}

/**
 * Vrai si une page est accessible pour ce compte.
 * @param {string} pageKey
 * @param {string[]|null|undefined} allowedPages - `null` = toutes les pages.
 * @param {{role?:string|null}} [context]
 * @returns {boolean}
 */
export function isPageAllowed(pageKey, allowedPages, { role = null } = {}) {
    // Le Host a tous les droits : aucun verrou de page ne le concerne.
    if (role === 'host') return true;
    // Page inconnue du registre : rien ne la verrouille, on ne bloque pas une
    // route technique au passage.
    if (!isKnownPage(pageKey)) return true;
    if (pageKey === SELF_PAGE) return true;
    if (pageKey === TEAM_PAGE && role === 'admin') return true;
    if (allowedPages === null || allowedPages === undefined) return true;
    return Array.isArray(allowedPages) && allowedPages.includes(pageKey);
}

/**
 * Liste effective des pages autorisées, en tenant compte des pages
 * indébloquables du rôle.
 * @param {string[]|null|undefined} allowedPages
 * @param {{role?:string|null}} [context]
 * @returns {string[]|null} `null` = toutes.
 */
export function effectiveAllowedPages(allowedPages, { role = null } = {}) {
    if (allowedPages === null || allowedPages === undefined) return null;
    const kept = PAGE_KEYS.filter(key => isPageAllowed(key, allowedPages, { role }));
    return kept;
}

/**
 * Inverse l'accès d'une page. Une absence de liste (accès complet) devient la
 * liste de toutes les pages sauf celle-ci.
 * @param {string[]|null|undefined} allowedPages
 * @param {string} pageKey
 * @returns {string[]}
 */
export function togglePage(allowedPages, pageKey) {
    const current = allowedPages === null || allowedPages === undefined
        ? [...PAGE_KEYS]
        : normalizeAllowedPages(allowedPages) ?? [];
    return current.includes(pageKey)
        ? current.filter(key => key !== pageKey)
        : [...current, pageKey].sort((left, right) => PAGE_KEYS.indexOf(left) - PAGE_KEYS.indexOf(right));
}

/**
 * Refus d'un verrouillage, en clair, ou `null` quand il est permis.
 * Le déverrouillage n'est jamais refusé.
 * @param {{pageKey:string, targetRole?:string|null, nextAllowed:string[]}} input
 * @returns {string|null}
 */
export function refusalForPageLock({ pageKey, targetRole = null, nextAllowed = [] }) {
    if (!isKnownPage(pageKey)) return `Page inconnue : ${pageKey}.`;
    if (Array.isArray(nextAllowed) && nextAllowed.includes(pageKey)) return null;
    if (pageKey === SELF_PAGE) return 'Le profil du compte reste toujours accessible.';
    if (pageKey === TEAM_PAGE && targetRole === 'admin') {
        return 'Un administrateur doit garder l’accès à la page Équipe.';
    }
    if (Array.isArray(nextAllowed) && nextAllowed.length === 0) {
        return 'Il faut laisser au moins une page accessible à ce compte.';
    }
    return null;
}

/**
 * Nombre de pages autorisées, pour le compteur de la fiche.
 * @param {string[]|null|undefined} allowedPages
 * @param {{role?:string|null}} [context]
 * @returns {{allowed:number, total:number}}
 */
export function pageAccessSummary(allowedPages, { role = null } = {}) {
    const effective = effectiveAllowedPages(allowedPages, { role });
    const allowed = effective === null ? PAGE_KEYS.length : effective.length;
    return { allowed, total: PAGE_KEYS.length };
}