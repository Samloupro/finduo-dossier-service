// shared/referentials-documents.mjs
//
// Catalogue des types de documents : codes, libellés, catégories et règles de
// nommage. Source unique du nom affiché partout.
//
// Réexporté par `referentials.mjs` : les importeurs gardent le même chemin.
// Trois modules voisins portent le reste et sont fusionnés ici :
//   - `referentials-documents-projet.mjs` : projet immobilier, financement,
//     sources (où se procurer chaque pièce) ;
//   - `referentials-documents-declinaisons.mjs` : les formes d'un type ;
//   - `referentials-documents-verification.mjs` : contrôle en ligne, libellé.

import { PROJECT_DOCUMENT_TYPES } from './referentials-documents-projet.mjs';

export * from './referentials-documents-projet.mjs';
export * from './referentials-documents-declinaisons.mjs';
export * from './referentials-documents-verification.mjs';

// ---------------------------------------------------------------------------
// Le catalogue, sans le projet ni le financement (module voisin).
// ---------------------------------------------------------------------------
export const DOCUMENT_TYPES = {
    // Entreprise — identification et juridique.
    enterprise_trade_register: 'Registre du commerce (modèle 7)',
    enterprise_trade_register_physique: 'Registre du commerce (modèle 7) — personne physique',
    enterprise_trade_register_morale: 'Registre du commerce (modèle 7) — personne morale',
    enterprise_trade_register_etranger: 'Registre du commerce (modèle 7) — société étrangère ou groupement',
    enterprise_articles: 'Statuts de la société',
    enterprise_ice_certificate: "Certificat de l'identifiant commun de l'entreprise",
    enterprise_tax_identifier: "Bulletin de notification du numéro d'identification fiscale",
    enterprise_registration_proof: "Attestation d'enregistrement",
    enterprise_domiciliation: 'Contrat de domiciliation',
    enterprise_manager_appointment: "PV d'assemblée / nomination du gérant",
    enterprise_lease: 'Contrat de bail',
    enterprise_property_title: 'Titre de propriété du local',
    enterprise_operating_authorization: "Récépissé de déclaration d'activité",
    enterprise_auto_entrepreneur_card: 'Carte auto-entrepreneur',
    enterprise_professional_card: 'Carte professionnelle',
    enterprise_legal_notice: 'Annonce légale',
    enterprise_negative_certificate: 'Certificat négatif',
    enterprise_presentation: "Présentation de l'entreprise",
    enterprise_address_proof: "Justificatif d'adresse de l'entreprise",

    // Entreprise — fiscal.
    enterprise_tax_compliance: 'Attestation de régularité fiscale',
    enterprise_tax_certificate: "Certificat d'imposition",
    enterprise_revenue_certificate: "Attestation du chiffre d'affaires déclaré",
    enterprise_business_tax: "Attestation d'inscription à la taxe professionnelle",
    enterprise_tax_receipt: 'Ordre de recette',
    enterprise_tax_return: 'Liasse fiscale',

    // Entreprise — financier.
    enterprise_financial_statements: 'États de synthèse',
    enterprise_bank_statements: 'Relevés bancaires entreprise',
    enterprise_bank_identity: "Attestation de relevé d'identité bancaire entreprise",
    enterprise_investment_plan: "Plan d'investissement",
    enterprise_business_plan: 'Business plan',

    // Particulier.
    individual_identity_card: "Carte nationale d'identité",
    individual_driving_license: 'Permis de conduire',
    individual_address_proof: "Justificatif d'adresse personnel",
    individual_work_certificate: 'Attestation de travail',
    individual_salary_certificate: 'Attestation de salaire',
    individual_payslips: 'Bulletin de paie',
    cnss_individual_registration: "Carte d'immatriculation à la CNSS",
    cnss_individual_salary_declaration: 'Attestation de déclaration des salaires',
    individual_cnss_history: 'Historique CNSS',
    individual_turnover_declaration: "Déclaration de chiffre d'affaires",
    individual_bank_statements: 'Relevés bancaires personnels',
    individual_bank_identity: "Attestation de relevé d'identité bancaire personnel",
    individual_credit_outstanding: "Attestation d'encours de crédit",
    individual_amortization_schedule: "Tableau d'amortissement",
    individual_credit_report: 'Rapport Creditinfo',

    // Financement.
    funding_request: 'Demande de financement',
    funding_tender: "Appel d'offres",
    funding_customer_contracts: 'Contrats clients',
    funding_market_contract: 'Marché ou contrat',
    funding_guarantee: 'Garantie ou nantissement',
    funding_retention_guarantee: 'Caution de retenue de garantie',
    funding_trade_bills: 'Effets de commerce',
    funding_receivables: 'Factures à céder',
    funding_import_file: "Déclaration d'importation",
    funding_tamwilcom_request: 'Demande Tamwilcom',
    funding_intelak_file: 'Dossier Intelak',
    funding_client_list: 'Liste des clients',

    // Associés.
    associate_net_worth: 'Situation patrimoniale',
    associate_diplomas: 'Diplômes',
    associate_resumes: 'CV',

    // Ouverture du dossier.
    opening_client_mandate: 'Mandat Client',

    // Projet immobilier et financement (module voisin).
    ...PROJECT_DOCUMENT_TYPES
};

