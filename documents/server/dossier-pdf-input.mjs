// documents/server/dossier-pdf-input.mjs
//
// Ce qu'il faut lire en base pour composer le PDF complet d'un dossier sans
// passer par le navigateur : le dossier, ses pièces (fichiers du dossier et
// pièces de la bibliothèque client), puis la même collecte que l'écran
// (`collectDossierPdfSources`) et le même bandeau que le bouton PDF.
//
// Le lecteur parle à PostgREST avec le jeton de l'utilisateur : les règles RLS
// s'appliquent exactement comme dans l'application.

import { collectDossierPdfSources } from '../../app/views/dossiers/utils/dossierPdfSources.js';
import { mapDossierDocument } from '../../app/data/mappers/dossier-mapper.js';

// Même projection que `DOSSIER_FIELDS` de `app/data/sources/dossiers-supabase.js`,
// avec la fiche de la société liée en plus pour la carte du sommaire.
const DOSSIER_SELECT = `
    id,
    borrower_id,
    related_enterprise_id,
    contact_borrower_id,
    amount_sought,
    requested_duration_months,
    borrowers!dossiers_borrower_id_fkey(
        id,
        name,
        type,
        borrower_enterprises (city, legal_form, business_sector, registration_number, image_path),
        borrower_individuals (first_name, last_name, city, occupation, employment_status, phone, gender, image_path)
    ),
    related_enterprise:borrowers!dossiers_related_enterprise_id_fkey(
        id,
        name,
        borrower_enterprises (city, business_sector, registration_number)
    ),
    contact_borrower:borrowers!dossiers_contact_borrower_id_fkey(name),
    credit_types (title)
`.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();

// Même projection que `fetchDossierDocumentsFromSupabase`, sans les champs
// d'édition que la composition n'utilise pas.
const DOCUMENT_SELECT = `
    id,
    dossier_id,
    name,
    status,
    classification,
    category_id,
    sort_order,
    main_category_code,
    dossier_document_categories (name, sort_order),
    dossier_document_files (
        id,
        storage_path,
        original_name,
        mime_type,
        size_bytes,
        created_at
    ),
    dossier_document_client_file_links (
        borrower_document_files (
            id,
            storage_path,
            original_name,
            mime_type,
            size_bytes,
            version,
            status,
            expires_at,
            is_active,
            created_at,
            borrower_documents (borrower_id, kind_code)
        )
    ),
    required_documents (borrower_document_kind_code)
`.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();

const PERMANENT_FILE_FIELDS = 'id, storage_path, original_name, mime_type, size_bytes, version, status, issued_at, expires_at, is_active, created_at';

/** GET PostgREST avec le jeton de l'utilisateur. */
async function selectRows(ctx, path, params) {
    const url = new URL(`${ctx.supabaseUrl}/rest/v1/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    // URLSearchParams écrit les espaces en « + », que PostgREST lit comme un
    // caractère : le select doit garder ses espaces encodés en %20.
    const response = await fetch(url.href.replace(/\+/g, '%20'), {
        headers: { apikey: ctx.anonKey, Authorization: `Bearer ${ctx.token}` }
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Lecture ${path} impossible (${response.status}) : ${detail.slice(0, 160)}`);
    }
    return response.json();
}

/** Numéro RC lisible : « Casablanca · 662819 ». */
function rcLabel(city, number) {
    const rc = String(number ?? '').trim();
    if (!rc) return '';
    const place = String(city ?? '').trim();
    return place ? `${place} · ${rc}` : rc;
}

/** Bandeau du sommaire, calculé comme le bouton PDF de l'application. */
function buildMeta(dossier) {
    const borrower = dossier.borrowers;
    const isEnterprise = borrower?.type === 'Entreprise';
    const profile = isEnterprise ? borrower?.borrower_enterprises : borrower?.borrower_individuals;
    const related = dossier.related_enterprise;
    const relatedProfile = related?.borrower_enterprises;
    const company = isEnterprise
        ? {
            name: borrower?.name ?? '',
            activity: borrower?.borrower_enterprises?.business_sector ?? '',
            rc: rcLabel(borrower?.borrower_enterprises?.city, borrower?.borrower_enterprises?.registration_number)
        }
        : related
            ? {
                name: related.name ?? '',
                activity: relatedProfile?.business_sector ?? '',
                rc: rcLabel(relatedProfile?.city, relatedProfile?.registration_number)
            }
            : null;
    return {
        dossierId: dossier.id,
        title: dossier.credit_types?.title ?? '',
        clientName: borrower?.name ?? '',
        borrowerName: dossier.contact_borrower?.name || borrower?.name || '',
        borrowerCity: profile?.city ?? '',
        request: {
            amount: dossier.amount_sought,
            currency: 'DH',
            durationMonths: dossier.requested_duration_months
        },
        company
    };
}

