const DRIVE_FILE_CHUNK_BYTES = 4 * 1024 * 1024;
const DRIVE_FILE_DIRECT_MAX_BYTES = 8 * 1024 * 1024;

const DRIVE_FILE_FOLDER_KIND = {
    DETAILING: 'detailing',
    REVISION: 'revision',
    REQUEST: 'request',
    DESCRIPTIVE: 'descriptive',
    THIRD_PARTY: 'thirdParty',
    MODEL_3D: 'model3d',
    IMPLEMENTATION_LIST: 'implementationList',
    ASSISTANCE_QUOTE: 'assistanceQuote',
    EXTERNAL_ASSEMBLY_INSPECTION: 'externalAssemblyInspection',
    EXTERNAL_ASSEMBLY_INSPECTION_RESPONSE: 'externalAssemblyInspectionResponse',
    EXPEDITION_PICKUP: 'expeditionPickup',
    EXPEDITION_FUELING: 'expeditionFueling',
    PROJECT_APPLIANCE: 'projectAppliance'
};

const DRIVE_FILE_ENTITY_TYPE = {
    DETAILING: 'Detailing',
    REVISION_ACTIVITY: 'RevisionActivity',
    ORDER_REQUEST: 'OrderRequest',
    ORDER_REQUEST_ACTIVITY: 'OrderRequestActivity',
    SALES_ORDER: 'SalesOrder',
    THIRD_PARTY_PROJECT: 'ThirdPartyProject',
    ORDER_PROJECT: 'OrderProject',
    IMPLEMENTATION_PURCHASE_ITEM: 'ImplementationPurchaseItem',
    ASSISTANCE_REQUEST: 'AssistanceRequest',
    EXTERNAL_ASSEMBLY_INSPECTION_ACTIVITY: 'ExternalAssemblyInspectionActivity',
    EXPEDITION_ROUTE_STOP_ITEM: 'ExpeditionRouteStopItem',
    ORDER_PROJECT_APPLIANCE: 'OrderProjectAppliance'
};

const DRIVE_FILE_FOLDER_NAMES = {
    [DRIVE_FILE_FOLDER_KIND.DETAILING]: 'detalhamento',
    [DRIVE_FILE_FOLDER_KIND.REVISION]: 'revisao',
    [DRIVE_FILE_FOLDER_KIND.REQUEST]: 'requisicao',
    [DRIVE_FILE_FOLDER_KIND.DESCRIPTIVE]: 'descritivo',
    [DRIVE_FILE_FOLDER_KIND.THIRD_PARTY]: 'terceiros',
    [DRIVE_FILE_FOLDER_KIND.MODEL_3D]: '3d',
    [DRIVE_FILE_FOLDER_KIND.IMPLEMENTATION_LIST]: 'Listas',
    [DRIVE_FILE_FOLDER_KIND.ASSISTANCE_QUOTE]: 'orcamento',
    [DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION]: 'vistoria',
    [DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION_RESPONSE]: 'vistoria',
    [DRIVE_FILE_FOLDER_KIND.EXPEDITION_PICKUP]: 'coleta',
    [DRIVE_FILE_FOLDER_KIND.EXPEDITION_FUELING]: 'abastecimento',
    [DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE]: 'eletros'
};

const DRIVE_FILE_IMPLEMENTATION_LIST_EXTENSIONS = ['pdf'];
const DRIVE_FILE_IMPLEMENTATION_LIST_INPUT_ACCEPT = '.pdf,application/pdf';

const DRIVE_FILE_MODEL_3D_EXTENSIONS = ['glb', 'gltf'];
const DRIVE_FILE_MODEL_3D_INPUT_ACCEPT = '.glb,.gltf,model/gltf-binary,model/gltf+json';

const DRIVE_FILE_MAX_BYTES = 100 * 1024 * 1024;
const DRIVE_FILE_DOCUMENT_EXTENSIONS = ['pdf', 'zip', 'rar'];
const DRIVE_FILE_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif'];
const DRIVE_FILE_ALLOWED_EXTENSIONS = DRIVE_FILE_DOCUMENT_EXTENSIONS;
const DRIVE_FILE_INPUT_ACCEPT = '.pdf,.zip,.rar,application/pdf,application/zip,application/vnd.rar,application/x-rar-compressed';
const DRIVE_FILE_IMAGE_INPUT_ACCEPT = 'image/*';
const DRIVE_FILE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const DRIVE_FILE_REVISION_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

const ORDER_PROJECT_MODEL_3D_BUCKET = 'order-project-model3d';
const ORDER_PROJECT_MODEL_3D_SIGNED_URL_TTL = 3600;

const DRIVE_FILE_SELECT = [
    'id',
    'driveFileId',
    'driveFolderId',
    'fileName',
    'mimeType',
    'fileSizeBytes',
    'url',
    'viewerStoragePath',
    'ingestStatus',
    'ingestError',
    'folderKind',
    'entityType',
    'entityId',
    'orderId',
    'orderProjectId',
    'folderPath',
    'createdAt',
    'updatedAt'
].join(', ');

function isGoogleDriveAppsScriptConfigured() {
    return Boolean(
        typeof GOOGLE_APPS_SCRIPT_URL === 'string' && GOOGLE_APPS_SCRIPT_URL
        && typeof NOTIFICATION_SCRIPT_SECRET === 'string' && NOTIFICATION_SCRIPT_SECRET
    );
}

function getDriveFileExtension(fileName) {
    const name = String(fileName || '');
    const dot = name.lastIndexOf('.');
    if (dot < 0) return '';
    return name.slice(dot + 1).toLowerCase();
}

function isImageDriveFolderKind(folderKind) {
    return folderKind === DRIVE_FILE_FOLDER_KIND.REQUEST
        || folderKind === DRIVE_FILE_FOLDER_KIND.REVISION
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION_RESPONSE
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXPEDITION_PICKUP
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXPEDITION_FUELING;
}

function allowedDriveExtensionsForFolderKind(folderKind) {
    if (folderKind === DRIVE_FILE_FOLDER_KIND.DESCRIPTIVE
        || folderKind === DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE
        || folderKind === DRIVE_FILE_FOLDER_KIND.IMPLEMENTATION_LIST
        || folderKind === DRIVE_FILE_FOLDER_KIND.ASSISTANCE_QUOTE) {
        return DRIVE_FILE_IMPLEMENTATION_LIST_EXTENSIONS;
    }
    if (folderKind === DRIVE_FILE_FOLDER_KIND.MODEL_3D) {
        return DRIVE_FILE_MODEL_3D_EXTENSIONS;
    }
    if (isImageDriveFolderKind(folderKind)) {
        return DRIVE_FILE_IMAGE_EXTENSIONS;
    }
    return DRIVE_FILE_DOCUMENT_EXTENSIONS;
}