// ---------------------------------------------------------------------------
// Catégories du catalogue de pièces (colonne category_code). L'ordre est celui
// de la page « Types de documents » ; il n'existe plus de table en base.
// ---------------------------------------------------------------------------
export const DOCUMENT_CATEGORIES = [
    { code: 'identite_personnelle', label: 'Identité personnelle' },
    { code: 'social_cnss', label: 'Social & CNSS' },
    { code: 'financier_personnel', label: 'Financier personnel' },
    { code: 'associes', label: 'Associés' },
    { code: 'identite_entreprise', label: "Identité de l'entreprise" },
    { code: 'fiscal', label: 'Fiscal' },
    { code: 'financier_entreprise', label: 'Financier entreprise' },
    { code: 'foncier', label: 'Foncier' },
    { code: 'urbanisme_construction', label: 'Urbanisme & construction' },
    { code: 'projet_immobilier', label: 'Projet immobilier' },
    { code: 'financement', label: 'Financement & garanties' },
    { code: 'vehicule', label: 'Véhicule' }
];

// ---------------------------------------------------------------------------
// Catégories principales d'une pièce ou d'une checklist. Une seule définition :
// les vues (page publique, sidebar de type de crédit, modale de document)
// n'en gardent que le libellé qui leur convient.
// ---------------------------------------------------------------------------
export const MAIN_CATEGORIES = [
    { code: 'opening', label: 'Documents Mandat', title: '1. Documents Mandat', className: 'opening' },
    { code: 'enterprise', label: 'Documents Entreprise', title: '2. Documents Entreprise', className: 'enterprise' },
    { code: 'personal', label: 'Documents Personnel', title: '3. Documents Personnel', className: 'personal' },
    { code: 'project', label: 'Documents Projet', title: '4. Documents Projet', className: 'project' },
    { code: 'other', label: 'Documents Autre', title: '5. Documents Autre', className: 'other' }
];

// ---------------------------------------------------------------------------
// Ouverture du dossier : la catégorie « Documents Mandat » arrive toujours en
// tête de la checklist, avec deux sous-catégories. Le mandat est signé par le
// client, la fusion est produite par FinDuo ; les deux pièces restent
// optionnelles et se déposent à la main.
// ---------------------------------------------------------------------------
export const OPENING_CATEGORY_NAME = 'Mandat Client';
export const OPENING_FUSION_CATEGORY_NAME = 'Dossier Fusionné';
export const OPENING_FUSION_DOCUMENT_NAME = 'Dossier fusionné';

// ---------------------------------------------------------------------------
// Sections de la page « Types de documents » — quatre, dans cet ordre.
//
// Une section range des catégories entières : un type appartient à la fiche du
// particulier, à celle de l'entreprise, ou au dossier de crédit (la pièce décrit
// alors le projet financé, pas le client). Les pièces transverses — plaquette,
// business plan, références — vont en « Complément » par dérogation.
// ---------------------------------------------------------------------------
export const DOCUMENT_SECTIONS = [
    {
        code: 'particulier',
        label: 'Particulier',
        categories: ['identite_personnelle', 'social_cnss', 'financier_personnel', 'associes']
    },
    {
        code: 'entreprise',
        label: 'Entreprise',
        categories: ['identite_entreprise', 'fiscal', 'financier_entreprise']
    },
    {
        code: 'dossier',
        label: 'Dossier de crédit',
        categories: ['foncier', 'urbanisme_construction', 'projet_immobilier', 'financement', 'vehicule']
    },
    {
        code: 'complement',
        label: 'Complément',
        categories: []
    }
];

// Un code de type ici écrase sa catégorie : la pièce ne décrit ni le porteur ni
// un projet précis, elle accompagne le dossier selon le besoin.
// Business plan, plan d'investissement, références et tableau des réalisations
// ne servent qu'au dossier — celui d'un CPI — jamais à la fiche de la société.
export const DOCUMENT_SECTION_OVERRIDES = {
    enterprise_business_plan: 'dossier',
    enterprise_investment_plan: 'dossier',
    enterprise_presentation: 'complement'
};

/**
 * Section d'affichage d'un type de document.
 * @param {string} typeCode
 * @param {string} categoryCode
 * @returns {string} 'particulier' | 'entreprise' | 'dossier' | 'complement'
 */
export function documentSection(typeCode, categoryCode) {
    const override = DOCUMENT_SECTION_OVERRIDES[typeCode];
    if (override) return override;
    const section = DOCUMENT_SECTIONS.find(item => item.categories.includes(categoryCode));
    return section?.code ?? 'complement';
}

// Anciens dossiers : la pièce peut encore s'appeler « Relevé de compte » ou
// « Extrait de compte ». On la range selon sa catégorie, sans toucher aux
// documents libres (« other ») qui gardent leur nom.
export function normalizeBankStatementName(name, mainCategoryCode) {
    const value = String(name ?? '').trim();
    if (!['personal', 'enterprise'].includes(mainCategoryCode)) return name;
    if (value === 'Relevé de compte' || value === 'Extrait de compte') {
        return mainCategoryCode === 'enterprise'
            ? DOCUMENT_TYPES.enterprise_bank_statements
            : DOCUMENT_TYPES.individual_bank_statements;
    }
    return name;
}

/**
 * Libellé canonique d'un type de document.
 * Les anciens dossiers et les checklists peuvent encore porter « Relevé de
 * compte » ou « Extrait de compte » : le référentiel fait foi, la base n'en est
 * que le miroir. `fallback` sert quand le code n'est pas au catalogue.
 * @param {string} code
 * @param {string} [fallback]
 * @returns {string} Le libellé du catalogue, le repli, ou le code brut.
 */
export function documentTypeLabel(code, fallback = code) {
    return DOCUMENT_TYPES[code] ?? fallback ?? '';
}
