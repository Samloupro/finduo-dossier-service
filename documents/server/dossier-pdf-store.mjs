// documents/server/dossier-pdf-store.mjs
//
// Range le PDF complet d'un dossier dans la pièce « Dossier fusionné » de la
// rubrique « Documents Mandat » : il remplace le fichier existant au même
// chemin (pas de version de plus), ou crée la rubrique et la pièce au premier
// passage. Rend ensuite un lien signé, utilisable par le chat ou le MCP.
//
// Tout passe par PostgREST et l'API de stockage avec le jeton de l'utilisateur :
// les RLS et les RPC de l'application s'appliquent comme dans le navigateur.

const BUCKET = 'dossier-documents';
// Le PDF complet du dossier se range dans la pièce « Dossier fusionné » de la
// rubrique « Documents Mandat », posée à la création du dossier. Aucune autre
// sous-catégorie n'est créée pour l'accueillir.
const FUSION_CATEGORY = 'opening';
const FUSION_CATEGORY_NAME = 'Mandat Client';
const FUSION_NAME = 'Dossier fusionné';
const INVALID_FILE_CHARS = /[\\/:*?"<>|\u0000-\u001F]+/g;

function encodePath(path) {
    return String(path).split('/').map(encodeURIComponent).join('/');
}

/** Date au format AAAA-MM-JJ, comme le nom de fichier de l'application. */
function today() {
    return new Date().toISOString().slice(0, 10);
}

/** Nom de fichier lisible, sans caractère interdit par le stockage. */
function fusionFileName(ownerName) {
    const owner = String(ownerName ?? '').replace(INVALID_FILE_CHARS, ' ').replace(/\s+/g, ' ').trim() || 'Dossier';
    return `${FUSION_NAME} - ${owner} - ${today()}.pdf`;
}

/** Nom de clé de stockage : les accents sortent, le stockage les refuse. */
function storageSafeName(name) {
    return String(name)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9._ -]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function call(ctx, path, { method = 'GET', body = undefined, prefer = undefined } = {}) {
    const headers = { apikey: ctx.anonKey, Authorization: `Bearer ${ctx.token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;
    const response = await fetch(`${ctx.supabaseUrl}/rest/v1/${path.replace(/\+/g, '%20')}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Supabase a refusé ${method} ${path.split('?')[0]} (${response.status}) : ${detail.slice(0, 180)}`);
    }
    if (response.status === 204) return null;
    return response.json();
}

/** La pièce « Dossier fusionné » du dossier, ou null. */
async function findFusionDocument(ctx, dossierId) {
    const query = new URLSearchParams({
        dossier_id: `eq.${dossierId}`,
        select: 'id,name,classification',
        main_category_code: `eq.${FUSION_CATEGORY}`,
        name: `eq.${FUSION_NAME}`,
        limit: '1'
    });
    const rows = await call(ctx, `dossier_documents?${query}`);
    return rows[0] ?? null;
}

/** Le dernier fichier de la pièce, ou null. */
async function latestFile(ctx, documentId) {
    const rows = await call(ctx, `dossier_document_files?${new URLSearchParams({
        dossier_document_id: `eq.${documentId}`,
        select: 'id,storage_path,original_name',
        order: 'created_at.desc',
        limit: '1'
    })}`);
    return rows[0] ?? null;
}

/** Téléverse le PDF : remplace le chemin existant, ou en crée un. */
async function uploadPdf(ctx, storagePath, bytes) {
    const response = await fetch(`${ctx.supabaseUrl}/storage/v1/object/${BUCKET}/${encodePath(storagePath)}`, {
        method: 'POST',
        headers: {
            apikey: ctx.anonKey,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/pdf',
            'x-upsert': 'true'
        },
        body: bytes
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Dépôt du récapitulatif impossible (${response.status}) : ${detail.slice(0, 180)}`);
    }
}

/** Crée la rubrique « Documents Mandat » et la pièce de fusion si elles manquent. */
async function ensureFusionCategory(ctx, dossierId) {
    const rows = await call(ctx, `dossier_document_categories?${new URLSearchParams({
        dossier_id: `eq.${dossierId}`,
        main_category_code: `eq.${FUSION_CATEGORY}`,
        name: `eq.${FUSION_CATEGORY_NAME}`,
        select: 'id',
        order: 'sort_order',
        limit: '1'
    })}`);
    if (rows[0]?.id) return rows[0].id;
    const created = await call(ctx, 'rpc/create_dossier_document_category', {
        method: 'POST',
        body: { p_dossier_id: dossierId, p_main_category_code: FUSION_CATEGORY, p_name: FUSION_CATEGORY_NAME }
    });
    const id = created?.id ?? created;
    if (!id) throw new Error('La rubrique « Documents Mandat » n’a pas pu être créée.');
    return id;
}

