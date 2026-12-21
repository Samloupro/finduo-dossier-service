import { DEFAULT_DOCUMENT_STATUS, MAIN_CATEGORIES, documentTypeLabel, normalizeBankStatementName } from '../../../shared/referentials.mjs';
import { resolveDossierCommission } from '../../../shared/commissions.mjs';
import { formatBorrowerName } from '../../utils/format.js';

/**
 * @typedef {Object} Dossier
 * @property {string} id
 * @property {'local'|'supabase'} source
 * @property {string} borrower_name
 * @property {string} borrower_type
 * @property {string|null} borrower_city
 * @property {string|null} borrower_business_sector
 * @property {string|null} borrower_image_path
 * @property {string|null} creditTypeId
 * @property {string} creditTypeTitle
 * @property {number|null} amountSought
 * @property {string} status
 * @property {string|null} purpose
 * @property {number|null} borrowerContribution
 * @property {number|null} requestedDurationMonths
 * @property {string|null} nextAction
 * @property {string|null} dueDate
 * @property {string|null} note
 * @property {string[]} bankNames
 * @property {number|null} commissionTotalPct
 * @property {number|null} commissionTotalAmount
 * @property {number|null} commissionAgencyPct
 * @property {number|null} commissionAgencyAmount
 * @property {number|null} commissionInternalPct
 * @property {number|null} commissionInternalAmount
 * @property {number|null} commissionAdvanceAmount
 * @property {number|null} commissionBalanceAmount
 * @property {'none'|'red'|'yellow'|'gray'|'green'} priority
 */

// Un montant de commission peut manquer : la liste et le tableau de bord
// lisent alors zéro, jamais `NaN`.
function commissionNumber(value) {
    return value == null ? null : Number(value);
}

/** La fiche du porteur, selon que le dossier est à une entreprise ou à un particulier. */
function borrowerProfileOf(raw, borrowerType) {
    return borrowerType === 'Entreprise'
        ? raw.borrowers?.borrower_enterprises
        : raw.borrowers?.borrower_individuals;
}

/** Les banques du dossier : liste directe, ou offres rattachées. */
function borrowerBankNames(raw) {
    const direct = Array.isArray(raw.bankNames) ? raw.bankNames : Array.isArray(raw.bank_names) ? raw.bank_names : null;
    const fromOffers = (Array.isArray(raw.dossier_offers) ? raw.dossier_offers : []).map(offer => offer?.partenaires_financiers?.nom);
    return Array.from(new Set((direct ?? fromOffers)
        .filter(bank => typeof bank === 'string')
        .map(bank => bank.trim())
        .filter(Boolean)
    ));
}

/** Les champs du porteur, recopiés depuis sa fiche quand la ligne ne les porte pas. */
function borrowerFieldsOf(raw, borrowerType) {
    const profile = borrowerProfileOf(raw, borrowerType);
    return {
        borrower_name: formatBorrowerName(raw.borrower_name ?? raw.borrowers?.name ?? 'Inconnu', borrowerType),
        borrower_type: borrowerType,
        borrower_id: raw.borrower_id ?? raw.borrowers?.id ?? null,
        borrower_phone: raw.borrower_phone ?? raw.borrowers?.borrower_individuals?.phone ?? null,
        borrower_city: raw.borrower_city ?? profile?.city ?? null,
        borrower_business_sector: raw.borrower_business_sector ?? profile?.business_sector ?? null,
        borrower_registration_number: raw.borrower_registration_number ?? profile?.registration_number ?? null,
        borrower_gender: raw.borrower_gender ?? profile?.gender ?? null,
        borrower_first_name: raw.borrower_first_name ?? profile?.first_name ?? '',
        borrower_image_path: raw.borrower_image_path ?? profile?.image_path ?? null,
        borrower_profile_label: raw.borrower_profile_label
            ?? (borrowerType === 'Entreprise'
                ? profile?.legal_form ?? ''
                : profile?.occupation ?? profile?.employment_status ?? '')
    };
}

