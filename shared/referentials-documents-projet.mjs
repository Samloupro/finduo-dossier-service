// shared/referentials-documents-projet.mjs
//
// Types de pièces du projet immobilier et du financement, avec leur source.
// Même règle de nommage que le catalogue principal : un code, un libellé
// administratif sans acronyme. Fusionnés dans `DOCUMENT_TYPES` et
// `DOCUMENT_SOURCES` par `referentials-documents.mjs`, qui reste le seul point
// d'import du reste du code. Les sources de toutes les pièces vivent ici,
// près des sigles d'émetteur qu'elles emploient.

const EN_LIGNE = { code: 'en_ligne', label: 'En ligne' };
const COMPTABLE = { code: 'comptable', label: 'Comptable' };
const NOTAIRE = { code: 'notaire', label: 'Notaire' };
const ADMINISTRATION = { code: 'administration', label: 'Administration' };
const ARCHITECTE = { code: 'architecte', label: 'Architecte' };
const BANQUE = { code: 'banque', label: 'Banque' };
const EMPLOYEUR = { code: 'employeur', label: 'Employeur' };
const CLIENT = { code: 'client', label: 'Client' };

/** Libellés du projet immobilier et du financement. */
export const PROJECT_DOCUMENT_TYPES = {
    // Projet immobilier.
    project_sale_agreement: 'Compromis de vente',
    project_vefa_contract: 'Contrat VEFA',
    project_building_permit: 'Permis de construire',
    project_public_domain_authorization: "Autorisation d'occupation temporaire du domaine public",
    project_architectural_plan: 'Plan architectural',
    project_cadastral_plan: 'Plan cadastral',
    project_surface_calculation: 'Calcul de contenances',
    project_surface_table: 'Tableau des surfaces',
    project_soil_study: 'Étude géotechnique des sols',
    project_land_situation: 'Situation du terrain',
    project_hypothecary_property_title: 'Titre de propriété du bien hypothéqué',
    project_mortgage_deed: 'Acte de garantie hypothécaire',
    project_mortgage_appraisal: 'Estimation du bien hypothéqué',
    project_quote: 'Devis',
    project_works_progress: "Attestation de suivi et d'avancement des travaux",
    project_developer_experience: 'Références en promotion immobilière',
    project_presentation_note: 'Note de présentation',
    project_guarantee_fogarim: 'Attestation FOGARIM / FOGALOGE',
    project_vehicle_registration: "Certificat d'immatriculation",
    project_vehicle_lien_release: 'Mainlevée',
    project_property_title: 'Certificat de propriété',
    project_purchase_deed: "Acte notarié d'achat",
    project_construction_file: 'Autorisations et devis de construction',
    project_3d_image: 'Image 3D du projet',
    project_photo: 'Photo du projet',
    project_urbanism_note: 'Note de renseignements urbanistiques',
    project_habitation_permit: "Permis d'habiter",
    project_portfolio_table: 'Tableau des réalisations'
};

/** Où se procurer chaque pièce du projet, dans l'ordre du plus rapide. */
export const PROJECT_DOCUMENT_SOURCES = {
    // Projet immobilier.
    project_sale_agreement: [NOTAIRE],
    project_vefa_contract: [NOTAIRE],
    project_building_permit: [ADMINISTRATION, ARCHITECTE],
    project_public_domain_authorization: [ADMINISTRATION],
    project_architectural_plan: [ARCHITECTE],
    project_cadastral_plan: [EN_LIGNE, NOTAIRE],
    project_surface_calculation: [EN_LIGNE, NOTAIRE],
    project_surface_table: [ARCHITECTE],
    project_soil_study: [CLIENT],
    project_land_situation: [EN_LIGNE, NOTAIRE],
    project_hypothecary_property_title: [EN_LIGNE, NOTAIRE],
    project_mortgage_deed: [NOTAIRE],
    project_mortgage_appraisal: [CLIENT, BANQUE],
    project_quote: [CLIENT],
    project_works_progress: [ARCHITECTE],
    project_developer_experience: [CLIENT],
    project_presentation_note: [CLIENT],
    project_guarantee_fogarim: [BANQUE, EN_LIGNE],
    project_vehicle_registration: [EN_LIGNE, ADMINISTRATION],
    project_vehicle_lien_release: [BANQUE],
    project_property_title: [EN_LIGNE, NOTAIRE],
    project_purchase_deed: [NOTAIRE],
    project_construction_file: [ADMINISTRATION, ARCHITECTE],
    project_3d_image: [ARCHITECTE, CLIENT],
    project_photo: [CLIENT],
    project_urbanism_note: [ADMINISTRATION],
    project_habitation_permit: [ADMINISTRATION],
    project_portfolio_table: [CLIENT]
};