function maxDriveUploadBytesForFolderKind(folderKind) {
    if (folderKind === DRIVE_FILE_FOLDER_KIND.REQUEST) {
        return DRIVE_FILE_IMAGE_MAX_BYTES;
    }
    if (folderKind === DRIVE_FILE_FOLDER_KIND.REVISION) {
        return DRIVE_FILE_REVISION_IMAGE_MAX_BYTES;
    }
    if (folderKind === DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION_RESPONSE
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXPEDITION_PICKUP
        || folderKind === DRIVE_FILE_FOLDER_KIND.EXPEDITION_FUELING) {
        return DRIVE_FILE_REVISION_IMAGE_MAX_BYTES;
    }
    return DRIVE_FILE_MAX_BYTES;
}

function isAllowedDriveUploadFileName(fileName, folderKind = DRIVE_FILE_FOLDER_KIND.DETAILING) {
    return allowedDriveExtensionsForFolderKind(folderKind).includes(getDriveFileExtension(fileName));
}

function mimeTypeForDriveUpload(fileName, mimeType) {
    const ext = getDriveFileExtension(fileName);
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'zip') return 'application/zip';
    if (ext === 'rar') return 'application/vnd.rar';
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'heic') return 'image/heic';
    if (ext === 'heif') return 'image/heif';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'glb') return 'model/gltf-binary';
    if (ext === 'gltf') return 'model/gltf+json';
    return String(mimeType || 'application/octet-stream');
}

const DRIVE_IMAGE_UPLOAD_MAX_DIMENSION = 1920;
const DRIVE_IMAGE_UPLOAD_JPEG_QUALITY = 0.82;
const DRIVE_IMAGE_UPLOAD_MIN_JPEG_QUALITY = 0.55;
const DRIVE_IMAGE_UPLOAD_OUTPUT_MIME = 'image/jpeg';

function loadHtmlImageElement(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
        img.src = src;
    });
}

function driveImageUploadOutputFileName(originalName) {
    const base = String(originalName || 'imagem').replace(/\.[^.\\/]+$/, '') || 'imagem';
    return `${base}.jpg`;
}

function canvasToJpegBlob(canvas, quality) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            blob => (blob ? resolve(blob) : reject(new Error('Falha ao compactar imagem.'))),
            DRIVE_IMAGE_UPLOAD_OUTPUT_MIME,
            quality
        );
    });
}

async function encodeDriveImageJpegBlob(source, width, height, maxBytes) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Canvas não disponível.');
    }
    ctx.drawImage(source, 0, 0, width, height);

    let quality = DRIVE_IMAGE_UPLOAD_JPEG_QUALITY;
    let blob = await canvasToJpegBlob(canvas, quality);
    while (blob.size > maxBytes && quality > DRIVE_IMAGE_UPLOAD_MIN_JPEG_QUALITY) {
        quality = Math.max(DRIVE_IMAGE_UPLOAD_MIN_JPEG_QUALITY, quality - 0.08);
        blob = await canvasToJpegBlob(canvas, quality);
    }
    if (blob.size > maxBytes && Math.max(width, height) > 640) {
        const scale = Math.sqrt(maxBytes / blob.size) * 0.92;
        const nextW = Math.max(1, Math.round(width * scale));
        const nextH = Math.max(1, Math.round(height * scale));
        if (nextW < width || nextH < height) {
            return encodeDriveImageJpegBlob(source, nextW, nextH, maxBytes);
        }
    }
    return blob;
}

/**
 * Reduz resolução e tamanho de fotos (ex.: câmera do celular) antes do upload ao Drive.
 * Mantém o arquivo original se já estiver dentro dos limites ou se o navegador não conseguir decodificar.
 */
async function prepareDriveImageUploadFile(file, options = {}) {
    if (!file || !(file instanceof Blob)) return file;

    const type = String(file.type || '').toLowerCase();
    if (type === 'image/gif') return file;

    const ext = getDriveFileExtension(file.name);
    const mimeOk = type.startsWith('image/');
    const extOk = DRIVE_FILE_IMAGE_EXTENSIONS.includes(ext);
    if (!mimeOk && !extOk) return file;

    const maxDimension = options.maxDimension ?? DRIVE_IMAGE_UPLOAD_MAX_DIMENSION;
    const maxBytes = options.maxBytes ?? DRIVE_FILE_REVISION_IMAGE_MAX_BYTES;

    const objectUrl = URL.createObjectURL(file);
    try {
        const img = await loadHtmlImageElement(objectUrl);
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) return file;

        const needsResize = width > maxDimension || height > maxDimension;
        const underByteLimit = file.size <= maxBytes;
        const alreadyJpeg = type === 'image/jpeg' || type === 'image/jpg' || ext === 'jpg' || ext === 'jpeg';
        if (!needsResize && underByteLimit && alreadyJpeg) return file;

        const scale = needsResize
            ? Math.min(1, maxDimension / Math.max(width, height))
            : 1;
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));

        const blob = await encodeDriveImageJpegBlob(img, targetW, targetH, maxBytes);
        const outName = driveImageUploadOutputFileName(file.name);
        return new File([blob], outName, {
            type: DRIVE_IMAGE_UPLOAD_OUTPUT_MIME,
            lastModified: Date.now()
        });
    } catch (error) {
        console.warn('prepareDriveImageUploadFile:', error);
        return file;
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

function resolveDriveFileModel3dUrl(file) {
    const driveFileId = String(file?.driveFileId || '').trim();
    if (driveFileId) {
        return `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(driveFileId)}`;
    }
    return resolveDriveFileDownloadUrl(file);
}

function getOrderProjectModel3dStorageEnvPrefix() {
    return window.FORMIGHIERI_APP_ENV === 'prod' ? 'prod' : 'dev';
}

function buildOrderProjectModel3dViewerStoragePath(orderProjectId, fileName) {
    const env = getOrderProjectModel3dStorageEnvPrefix();
    const ext = getDriveFileExtension(fileName);
    const safeExt = DRIVE_FILE_MODEL_3D_EXTENSIONS.includes(ext) ? ext : 'glb';
    return `${env}/order-projects/${Number(orderProjectId)}/model.${safeExt}`;
}

async function mirrorModel3dViewerStorage(file, fileName, mimeType, driveFileRowId, orderProjectId) {
    const projectId = Number(orderProjectId);
    const rowId = Number(driveFileRowId);
    if (!projectId || !rowId) return null;

    const storagePath = buildOrderProjectModel3dViewerStoragePath(projectId, fileName);
    const { error: uploadError } = await supabaseClient.storage
        .from(ORDER_PROJECT_MODEL_3D_BUCKET)
        .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: true,
            contentType: mimeType || 'application/octet-stream'
        });
    if (uploadError) throw uploadError;

    const { error: updateError } = await supabaseClient
        .from('DriveFile')
        .update({
            viewerStoragePath: storagePath,
            updatedAt: new Date().toISOString()
        })
        .eq('id', rowId);
    if (updateError) throw updateError;
    return storagePath;
}

