// shared/name-match.mjs — rapprochement de noms, partagé par le chat et le MCP.
//
// Un conseiller tape « driiss zaroul », « Jawad Hati » ou « Mohamed Naji » pour
// « Driss Zaroual », « Jaouad Habti » ou « Mohammed Najih ». Une recherche par
// sous-chaîne ne rend rien et le modèle conclut alors que le client n'existe
// pas. Ce module note chaque fiche, mot à mot, avec les variantes de
// translittération de `foldName`, et rend un niveau de confiance — jamais un
// simple booléen.
//
// Le scoring est identique pour l'application et le serveur MCP : une fiche se
// trouve de la même façon des deux côtés. Module pur : ni DOM ni réseau.

import { fold, foldName } from './text.mjs';

/** Distance d'édition classique, en O(m·n). */
export function levenshtein(a, b) {
    const left = String(a ?? '');
    const right = String(b ?? '');
    if (left === right) return 0;
    if (!left.length) return right.length;
    if (!right.length) return left.length;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 1; i <= left.length; i += 1) {
        const current = [i];
        for (let j = 1; j <= right.length; j += 1) {
            const cost = left[i - 1] === right[j - 1] ? 0 : 1;
            current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
        }
        previous = current;
    }
    return previous[right.length];
}

function similarityOf(left, right) {
    const longest = Math.max(left.length, right.length);
    if (longest === 0) return 1;
    return 1 - levenshtein(left, right) / longest;
}

/** Similarité 0..1 entre deux mots, accents et casse ignorés. */
export function similarity(a, b) {
    const left = fold(a);
    const right = fold(b);
    if (!left && !right) return 1;
    return similarityOf(left, right);
}

/**
 * Vrai si `needle` tombe sur un début ou une fin de mot, séparé par une espace
 * ou un trait d'union. C'est ce qui distingue « ali » dans « Ali Dichari » de
 * « ali » dans « khalid » : un nom court ne doit pas se cacher au milieu d'un
 * autre (même règle que `nameWordCited`).
 */
function atBoundary(haystack, needle) {
    if (!needle) return false;
    let from = 0;
    while (from <= haystack.length - needle.length) {
        const index = haystack.indexOf(needle, from);
        if (index === -1) return false;
        const separator = character => character === ' ' || character === '-';
        const before = index === 0 || separator(haystack[index - 1]);
        const end = index + needle.length;
        const after = end === haystack.length || separator(haystack[end]);
        if (before && after) return true;
        from = index + 1;
    }
    return false;
}

/**
 * Score d'un mot cherché face à un mot du nom, 0..1. Un mot de quatre lettres
 * et plus compte comme tranche (« aziz » dans « abd-elaziz ») ; un mot plus
 * court n'accepte qu'un début ou une fin de mot, sinon la similarité seule.
 */
function scoreOfWords(left, right) {
    if (!left || !right) return 0;
    if (left === right) return 1;
    const shortest = Math.min(left.length, right.length);
    if (shortest < 3) return similarityOf(left, right);
    if (right.includes(left)) {
        return left.length >= 4 || atBoundary(right, left) ? 0.95 : similarityOf(left, right);
    }
    if (left.includes(right)) {
        return right.length >= 4 || atBoundary(left, right) ? 0.9 : similarityOf(left, right);
    }
    let best = similarityOf(left, right);
    const from = Math.max(3, left.length - 2);
    const to = Math.min(right.length, left.length + 2);
    for (let size = from; size <= to; size += 1) {
        for (let start = 0; start + size <= right.length; start += 1) {
            best = Math.max(best, similarityOf(left, right.slice(start, start + size)));
        }
    }
    return best;
}

/** Score brut d'un mot, accents et casse ignorés (pièces, libellés). */
export function wordScore(token, word) {
    return scoreOfWords(fold(token), fold(word));
}

function nameWordScore(token, word) {
    return scoreOfWords(foldName(token), foldName(word));
}

function wordsOf(value) {
    return fold(value).split(' ').filter(Boolean);
}

