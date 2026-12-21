// shared/referentials-dossiers.mjs
//
// Statuts, priorités et types de dossier : les valeurs que Postgres contraint
// et que l'app, le MCP et les vues affichent. Aucune dépendance.
//
// Réexporté par `referentials.mjs` : les importeurs gardent le même chemin.

// public.dossiers.status — contrainte CHECK recopiée dans dossier_statuses.
export const DOSSIER_STATUSES = {
    MONTAGE: 'Montage du dossier',
    ENVOYE: 'Envoyé aux banques',
    NEGOCIATION: 'Négociation offres',
    ACCORDER: 'Accorder',
    EN_COURS_DEBLOCAGE: 'En cours de déblocage',
    DEBLOQUE: 'Débloqué',
    EN_REMBOURSEMENT: 'En cours de remboursement',
    REMBOURSEMENT_DIFFERE: 'Remboursement différé',
    MAIN_LEVEE: 'Main levée',
    SOLDE: 'Soldé',
    PAUSE: 'Pause',
    REFUSE: 'Refusé',
    ANNULE: 'Annulé'
};

// Ordre du pipeline : c'est aussi l'ordre des colonnes du kanban et du menu.
export const DOSSIER_STATUS_VALUES = Object.values(DOSSIER_STATUSES);

export const DOSSIER_STATUS_DEFINITIONS = [
    { value: DOSSIER_STATUSES.MONTAGE, label: DOSSIER_STATUSES.MONTAGE, tone: 'primary' },
    { value: DOSSIER_STATUSES.ENVOYE, label: DOSSIER_STATUSES.ENVOYE, tone: 'warning' },
    { value: DOSSIER_STATUSES.NEGOCIATION, label: DOSSIER_STATUSES.NEGOCIATION, tone: 'warning' },
    { value: DOSSIER_STATUSES.ACCORDER, label: DOSSIER_STATUSES.ACCORDER, tone: 'success' },
    { value: DOSSIER_STATUSES.EN_COURS_DEBLOCAGE, label: DOSSIER_STATUSES.EN_COURS_DEBLOCAGE, tone: 'success' },
    { value: DOSSIER_STATUSES.DEBLOQUE, label: DOSSIER_STATUSES.DEBLOQUE, tone: 'success' },
    { value: DOSSIER_STATUSES.EN_REMBOURSEMENT, label: DOSSIER_STATUSES.EN_REMBOURSEMENT, tone: 'violet' },
    { value: DOSSIER_STATUSES.REMBOURSEMENT_DIFFERE, label: DOSSIER_STATUSES.REMBOURSEMENT_DIFFERE, tone: 'violet' },
    { value: DOSSIER_STATUSES.MAIN_LEVEE, label: DOSSIER_STATUSES.MAIN_LEVEE, tone: 'neutral' },
    { value: DOSSIER_STATUSES.SOLDE, label: DOSSIER_STATUSES.SOLDE, tone: 'neutral' },
    { value: DOSSIER_STATUSES.PAUSE, label: DOSSIER_STATUSES.PAUSE, tone: 'danger' },
    { value: DOSSIER_STATUSES.REFUSE, label: DOSSIER_STATUSES.REFUSE, tone: 'danger' },
    { value: DOSSIER_STATUSES.ANNULE, label: DOSSIER_STATUSES.ANNULE, tone: 'danger' }
];

// Statut d'ouverture : tant qu'aucun changement n'est enregistré, un dossier
// nouvellement créé en est là.
export const DEFAULT_DOSSIER_STATUS = DOSSIER_STATUSES.MONTAGE;
/** Statut de dossier → teinte du badge (`TONES`), lue par le tableau et le chat. */
export const DOSSIER_STATUS_TONES = Object.freeze(
    Object.fromEntries(DOSSIER_STATUS_DEFINITIONS.map(status => [status.value, status.tone]))
);
// public.dossiers.priority — aucune trace dans l'historique pour 'none'.
export const PRIORITIES = ['none', 'red', 'yellow', 'gray', 'green'];
export const DEFAULT_PRIORITY = 'gray';

// Libellé et teinte de chaque priorité : le drapeau du tableau, le groupement,
// les filtres et le panneau Assistant lisent tous cette liste.
export const PRIORITY_DEFINITIONS = [
    { value: 'red', label: 'Priorité élevée', tone: 'danger' },
    { value: 'yellow', label: 'Priorité moyenne', tone: 'warning' },
    { value: 'gray', label: 'Priorité normale', tone: 'neutral' },
    { value: 'green', label: 'Débloqué', tone: 'success' },
    { value: 'none', label: 'Pas de priorité', tone: 'neutral' }
];

/** Code de priorité → libellé affiché. Une valeur inconnue n'a pas d'entrée. */
export const PRIORITY_LABELS = Object.freeze(
    Object.fromEntries(PRIORITY_DEFINITIONS.map(item => [item.value, item.label]))
);

/** Code de priorité → teinte du badge (`TONES`). */
export const PRIORITY_TONES = Object.freeze(
    Object.fromEntries(PRIORITY_DEFINITIONS.map(item => [item.value, item.tone]))
);

// public.dossier_offers.status et public.dossier_offers.rate_type.
export const OFFER_STATUS_DEFINITIONS = [
    { value: 'Offre émise', label: 'Offre émise', tone: 'primary' },
    { value: 'Acceptée par le client', label: 'Acceptée par le client', tone: 'success' },
    { value: 'Refusée par le client', label: 'Refusée par le client', tone: 'danger' }
];
export const OFFER_STATUSES = OFFER_STATUS_DEFINITIONS.map(status => status.value);
export const RATE_TYPES = ['Fixe', 'Variable'];

// public.dossier_documents.status et public.borrower_document_files.status.
// La teinte suit celle des pastilles de la fiche partagée : reçu se lit comme
// une attente, validé comme un feu vert, manquant ou expiré comme une alerte.
export const DOCUMENT_STATUS_DEFINITIONS = [
    { value: 'Non Reçu', label: 'Non Reçu', tone: 'neutral' },
    { value: 'Reçu', label: 'Reçu', tone: 'warning' },
    { value: 'Manquant', label: 'Manquant', tone: 'danger' },
    { value: 'Expiré', label: 'Expiré', tone: 'danger' },
    { value: 'Invalide', label: 'Invalide', tone: 'danger' },
    { value: 'Validé', label: 'Validé', tone: 'success' }
];
export const DOCUMENT_STATUSES = DOCUMENT_STATUS_DEFINITIONS.map(status => status.value);
/** Statut de pièce → teinte du badge (`TONES`), lue par la fiche et le chat. */
export const DOCUMENT_STATUS_TONES = Object.freeze(
    Object.fromEntries(DOCUMENT_STATUS_DEFINITIONS.map(status => [status.value, status.tone]))
);
export const RECEIVED_DOCUMENT_STATUSES = ['Reçu', 'Validé'];
export const DEFAULT_DOCUMENT_STATUS = 'Non Reçu';

export const BORROWER_TYPES = ['Entreprise', 'Particulier'];

// La catégorie de documents à réclamer dépend du type d'emprunteur.
export const CATEGORY_BY_BORROWER_TYPE = {
    Entreprise: 'entreprise',
    Particulier: 'particuliers'
};

// public.credit_types.status — valeurs lues par la page Types de crédit.
export const CREDIT_TYPE_STATUSES = ['active', 'inactive'];