function resolveModel3dViewerStoragePath(file) {
    const explicit = String(file?.viewerStoragePath || '').trim();
    if (explicit) return explicit;
    const orderProjectId = Number(file?.orderProjectId);
    const fileName = file?.fileName;
    if (!orderProjectId || !fileName) return '';
    return buildOrderProjectModel3dViewerStoragePath(orderProjectId, fileName);
}

async function fetchView3dModelArrayBufferFromDriveFile(file) {
    const storagePath = resolveModel3dViewerStoragePath(file);
    if (!storagePath) {
        throw new Error(
            'Visualização indisponível. Um admin deve enviar o modelo novamente na tela 3D.'
        );
    }

    const { data, error } = await supabaseClient.storage
        .from(ORDER_PROJECT_MODEL_3D_BUCKET)
        .createSignedUrl(storagePath, ORDER_PROJECT_MODEL_3D_SIGNED_URL_TTL);
    if (error || !data?.signedUrl) {
        throw new Error(error?.message || 'Não foi possível abrir o modelo (Storage).');
    }

    const response = await fetch(data.signedUrl);
    if (!response.ok) {
        throw new Error(`Falha ao baixar o modelo (HTTP ${response.status}).`);
    }
    const arrayBuffer = await response.arrayBuffer();
    if (!arrayBuffer?.byteLength) {
        throw new Error('Arquivo 3D vazio. Envie o modelo novamente.');
    }
    return arrayBuffer;
}

async function fetchView3dModelBlobFromDriveFile(file) {
    const arrayBuffer = await fetchView3dModelArrayBufferFromDriveFile(file);
    const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
    return URL.createObjectURL(blob);
}

function revokeView3dModelBlobUrl(viewer) {
    if (!viewer) return;
    const blobUrl = String(viewer.dataset.blobUrl || '').trim();
    if (!blobUrl) return;
    try {
        URL.revokeObjectURL(blobUrl);
    } catch (_) { /* ignore */ }
    delete viewer.dataset.blobUrl;
}

function sanitizeDriveUploadFileName(fileName, folderKind = DRIVE_FILE_FOLDER_KIND.DETAILING) {
    const maxLen = 120;
    const allowed = allowedDriveExtensionsForFolderKind(folderKind);
    const normalized = String(fileName || 'arquivo')
        .trim()
        .replace(/[^\w.\-() ]+/g, '_')
        .replace(/\s+/g, '_');

    if (isImageDriveFolderKind(folderKind)) {
        let ext = getDriveFileExtension(normalized);
        if (!allowed.includes(ext)) ext = 'jpg';
        const dotIdx = normalized.lastIndexOf('.');
        let stem = dotIdx > 0 ? normalized.slice(0, dotIdx) : normalized;
        const suffix = `.${ext}`;
        const maxStem = Math.max(1, maxLen - suffix.length);
        stem = stem.slice(0, maxStem).replace(/\.+$/g, '') || 'imagem';
        return `${stem}${suffix}`;
    }

    const safe = (normalized.slice(0, maxLen) || 'arquivo');
    const ext = getDriveFileExtension(safe);
    if (allowed.includes(ext)) return safe;
    return `${safe}.bin`;
}

const DESCRIPTIVE_DRIVE_FILE_NAME_MAX_LENGTH = 80;

function stripDiacriticsForDriveFileName(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function sanitizeDescriptiveClientFileSlug(clientName) {
    return stripDiacriticsForDriveFileName(clientName)
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[^\w.\-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '');
}

function buildDescriptiveDriveFileName(orderCode, clientName, maxLength = DESCRIPTIVE_DRIVE_FILE_NAME_MAX_LENGTH) {
    const ext = '.pdf';
    const order = String(orderCode || '').trim().replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_') || 'Pedido';
    let client = sanitizeDescriptiveClientFileSlug(clientName) || 'Cliente';

    const assemble = (ord, cli) => `Descritivo-${ord}-${cli}${ext}`;

    let ord = order;
    let cli = client;
    let name = assemble(ord, cli);

    while (name.length > maxLength && cli.length > 1) {
        cli = cli.slice(0, -1);
        name = assemble(ord, cli);
    }
    while (name.length > maxLength && ord.length > 1) {
        ord = ord.slice(0, -1);
        name = assemble(ord, cli);
    }
    if (name.length > maxLength) {
        name = `${name.slice(0, maxLength - ext.length)}${ext}`;
    }
    return name;
}

function sanitizeView3dProjectFileSlug(projectName) {
    return stripDiacriticsForDriveFileName(projectName)
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[^\w.\-]+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '');
}

function buildView3dDriveFileName(orderCode, projectName, sourceFileName) {
    const ext = getDriveFileExtension(sourceFileName);
    const safeExt = DRIVE_FILE_MODEL_3D_EXTENSIONS.includes(ext) ? ext : 'glb';
    const order = String(orderCode || '').trim().replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_') || 'Pedido';
    const project = sanitizeView3dProjectFileSlug(projectName) || 'Projeto';
    return sanitizeDriveUploadFileName(
        `3D_${order}_${project}.${safeExt}`,
        DRIVE_FILE_FOLDER_KIND.MODEL_3D
    );
}

const DETAILING_DRIVE_CLIENT_FILE_NAME_MAX_LENGTH = 100;

const IMPLEMENTATION_LIST_PURCHASE_TYPE_FILE_LABEL = {
    Material: 'Material',
    Ferragem: 'Ferragens',
    Tinta: 'Tintas'
};