/** Crée la pièce « Dossier fusionné » par la RPC de l'application. */
async function createFusionDocument(ctx, dossierId) {
    const categoryId = await ensureFusionCategory(ctx, dossierId);
    const created = await call(ctx, 'rpc/add_special_dossier_document', {
        method: 'POST',
        body: {
            p_dossier_id: dossierId,
            p_name: FUSION_NAME,
            p_category_id: categoryId,
            p_type: 'Dossier fusionné',
            p_is_mandatory: false,
            p_description: 'Emplacement de la fusion des pièces du dossier.',
            p_sort_order: null
        }
    });
    const id = created?.id ?? created;
    if (!id) throw new Error('La pièce « Dossier fusionné » n’a pas pu être créée.');
    return id;
}

/** Signe un chemin de stockage, 1 heure par défaut. */
async function signPath(ctx, storagePath, expiresIn = 3600) {
    const response = await fetch(`${ctx.supabaseUrl}/storage/v1/object/sign/${BUCKET}/${encodePath(storagePath)}`, {
        method: 'POST',
        headers: {
            apikey: ctx.anonKey,
            Authorization: `Bearer ${ctx.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ expiresIn })
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Lien du récapitulatif impossible (${response.status}) : ${detail.slice(0, 180)}`);
    }
    const payload = await response.json();
    const path = payload.signedURL ?? payload.signedUrl ?? '';
    if (!path) throw new Error('Supabase n’a pas rendu de lien signé.');
    return `${ctx.supabaseUrl}/storage/v1${path}`;
}

/**
 * Range le PDF régénéré dans la pièce « Dossier fusionné » : il remplace le
 * fichier existant au même chemin (pas de version de plus), ou crée la
 * rubrique et la pièce au premier passage.
 * @returns {Promise<{ storagePath: string, fileId: string, documentId: string, replaced: boolean }>}
 */
export async function storeDossierFusion(ctx, dossierId, bytes, ownerName) {
    let document = await findFusionDocument(ctx, dossierId);
    if (!document) {
        const documentId = await createFusionDocument(ctx, dossierId);
        document = { id: documentId };
    }
    const fileName = fusionFileName(ownerName);
    const current = document.id ? await latestFile(ctx, document.id) : null;
    const storagePath = current?.storage_path ?? `${dossierId}/${document.id}/${storageSafeName(fileName)}`;
    await uploadPdf(ctx, storagePath, bytes);

    let fileId = current?.id ?? null;
    if (fileId) {
        await call(ctx, `dossier_document_files?id=eq.${fileId}`, {
            method: 'PATCH',
            body: { size_bytes: bytes.byteLength },
            prefer: 'return=minimal'
        });
    } else {
        const inserted = await call(ctx, 'dossier_document_files', {
            method: 'POST',
            body: {
                dossier_document_id: document.id,
                storage_path: storagePath,
                original_name: fileName,
                mime_type: 'application/pdf',
                size_bytes: bytes.byteLength
            },
            prefer: 'return=representation'
        });
        fileId = inserted?.[0]?.id ?? null;
        if (!fileId) throw new Error('La ligne du récapitulatif n’a pas pu être créée.');
    }

    await call(ctx, `dossier_documents?id=eq.${document.id}`, {
        method: 'PATCH',
        body: { status: 'Reçu', deposited_at: new Date().toISOString() },
        prefer: 'return=minimal'
    });
    return { storagePath, fileId, documentId: document.id, replaced: Boolean(current) };
}

/** Lien signé du dernier PDF du dossier, ou null. */
export async function signExistingFusion(ctx, dossierId) {
    const document = await findFusionDocument(ctx, dossierId);
    if (!document) return null;
    const file = await latestFile(ctx, document.id);
    if (!file) return null;
    return { url: await signPath(ctx, file.storage_path), documentId: document.id };
}

/** Lien signé d'un PDF de dossier qui vient d'être rangé. */
export async function signStoredFusion(ctx, storagePath) {
    return signPath(ctx, storagePath);
}