/**
 * Porteurs du dossier : l'entreprise et le particulier, comme la fiche les
 * résout. Une société prend son gérant pour les pièces personnelles ; un
 * particulier prend la société liée (celle du dossier, sinon la première).
 */
async function loadTargets(ctx, dossier) {
    const borrower = dossier.borrowers;
    if (borrower?.type === 'Entreprise') {
        const members = await selectRows(ctx, 'borrower_enterprise_members', {
            select: 'individual_borrower_id, is_manager',
            enterprise_borrower_id: `eq.${borrower.id}`,
            order: 'is_manager.desc,created_at.asc',
            limit: '1'
        });
        const principal = members[0]?.individual_borrower_id ?? null;
        return {
            enterprise: { borrowerId: borrower.id, borrowerType: 'Entreprise' },
            personal: principal ? { borrowerId: principal, borrowerType: 'Particulier' } : null
        };
    }
    let enterpriseId = dossier.related_enterprise_id ?? null;
    if (!enterpriseId) {
        const links = await selectRows(ctx, 'borrower_enterprise_members', {
            select: 'enterprise_borrower_id',
            individual_borrower_id: `eq.${borrower.id}`,
            order: 'created_at.asc',
            limit: '1'
        });
        enterpriseId = links[0]?.enterprise_borrower_id ?? null;
    }
    return {
        enterprise: enterpriseId ? { borrowerId: enterpriseId, borrowerType: 'Entreprise' } : null,
        personal: borrower?.id ? { borrowerId: borrower.id, borrowerType: 'Particulier' } : null
    };
}

/** Fichiers de la bibliothèque client des porteurs, avec leur kind. */
async function loadPermanentFiles(ctx, targets) {
    const ids = [...new Set(Object.values(targets).filter(Boolean).map(target => target.borrowerId))];
    if (!ids.length) return [];
    const rows = await selectRows(ctx, 'borrower_document_files', {
        select: `${PERMANENT_FILE_FIELDS}, borrower_documents!inner(borrower_id, kind_code)`,
        'borrower_documents.borrower_id': `in.(${ids.join(',')})`,
        order: 'created_at.desc'
    });
    return rows.map(row => {
        const document = row.borrower_documents;
        return {
            ...row,
            source: 'permanent',
            borrower_id: document?.borrower_id ?? null,
            kind_code: document?.kind_code ?? null,
            borrower_type: targets.enterprise?.borrowerId === document?.borrower_id ? 'Entreprise' : 'Particulier'
        };
    });
}

/** Les cibles des porteurs : la société et la personne, quand elles existent. */
function borrowerTargets(dossier) {
    const borrower = dossier.borrowers;
    const isEnterprise = borrower?.type === 'Entreprise';
    const contact = dossier.contact_borrower;
    const related = dossier.related_enterprise;
    return {
        enterprise: isEnterprise
            ? (borrower?.id ? { borrowerId: borrower.id, borrowerType: 'Entreprise' } : null)
            : (related?.id ? { borrowerId: related.id, borrowerType: 'Entreprise' } : null),
        personal: isEnterprise
            ? (contact?.id ? { borrowerId: contact.id, borrowerType: 'Particulier' } : null)
            : (borrower?.id ? { borrowerId: borrower.id, borrowerType: 'Particulier' } : null)
    };
}

/** Fichiers déposés sur les autres dossiers des porteurs, avec leur type. */
async function selectSiblingRows(ctx, otherIds) {
    return selectRows(ctx, 'dossier_document_files', {
        select: 'id, storage_path, original_name, mime_type, size_bytes, expires_at, created_at, dossier_documents!inner(dossier_id, required_documents(borrower_document_kind_code))',
        'dossier_documents.dossier_id': `in.(${otherIds.join(',')})`,
        order: 'created_at.desc'
    });
}