function buildImplementationListDriveFileName(orderCode, projectName, purchaseType) {
    const tipo = IMPLEMENTATION_LIST_PURCHASE_TYPE_FILE_LABEL[purchaseType]
        || String(purchaseType || 'Lista').trim()
        || 'Lista';
    const order = String(orderCode || '').trim().replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_') || 'Pedido';
    const project = sanitizeDescriptiveClientFileSlug(projectName) || 'Projeto';
    return `${order}_${project}_Lista_${tipo}.pdf`;
}

function buildDetailingDriveFileName(orderCode, clientName, projectName) {
    const ext = '.pdf';
    const order = String(orderCode || '').trim().replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_') || 'Pedido';
    let client = sanitizeDescriptiveClientFileSlug(clientName) || 'Cliente';
    if (client.length > DETAILING_DRIVE_CLIENT_FILE_NAME_MAX_LENGTH) {
        client = client.slice(0, DETAILING_DRIVE_CLIENT_FILE_NAME_MAX_LENGTH);
    }
    const project = sanitizeDescriptiveClientFileSlug(projectName) || 'Projeto';
    return `DET_${order}_${client}_${project}${ext}`;
}

function validateDriveUploadFiles(files, folderKind = DRIVE_FILE_FOLDER_KIND.DETAILING) {
    const list = Array.from(files || []);
    const allowed = allowedDriveExtensionsForFolderKind(folderKind);
    const maxBytes = maxDriveUploadBytesForFolderKind(folderKind);
    const invalidType = list.find(file => !allowed.includes(getDriveFileExtension(file?.name)));
    if (invalidType) {
        if (folderKind === DRIVE_FILE_FOLDER_KIND.DESCRIPTIVE
            || folderKind === DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE
            || folderKind === DRIVE_FILE_FOLDER_KIND.IMPLEMENTATION_LIST
            || folderKind === DRIVE_FILE_FOLDER_KIND.ASSISTANCE_QUOTE) {
            return `O arquivo "${invalidType.name}" não é permitido. Envie apenas PDF.`;
        }
        if (isImageDriveFolderKind(folderKind)) {
            return `O arquivo "${invalidType.name}" não é permitido. Use uma imagem (JPEG, PNG, WebP, GIF ou HEIC).`;
        }
        if (folderKind === DRIVE_FILE_FOLDER_KIND.MODEL_3D) {
            return `O arquivo "${invalidType.name}" não é permitido. Envie apenas GLB ou GLTF.`;
        }
        return `O arquivo "${invalidType.name}" não é permitido. Envie apenas PDF, ZIP ou RAR.`;
    }
    const tooLarge = list.find(file => Number(file?.size) > maxBytes);
    if (tooLarge) {
        if (folderKind === DRIVE_FILE_FOLDER_KIND.REVISION
            || folderKind === DRIVE_FILE_FOLDER_KIND.EXPEDITION_PICKUP
            || folderKind === DRIVE_FILE_FOLDER_KIND.EXPEDITION_FUELING
            || folderKind === DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION
            || folderKind === DRIVE_FILE_FOLDER_KIND.EXTERNAL_ASSEMBLY_INSPECTION_RESPONSE) {
            return `A imagem "${tooLarge.name}" deve ter no máximo 2 MB.`;
        }
        if (folderKind === DRIVE_FILE_FOLDER_KIND.REQUEST) {
            return `A imagem "${tooLarge.name}" deve ter no máximo 10 MB.`;
        }
        return `O arquivo "${tooLarge.name}" passa de 100 MB. Envie arquivos menores.`;
    }
    return '';
}

function driveFolderLeafName(folderKind) {
    return DRIVE_FILE_FOLDER_NAMES[folderKind] || String(folderKind || '').trim() || 'arquivos';
}

function getDriveRootFolderName() {
    return window.FORMIGHIERI_APP_ENV === 'dev' ? 'FGP-DEV' : 'FGP';
}

function buildDriveFolderPath(orderCode, projectName, folderKind) {
    return [
        getDriveRootFolderName(),
        String(orderCode || '').trim(),
        String(projectName || '').trim(),
        driveFolderLeafName(folderKind)
    ].filter(Boolean).join(' / ');
}

function formatDriveFileSize(bytes) {
    const size = Number(bytes) || 0;
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function isDriveFileTableMissingError(error) {
    const message = String(error?.message || '');
    return message.includes('DriveFile')
        || message.includes('schema cache')
        || error?.code === '42P01'
        || error?.code === 'PGRST205';
}

function driveFileMissingSetupMessage(error) {
    const message = String(error?.message || '');
    if (isDriveFileTableMissingError(error)) {
        return 'Execute no SQL Editor (DEV): supabase/feats/create-drive-file.sql';
    }
    if (message.includes('DriveFile_folderKind_check')
        || message.includes('DriveFile_entityType_check')
        || message.includes('implementationList')
        || message.includes('ImplementationPurchaseItem')) {
        return 'Execute no SQL Editor (DEV): supabase/feats/drive-file-implementation-list.sql';
    }
    if (message.includes('assistanceQuote') || message.includes('AssistanceRequest')) {
        return 'Execute no SQL Editor (DEV): supabase/feats/drive-file-assistance-quote.sql';
    }
    if (message.includes('externalAssemblyInspection') || message.includes('ExternalAssemblyInspection')) {
        return 'Execute no SQL Editor (DEV): supabase/feats/drive-file-external-assembly-inspection.sql';
    }
    if (message.includes('expeditionFueling') || message.includes('expeditionfueling')) {
        return 'Execute no SQL Editor (DEV): supabase/feats/add-expedition-fueling-fuel-station.sql';
    }
    return message || 'Erro ao enviar arquivo.';
}

const GOOGLE_APPS_SCRIPT_DRIVE_TIMEOUT_MS = 60000;
const DRIVE_FILE_POLL_MS_INITIAL = 180;
const DRIVE_FILE_POLL_MS_MAX = 480;
const GOOGLE_DRIVE_APPS_SCRIPT_PRIME_TTL_MS = 4 * 60 * 1000;

let googleDriveAppsScriptPrimedAt = 0;
let googleDriveAppsScriptPrimePromise = null;

function buildGoogleAppsScriptRequestBody(payload) {
    return {
        secret: NOTIFICATION_SCRIPT_SECRET,
        environment: typeof FORMIGHIERI_APP_ENV === 'string' ? FORMIGHIERI_APP_ENV : 'prod',
        createdById: typeof currentUser?.id !== 'undefined' ? currentUser.id : null,
        ...payload
    };
}

function googleAppsScriptUnavailableMessage(statusCode) {
    const status = statusCode ? ` (HTTP ${statusCode})` : '';
    return `Google Apps Script indisponível${status}. Republicar o Web App do projeto Notificações em script.google.com e atualizar GOOGLE_APPS_SCRIPT_URL em js/core/config.js.`;
}

/** Aquece a instância do Apps Script (cold start) sem bloquear a UI. */
function primeGoogleDriveAppsScript() {
    if (!isGoogleDriveAppsScriptConfigured()) return null;
    const now = Date.now();
    if (googleDriveAppsScriptPrimePromise) return googleDriveAppsScriptPrimePromise;
    if (googleDriveAppsScriptPrimedAt && now - googleDriveAppsScriptPrimedAt < GOOGLE_DRIVE_APPS_SCRIPT_PRIME_TTL_MS) {
        return null;
    }
    googleDriveAppsScriptPrimedAt = now;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    googleDriveAppsScriptPrimePromise = fetch(GOOGLE_APPS_SCRIPT_URL, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(buildGoogleAppsScriptRequestBody({ action: 'drive_warm' })),
        signal: controller.signal
    }).catch(() => {}).finally(() => {
        clearTimeout(timeoutId);
        googleDriveAppsScriptPrimePromise = null;
    });

    return googleDriveAppsScriptPrimePromise;
}