/** Les montants de la commission retenue, un par un. */
function commissionFields(acceptedCommission) {
    return {
        commissionTotalPct: commissionNumber(acceptedCommission?.total_commission_pct),
        commissionTotalAmount: commissionNumber(acceptedCommission?.total_commission_amount),
        commissionAgencyPct: commissionNumber(acceptedCommission?.agency_commission_pct),
        commissionAgencyAmount: commissionNumber(acceptedCommission?.agency_commission_amount),
        commissionInternalPct: commissionNumber(acceptedCommission?.internal_commission_pct),
        commissionInternalAmount: commissionNumber(acceptedCommission?.internal_commission_amount),
        commissionAdvanceAmount: commissionNumber(acceptedCommission?.commission_advance_amount),
        commissionBalanceAmount: commissionNumber(acceptedCommission?.commission_balance_amount)
    };
}

/**
 * Un seul vocabulaire en sortie : les anciennes clés françaises et les
 * doublons snake_case ne doivent pas ressurgir via le spread de la ligne brute.
 */
function stripLegacyKeys(mapped) {
    delete mapped.amount_sought;
    delete mapped.credit_type_id;
    delete mapped.next_action;
    delete mapped.due_date;
    delete mapped.created_at;
    delete mapped.borrower_contribution;
    delete mapped.requested_duration_months;
    delete mapped.objet_financement;
    delete mapped.montant_recherche;
    delete mapped.statut_dossier;
    delete mapped.type_credit;
    delete mapped.type_credit_id;
    delete mapped.prochaine_action;
    delete mapped.echeance;
    delete mapped.date_creation;
    delete mapped.duree_souhaitee;
    delete mapped.apport_personnel_ou_entreprise;
    delete mapped.courtier_referent;
    delete mapped.bank_names;
    delete mapped.status_changed_at;
    return mapped;
}

/**
 * Montant proposé par l'offre acceptée par le client : la même offre qui porte
 * la commission retenue. Sans offre acceptée, aucun montant d'offre.
 */