/** Un fichier d'un autre dossier, étiqueté par le type de sa pièce. */
function siblingFile(row, borrowerId) {
    const kind = row.dossier_documents?.required_documents?.borrower_document_kind_code ?? null;
    if (!kind) return null;
    return {
        id: row.id,
        storage_path: row.storage_path,
        original_name: row.original_name,
        mime_type: row.mime_type,
        size_bytes: row.size_bytes,
        expires_at: row.expires_at,
        created_at: row.created_at,
        kind_code: kind,
        borrower_id: borrowerId,
        status: 'Reçu',
        source: 'sibling'
    };
}

/**
 * Fichiers déposés sur les autres dossiers des porteurs, avec leur type de
 * pièce : un dossier neuf retrouve la pièce déposée la veille sur le dossier
 * précédent du même client, ou sur un dossier de la société liée.
 * La société liée : son dossier est celui qui porte le contact, la même règle
 * que `pickLinkedEnterprise` côté écran. Un fichier d'entreprise suit
 * l'entreprise, un fichier personnel suit la personne.
 * @param {{ supabaseUrl: string, anonKey: string, token: string }} ctx
 * @param {string[]} excludeIds - Le dossier courant : ses fichiers sont déjà lus.
 * @param {Object} targets - Porteurs entreprise / particulier.
 * @returns {Promise<Object[]>}
 */
async function loadSiblingDossierFiles(ctx, excludeIds, targets) {
    const ids = [];
    const own = [targets.enterprise?.borrowerId, targets.personal?.borrowerId].filter(Boolean);
    if (own.length) {
        const siblings = await selectRows(ctx, 'dossiers', {
            select: 'id, borrower_id, contact_borrower_id',
            or: `(borrower_id.in.(${own.join(',')}),contact_borrower_id.in.(${own.join(',')}))`
        });
        ids.push(...siblings.map(row => row.id));
    }
    const wanted = [...new Set(ids)].filter(id => id && !excludeIds.includes(id));
    if (!wanted.length) return [];
    const rows = await selectSiblingRows(ctx, wanted);
    return rows
        .map(row => {
            const kind = row.dossier_documents?.required_documents?.borrower_document_kind_code ?? null;
            if (!kind) return null;
            const target = kind.startsWith('enterprise_') ? targets.enterprise : targets.personal;
            return siblingFile(row, target?.borrowerId ?? null);
        })
        .filter(Boolean);
}

/**
 * Charge et met en forme ce que l'assemblage attend : le dossier, ses sections
 * et son bandeau.
 * @param {{ supabaseUrl: string, anonKey: string, token: string }} ctx
 * @param {string} dossierId
 * @returns {Promise<{ meta: Object, sections: Object[] }>}
 */
export async function loadDossierPdfInput(ctx, dossierId) {
    const id = String(dossierId ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Identifiant de dossier invalide.');
    const rows = await selectRows(ctx, 'dossiers', { select: DOSSIER_SELECT, id: `eq.${id}`, limit: '1' });
    const dossier = rows[0];
    if (!dossier) throw new Error('Dossier introuvable.');
    const documents = await selectRows(ctx, 'dossier_documents', {
        select: DOCUMENT_SELECT,
        dossier_id: `eq.${id}`,
        order: 'sort_order.asc,name.asc'
    });
    const targets = await loadTargets(ctx, dossier);
    const [permanentDocumentFiles, clientDossierFiles] = await Promise.all([
        loadPermanentFiles(ctx, targets),
        loadSiblingDossierFiles(ctx, [id], targets)
    ]);
    const meta = buildMeta(dossier);
    const collection = collectDossierPdfSources({
        docs: documents.map(row => mapDossierDocument(row)),
        permanentDocumentFiles,
        permanentDocumentTargets: targets,
        clientDossierFiles,
        ownerNames: {
            enterprise: dossier.borrowers?.type === 'Entreprise'
                ? dossier.borrowers?.name ?? ''
                : dossier.related_enterprise?.name ?? '',
            personal: dossier.contact_borrower?.name ?? (dossier.borrowers?.type === 'Entreprise' ? '' : dossier.borrowers?.name ?? '')
        }
    });
    if (!collection.sections.length) throw new Error('Aucune pièce dans ce dossier.');
    return { meta, sections: collection.sections };
}