async function ensureGoogleDriveAppsScriptReady() {
    if (!isGoogleDriveAppsScriptConfigured()) return;
    const pending = primeGoogleDriveAppsScript();
    if (pending) await pending;
}

async function postGoogleDriveAction(payload, attempt = 0) {
    if (!isGoogleDriveAppsScriptConfigured()) {
        throw new Error('Drive não configurado no Apps Script.');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GOOGLE_APPS_SCRIPT_DRIVE_TIMEOUT_MS);

    try {
        const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(buildGoogleAppsScriptRequestBody(payload)),
            signal: controller.signal
        });

        if (!response.ok) {
            const canRetry = attempt < 1 && (response.status === 404 || response.status >= 500);
            if (canRetry) {
                clearTimeout(timeoutId);
                await waitDriveMs(1500);
                await ensureGoogleDriveAppsScriptReady();
                return postGoogleDriveAction(payload, attempt + 1);
            }
            throw new Error(googleAppsScriptUnavailableMessage(response.status));
        }

        const text = await response.text();
        let data = null;
        if (text && String(text).trim()) {
            try {
                data = JSON.parse(text);
            } catch {
                data = null;
            }
        }
        if (data && typeof data === 'object' && data.ok === false) {
            throw new Error(
                String(data.error || data.message || 'Falha no Google Drive.')
            );
        }

        return { data };
    } catch (error) {
        if (error?.name === 'AbortError') {
            throw new Error(
                'Tempo esgotado ao contactar o Google Apps Script. Verifique a implantação do Web App e a URL em js/core/config.js.'
            );
        }
        if (error?.message?.includes('Google Apps Script')) {
            throw error;
        }
        const detail = String(error?.message || '').trim();
        const driveBusinessError = /^(Error:\s*)?(Envie apenas|A imagem |Arquivo passa|Pedido é|Nome do projeto|driveFileRowId|Arquivo grande|Arquivo inválido|Falha no Google Drive)/i
            .test(detail);
        if (driveBusinessError) {
            throw new Error(detail.replace(/^Error:\s*/i, ''));
        }
        if (error instanceof TypeError || detail === 'Failed to fetch') {
            throw new Error(
                `${googleAppsScriptUnavailableMessage()} Detalhe: ${detail || 'falha de rede'}`
            );
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}

function waitDriveMs(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function newDriveUploadId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function fetchDriveFileRow(rowId) {
    const { data, error } = await supabaseClient
        .from('DriveFile')
        .select(DRIVE_FILE_SELECT)
        .eq('id', Number(rowId))
        .maybeSingle();
    if (error) throw new Error(driveFileMissingSetupMessage(error));
    return data || null;
}

function driveActionResponseHintsReady(data) {
    if (!data || typeof data !== 'object') return false;
    if (data.ingestStatus === 'ready' && data.driveFileId) return true;
    if (data.driveFileId && (data.ok === true || data.success === true)) return true;
    return false;
}

async function waitForDriveFileRow(rowId, isDone, timeoutMs = 60000, options = {}) {
    const pollMsInitial = options.pollMsInitial ?? DRIVE_FILE_POLL_MS_INITIAL;
    const pollMsMax = options.pollMsMax ?? DRIVE_FILE_POLL_MS_MAX;
    const started = Date.now();
    let unchangedSince = started;
    let lastSnapshot = '';
    let pollMs = pollMsInitial;

    while (Date.now() - started < timeoutMs) {
        const row = await fetchDriveFileRow(rowId);
        if (!row) throw new Error('Registro do arquivo não encontrado.');
        if (row.ingestStatus === 'error') {
            throw new Error(row.ingestError || 'Falha no Drive');
        }
        if (isDone(row)) return row;

        const snapshot = `${row.ingestStatus}|${row.ingestError || ''}|${row.driveFileId || ''}`;
        if (snapshot !== lastSnapshot) {
            lastSnapshot = snapshot;
            unchangedSince = Date.now();
            pollMs = pollMsInitial;
        } else if (
            Date.now() - unchangedSince > 20000
            && (row.ingestStatus === 'pending' || String(row.ingestError || '').startsWith('uploading:'))
        ) {
            throw new Error(googleAppsScriptUnavailableMessage());
        }

        await waitDriveMs(pollMs);
        pollMs = Math.min(pollMsMax, Math.round(pollMs * 1.2));
    }
    throw new Error(googleAppsScriptUnavailableMessage());
}

async function waitForDriveFileRowAfterAction(rowId, isDone, timeoutMs, actionResult) {
    if (driveActionResponseHintsReady(actionResult?.data)) {
        const hinted = await fetchDriveFileRow(rowId);
        if (hinted && isDone(hinted)) return hinted;
    }
    return waitForDriveFileRow(rowId, isDone, timeoutMs);
}

function readBlobAsBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            resolve(result.replace(/^data:[^;]+;base64,/, ''));
        };
        reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
        reader.readAsDataURL(blob);
    });
}

