// app/utils/document-order.js
//
// Ordre d'affichage des versions d'une pièce : la période la plus récente
// d'abord. La date d'upload ne dit rien de la période couverte : un relevé de
// décembre peut arriver après celui de novembre, et un ancien mois est souvent
// redéposé plus tard. On lit donc le mois dans le nom du fichier, qui suit la
// convention de nommage (`mois 11 2026`, `30_11_2026`, `11/2026`, `11-2026`,
// `2026-11`), et la date de création ne sert que de repli.

const MOIS_ANNEE = /(?:^|[^\d])mois\s+(\d{1,2})(?:\s+(\d{4}))?/gi;
const JOUR_MOIS_ANNEE = /(?:^|[^\d])(\d{1,2})[_\-\/.](\d{1,2})[_\-\/.](\d{4})(?!\d)/g;
// Noms déposés sans le mot « mois » : « 11/2026 » ou « 11-2026 » (mois puis
// année) et « 2026-11 » (année puis mois). Le tiret, le point et le souligné
// servent aussi de séparateurs selon qui a nommé le fichier ; l'année est
// bornée à 19xx/20xx pour qu'une suite de chiffres ne passe pas pour une date.
const MOIS_ANNEE_NUM = /(?:^|[^\d])(\d{1,2})[_./-]((?:19|20)\d{2})(?!\d)/g;
const ANNEE_MOIS_NUM = /(?:^|[^\d])((?:19|20)\d{2})[_./-](\d{1,2})(?!\d)/g;
// Une pièce annuelle (« Relevés Entreprise - année 2025 - … ») n'a pas de
// mois : elle se range en fin d'année, après les relevés mensuels de 2025.
const ANNEE_SEULE = /(?:^|[^\d])ann[ée]e\s+((?:19|20)\d{2})(?!\d)/gi;

// Les fusions annuelles vivent dans ce dossier de stockage (voir
// utils/bank-statement-merges.js). Défini ici : l'ordre d'affichage en a besoin
// et le module de fusion importe déjà celui-ci, jamais l'inverse.
export const MERGED_SEGMENT = '_fusions';

function estFusion(file) {
    return String(file?.storage_path ?? '').includes(`/${MERGED_SEGMENT}/`);
}

// Une année au-delà de l'année prochaine ne vient pas d'une période : c'est une
// suite de chiffres d'un nom technique (« 01-2048d13f… »). La lire ferait
// fusionner un relevé dans une année 2048 et fausserait l'ordre d'affichage.
function anneePlausible(annee) {
    return annee <= new Date().getUTCFullYear() + 1;
}

function dateDeCreation(file) {
    const temps = Date.parse(file?.created_at ?? '');
    return Number.isNaN(temps) ? 0 : temps;
}

// Un nom sans année (« mois 10 ») désigne le cycle courant : le mois est
// rattaché à l'année du dépôt, en reculant d'un an quand le mois est postérieur
// au mois d'upload (un relevé de décembre déposé en janvier).
function anneeDeduite(file, mois) {
    const date = new Date(dateDeCreation(file) || Date.now());
    const annee = date.getUTCFullYear();
    const moisDepot = date.getUTCMonth() + 1;
    return mois > moisDepot ? annee - 1 : annee;
}

function premierMatchValide(regex, nom, valider) {
    for (const match of nom.matchAll(regex)) {
        const valeurs = valider(match);
        if (valeurs) return valeurs;
    }
    return null;
}

/**
 * Période d'un fichier, en mois absolus (année × 12 + mois), ou null quand le
 * nom ne porte aucune date exploitable.
 * @param {{ original_name?: string, created_at?: string }|null} file
 * @returns {number|null}
 */
export function documentPeriodKey(file) {
    const nom = String(file?.original_name ?? '');
    if (!nom) return null;

    const moisAnnee = premierMatchValide(MOIS_ANNEE, nom, match => {
        const mois = Number(match[1]);
        if (mois < 1 || mois > 12) return null;
        const annee = match[2] ? Number(match[2]) : anneeDeduite(file, mois);
        if (!anneePlausible(annee)) return null;
        return annee * 12 + mois;
    });
    if (moisAnnee) return moisAnnee;

    const dateComplete = premierMatchValide(JOUR_MOIS_ANNEE, nom, match => {
        const jour = Number(match[1]);
        const mois = Number(match[2]);
        const annee = Number(match[3]);
        if (jour < 1 || jour > 31 || mois < 1 || mois > 12 || annee < 1900 || !anneePlausible(annee)) return null;
        return annee * 12 + mois;
    });
    if (dateComplete) return dateComplete;

    // « 2026-11 » avant « 11-2026 » : quand les deux se présentent, l'année en
    // tête est la lecture explicite, jamais un morceau de numéro.
    const anneeMois = premierMatchValide(ANNEE_MOIS_NUM, nom, match => {
        const annee = Number(match[1]);
        const mois = Number(match[2]);
        if (mois < 1 || mois > 12 || !anneePlausible(annee)) return null;
        return annee * 12 + mois;
    });
    if (anneeMois) return anneeMois;

    const moisAnneeNum = premierMatchValide(MOIS_ANNEE_NUM, nom, match => {
        const mois = Number(match[1]);
        const annee = Number(match[2]);
        if (mois < 1 || mois > 12 || !anneePlausible(annee)) return null;
        return annee * 12 + mois;
    });
    if (moisAnneeNum) return moisAnneeNum;

    // Pièce annuelle : elle suit les douze mois de son année.
    const anneeSeule = premierMatchValide(ANNEE_SEULE, nom, match => {
        const annee = Number(match[1]);
        return anneePlausible(annee) ? annee * 12 + 12 : null;
    });
    return anneeSeule;
}

/**
 * Comparateur pour `Array.prototype.sort` : les fusions annuelles d'abord (la
 * série complète ouvre la liste), puis période décroissante, version active
 * d'abord à période égale, et upload le plus récent.
 * @param {Object} left
 * @param {Object} right
 * @returns {number}
 */
export function compareDocumentsByPeriod(left, right) {
    const fusionGauche = estFusion(left);
    const fusionDroite = estFusion(right);
    if (fusionGauche !== fusionDroite) return fusionGauche ? -1 : 1;
    const periodeGauche = documentPeriodKey(left);
    const periodeDroite = documentPeriodKey(right);
    if (periodeGauche !== periodeDroite) {
        if (periodeGauche === null) return 1;
        if (periodeDroite === null) return -1;
        return periodeDroite - periodeGauche;
    }
    const actif = Number(Boolean(right.is_active)) - Number(Boolean(left.is_active));
    if (actif) return actif;
    return dateDeCreation(right) - dateDeCreation(left);
}