function nameWordsOf(value) {
    return foldName(value).split(' ').filter(Boolean);
}

/**
 * Score d'un nom : chaque mot de la recherche est comparé à son meilleur mot
 * du nom, puis moyenné. « driiss zaroul » face à « Driss Zaroual » vaut ~0,9.
 * @param {string} query
 * @param {string} name
 * @returns {number} 0..1
 */
export function nameScore(query, name) {
    const tokens = nameWordsOf(query);
    const words = nameWordsOf(name);
    if (tokens.length === 0 || words.length === 0) return 0;
    let total = 0;
    for (const token of tokens) {
        let best = 0;
        for (const word of words) best = Math.max(best, nameWordScore(token, word));
        total += best;
    }
    return total / tokens.length;
}

/**
 * Champs qui nomment un emprunteur. `name` seul ne suffit pas : un particulier
 * est souvent enregistré sous son patronyme, et une entreprise sous sa raison
 * sociale ou son gérant.
 * @param {Object} borrower
 * @returns {Array<string|null|undefined>}
 */
export function borrowerIdentity(borrower) {
    return [
        borrower?.name,
        borrower?.first_name,
        borrower?.last_name,
        borrower?.phone,
        borrower?.legal_identifier,
        borrower?.registration_number,
        borrower?.email
    ];
}

/**
 * Score d'une identité répartie sur plusieurs champs : nom, prénom, raison
 * sociale, téléphone, identifiant.
 * @param {string} query
 * @param {Array<string|null|undefined>} values
 * @returns {number} 0..1
 */
export function identityScore(query, values) {
    const needle = foldName(query);
    if (!needle) return 0;
    const fields = (Array.isArray(values) ? values : [values]).map(fold).filter(Boolean);
    if (fields.length === 0) return 0;
    if (fields.some(field => atBoundary(field, needle))) return 1;
    const digits = String(query ?? '').replace(/\D/g, '');
    if (digits.length >= 4 && fields.some(field => field.replace(/\D/g, '').includes(digits))) return 0.98;
    return nameScore(query, fields.join(' '));
}

/** Seuil au-dessus duquel un nom est tenu pour correspondant. */
export const NAME_MATCH_THRESHOLD = 0.75;

/**
 * Seuil du repli : en dessous de `NAME_MATCH_THRESHOLD`, une fiche n'est plus
 * une correspondance, mais elle peut être proposée comme « s'en rapproche »
 * plutôt que de laisser croire que la base est vide.
 */
export const APPROXIMATE_THRESHOLD = 0.6;

/** Vrai si le nom ressemble assez à la recherche. */
export function nameMatches(query, name) {
    return nameScore(query, name) >= NAME_MATCH_THRESHOLD;
}

/**
 * Vrai quand un mot de nom est cité dans une demande : le même mot, ou une
 * faute légère pour un mot d'au moins quatre lettres — jamais une tranche.
 * @param {string} token - Mot écrit par l'utilisateur.
 * @param {string} word - Mot du nom de la fiche.
 * @returns {boolean}
 */
export function nameWordCited(token, word) {
    const left = foldName(token);
    const right = foldName(word);
    if (!left || !right) return false;
    if (left === right) return true;
    if (Math.min(left.length, right.length) < 4) return false;
    return similarityOf(left, right) >= 0.75;
}

/** Part des mots cherchés qui tombent juste sur un mot du nom. */
function coverage(tokens, values) {
    const words = nameWordsOf((Array.isArray(values) ? values : [values]).filter(Boolean).join(' '));
    if (tokens.length === 0 || words.length === 0) return 0;
    const hits = tokens.filter(token => words.some(word => nameWordScore(token, word) >= 0.9)).length;
    return hits / tokens.length;
}

/**
 * Fiches classées face à une demande, les plus proches d'abord. Seules les
 * fiches au-dessus du seuil de repli sont rendues : une liste de noms sans
 * rapport ne sert à personne.
 * @param {string} query
 * @param {Array<Object>} items
 * @param {(item:Object) => Array<string|null|undefined>} [identityOf]
 * @returns {Array<{item:Object, score:number, couverture:number}>}
 */
