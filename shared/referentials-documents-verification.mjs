// shared/referentials-documents-verification.mjs
//
// Qui peut contrôler un document en ligne, et le libellé canonique d'un type.
// Fusionné dans `referentials-documents.mjs`, qui reste le point d'import.
//
// Pièces dont l'organisme émetteur imprime un QR (ou code 2D) et offre un
// contrôle d'authenticité en ligne. Clé = borrower_document_kinds.code.
// Rien ici pour les pièces produites par l'employeur, la banque ou le client :
// elles ne portent aucun QR.

/** Pièces contrôlables en ligne, avec l'organisme qui les émet. */
export const DOCUMENT_VERIFICATION_SOURCES = {
    // DGI — toute attestation délivrée par téléservice porte un code à barres 2D.
    enterprise_tax_compliance: {
        organisme: 'DGI',
        url: 'https://attestation.tax.gov.ma/attestations/verifAttest.htm'
    },
    enterprise_tax_certificate: {
        organisme: 'DGI',
        url: 'https://attestation.tax.gov.ma/attestations/verifAttest.htm'
    },
    enterprise_business_tax: {
        organisme: 'DGI',
        url: 'https://attestation.tax.gov.ma/attestations/verifAttest.htm'
    },
    enterprise_revenue_certificate: {
        organisme: 'DGI',
        url: 'https://attestation.tax.gov.ma/attestations/verifAttest.htm'
    },
    // CNSS — référence de l'attestation + numéro d'immatriculation.
    cnss_individual_registration: {
        organisme: 'CNSS',
        url: 'https://cnss.ma/portail_attestation'
    },
    cnss_individual_salary_declaration: {
        organisme: 'CNSS',
        url: 'https://cnss.ma/portail_attestation'
    },
    individual_cnss_history: {
        organisme: 'CNSS',
        url: 'https://cnss.ma/portail_attestation'
    },
    // ANCFCC — le certificat de propriété délivré en ligne se contrôle par son QR.
    project_property_title: {
        organisme: 'ANCFCC',
        url: 'https://ancfcc.gov.ma/CertificatPropriete'
    }
};