function acceptedOfferAmount(raw) {
    const offers = Array.isArray(raw.dossier_offers) ? raw.dossier_offers : [];
    const accepted = offers.find(offer => offer?.status === 'Acceptée par le client') ?? null;
    const value = accepted?.amount_proposed ?? accepted?.amountProposed ?? accepted?.montant_propose ?? null;
    if (value === null || value === undefined || value === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
}

/**
 * Normalise un dossier quelle que soit sa source de persistance.
 * La sortie ne parle qu'un seul vocabulaire : les clés anglaises de la base.
 * Les entrées françaises restent acceptées pour les anciens objets.
 * @param {Object} raw - Ligne Supabase ou dossier historique.
 * @param {'local'|'supabase'} source - Source de persistance.
 * @returns {Dossier|null} Dossier normalisé ou null.
 */
export function mapDossier(raw, source = 'supabase') {
    if (!raw) return null;
    const amountSought = raw.amountSought ?? raw.amount_sought ?? raw.montant_recherche;
    const borrowerType = raw.borrower_type ?? raw.borrowers?.type ?? 'Particulier';
    // La commission du dossier est celle de l'offre acceptée, comme dans la
    // fiche : un dossier qui cumule plusieurs offres n'en affiche qu'une.
    const acceptedCommission = resolveDossierCommission(raw.dossier_offers, raw.dossier_commissions);

    const mapped = {
        ...raw,
        id: raw.id,
        source,
        status: raw.status ?? raw.statut_dossier ?? '',
        amountSought: amountSought === null || amountSought === undefined ? null : Number(amountSought),
        creditTypeId: raw.creditTypeId ?? raw.credit_type_id ?? raw.type_credit_id ?? null,
        creditTypeTitle: raw.creditTypeTitle ?? raw.credit_types?.title ?? raw.type_credit ?? 'Type inconnu',
        purpose: raw.purpose ?? raw.objet_financement ?? null,
        borrowerContribution: raw.borrowerContribution ?? raw.borrower_contribution ?? raw.apport_personnel_ou_entreprise ?? null,
        requestedDurationMonths: raw.requestedDurationMonths ?? raw.requested_duration_months ?? raw.duree_souhaitee ?? null,
        nextAction: raw.nextAction ?? raw.next_action ?? raw.prochaine_action ?? null,
        dueDate: raw.dueDate ?? raw.due_date ?? raw.echeance ?? null,
        note: raw.note ?? null,
        createdAt: raw.createdAt ?? raw.created_at ?? raw.date_creation ?? null,
        statusChangedAt: raw.statusChangedAt ?? raw.status_changed_at ?? null,
        ...borrowerFieldsOf(raw, borrowerType),
        entreprise_concernee: raw.related_enterprise?.name
            ? formatBorrowerName(raw.related_enterprise.name, 'Entreprise')
            : (raw.related_enterprise_name ? formatBorrowerName(raw.related_enterprise_name, 'Entreprise') : null),
        entreprise_concernee_id: raw.related_enterprise?.id ?? raw.related_enterprise_id ?? null,
        contact_principal: raw.contact_borrower?.name
            ? formatBorrowerName(raw.contact_borrower.name, 'Particulier')
            : (raw.contact_borrower_name ? formatBorrowerName(raw.contact_borrower_name, 'Particulier') : null),
        priority: ['none', 'red', 'yellow', 'gray', 'green'].includes(raw.priority) ? raw.priority : 'none',
        apporteur_id: raw.apporteur_id ?? null,
        apporteur_name: raw.apporteur_name ?? raw.apporteurs?.name ?? '',
        apporteur_image_path: raw.apporteur_image_path ?? raw.apporteurs?.image_path ?? null,
        bankNames: borrowerBankNames(raw),
        offerAmount: acceptedOfferAmount(raw),
        ...commissionFields(acceptedCommission)
    };

    return stripLegacyKeys(mapped);
}

/**
 * Normalise un document et ses fichiers associés.
 * @param {Object} raw - Ligne Supabase ou document historique.
 * @param {'local'|'supabase'} source - Source de persistance.
 * @returns {Object|null} Document normalisé ou null.
 */
export function mapDossierDocument(raw, source = 'supabase') {
    if (!raw) return null;
    const link = Array.isArray(raw.dossier_document_client_file_links)
        ? raw.dossier_document_client_file_links[0]
        : raw.dossier_document_client_file_links;
    const linkedFile = link?.borrower_document_files ?? null;
    const linkedDocument = linkedFile?.borrower_documents ?? null;
    const classification = `${raw.main_category_code ?? ''} ${raw.classification ?? ''} ${raw.document_category ?? ''}`.toLowerCase();
    const mainCategoryCode = raw.main_category_code || (
        classification.includes('enterprise') || classification.includes('entreprise')
            ? 'enterprise'
            : classification.includes('personal') || classification.includes('personnel')
                ? 'personal'
                : classification.includes('project') || classification.includes('projet')
                    ? 'project'
                    : 'other'
    );
    const requiredKind = raw.required_documents?.borrower_document_kind_code ?? null;
    const rawName = raw.nom_document ?? raw.name ?? '';
    const nomDocument = requiredKind
        ? documentTypeLabel(requiredKind, rawName)
        : normalizeBankStatementName(rawName, mainCategoryCode);
    return {
        ...raw,
        id: raw.id,
        source,
        dossier_id: raw.dossier_id,
        nom_document: nomDocument,
        type_document: raw.type_document ?? raw.type ?? raw.dossier_document_categories?.name ?? '',
        statut_collecte: raw.statut_collecte ?? raw.status ?? DEFAULT_DOCUMENT_STATUS,
        is_mandatory: raw.is_mandatory,
        origin: raw.origin || 'required',
        document_category: raw.document_category ?? raw.classification ?? 'Autres',
        category_id: raw.category_id ?? null,
        category_sort_order: raw.category_sort_order ?? raw.dossier_document_categories?.sort_order ?? 0,
        document_sort_order: raw.document_sort_order ?? raw.sort_order ?? Number.MAX_SAFE_INTEGER,
        main_category_code: MAIN_CATEGORIES.some(category => category.code === mainCategoryCode) ? mainCategoryCode : 'other',
        description: raw.description || '',
        lien_fichier: raw.lien_fichier ?? null,
        permanent_document_kind_code: raw.required_documents?.borrower_document_kind_code ?? null,
        client_file: linkedFile
            ? {
                ...linkedFile,
                source: 'permanent',
                borrower_id: linkedDocument?.borrower_id ?? null,
                kind_code: linkedDocument?.kind_code ?? null,
                borrower_type: mainCategoryCode === 'enterprise' ? 'Entreprise' : mainCategoryCode === 'personal' ? 'Particulier' : null
            }
            : null,
        reused_from_client: Boolean(linkedFile),
        files: (raw.files ?? raw.dossier_document_files ?? []).map(file => ({
            ...file,
            source: 'dossier',
            dossier_id: file.dossier_id ?? raw.dossier_id
        }))
    };
}