export function rankCandidates(query, items, identityOf = borrowerIdentity) {
    const text = String(query ?? '').trim();
    if (!text || !Array.isArray(items)) return [];
    const tokens = nameWordsOf(text);
    return items
        .map(item => {
            const values = identityOf(item) ?? [];
            return { item, score: identityScore(text, values), couverture: coverage(tokens, values) };
        })
        .filter(entry => entry.score >= APPROXIMATE_THRESHOLD)
        .sort((left, right) => right.score - left.score || right.couverture - left.couverture);
}

/**
 * Niveau d'une résolution : `exact` au-dessus du seuil, `probable` quand au
 * moins la moitié des mots cherchés tombent juste, `possible` sinon.
 * @param {Array<{score:number, couverture:number}>} candidats
 * @returns {'exact'|'probable'|'possible'|'aucun'}
 */
export function resolutionLevel(candidats) {
    const best = candidats?.[0];
    if (!best) return 'aucun';
    if (best.score >= NAME_MATCH_THRESHOLD) return 'exact';
    return best.couverture >= 0.5 ? 'probable' : 'possible';
}

/**
 * Résolution d'un nom : niveau et candidats classés.
 * @param {string} query
 * @param {Array<Object>} items
 * @param {(item:Object) => Array<string|null|undefined>} [identityOf]
 * @returns {{niveau:string, candidats:Array<Object>}}
 */
export function resolveCandidates(query, items, identityOf = borrowerIdentity) {
    const candidats = rankCandidates(query, items, identityOf);
    return { niveau: resolutionLevel(candidats), candidats };
}

/**
 * Fiches d'un emprunteur : le nombre de dossiers départage deux homonymes.
 * @param {string} query
 * @param {Array<Object>} borrowers
 * @param {{dossierCountOf?:(borrower:Object)=>number}} [options]
 * @returns {{niveau:string, candidats:Array<Object>}}
 */
export function resolveBorrowerCandidates(query, borrowers, { dossierCountOf = null } = {}) {
    const resolved = resolveCandidates(query, borrowers, borrowerIdentity);
    if (typeof dossierCountOf === 'function') {
        resolved.candidats.sort((left, right) => right.score - left.score
            || (dossierCountOf(right.item) ?? 0) - (dossierCountOf(left.item) ?? 0));
    }
    return resolved;
}

/**
 * Filtre d'une liste par un nom, avec le repli des outils de liste : exact
 * d'abord ; sinon les fiches proches, marquées `approximatif`. Aucun repli sur
 * une requête courte (« Ali », « BX ») : elle désigne déjà un mot précis.
 * @param {string} query
 * @param {Array<Object>} items
 * @param {(item:Object) => Array<string|null|undefined>} [identityOf]
 * @param {{minLength?:number}} [options]
 * @returns {{niveau:string, items:Array<Object>, approximatif:boolean}}
 */
export function selectByName(query, items, identityOf = borrowerIdentity, { minLength = 4 } = {}) {
    const text = String(query ?? '').trim();
    if (!text) return { niveau: 'aucun', items: [], approximatif: false };
    // La barre de recherche d'une liste accepte une tranche (« consomm »,
    // « casab ») : la sous-chaîne reste la première règle, comme à l'écran.
    const needle = fold(text);
    const plain = items.filter(item => (identityOf(item) ?? [])
        .filter(Boolean)
        .some(value => fold(value).includes(needle)));
    if (plain.length > 0) return { niveau: 'exact', items: plain, approximatif: false };
    const resolved = resolveCandidates(text, items, identityOf);
    const exact = resolved.candidats.filter(entry => entry.score >= NAME_MATCH_THRESHOLD);
    if (exact.length > 0) return { niveau: 'exact', items: exact.map(entry => entry.item), approximatif: false };
    const near = text.length >= minLength ? resolved.candidats : [];
    if (near.length === 0) return { niveau: 'aucun', items: [], approximatif: false };
    return { niveau: resolved.niveau, items: near.map(entry => entry.item), approximatif: true };
}