// ---------------------------------------------------------------------------
// Où se procurer la pièce, dans l'ordre du plus rapide. Deux sources maximum :
// la première est celle qu'on tente d'abord, la seconde le repli.
//
// Vérifié sur les portails publics (novembre 2026) :
//   - RC et modèle J : servicesenligne.justice.gov.ma, sinon le comptable qui
//     commande en ligne (la pièce a une durée de validité) ;
//   - ICE : ice.gov.ma ; attestations DGI : SIMPL / attestation.tax.gov.ma ;
//   - CNSS : MaCNSS pour l'assuré, Damancom pour l'employeur via le comptable ;
//   - certificat de propriété, plan cadastral, contenance : Mohafadati (ANCFCC) ;
//   - carte grise et permis : e-services NARSA.
// Clé = borrower_document_kinds.code ; une pièce absente n'a pas de source.
// ---------------------------------------------------------------------------
export const DOCUMENT_SOURCES = {
    // Entreprise — identification et juridique.
    enterprise_trade_register: [EN_LIGNE, COMPTABLE],
    enterprise_trade_register_physique: [EN_LIGNE, COMPTABLE],
    enterprise_trade_register_morale: [EN_LIGNE, COMPTABLE],
    enterprise_trade_register_etranger: [EN_LIGNE, COMPTABLE],
    enterprise_articles: [COMPTABLE, NOTAIRE],
    enterprise_ice_certificate: [EN_LIGNE],
    enterprise_tax_identifier: [COMPTABLE, EN_LIGNE],
    enterprise_registration_proof: [COMPTABLE, EN_LIGNE],
    enterprise_domiciliation: [CLIENT, COMPTABLE],
    enterprise_manager_appointment: [COMPTABLE, NOTAIRE],
    enterprise_lease: [CLIENT, NOTAIRE],
    enterprise_property_title: [CLIENT, NOTAIRE],
    enterprise_operating_authorization: [ADMINISTRATION],
    enterprise_auto_entrepreneur_card: [ADMINISTRATION],
    enterprise_professional_card: [ADMINISTRATION],
    enterprise_legal_notice: [EN_LIGNE, COMPTABLE],
    enterprise_negative_certificate: [EN_LIGNE],
    enterprise_presentation: [CLIENT],
    enterprise_address_proof: [EN_LIGNE, CLIENT],

    // Entreprise — fiscal.
    enterprise_tax_compliance: [EN_LIGNE, COMPTABLE],
    enterprise_tax_certificate: [EN_LIGNE, COMPTABLE],
    enterprise_revenue_certificate: [EN_LIGNE, COMPTABLE],
    enterprise_business_tax: [EN_LIGNE, COMPTABLE],
    enterprise_tax_receipt: [EN_LIGNE, COMPTABLE],
    enterprise_tax_return: [COMPTABLE, EN_LIGNE],

    // Entreprise — financier.
    enterprise_financial_statements: [COMPTABLE],
    enterprise_bank_statements: [EN_LIGNE, BANQUE],
    enterprise_bank_identity: [BANQUE, EN_LIGNE],
    enterprise_investment_plan: [CLIENT, COMPTABLE],
    enterprise_business_plan: [CLIENT, COMPTABLE],

    // Particulier.
    individual_identity_card: [ADMINISTRATION],
    individual_driving_license: [ADMINISTRATION],
    individual_address_proof: [EN_LIGNE, CLIENT],
    individual_work_certificate: [EMPLOYEUR],
    individual_salary_certificate: [EMPLOYEUR],
    individual_payslips: [EMPLOYEUR, EN_LIGNE],
    cnss_individual_registration: [EN_LIGNE, COMPTABLE],
    cnss_individual_salary_declaration: [EN_LIGNE, COMPTABLE],
    individual_cnss_history: [EN_LIGNE, COMPTABLE],
    individual_turnover_declaration: [COMPTABLE, EN_LIGNE],
    individual_bank_statements: [EN_LIGNE, BANQUE],
    individual_bank_identity: [BANQUE, EN_LIGNE],
    individual_credit_outstanding: [BANQUE],
    individual_amortization_schedule: [BANQUE],
    individual_credit_report: [BANQUE, EN_LIGNE],

    // Financement.
    funding_request: [CLIENT, COMPTABLE],
    funding_tender: [CLIENT, EN_LIGNE],
    funding_customer_contracts: [CLIENT],
    funding_market_contract: [CLIENT, ADMINISTRATION],
    funding_guarantee: [BANQUE],
    funding_retention_guarantee: [BANQUE],
    funding_trade_bills: [BANQUE],
    funding_receivables: [CLIENT, COMPTABLE],
    funding_import_file: [CLIENT, EN_LIGNE],
    funding_tamwilcom_request: [BANQUE, CLIENT],
    funding_intelak_file: [CLIENT, BANQUE],
    funding_client_list: [CLIENT, COMPTABLE],

    // Associés.
    associate_net_worth: [CLIENT, NOTAIRE],
    associate_diplomas: [CLIENT],
    associate_resumes: [CLIENT],

    // Ouverture du dossier : le mandat est signé par le client.
    opening_client_mandate: [CLIENT],

    // Projet immobilier et garanties.
    ...PROJECT_DOCUMENT_SOURCES
};