async function fetchDriveFiles({ entityType, entityId, folderKind } = {}) {
    const type = String(entityType || '').trim();
    const id = Number(entityId);
    if (!type || !id) return [];

    let query = supabaseClient
        .from('DriveFile')
        .select(DRIVE_FILE_SELECT)
        .eq('entityType', type)
        .eq('entityId', id)
        .not('driveFileId', 'is', null);

    if (folderKind) {
        query = query.eq('folderKind', folderKind);
    }

    const { data, error } = await query.order('fileName');
    if (error) throw new Error(driveFileMissingSetupMessage(error));
    return Array.isArray(data) ? data : [];
}

async function findDriveFileByName({ entityType, entityId, folderKind, fileName } = {}) {
    const { data, error } = await supabaseClient
        .from('DriveFile')
        .select(DRIVE_FILE_SELECT)
        .eq('entityType', entityType)
        .eq('entityId', entityId)
        .eq('folderKind', folderKind)
        .eq('fileName', fileName)
        .order('id', { ascending: false })
        .limit(1);

    if (error) throw new Error(driveFileMissingSetupMessage(error));
    return Array.isArray(data) && data[0] ? data[0] : null;
}

function resolveDriveFileDownloadUrl(file) {
    return String(file?.url || '');
}

/** ID do arquivo a partir de driveFileId ou URL salva (uc, file/d, etc.). */
function extractGoogleDriveFileId(source) {
    const fromField = String(
        source && typeof source === 'object' ? source.driveFileId : ''
    ).trim();
    if (fromField) return fromField;

    const url = String(
        source && typeof source === 'object' ? source.url : source
    ).trim();
    if (!url) return '';

    const fromQuery = url.match(/[?&]id=([^&]+)/i);
    if (fromQuery) return decodeURIComponent(fromQuery[1]);

    const fromPath = url.match(/\/file\/d\/([^/?#]+)/i);
    if (fromPath) return decodeURIComponent(fromPath[1]);

    return '';
}

/** Abrir PDF no navegador (preview do Drive — evita download forçado do uc?export=view). */
function resolveDriveFilePdfBrowserOpenUrl(file) {
    const driveFileId = extractGoogleDriveFileId(file);
    if (driveFileId) {
        return `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/preview`;
    }
    const stored = String(file?.url || '').trim();
    if (!stored) return '';
    if (/\/file\/d\/[^/?#]+\/preview/i.test(stored)) return stored;
    const pathMatch = stored.match(/^(https:\/\/drive\.google\.com\/file\/d\/[^/?#]+)/i);
    if (pathMatch) return `${pathMatch[1]}/preview`;
    if (/\/file\/d\/[^/?#]+\/view/i.test(stored)) {
        return stored.replace(/\/view(\?.*)?$/i, '/preview');
    }
    return stored;
}

function driveFileGoogleusercontentUrl(driveFileId, size = '') {
    const id = encodeURIComponent(String(driveFileId || '').trim());
    if (!id) return '';
    return size
        ? `https://lh3.googleusercontent.com/d/${id}=w${size}`
        : `https://lh3.googleusercontent.com/d/${id}`;
}

function resolveDriveFileViewUrl(file) {
    const driveFileId = String(file?.driveFileId || '').trim();
    if (driveFileId) {
        return driveFileGoogleusercontentUrl(driveFileId);
    }
    const url = String(file?.url || '');
    if (url.includes('export=download')) {
        return url.replace('export=download', 'export=view');
    }
    return url;
}

function getDriveFilePreviewCandidates(file) {
    const driveFileId = String(file?.driveFileId || '').trim();
    const candidates = [];
    if (driveFileId) {
        candidates.push(driveFileGoogleusercontentUrl(driveFileId, 1000));
        candidates.push(`https://drive.google.com/thumbnail?id=${encodeURIComponent(driveFileId)}&sz=w1000`);
        candidates.push(`https://drive.google.com/uc?export=view&id=${encodeURIComponent(driveFileId)}`);
    }
    const url = String(file?.url || '').trim();
    if (url) {
        const viewUrl = url.includes('export=download')
            ? url.replace('export=download', 'export=view')
            : url;
        if (!candidates.includes(viewUrl)) {
            candidates.push(viewUrl);
        }
    }
    return candidates;
}

function resolveDriveFilePreviewUrl(file) {
    return getDriveFilePreviewCandidates(file)[0] || '';
}

function driveFilePreviewImgAttrs(file) {
    const candidates = getDriveFilePreviewCandidates(file);
    const previewUrl = candidates[0] || '';
    const fallbacks = candidates.slice(1);
    const openUrl = resolveDriveFileViewUrl(file) || previewUrl;
    const parts = [
        `src="${escapeHtml(previewUrl)}"`,
        'referrerpolicy="no-referrer"',
        `data-attachment-drive-url="${escapeHtml(openUrl)}"`
    ];
    if (fallbacks.length) {
        parts.push(`data-drive-preview-fallback="${escapeHtml(fallbacks.join('|'))}"`);
    }
    return parts.join(' ');
}

function handleDrivePreviewImageError(event) {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.drivePreviewFallback) return;

    const rest = String(img.dataset.drivePreviewFallback).split('|').filter(Boolean);
    if (!rest.length) {
        delete img.dataset.drivePreviewFallback;
        return;
    }

    img.dataset.drivePreviewFallback = rest.slice(1).join('|');
    img.src = rest[0];
}

document.addEventListener('error', handleDrivePreviewImageError, true);

async function fetchDriveFilesByEntityIds({ entityType, entityIds = [], folderKind } = {}) {
    const type = String(entityType || '').trim();
    const ids = [...new Set((entityIds || []).map(Number).filter(Boolean))];
    if (!type || !ids.length) return {};

    let query = supabaseClient
        .from('DriveFile')
        .select(DRIVE_FILE_SELECT)
        .eq('entityType', type)
        .in('entityId', ids)
        .not('driveFileId', 'is', null);

    if (folderKind) {
        query = query.eq('folderKind', folderKind);
    }

    const { data, error } = await query.order('id', { ascending: true });
    if (error) throw new Error(driveFileMissingSetupMessage(error));

    const byEntity = {};
    (data || []).forEach(item => {
        const key = String(item.entityId);
        if (!byEntity[key]) byEntity[key] = item;
    });
    return byEntity;
}

/** Várias linhas DriveFile por entidade (ex.: duas fotos na vistoria). */
async function fetchAllDriveFilesByEntityIds({ entityType, entityIds = [], folderKind } = {}) {
    const type = String(entityType || '').trim();
    const ids = [...new Set((entityIds || []).map(Number).filter(Boolean))];
    if (!type || !ids.length) return {};

    let query = supabaseClient
        .from('DriveFile')
        .select(DRIVE_FILE_SELECT)
        .eq('entityType', type)
        .in('entityId', ids)
        .not('driveFileId', 'is', null);

    if (folderKind) {
        query = query.eq('folderKind', folderKind);
    }

    const { data, error } = await query.order('id', { ascending: true });
    if (error) throw new Error(driveFileMissingSetupMessage(error));

    const byEntity = {};
    (data || []).forEach(item => {
        const key = String(item.entityId);
        if (!byEntity[key]) byEntity[key] = [];
        byEntity[key].push(item);
    });
    return byEntity;
}

async function findDriveFileForEntity({ entityType, entityId, folderKind } = {}) {
    const { data, error } = await supabaseClient
        .from('DriveFile')
        .select(DRIVE_FILE_SELECT)
        .eq('entityType', entityType)
        .eq('entityId', Number(entityId))
        .eq('folderKind', folderKind)
        .order('id', { ascending: false })
        .limit(1);

    if (error) throw new Error(driveFileMissingSetupMessage(error));
    return Array.isArray(data) && data[0] ? data[0] : null;
}

async function upsertPendingDriveFile(fileName, mimeType, fileSizeBytes, context = {}) {
    const existing = context.replaceByEntity
        ? await findDriveFileForEntity({
            entityType: context.entityType,
            entityId: context.entityId,
            folderKind: context.folderKind
        })
        : await findDriveFileByName({
            entityType: context.entityType,
            entityId: context.entityId,
            folderKind: context.folderKind,
            fileName
        });

    const payload = {
        fileName,
        mimeType,
        fileSizeBytes,
        folderKind: context.folderKind,
        entityType: context.entityType,
        entityId: Number(context.entityId),
        orderId: context.orderId || null,
        orderProjectId: context.orderProjectId || null,
        folderPath: context.folderPath || buildDriveFolderPath(
            context.orderCode,
            context.projectName,
            context.folderKind
        ),
        ingestStatus: 'pending',
        ingestError: 'uploading:0',
        updatedAt: new Date().toISOString()
    };

    let query;
    if (existing?.id) {
        query = supabaseClient
            .from('DriveFile')
            .update(payload)
            .eq('id', existing.id)
            .select(DRIVE_FILE_SELECT)
            .single();
    } else {
        query = supabaseClient
            .from('DriveFile')
            .insert({
                ...payload,
                createdById: typeof currentUser?.id !== 'undefined' ? currentUser.id : null
            })
            .select(DRIVE_FILE_SELECT)
            .single();
    }

    const { data, error } = await query;
    if (error) throw new Error(driveFileMissingSetupMessage(error));
    return { row: data, previousDriveFileId: existing?.driveFileId || null };
}

async function finalizeDriveFileUploadRow(row, storageMirrorPromise, folderKind) {
    if (folderKind === DRIVE_FILE_FOLDER_KIND.MODEL_3D && storageMirrorPromise) {
        await storageMirrorPromise;
        return fetchDriveFileRow(row.id);
    }
    return row;
}

async function saveDriveFileUpload(file, context = {}, onProgress) {
    const fileName = context.preserveOriginalFileName
        ? (String(context.fileName || file.name || 'arquivo').trim().replace(/[\\/]/g, '') || 'arquivo')
        : (context.folderKind === DRIVE_FILE_FOLDER_KIND.MODEL_3D && context.orderCode
            ? buildView3dDriveFileName(context.orderCode, context.projectName, file.name)
            : sanitizeDriveUploadFileName(context.fileName || file.name, context.folderKind));
    const mimeType = mimeTypeForDriveUpload(file.name, file.type);
    const fileSizeBytes = Number(file.size) || 0;
    const directUploadBase64Promise = fileSizeBytes <= DRIVE_FILE_DIRECT_MAX_BYTES
        ? readBlobAsBase64(file)
        : null;

    const { row, previousDriveFileId } = await upsertPendingDriveFile(
        fileName,
        mimeType,
        fileSizeBytes,
        context
    );
    const driveContext = {
        folderKind: context.folderKind,
        orderCode: context.orderCode,
        projectName: context.projectName,
        expeditionRouteId: context.expeditionRouteId,
        expeditionStopLabel: context.expeditionStopLabel,
        routeId: context.routeId,
        folderLeafName: context.folderLeafName || driveFolderLeafName(context.folderKind),
        fileName,
        mimeType,
        fileSizeBytes,
        driveFileRowId: row.id,
        previousDriveFileId,
        folderPath: context.folderPath || buildDriveFolderPath(
            context.orderCode,
            context.projectName,
            context.folderKind
        )
    };

    const storageMirrorPromise = context.folderKind === DRIVE_FILE_FOLDER_KIND.MODEL_3D
        ? mirrorModel3dViewerStorage(
            file,
            fileName,
            mimeType,
            row.id,
            context.orderProjectId
        ).catch(mirrorError => {
            console.warn('mirrorModel3dViewerStorage:', mirrorError);
            return null;
        })
        : null;

    if (typeof onProgress === 'function') onProgress(0, fileSizeBytes);

    if (fileSizeBytes <= DRIVE_FILE_DIRECT_MAX_BYTES) {
        const contentBase64 = await directUploadBase64Promise;
        const actionResult = await postGoogleDriveAction({
            action: 'drive_upload',
            ...driveContext,
            contentBase64
        });
        const ready = await waitForDriveFileRowAfterAction(
            row.id,
            item => item.ingestStatus === 'ready' && item.driveFileId,
            90000,
            actionResult
        );
        if (typeof onProgress === 'function') onProgress(fileSizeBytes, fileSizeBytes);
        return finalizeDriveFileUploadRow(ready, storageMirrorPromise, context.folderKind);
    }

    const uploadId = newDriveUploadId();
    const startResult = await postGoogleDriveAction({
        action: 'drive_start',
        uploadId,
        ...driveContext
    });
    await waitForDriveFileRowAfterAction(
        row.id,
        item => String(item.ingestError || '') === 'session:ready',
        45000,
        startResult
    );

    let offset = 0;
    while (offset < fileSizeBytes) {
        if (typeof onProgress === 'function') onProgress(offset, fileSizeBytes);
        const end = Math.min(offset + DRIVE_FILE_CHUNK_BYTES, fileSizeBytes);
        const expectedOffset = end;
        const contentBase64 = await readBlobAsBase64(file.slice(offset, end));
        const chunkResult = await postGoogleDriveAction({
            action: 'drive_chunk',
            uploadId,
            driveFileRowId: row.id,
            start: offset,
            contentBase64
        });
        const updated = await waitForDriveFileRowAfterAction(
            row.id,
            item => item.ingestStatus === 'ready'
                || String(item.ingestError || '') === `uploading:${expectedOffset}`,
            90000,
            chunkResult
        );
        if (updated.ingestStatus === 'ready') {
            if (typeof onProgress === 'function') onProgress(fileSizeBytes, fileSizeBytes);
            return finalizeDriveFileUploadRow(updated, storageMirrorPromise, context.folderKind);
        }
        offset = expectedOffset;
    }

    const ready = await waitForDriveFileRow(
        row.id,
        item => item.ingestStatus === 'ready' && item.driveFileId,
        30000
    );
    if (typeof onProgress === 'function') onProgress(fileSizeBytes, fileSizeBytes);
    return finalizeDriveFileUploadRow(ready, storageMirrorPromise, context.folderKind);
}

async function deleteDriveFileRecord(file) {
    if (!file?.id) return;

    const driveFileId = String(file.driveFileId || '').trim();
    if (driveFileId && isGoogleDriveAppsScriptConfigured()) {
        try {
            await postGoogleDriveAction({
                action: 'drive_delete',
                driveFileId,
                driveFileRowId: file.id
            });
        } catch (error) {
            console.warn('deleteDriveFileRecord drive_delete:', error);
        }
    }

    let viewerPath = String(file.viewerStoragePath || '').trim();
    if (!viewerPath && file.folderKind === DRIVE_FILE_FOLDER_KIND.MODEL_3D) {
        viewerPath = resolveModel3dViewerStoragePath({
            ...file,
            orderProjectId: file.entityId
        });
    }
    if (viewerPath) {
        try {
            await supabaseClient.storage
                .from(ORDER_PROJECT_MODEL_3D_BUCKET)
                .remove([viewerPath]);
        } catch (storageError) {
            console.warn('deleteDriveFileRecord model3d storage:', storageError);
        }
    }

    const { error } = await supabaseClient
        .from('DriveFile')
        .delete()
        .eq('id', file.id);

    if (error) {
        throw new Error(driveFileMissingSetupMessage(error));
    }
}

window.DRIVE_FILE_FOLDER_KIND = DRIVE_FILE_FOLDER_KIND;
window.DRIVE_FILE_ENTITY_TYPE = DRIVE_FILE_ENTITY_TYPE;
window.DRIVE_FILE_MAX_BYTES = DRIVE_FILE_MAX_BYTES;
window.DRIVE_FILE_IMAGE_MAX_BYTES = DRIVE_FILE_IMAGE_MAX_BYTES;
window.DRIVE_FILE_INPUT_ACCEPT = DRIVE_FILE_INPUT_ACCEPT;
window.DRIVE_FILE_IMAGE_INPUT_ACCEPT = DRIVE_FILE_IMAGE_INPUT_ACCEPT;
window.isGoogleDriveAppsScriptConfigured = isGoogleDriveAppsScriptConfigured;
window.primeGoogleDriveAppsScript = primeGoogleDriveAppsScript;
window.ensureGoogleDriveAppsScriptReady = ensureGoogleDriveAppsScriptReady;
window.buildDriveFolderPath = buildDriveFolderPath;
window.buildDescriptiveDriveFileName = buildDescriptiveDriveFileName;
window.buildView3dDriveFileName = buildView3dDriveFileName;
window.buildDetailingDriveFileName = buildDetailingDriveFileName;
window.buildImplementationListDriveFileName = buildImplementationListDriveFileName;
window.DRIVE_FILE_IMPLEMENTATION_LIST_INPUT_ACCEPT = DRIVE_FILE_IMPLEMENTATION_LIST_INPUT_ACCEPT;
window.formatDriveFileSize = formatDriveFileSize;
window.validateDriveUploadFiles = validateDriveUploadFiles;
window.prepareDriveImageUploadFile = prepareDriveImageUploadFile;
window.DRIVE_IMAGE_UPLOAD_MAX_DIMENSION = DRIVE_IMAGE_UPLOAD_MAX_DIMENSION;
window.fetchDriveFiles = fetchDriveFiles;
window.fetchDriveFilesByEntityIds = fetchDriveFilesByEntityIds;
window.fetchAllDriveFilesByEntityIds = fetchAllDriveFilesByEntityIds;
window.resolveDriveFileDownloadUrl = resolveDriveFileDownloadUrl;
window.extractGoogleDriveFileId = extractGoogleDriveFileId;
window.resolveDriveFilePdfBrowserOpenUrl = resolveDriveFilePdfBrowserOpenUrl;
window.resolveDriveFileModel3dUrl = resolveDriveFileModel3dUrl;
window.fetchView3dModelArrayBufferFromDriveFile = fetchView3dModelArrayBufferFromDriveFile;
window.fetchView3dModelBlobFromDriveFile = fetchView3dModelBlobFromDriveFile;
window.revokeView3dModelBlobUrl = revokeView3dModelBlobUrl;
window.resolveDriveFileViewUrl = resolveDriveFileViewUrl;
window.resolveDriveFilePreviewUrl = resolveDriveFilePreviewUrl;
window.driveFilePreviewImgAttrs = driveFilePreviewImgAttrs;
window.saveDriveFileUpload = saveDriveFileUpload;
window.deleteDriveFileRecord = deleteDriveFileRecord;
window.findDriveFileForEntity = findDriveFileForEntity;

async function fetchSalesOrderDescriptiveDriveFile(orderId) {
    const normalizedOrderId = Number(orderId);
    if (!normalizedOrderId) return null;

    return findDriveFileForEntity({
        entityType: DRIVE_FILE_ENTITY_TYPE.SALES_ORDER,
        entityId: normalizedOrderId,
        folderKind: DRIVE_FILE_FOLDER_KIND.DESCRIPTIVE
    });
}

window.fetchSalesOrderDescriptiveDriveFile = fetchSalesOrderDescriptiveDriveFile;
