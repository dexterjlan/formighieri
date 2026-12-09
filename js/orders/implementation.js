const IMPLANTACAO_STATUS_ABERTO = 'Aberto';
const IMPLANTACAO_STATUS_ENVIADO_PRODUCAO = 'Enviado para Produção';
const IMPLANTACAO_STATUS_ENCERRADO = 'Encerrado';
const IMPLANTACAO_PROJECT_STATUS_IMPLANTACAO = 'Implantação';
const IMPLANTACAO_PROJECT_STATUS_EM_PRODUCAO = 'Em Produção';

const IMPLANTACAO_PURCHASE_TYPE_MATERIAL = 'Material';
const IMPLANTACAO_PURCHASE_TYPE_FERRAGEM = 'Ferragem';
const IMPLANTACAO_PURCHASE_TYPE_TINTA = 'Tinta';
const IMPLANTACAO_PURCHASE_TYPE_TERCEIRO = 'Terceiro';
const ORDER_PROJECT_CHARACTERISTIC_MANDATORY_TINTA_LIST_NAMES = [
    'Laca',
    'Lâmina Natural',
    'Provençal',
    'Pintura'
];

const IMPLANTACAO_STANDARD_PURCHASE_UI = [
    {
        purchaseType: IMPLANTACAO_PURCHASE_TYPE_MATERIAL,
        label: 'Lista de Material',
        comercialId: 'implantacao-compras-enviar-comercial',
        comercialDateId: 'implantacao-compras-enviar-comercial-date',
        notApplicableId: 'implantacao-compras-nao-possui',
        uploadSectionId: 'implantacao-compras-upload-section',
        uploadHintId: 'implantacao-compras-upload-hint',
        drivePathId: 'implantacao-compras-drive-path',
        fileInputId: 'implantacao-compras-file-input',
        fileDisplayId: 'implantacao-compras-file-display',
        selectFileBtnId: 'btn-implantacao-compras-select-file',
        uploadBtnId: 'btn-implantacao-compras-upload',
        currentEmptyId: 'implantacao-compras-current-empty',
        currentFileId: 'implantacao-compras-current-file',
        currentNameId: 'implantacao-compras-current-name',
        currentMetaId: 'implantacao-compras-current-meta',
        downloadBtnId: 'btn-implantacao-compras-download'
    },
    {
        purchaseType: IMPLANTACAO_PURCHASE_TYPE_FERRAGEM,
        label: 'Lista de Ferragens',
        comercialId: 'implantacao-ferragens-enviar-comercial',
        comercialDateId: 'implantacao-ferragens-enviar-comercial-date',
        notApplicableId: 'implantacao-ferragens-nao-possui',
        uploadSectionId: 'implantacao-ferragens-upload-section',
        uploadHintId: 'implantacao-ferragens-upload-hint',
        drivePathId: 'implantacao-ferragens-drive-path',
        fileInputId: 'implantacao-ferragens-file-input',
        fileDisplayId: 'implantacao-ferragens-file-display',
        selectFileBtnId: 'btn-implantacao-ferragens-select-file',
        uploadBtnId: 'btn-implantacao-ferragens-upload',
        currentEmptyId: 'implantacao-ferragens-current-empty',
        currentFileId: 'implantacao-ferragens-current-file',
        currentNameId: 'implantacao-ferragens-current-name',
        currentMetaId: 'implantacao-ferragens-current-meta',
        downloadBtnId: 'btn-implantacao-ferragens-download'
    },
    {
        purchaseType: IMPLANTACAO_PURCHASE_TYPE_TINTA,
        label: 'Lista de Tintas',
        comercialId: 'implantacao-tintas-enviar-comercial',
        comercialDateId: 'implantacao-tintas-enviar-comercial-date',
        notApplicableId: 'implantacao-tintas-nao-possui',
        uploadSectionId: 'implantacao-tintas-upload-section',
        uploadHintId: 'implantacao-tintas-upload-hint',
        drivePathId: 'implantacao-tintas-drive-path',
        fileInputId: 'implantacao-tintas-file-input',
        fileDisplayId: 'implantacao-tintas-file-display',
        selectFileBtnId: 'btn-implantacao-tintas-select-file',
        uploadBtnId: 'btn-implantacao-tintas-upload',
        currentEmptyId: 'implantacao-tintas-current-empty',
        currentFileId: 'implantacao-tintas-current-file',
        currentNameId: 'implantacao-tintas-current-name',
        currentMetaId: 'implantacao-tintas-current-meta',
        downloadBtnId: 'btn-implantacao-tintas-download'
    }
];

let activeImplantacaoOrderProjectId = null;
let activeImplantacaoRecord = null;
let activeImplantacaoProjectName = '';
let activeImplementationPurchaseItems = [];
let activeImplantacaoCompraLinkedPurchaseItemIds = new Set();
let activeImplantacaoCompraLockedStandardPurchaseTypes = new Set();
let activeImplantacaoThirdPartyProjects = [];
let activeImplantacaoOrderProjectRequiresMandatoryTintaList = false;
let activeImplantacaoOrderProjectCharacteristicIds = new Set();
let implantacaoThirdPartySubtypesCache = [];

const IMPLANTACAO_STANDARD_PURCHASE_TYPES = new Set([
    IMPLANTACAO_PURCHASE_TYPE_MATERIAL,
    IMPLANTACAO_PURCHASE_TYPE_FERRAGEM,
    IMPLANTACAO_PURCHASE_TYPE_TINTA
]);

function registerImplantacaoCompraPurchaseRow(row, linkedIds, lockedStandardTypes) {
    const purchaseItemId = Number(row?.implementationPurchaseItemId || 0);
    if (purchaseItemId > 0) {
        linkedIds.add(purchaseItemId);
        return;
    }

    const purchaseType = String(row?.purchaseType || '').trim();
    if (IMPLANTACAO_STANDARD_PURCHASE_TYPES.has(purchaseType)) {
        lockedStandardTypes.add(purchaseType);
    }
}

function isImplementationPurchaseItemSentToCompras(item) {
    if (!item) return false;
    if (item.sentToCommercial === true) return true;

    const itemId = Number(item.id || 0);
    if (itemId > 0 && activeImplantacaoCompraLinkedPurchaseItemIds.has(itemId)) {
        return true;
    }

    const purchaseType = String(item.purchaseType || '').trim();
    if (IMPLANTACAO_STANDARD_PURCHASE_TYPES.has(purchaseType)
        && activeImplantacaoCompraLockedStandardPurchaseTypes.has(purchaseType)) {
        return true;
    }

    return false;
}

async function loadImplantacaoCompraLinkedPurchaseItemIds(
    implementationId,
    purchaseItems = [],
    orderProjectId = activeImplantacaoOrderProjectId
) {
    const linkedIds = new Set();
    const lockedStandardTypes = new Set();
    const implementationKey = Number(implementationId || 0);
    const orderProjectKey = Number(orderProjectId || 0);
    const purchaseItemIds = (purchaseItems || [])
        .map(row => Number(row.id || 0))
        .filter(id => id > 0);

    const mergePurchaseRows = (rows) => {
        (rows || []).forEach(row => registerImplantacaoCompraPurchaseRow(row, linkedIds, lockedStandardTypes));
    };

    if (implementationKey) {
        const { data, error } = await supabaseClient
            .from('Purchase')
            .select('implementationPurchaseItemId, purchaseType')
            .eq('implementationId', implementationKey);

        if (error && !error.message?.includes('Purchase')) {
            console.warn('loadImplantacaoCompraLinkedPurchaseItemIds:', error.message);
        } else {
            mergePurchaseRows(data);
        }
    }

    if (orderProjectKey && implementationKey) {
        let query = supabaseClient
            .from('Purchase')
            .select('implementationPurchaseItemId, purchaseType, implementationId')
            .eq('orderProjectId', orderProjectKey)
            .eq('implementationId', implementationKey);

        const { data, error } = await query;

        if (error && !error.message?.includes('Purchase')) {
            console.warn('loadImplantacaoCompraLinkedPurchaseItemIds by project:', error.message);
        } else {
            mergePurchaseRows(data);
        }
    }

    if (purchaseItemIds.length) {
        const { data, error } = await supabaseClient
            .from('Purchase')
            .select('implementationPurchaseItemId, purchaseType')
            .in('implementationPurchaseItemId', purchaseItemIds);

        if (error && !error.message?.includes('Purchase')) {
            console.warn('loadImplantacaoCompraLinkedPurchaseItemIds by item:', error.message);
        } else {
            mergePurchaseRows(data);
        }
    }

    activeImplantacaoCompraLinkedPurchaseItemIds = linkedIds;
    activeImplantacaoCompraLockedStandardPurchaseTypes = lockedStandardTypes;
    return linkedIds;
}

function canAccessImplantacaoModal() {
    return Boolean(activeOrderId)
        || (typeof canSeePendenciasPpcpItems === 'function' && canSeePendenciasPpcpItems())
        || (typeof canSeePendenciasComprasMenu === 'function' && canSeePendenciasComprasMenu());
}

function canActImplantacao(record = activeImplantacaoRecord) {
    if (typeof canActPendenciasPpcpStatus !== 'function' || !canActPendenciasPpcpStatus()) {
        return false;
    }
    if (typeof isAdmin === 'function' && isAdmin()) return true;
    if (typeof isPpcp !== 'function' || !isPpcp()) return false;

    const designerId = Number(record?.designerId || 0);
    if (!designerId) return false;
    return designerId === Number(currentUser?.id);
}

function normalizeOrderProjectCharacteristicNameForMatch(name) {
    return String(name || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function isOrderProjectCharacteristicMandatoryTintaListName(name) {
    const normalized = normalizeOrderProjectCharacteristicNameForMatch(name);
    return ORDER_PROJECT_CHARACTERISTIC_MANDATORY_TINTA_LIST_NAMES.some(
        target => normalizeOrderProjectCharacteristicNameForMatch(target) === normalized
    );
}

function isOrderProjectCharacteristicRowsMandatoryTintaList(rows = []) {
    return (rows || []).some(row => isOrderProjectCharacteristicMandatoryTintaListName(row?.characteristic?.name));
}

function isImplantacaoMandatoryTintaListRequired() {
    return Boolean(activeImplantacaoOrderProjectRequiresMandatoryTintaList);
}

function isImplantacaoProvencalPaintListRequired() {
    return isImplantacaoMandatoryTintaListRequired();
}

async function loadActiveImplantacaoOrderProjectMandatoryTintaFlag(orderProjectId = activeImplantacaoOrderProjectId) {
    activeImplantacaoOrderProjectRequiresMandatoryTintaList = false;
    const projectId = Number(orderProjectId || 0);
    if (!projectId || typeof fetchOrderProjectCharacteristicsMap !== 'function') {
        return false;
    }

    const map = await fetchOrderProjectCharacteristicsMap([projectId]);
    const rows = map.get(projectId) || [];
    activeImplantacaoOrderProjectRequiresMandatoryTintaList = isOrderProjectCharacteristicRowsMandatoryTintaList(rows);
    return activeImplantacaoOrderProjectRequiresMandatoryTintaList;
}

async function loadActiveImplantacaoOrderProjectProvencalFlag(orderProjectId = activeImplantacaoOrderProjectId) {
    return loadActiveImplantacaoOrderProjectMandatoryTintaFlag(orderProjectId);
}

async function loadActiveImplantacaoOrderProjectCharacteristicIds(orderProjectId = activeImplantacaoOrderProjectId) {
    activeImplantacaoOrderProjectCharacteristicIds = new Set();
    const projectId = Number(orderProjectId || 0);
    if (!projectId || typeof fetchOrderProjectCharacteristicsMap !== 'function') {
        return activeImplantacaoOrderProjectCharacteristicIds;
    }

    const map = await fetchOrderProjectCharacteristicsMap([projectId]);
    const rows = map.get(projectId) || [];
    rows.forEach(row => {
        const id = Number(row.characteristicId);
        if (id) activeImplantacaoOrderProjectCharacteristicIds.add(id);
    });
    return activeImplantacaoOrderProjectCharacteristicIds;
}

function isImplantacaoOrderProjectCharacteristicActive(characteristicId) {
    const id = Number(characteristicId);
    if (!id) return true;
    return activeImplantacaoOrderProjectCharacteristicIds.has(id);
}

function updateImplantacaoProvencalTintasSectionUi() {
    const titleEl = document.getElementById('implantacao-tintas-title');
    const notApplicableWrap = document.getElementById('implantacao-tintas-nao-possui-wrap');
    const notApplicableInput = document.getElementById('implantacao-tintas-nao-possui');
    const required = isImplantacaoMandatoryTintaListRequired();

    if (titleEl) {
        titleEl.innerHTML = required
            ? 'Lista de Tintas <span class="text-rose-600" title="Obrigatória em projetos Laca, Lâmina Natural, Provençal ou Pintura">*</span>'
            : 'Lista de Tintas';
    }

    if (notApplicableWrap) {
        notApplicableWrap.classList.toggle('hidden', required);
    }

    if (required && notApplicableInput) {
        notApplicableInput.checked = false;
        notApplicableInput.disabled = true;
    }
}

function isImplantacaoStandardPurchaseItemFulfilledForProducao(item) {
    if (!item) return false;
    if (
        isImplantacaoMandatoryTintaListRequired()
        && item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA
    ) {
        return isImplementationPurchaseItemSentToCompras(item);
    }
    if (item.isNotApplicable) return true;
    return isImplementationPurchaseItemSentToCompras(item);
}

function buildImplantacaoEnviarProducaoListsMessage(formValues) {
    const standardItems = IMPLANTACAO_STANDARD_PURCHASE_UI.map(config => (
        formValues.purchaseItems.find(row => row.purchaseType === config.purchaseType)
    ));
    const labelByType = Object.fromEntries(
        IMPLANTACAO_STANDARD_PURCHASE_UI.map(config => [config.purchaseType, config.label])
    );

    if (isImplantacaoMandatoryTintaListRequired()) {
        const tinta = standardItems.find(row => row?.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA);
        if (!isImplementationPurchaseItemSentToCompras(tinta)) {
            return 'Este projeto exige lista de tintas (Laca, Lâmina Natural, Provençal ou Pintura): envie a lista de tintas para compras antes de enviar para produção.';
        }
    }

    const pending = standardItems.filter(row => !isImplantacaoStandardPurchaseItemFulfilledForProducao(row));
    if (!pending.length) return '';

    const labels = pending.map(row => labelByType[row?.purchaseType] || row?.purchaseType || 'Lista').join(', ');
    return `Para enviar para produção, cada lista padrão deve estar enviada para compras ou marcada como "Não possui". Pendente: ${labels}.`;
}

function isImplantacaoStandardPurchaseItemFulfilledForClose(item) {
    if (
        isImplantacaoMandatoryTintaListRequired()
        && item?.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA
    ) {
        return isImplementationPurchaseItemSentToCompras(item);
    }

    if (typeof isImplantacaoStandardPurchaseItemFulfilled === 'function') {
        return isImplantacaoStandardPurchaseItemFulfilled(item);
    }

    return Boolean(item?.isNotApplicable) || Boolean(String(item?.folderPath || '').trim());
}

function resolveImplementationDesignerId(options = {}) {
    const fromOptions = Number(options.designerId || 0);
    if (fromOptions) return fromOptions;
    return Number(currentUser?.id || 0) || null;
}

function formatImplantacaoComercialDate(dateStr) {
    if (!dateStr) return '';
    return typeof formatDate === 'function' ? formatDate(dateStr) : dateStr;
}

function updateImplantacaoComercialDateLabel(checkboxId, dateLabelId, dateValue) {
    const checkbox = document.getElementById(checkboxId);
    const dateLabel = document.getElementById(dateLabelId);
    if (!dateLabel) return;

    const formatted = formatImplantacaoComercialDate(dateValue);
    dateLabel.textContent = formatted ? `· ${formatted}` : '';
    if (checkbox) {
        dateLabel.classList.toggle('text-slate-500', Boolean(formatted));
        dateLabel.classList.toggle('text-slate-400', !formatted);
    }
}

function getImplementationPurchaseItemsByType(purchaseType) {
    return (activeImplementationPurchaseItems || []).filter(item => item.purchaseType === purchaseType);
}

function getImplantacaoStandardPurchaseItem(purchaseType) {
    return getImplementationPurchaseItemsByType(purchaseType)[0] || null;
}

function canPpcpReplaceThirdPartyProjectFileInImplantacao(project) {
    if (!project) return false;
    if (typeof isImplantacaoModalOpen !== 'function' || !isImplantacaoModalOpen()) {
        return false;
    }
    if (!canActImplantacao(activeImplantacaoRecord)) {
        return false;
    }

    const orderProjectId = Number(project.orderProjectId || 0);
    if (!orderProjectId || orderProjectId !== Number(activeImplantacaoOrderProjectId || 0)) {
        return false;
    }

    const implStatus = String(activeImplantacaoRecord?.status || IMPLANTACAO_STATUS_ABERTO);
    if (implStatus === IMPLANTACAO_STATUS_ENCERRADO) {
        return false;
    }

    const status = String(project.status || '');
    const canceledStatus = getImplantacaoThirdPartyStatusCanceled();
    if (status === canceledStatus) {
        return false;
    }

    const approvedStatus = getImplantacaoThirdPartyStatusApproved();
    if (status !== approvedStatus) {
        return false;
    }

    const subtypeId = Number(project.thirdPartySubtypeId || project.thirdPartySubtype?.id || 0);
    if (!subtypeId) return false;

    const purchaseItem = getImplantacaoTerceiroPurchaseItems().find(
        item => Number(item.thirdPartySubtypeId) === subtypeId
    );
    if (isImplementationPurchaseItemSentToCompras(purchaseItem)) {
        return false;
    }

    return true;
}

function getImplantacaoTerceiroPurchaseItems() {
    return getImplementationPurchaseItemsByType(IMPLANTACAO_PURCHASE_TYPE_TERCEIRO);
}

function getImplantacaoThirdPartyProjectForSubtype(subtypeId) {
    return (activeImplantacaoThirdPartyProjects || []).find(
        project => Number(project.thirdPartySubtypeId) === Number(subtypeId)
    ) || null;
}

function isImplantacaoTerceiroSubtypeRequired(subtypeId) {
    if (getImplantacaoThirdPartyProjectForSubtype(subtypeId)) {
        return true;
    }
    const subtype = (implantacaoThirdPartySubtypesCache || []).find(
        item => Number(item.id) === Number(subtypeId)
    );
    return Boolean(subtype && !Number(subtype.projectCharacteristicId));
}

function getImplantacaoTerceiroSubtypeThirdPartyStatusLabel(project) {
    if (!project) return '';
    if (typeof getThirdPartyProjectStatusLabel === 'function') {
        return getThirdPartyProjectStatusLabel(project.status);
    }
    return project.status || '';
}

function readImplantacaoStandardPurchaseRowFromForm(config) {
    const existing = getImplantacaoStandardPurchaseItem(config.purchaseType);
    const sentToCommercial = isImplementationPurchaseItemSentToCompras(existing);
    const notApplicableInput = document.getElementById(config.notApplicableId);
    const comercialInput = document.getElementById(config.comercialId);
    let isNotApplicable = sentToCommercial
        ? Boolean(existing?.isNotApplicable)
        : Boolean(notApplicableInput?.checked);
    if (
        config.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA
        && isImplantacaoMandatoryTintaListRequired()
    ) {
        isNotApplicable = false;
    }
    const folderPath = isNotApplicable
        ? ''
        : (existing?.folderPath || '');
    const hasUploadedFile = typeof hasImplantacaoListDriveFileUploaded === 'function'
        ? hasImplantacaoListDriveFileUploaded(config.purchaseType, {
            ...existing,
            folderPath,
            isNotApplicable
        })
        : Boolean(String(folderPath || '').trim());
    const pendingSendToCommercial = sentToCommercial
        ? Boolean(existing?.sentToCommercial)
        : (hasUploadedFile && Boolean(comercialInput?.checked));

    return {
        ...(existing || {}),
        purchaseType: config.purchaseType,
        folderPath,
        isNotApplicable,
        pendingSendToCommercial,
        isChecked: isNotApplicable || hasUploadedFile,
        sentToCommercial,
        sentToCommercialAt: existing?.sentToCommercialAt || null,
        thirdPartySubtypeId: null
    };
}

function readImplantacaoTerceiroSubtypeRowsFromForm() {
    return getImplantacaoThirdPartyProjectsForDisplay().map(thirdPartyProject => {
        const subtypeId = Number(thirdPartyProject.thirdPartySubtypeId);
        const subtype = thirdPartyProject.thirdPartySubtype || {};
        const existing = activeImplementationPurchaseItems.find(item => (
            item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TERCEIRO
            && Number(item.thirdPartySubtypeId) === subtypeId
        )) || {};
        const row = document.querySelector(`.implantacao-terceiro-item[data-subtype-id="${subtypeId}"]`);
        const sentToCommercial = isImplementationPurchaseItemSentToCompras(existing);
        const checkedInput = row?.querySelector('.implantacao-terceiro-checked');
        const isApproved = thirdPartyProject.status === THIRD_PARTY_PROJECT_STATUS_APPROVED;

        return {
            ...existing,
            id: existing.id || null,
            purchaseType: IMPLANTACAO_PURCHASE_TYPE_TERCEIRO,
            thirdPartySubtypeId: subtypeId,
            thirdPartySubtype: existing.thirdPartySubtype || subtype,
            folderPath: existing.folderPath || '',
            isChecked: sentToCommercial
                ? Boolean(existing.isChecked)
                : (isApproved && Boolean(checkedInput?.checked)),
            sentToCommercial,
            sentToCommercialAt: existing.sentToCommercialAt || null
        };
    });
}

function readImplementationPurchaseItemsFromForm() {
    const items = [];

    IMPLANTACAO_STANDARD_PURCHASE_UI.forEach(config => {
        items.push(readImplantacaoStandardPurchaseRowFromForm(config));
    });

    items.push(...readImplantacaoTerceiroSubtypeRowsFromForm());
    return items;
}

function getImplementationPurchaseItemsForSave() {
    return readImplementationPurchaseItemsFromForm()
        .filter(item => item.purchaseType !== IMPLANTACAO_PURCHASE_TYPE_TERCEIRO || item.id);
}

function readImplantacaoFormValues() {
    const purchaseItems = readImplementationPurchaseItemsFromForm();

    return {
        projectFilePath: document.getElementById('implantacao-projeto-path')?.value?.trim() || '',
        isProjectChecked: Boolean(document.getElementById('implantacao-projeto-checked')?.checked),
        wpsOpCode: document.getElementById('implantacao-wps-op-code')?.value?.trim() || '',
        purchaseItems
    };
}

function populateImplantacaoStandardPurchaseFields() {
    updateImplantacaoProvencalTintasSectionUi();
    if (typeof refreshImplantacaoListUploadSections === 'function') {
        refreshImplantacaoListUploadSections(activeImplantacaoRecord);
    }
}

function getImplantacaoTerceiroDisplayName(item) {
    return item?.thirdPartySubtype?.name || 'Terceiros';
}

function getImplantacaoThirdPartySubtypesWithoutProject() {
    return (implantacaoThirdPartySubtypesCache || []).filter(subtype => (
        !getImplantacaoThirdPartyProjectForSubtype(subtype.id)
    ));
}

function getImplantacaoThirdPartyProjectsForDisplay() {
    return [...(activeImplantacaoThirdPartyProjects || [])].sort((a, b) => {
        const sortDiff = Number(a.thirdPartySubtype?.sortOrder) - Number(b.thirdPartySubtype?.sortOrder);
        if (sortDiff !== 0) return sortDiff;
        const nameA = a.thirdPartySubtype?.name || '';
        const nameB = b.thirdPartySubtype?.name || '';
        return nameA.localeCompare(nameB, 'pt-BR');
    });
}

function renderImplantacaoTerceiroCreateControls() {
    const wrap = document.getElementById('implantacao-terceiros-create-wrap');
    const select = document.getElementById('implantacao-terceiro-create-subtype');
    if (!wrap || !select) return;

    const missingSubtypes = getImplantacaoThirdPartySubtypesWithoutProject();
    if (!missingSubtypes.length) {
        wrap.classList.add('hidden');
        select.innerHTML = '';
        return;
    }

    wrap.classList.remove('hidden');
    select.innerHTML = missingSubtypes.map(subtype => (
        `<option value="${Number(subtype.id)}">${escapeHtml(subtype.name || 'Terceiros')}</option>`
    )).join('');
}

function renderImplantacaoTerceiroPurchaseItems() {
    const container = document.getElementById('implantacao-terceiros-items');
    if (!container) return;

    renderImplantacaoTerceiroCreateControls();

    const projects = getImplantacaoThirdPartyProjectsForDisplay();
    if (!projects.length) {
        container.innerHTML = '<p class="text-xs text-slate-400">Nenhum projeto de terceiros neste ambiente.</p>';
        return;
    }

    container.innerHTML = projects.map(thirdPartyProject => {
        const subtypeId = Number(thirdPartyProject.thirdPartySubtypeId);
        const subtype = thirdPartyProject.thirdPartySubtype || {};
        const existing = getImplantacaoTerceiroPurchaseItems().find(
            item => Number(item.thirdPartySubtypeId) === subtypeId
        ) || {};
        const sentToCommercial = isImplementationPurchaseItemSentToCompras(existing);
        const isRequired = isImplantacaoTerceiroSubtypeRequired(subtypeId);
        const canceledStatus = getImplantacaoThirdPartyStatusCanceled();
        const isCanceled = thirdPartyProject.status === canceledStatus;
        const isApproved = thirdPartyProject.status === getImplantacaoThirdPartyStatusApproved();
        const label = escapeHtml(subtype.name || 'Terceiros');
        const requiredMarker = isRequired
            ? '<span class="project-characteristic-third-party-marker" title="Projeto de terceiros vinculado — obrigatório para enviar às compras após aprovação do consultor">*</span>'
            : '';
        const statusClass = isApproved
            ? 'text-emerald-700'
            : (isCanceled ? 'text-rose-700' : 'text-amber-700');
        const statusHtml = `<span class="text-[10px] font-medium ${statusClass}">${escapeHtml(getImplantacaoTerceiroSubtypeThirdPartyStatusLabel(thirdPartyProject))}</span>`;
        const canMarkForComprasSend = isApproved && !sentToCommercial;
        const checkboxDisabled = !canMarkForComprasSend;
        const checkboxChecked = sentToCommercial
            ? Boolean(existing.isChecked)
            : (canMarkForComprasSend && Boolean(existing.isChecked));
        const checkboxTitle = sentToCommercial
            ? ''
            : (isApproved
                ? 'Marcar para enviar às compras'
                : 'Disponível após aprovação do consultor');
        const thirdPartyProjectId = Number(thirdPartyProject.id);
        const canPpcpReplace = typeof canPpcpReplaceThirdPartyProjectFileInImplantacao === 'function'
            && canPpcpReplaceThirdPartyProjectFileInImplantacao(thirdPartyProject);
        const detailTitle = canPpcpReplace
            ? 'Abrir detalhe e substituir arquivo (versão anterior arquivada no Drive)'
            : 'Ver detalhe do projeto de terceiros';
        const detailLinkHtml = thirdPartyProjectId
            ? `<button type="button"
                    class="implantacao-terceiro-detail-link inline-flex items-center justify-center w-7 h-7 shrink-0 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-teal-700 hover:border-teal-200"
                    title="${escapeHtml(detailTitle)}"
                    aria-label="${escapeHtml(detailTitle)}"
                    data-third-party-project-id="${thirdPartyProjectId}">
                    <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M5 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/>
                        <path d="M7 8h8"/>
                        <path d="M7 12h8"/>
                        <circle cx="15.5" cy="16" r="3.25"/>
                        <path d="m17.9 18.4 3.1 3.1"/>
                    </svg>
                </button>`
            : '';

        return `
            <div class="implantacao-terceiro-item flex items-start gap-3" data-subtype-id="${subtypeId}" data-item-id="${existing.id || ''}">
                <input type="checkbox" class="implantacao-terceiro-checked mt-1 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                    title="${escapeHtml(checkboxTitle)}"
                    ${checkboxChecked ? 'checked' : ''} ${checkboxDisabled ? 'disabled' : ''}>
                <div class="flex-1 space-y-1 min-w-0">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-2 min-w-0">
                            <span class="text-xs font-semibold text-slate-700">${label}${requiredMarker}</span>
                            ${detailLinkHtml}
                        </div>
                        <div class="flex flex-wrap items-center gap-2 shrink-0 text-xs text-slate-600">
                            ${statusHtml}
                            <label class="inline-flex items-center gap-2 cursor-default">
                                <input type="checkbox" class="implantacao-terceiro-enviado-comercial rounded border-slate-300 text-amber-600 cursor-not-allowed" disabled
                                    ${sentToCommercial ? 'checked' : ''}>
                                <span>Enviado compras</span>
                                <span class="implantacao-terceiro-enviado-date text-slate-400">${sentToCommercial && existing.sentToCommercialAt ? `· ${escapeHtml(formatImplantacaoComercialDate(existing.sentToCommercialAt))}` : ''}</span>
                            </label>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

async function loadImplantacaoThirdPartySubtypes(activeOnly = true) {
    if (typeof loadGestaoThirdPartySubtypes === 'function') {
        implantacaoThirdPartySubtypesCache = await loadGestaoThirdPartySubtypes(activeOnly);
        return implantacaoThirdPartySubtypesCache;
    }

    let query = supabaseClient
        .from('ThirdPartySubtype')
        .select('id, name, sortOrder, isActive')
        .order('sortOrder', { ascending: true })
        .order('name', { ascending: true });

    if (activeOnly) {
        query = query.eq('isActive', true);
    }

    const { data, error } = await query;
    if (error) {
        console.error('loadImplantacaoThirdPartySubtypes:', error);
        implantacaoThirdPartySubtypesCache = [];
        return [];
    }

    implantacaoThirdPartySubtypesCache = data || [];
    return implantacaoThirdPartySubtypesCache;
}

function populateImplantacaoForm(record) {
    document.getElementById('implantacao-projeto-path').value = record?.projectFilePath || '';
    document.getElementById('implantacao-projeto-checked').checked = Boolean(record?.isProjectChecked);
    document.getElementById('implantacao-wps-op-code').value = record?.wpsOpCode || '';

    populateImplantacaoStandardPurchaseFields();
    renderImplantacaoTerceiroPurchaseItems();

    const badge = document.getElementById('implantacao-modal-status-badge');
    const status = record?.status || IMPLANTACAO_STATUS_ABERTO;
    if (badge) {
        badge.textContent = status;
        badge.className = `text-[10px] px-2.5 py-1 rounded-full font-bold uppercase ${getImplantacaoStatusBadgeClass(status)}`;
    }
}

function setImplantacaoComercialFieldsDisabled() {
    IMPLANTACAO_STANDARD_PURCHASE_UI.forEach(config => {
        const item = getImplantacaoStandardPurchaseItem(config.purchaseType);
        const el = document.getElementById(config.comercialId);
        if (el && isImplementationPurchaseItemSentToCompras(item)) el.disabled = true;
    });
}

function setImplantacaoProjetoFieldsDisabled(disabled) {
    [
        'implantacao-projeto-path',
        'implantacao-projeto-checked'
    ].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = disabled;
    });
}

function setImplantacaoFormDisabled(disabled) {
    IMPLANTACAO_STANDARD_PURCHASE_UI.forEach(config => {
        const item = getImplantacaoStandardPurchaseItem(config.purchaseType);
        const sentToCommercial = isImplementationPurchaseItemSentToCompras(item);
        const locked = disabled || sentToCommercial;
        const notApplicableEl = document.getElementById(config.notApplicableId);
        const comercialEl = document.getElementById(config.comercialId);
        const mandatoryTintaLocked = config.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA
            && isImplantacaoMandatoryTintaListRequired();
        if (notApplicableEl) notApplicableEl.disabled = locked || mandatoryTintaLocked;
        if (comercialEl && !sentToCommercial) {
            const hasFile = typeof hasImplantacaoListDriveFileUploaded === 'function'
                ? hasImplantacaoListDriveFileUploaded(config.purchaseType, item)
                : Boolean(String(item?.folderPath || '').trim());
            comercialEl.disabled = disabled || !hasFile;
        }
        [config.selectFileBtnId, config.uploadBtnId].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.disabled = locked;
        });
        if (typeof updateImplantacaoListUploadButtons === 'function') {
            updateImplantacaoListUploadButtons(config.purchaseType);
        }
    });

    document.getElementById('implantacao-wps-op-code')?.toggleAttribute('disabled', disabled);

    document.querySelectorAll('.implantacao-terceiro-item').forEach(row => {
        const subtypeId = Number(row.dataset.subtypeId);
        const existing = getImplantacaoTerceiroPurchaseItems().find(
            item => Number(item.thirdPartySubtypeId) === subtypeId
        );
        const sentToCommercial = isImplementationPurchaseItemSentToCompras(existing);
        const thirdPartyProject = getImplantacaoThirdPartyProjectForSubtype(subtypeId);
        const isApproved = thirdPartyProject?.status === THIRD_PARTY_PROJECT_STATUS_APPROVED;
        const locked = disabled || sentToCommercial || !isApproved;

        const checkedEl = row.querySelector('.implantacao-terceiro-checked');
        if (checkedEl) {
            checkedEl.disabled = locked;
            if (!isApproved && !sentToCommercial) checkedEl.checked = false;
        }
    });

    const createSelect = document.getElementById('implantacao-terceiro-create-subtype');
    const createBtn = document.getElementById('btn-implantacao-terceiro-create');
    if (createSelect) createSelect.disabled = disabled;
    if (createBtn) createBtn.disabled = disabled || !getImplantacaoThirdPartySubtypesWithoutProject().length;

    setImplantacaoComercialFieldsDisabled();
}

function canSendImplantacaoTerceiroItem(item) {
    if (!item?.isChecked || isImplementationPurchaseItemSentToCompras(item)) return false;

    const thirdPartyProject = getImplantacaoThirdPartyProjectForSubtype(item.thirdPartySubtypeId);
    if (!thirdPartyProject) return false;
    if (thirdPartyProject.status !== THIRD_PARTY_PROJECT_STATUS_APPROVED) {
        return false;
    }

    return true;
}

function canSendImplementationPurchaseItem(item) {
    if (item?.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TERCEIRO) {
        return canSendImplantacaoTerceiroItem(item);
    }

    const hasUploadedFile = typeof hasImplantacaoListDriveFileUploaded === 'function'
        ? hasImplantacaoListDriveFileUploaded(item.purchaseType, item)
        : Boolean(String(item?.folderPath || '').trim());

    return hasUploadedFile
        && Boolean(item?.pendingSendToCommercial)
        && !isImplementationPurchaseItemSentToCompras(item);
}

function getImplantacaoThirdPartyStatusApproved() {
    return typeof THIRD_PARTY_PROJECT_STATUS_APPROVED === 'string'
        ? THIRD_PARTY_PROJECT_STATUS_APPROVED
        : 'Approved';
}

function getImplantacaoThirdPartyStatusCanceled() {
    return typeof THIRD_PARTY_PROJECT_STATUS_CANCELED === 'string'
        ? THIRD_PARTY_PROJECT_STATUS_CANCELED
        : 'Canceled';
}

function isImplantacaoThirdPartyProjectSatisfiedForClose(project) {
    if (!project) return true;

    const canceledStatus = getImplantacaoThirdPartyStatusCanceled();
    const status = String(project.status || '');
    const subtypeId = Number(project.thirdPartySubtypeId);

    if (!isImplantacaoTerceiroSubtypeRequired(subtypeId)) {
        return true;
    }

    if (status === canceledStatus) {
        return true;
    }

    const characteristicId = Number(project.projectCharacteristicId);
    if (characteristicId && !isImplantacaoOrderProjectCharacteristicActive(characteristicId)) {
        return false;
    }

    const approvedStatus = getImplantacaoThirdPartyStatusApproved();
    if (status !== approvedStatus) return false;

    const purchaseItem = getImplantacaoTerceiroPurchaseItems().find(
        item => Number(item.thirdPartySubtypeId) === subtypeId
    );
    return Boolean(purchaseItem?.sentToCommercial);
}

function allImplantacaoThirdPartyProjectsApprovedAndSent() {
    const projects = activeImplantacaoThirdPartyProjects || [];
    if (!projects.length) return true;
    return projects.every(isImplantacaoThirdPartyProjectSatisfiedForClose);
}

function resolveImplantacaoStatusAfterReopen(record = activeImplantacaoRecord) {
    const wpsOpCode = String(record?.wpsOpCode || '').trim();
    if (wpsOpCode) {
        return IMPLANTACAO_STATUS_ENVIADO_PRODUCAO;
    }
    return IMPLANTACAO_STATUS_ABERTO;
}

function updateImplantacaoActionButtons(record = activeImplantacaoRecord) {
    const canAct = canActImplantacao(record);
    const values = readImplantacaoFormValues();
    const status = record?.status || IMPLANTACAO_STATUS_ABERTO;
    const isEncerrado = status === IMPLANTACAO_STATUS_ENCERRADO;
    const isEnviadoProducao = status === IMPLANTACAO_STATUS_ENVIADO_PRODUCAO
        || status === IMPLANTACAO_STATUS_ENCERRADO;

    const btnProducao = document.getElementById('btn-implantacao-enviar-producao');
    const btnCompras = document.getElementById('btn-implantacao-enviar-compras');
    const btnEncerrar = document.getElementById('btn-implantacao-encerrar');
    const btnReabrir = document.getElementById('btn-implantacao-reabrir');
    const btnSalvar = document.getElementById('btn-implantacao-salvar');
    const isAdminUser = typeof isAdmin === 'function' && isAdmin();

    if (isEncerrado) {
        if (btnProducao) btnProducao.disabled = true;
        if (btnCompras) btnCompras.disabled = true;
        if (btnEncerrar) btnEncerrar.disabled = true;
        if (btnSalvar) btnSalvar.disabled = true;
        if (btnReabrir) {
            btnReabrir.classList.toggle('hidden', !isAdminUser);
            btnReabrir.disabled = !isAdminUser;
        }
        setImplantacaoFormDisabled(true);
        setImplantacaoProjetoFieldsDisabled(true);
        return;
    }

    if (btnReabrir) {
        btnReabrir.classList.add('hidden');
        btnReabrir.disabled = true;
    }

    const standardItemsForProducao = IMPLANTACAO_STANDARD_PURCHASE_UI.map(config => (
        values.purchaseItems.find(item => item.purchaseType === config.purchaseType)
    ));
    const allStandardListsReadyForProducao = standardItemsForProducao.every(
        item => isImplantacaoStandardPurchaseItemFulfilledForProducao(item)
    );

    const canEnviarProducao = canAct
        && !isEnviadoProducao
        && values.isProjectChecked
        && Boolean(values.projectFilePath)
        && Boolean(values.wpsOpCode)
        && allStandardListsReadyForProducao;

    const canEnviarCompras = canAct
        && (values.purchaseItems || []).some(canSendImplementationPurchaseItem);

    const standardItems = IMPLANTACAO_STANDARD_PURCHASE_UI.map(config => (
        values.purchaseItems.find(item => item.purchaseType === config.purchaseType)
    ));
    const allStandardChecked = standardItems.every(item => isImplantacaoStandardPurchaseItemFulfilledForClose(item));

    const canEncerrar = canAct
        && values.isProjectChecked
        && allStandardChecked
        && allImplantacaoThirdPartyProjectsApprovedAndSent();

    if (btnProducao) btnProducao.disabled = !canEnviarProducao;
    if (btnCompras) btnCompras.disabled = !canEnviarCompras;
    if (btnEncerrar) btnEncerrar.disabled = !canEncerrar;
    if (btnSalvar) btnSalvar.disabled = !canAct;

    setImplantacaoFormDisabled(!canAct);
    setImplantacaoProjetoFieldsDisabled(isEnviadoProducao || !canAct);
}

async function fetchImplementationPurchaseItems(implementationId) {
    const { data, error } = await supabaseClient
        .from('ImplementationPurchaseItem')
        .select('*, thirdPartySubtype:ThirdPartySubtype(id, name, isActive)')
        .eq('implementationId', implementationId)
        .order('purchaseType', { ascending: true })
        .order('id', { ascending: true });

    if (error) throw error;
    return data || [];
}

async function ensureStandardImplementationPurchaseItems(implementationId) {
    const existing = await fetchImplementationPurchaseItems(implementationId);
    const missingTypes = [IMPLANTACAO_PURCHASE_TYPE_MATERIAL, IMPLANTACAO_PURCHASE_TYPE_FERRAGEM, IMPLANTACAO_PURCHASE_TYPE_TINTA]
        .filter(type => !existing.some(item => item.purchaseType === type));

    if (missingTypes.length) {
        const now = new Date().toISOString();
        const rows = missingTypes.map(purchaseType => ({
            implementationId,
            purchaseType,
            createdById: currentUser?.id || null,
            updatedById: currentUser?.id || null,
            updatedAt: now
        }));

        const { error } = await supabaseClient
            .from('ImplementationPurchaseItem')
            .insert(rows);

        if (error) throw error;
        return fetchImplementationPurchaseItems(implementationId);
    }

    return existing;
}

async function loadActiveImplementationPurchaseItems(implementationId) {
    activeImplementationPurchaseItems = await ensureStandardImplementationPurchaseItems(implementationId);
    return activeImplementationPurchaseItems;
}

async function fetchImplementationByOrderProjectId(orderProjectId) {
    const { data, error } = await supabaseClient
        .from('Implementation')
        .select('*')
        .eq('orderProjectId', orderProjectId)
        .maybeSingle();

    if (error) throw error;
    return data;
}

window.fetchImplementationByOrderProjectId = fetchImplementationByOrderProjectId;
window.fetchImplantacaoByOrderProjectId = fetchImplementationByOrderProjectId;

async function createImplantacaoRecord(orderProjectId, options = {}) {
    const now = new Date().toISOString();
    const designerId = Object.prototype.hasOwnProperty.call(options, 'designerId')
        ? (Number(options.designerId) || null)
        : resolveImplementationDesignerId(options);
    const { data, error } = await supabaseClient
        .from('Implementation')
        .insert({
            orderProjectId,
            status: IMPLANTACAO_STATUS_ABERTO,
            designerId,
            createdById: currentUser?.id || null,
            updatedById: currentUser?.id || null,
            updatedAt: now
        })
        .select('*')
        .single();

    if (error) {
        if (error.message?.includes('designerId')) {
            throw new Error('Execute supabase/feats/add-implementation-designer.sql no Supabase SQL Editor.');
        }
        throw error;
    }

    await ensureStandardImplementationPurchaseItems(data.id);
    return data;
}

async function ensureImplantacaoRecord(orderProjectId, options = {}) {
    const existing = await fetchImplementationByOrderProjectId(orderProjectId);
    if (existing) {
        await ensureStandardImplementationPurchaseItems(existing.id);
        const designerId = Number(options.designerId || 0);
        if (designerId && !existing.designerId) {
            const now = new Date().toISOString();
            const { data, error } = await supabaseClient
                .from('Implementation')
                .update({
                    designerId,
                    updatedById: currentUser?.id || null,
                    updatedAt: now
                })
                .eq('id', existing.id)
                .select('*')
                .single();
            if (error) throw error;
            return data || existing;
        }
        return existing;
    }
    return createImplantacaoRecord(orderProjectId, options);
}

async function isOrderProjectInImplantacaoStatus(orderProjectId) {
    const statusId = await getOrderProjectStatusIdForImplantacao(IMPLANTACAO_PROJECT_STATUS_IMPLANTACAO);
    if (!statusId) return false;

    const { data, error } = await supabaseClient
        .from('OrderProject')
        .select('id, statusId, projectStatus:OrderProjectStatus(name)')
        .eq('id', orderProjectId)
        .maybeSingle();

    if (error) throw error;

    return Number(data?.statusId) === Number(statusId)
        || data?.projectStatus?.name === IMPLANTACAO_PROJECT_STATUS_IMPLANTACAO;
}

async function fetchOrderProjectsInImplementationStatus() {
    const statusId = await getOrderProjectStatusIdForImplantacao(IMPLANTACAO_PROJECT_STATUS_IMPLANTACAO);
    if (!statusId) return [];

    let result = await supabaseClient
        .from('OrderProject')
        .select('id, name, orderId, statusId, deliveryDate, projectStatus:OrderProjectStatus(id, name)')
        .eq('statusId', statusId)
        .order('name', { ascending: true });

    if (result.error?.message?.includes('projectStatus')) {
        result = await supabaseClient
            .from('OrderProject')
            .select('id, name, orderId, statusId, deliveryDate')
            .eq('statusId', statusId)
            .order('name', { ascending: true });
    }

    if (result.error) {
        console.error('fetchOrderProjectsInImplementationStatus:', result.error);
        return [];
    }

    return result.data || [];
}

async function ensureImplementationRecordsForProjects(projects = []) {
    const recordsByProjectId = {};

    for (const project of projects) {
        const projectId = Number(project?.id || project);
        if (!projectId) continue;

        try {
            const record = await ensureImplantacaoRecord(projectId, { designerId: null });
            if (record) recordsByProjectId[projectId] = record;
        } catch (error) {
            console.warn('ensureImplementationRecordsForProjects:', projectId, error);
        }
    }

    return recordsByProjectId;
}

async function syncImplementationRecordsMapForProjects(projects = [], implantacaoByProjectId = {}) {
    const syncedMap = { ...implantacaoByProjectId };
    const missingProjects = (projects || []).filter(project => {
        const statusName = project?.projectStatus?.name || '';
        return statusName === IMPLANTACAO_PROJECT_STATUS_IMPLANTACAO && !syncedMap[project.id];
    });

    if (!missingProjects.length) return syncedMap;

    const createdMap = await ensureImplementationRecordsForProjects(missingProjects);
    return { ...syncedMap, ...createdMap };
}

function buildImplantacaoUpdatePayload(formValues, extra = {}) {
    const now = new Date().toISOString();
    return {
        projectFilePath: formValues.projectFilePath || null,
        isProjectChecked: formValues.isProjectChecked,
        wpsOpCode: formValues.wpsOpCode || null,
        updatedById: currentUser?.id || null,
        updatedAt: now,
        ...extra
    };
}

function buildImplementationPurchaseItemPayload(item, implementationId) {
    const now = new Date().toISOString();
    let isNotApplicable = Boolean(item.isNotApplicable);
    if (item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA && isImplantacaoMandatoryTintaListRequired()) {
        isNotApplicable = false;
    }
    return {
        implementationId,
        purchaseType: item.purchaseType,
        thirdPartySubtypeId: item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TERCEIRO
            ? (item.thirdPartySubtypeId || null)
            : null,
        folderPath: item.folderPath || null,
        isNotApplicable,
        isChecked: Boolean(item.isChecked),
        sentToCommercial: Boolean(item.sentToCommercial),
        sentToCommercialAt: item.sentToCommercialAt || null,
        updatedById: currentUser?.id || null,
        updatedAt: now
    };
}

async function saveImplementationPurchaseItems(purchaseItems = [], implementationId = activeImplantacaoRecord?.id) {
    if (!implementationId || !purchaseItems.length) return activeImplementationPurchaseItems;

    const now = new Date().toISOString();
    const savedItems = [];

    for (const item of purchaseItems) {
        const existingRow = activeImplementationPurchaseItems.find(row => (
            (item.id && Number(row.id) === Number(item.id))
            || (
                item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TERCEIRO
                && Number(row.thirdPartySubtypeId) === Number(item.thirdPartySubtypeId)
            )
            || (
                item.purchaseType !== IMPLANTACAO_PURCHASE_TYPE_TERCEIRO
                && row.purchaseType === item.purchaseType
            )
        ));

        if (isImplementationPurchaseItemSentToCompras(existingRow)) {
            if (existingRow) savedItems.push(existingRow);
            continue;
        }

        const payload = buildImplementationPurchaseItemPayload(item, implementationId);

        if (item.id) {
            const { data, error } = await supabaseClient
                .from('ImplementationPurchaseItem')
                .update(payload)
                .eq('id', item.id)
                .select('*, thirdPartySubtype:ThirdPartySubtype(id, name, isActive)')
                .single();

            if (error) throw error;
            savedItems.push(data);
            continue;
        }

        const { data, error } = await supabaseClient
            .from('ImplementationPurchaseItem')
            .insert({
                ...payload,
                createdById: currentUser?.id || null,
                createdAt: now
            })
            .select('*, thirdPartySubtype:ThirdPartySubtype(id, name, isActive)')
            .single();

        if (error) throw error;
        savedItems.push(data);
    }

    const refreshed = await fetchImplementationPurchaseItems(implementationId);
    activeImplementationPurchaseItems = refreshed;
    return refreshed;
}

async function saveImplantacaoFormFields(options = {}) {
    const { silent = true } = options;

    if (!activeImplantacaoRecord?.id) return null;

    const formValues = readImplantacaoFormValues();
    const payload = buildImplantacaoUpdatePayload(formValues);

    const { data, error } = await supabaseClient
        .from('Implementation')
        .update(payload)
        .eq('id', activeImplantacaoRecord.id)
        .select('*')
        .single();

    if (error) {
        if (!silent) {
            alertAppDialog('Erro ao salvar implantação: ' + error.message);
        }
        throw error;
    }

    activeImplantacaoRecord = data;
    await saveImplementationPurchaseItems(getImplementationPurchaseItemsForSave(), data.id);
    return data;
}

async function getImplementationPurchaseItemsForComprasSend(formValues) {
    const itemsToSend = (formValues.purchaseItems || []).filter(canSendImplementationPurchaseItem);
    const itemsToPersist = (formValues.purchaseItems || []).filter(item => {
        if (item.purchaseType !== IMPLANTACAO_PURCHASE_TYPE_TERCEIRO) return true;
        if (item.id) return true;
        return itemsToSend.some(
            row => Number(row.thirdPartySubtypeId) === Number(item.thirdPartySubtypeId)
        );
    });

    await saveImplementationPurchaseItems(itemsToPersist, activeImplantacaoRecord.id);

    return activeImplementationPurchaseItems.filter(item => (
        !isImplementationPurchaseItemSentToCompras(item)
        && itemsToSend.some(row => (
            (row.id && Number(row.id) === Number(item.id))
            || (
                item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TERCEIRO
                && Number(item.thirdPartySubtypeId) === Number(row.thirdPartySubtypeId)
            )
        ))
    ));
}

async function getOrderProjectStatusIdForImplantacao(statusName) {
    const { data, error } = await supabaseClient
        .from('OrderProjectStatus')
        .select('id')
        .eq('name', statusName)
        .eq('isActive', true)
        .maybeSingle();

    if (!error && data?.id) return data.id;

    const { data: fallback } = await supabaseClient
        .from('OrderProjectStatus')
        .select('id')
        .eq('name', statusName)
        .maybeSingle();

    return fallback?.id || null;
}

async function updateOrderProjectStatusForImplantacao(orderProjectId, statusName) {
    const statusId = await getOrderProjectStatusIdForImplantacao(statusName);
    if (!statusId) {
        throw new Error(`Status "${statusName}" não encontrado.`);
    }

    let previousStatusId = null;
    const { data: previousRow } = await supabaseClient
        .from('OrderProject')
        .select('statusId')
        .eq('id', orderProjectId)
        .maybeSingle();
    previousStatusId = previousRow?.statusId ?? null;

    const now = new Date().toISOString();
    const { error } = await supabaseClient
        .from('OrderProject')
        .update({
            statusId,
            updatedById: currentUser?.id || null,
            updatedAt: now
        })
        .eq('id', orderProjectId);

    if (error) throw error;

    if (typeof applyOrderProjectSubstatusOnStatusIdChange === 'function') {
        await applyOrderProjectSubstatusOnStatusIdChange(orderProjectId, statusId, previousStatusId);
    }
}

function isImplantacaoModalOpen() {
    const modal = document.getElementById('implantacao-modal');
    return Boolean(modal && !modal.classList.contains('hidden'));
}

async function refreshImplantacaoModalThirdPartyState() {
    if (!isImplantacaoModalOpen() || !activeImplantacaoOrderProjectId) {
        return;
    }

    if (typeof fetchThirdPartyProjectsByOrderProjectId === 'function') {
        activeImplantacaoThirdPartyProjects = await fetchThirdPartyProjectsByOrderProjectId(
            activeImplantacaoOrderProjectId
        );
    }

    if (activeImplantacaoRecord?.id) {
        await loadActiveImplementationPurchaseItems(activeImplantacaoRecord.id);
        await loadImplantacaoCompraLinkedPurchaseItemIds(
            activeImplantacaoRecord.id,
            activeImplementationPurchaseItems,
            activeImplantacaoOrderProjectId
        );
    }

    await Promise.all([
        loadActiveImplantacaoOrderProjectProvencalFlag(activeImplantacaoOrderProjectId),
        loadActiveImplantacaoOrderProjectCharacteristicIds(activeImplantacaoOrderProjectId)
    ]);

    populateImplantacaoForm(activeImplantacaoRecord);
    updateImplantacaoActionButtons(activeImplantacaoRecord);
}

async function refreshImplantacaoRelatedViews(orderProjectId) {
    if (activeOrderId && typeof refreshPpcpRelatedViews === 'function') {
        await refreshPpcpRelatedViews(activeOrderId);
    } else if (activeOrderId && typeof loadPpcpProjects === 'function') {
        await loadPpcpProjects(activeOrderId);
    }

    if (typeof loadPendenciasContent === 'function'
        && !document.getElementById('pendencias-view')?.classList.contains('hidden')
        && pendenciasActiveSection === 'projetista'
        && pendenciasActiveItem === 'implantacao') {
        await loadPendenciasImplantacao();
    }

    if (activeOrderId && typeof loadOrderProjects === 'function') {
        await loadOrderProjects(activeOrderId);
    }

    if (!activeOrderId
        && orderProjectId
        && typeof loadPendenciasImplantacao === 'function'
        && !isImplantacaoModalOpen()) {
        await loadPendenciasImplantacao();
    }

    if (typeof loadPendenciasContent === 'function'
        && !document.getElementById('pendencias-view')?.classList.contains('hidden')
        && pendenciasActiveSection === 'compras'
        && pendenciasActiveItem === 'enviados-compras') {
        await loadPendenciasEnviadosCompras();
    }

    if (typeof refreshActiveOrderComprasTab === 'function') {
        await refreshActiveOrderComprasTab();
    }
}

async function openImplantacaoThirdPartyProjectDetail(thirdPartyProjectId) {
    const projectId = Number(thirdPartyProjectId);
    if (!projectId) return;

    if (typeof openThirdPartyProjectDetailModal !== 'function') {
        alertAppDialog('Detalhe do projeto indisponível.');
        return;
    }

    setImplantacaoModalLoading(true, 'Carregando detalhe do terceiro...');
    try {
        let project = null;
        if (typeof fetchThirdPartyProjectById === 'function') {
            project = await fetchThirdPartyProjectById(projectId);
        }
        if (!project) {
            project = (activeImplantacaoThirdPartyProjects || []).find(
                item => Number(item.id) === projectId
            );
        }
        if (!project) {
            alertAppDialog('Projeto de terceiros não encontrado.');
            return;
        }
        await openThirdPartyProjectDetailModal(project);
    } catch (error) {
        alertAppDialog(error.message || 'Não foi possível abrir o detalhe.');
    } finally {
        setImplantacaoModalLoading(false);
    }
}

async function openImplementationModal(orderProjectId, projectName = '', options = {}) {
    if (typeof primeGoogleDriveAppsScript === 'function') {
        primeGoogleDriveAppsScript();
    }
    const { requireExisting = false } = options;
    if (!orderProjectId) return;

    if (!canAccessImplantacaoModal()) {
        alertAppDialog('Sem permissão para acessar a implantação.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    try {
        activeImplantacaoOrderProjectId = Number(orderProjectId);
        activeImplantacaoProjectName = projectName || 'Projeto';
        await loadImplantacaoThirdPartySubtypes(true);

        if (requireExisting) {
            activeImplantacaoRecord = await fetchImplementationByOrderProjectId(activeImplantacaoOrderProjectId);
            if (!activeImplantacaoRecord) {
                const inImplantacaoStatus = await isOrderProjectInImplantacaoStatus(activeImplantacaoOrderProjectId);
                if (inImplantacaoStatus && canActImplantacao()) {
                    activeImplantacaoRecord = await ensureImplantacaoRecord(activeImplantacaoOrderProjectId);
                } else {
                    alertAppDialog('Implantação ainda não iniciada para este projeto.');
                    return;
                }
            }
        } else {
            activeImplantacaoRecord = await ensureImplantacaoRecord(activeImplantacaoOrderProjectId);
        }

        await loadActiveImplementationPurchaseItems(activeImplantacaoRecord.id);
        await loadImplantacaoCompraLinkedPurchaseItemIds(
            activeImplantacaoRecord.id,
            activeImplementationPurchaseItems,
            activeImplantacaoOrderProjectId
        );

        if (typeof fetchThirdPartyProjectsByOrderProjectId === 'function') {
            activeImplantacaoThirdPartyProjects = await fetchThirdPartyProjectsByOrderProjectId(
                activeImplantacaoOrderProjectId
            );
        } else {
            activeImplantacaoThirdPartyProjects = [];
        }

        await Promise.all([
            loadActiveImplantacaoOrderProjectProvencalFlag(activeImplantacaoOrderProjectId),
            loadActiveImplantacaoOrderProjectCharacteristicIds(activeImplantacaoOrderProjectId)
        ]);

        document.getElementById('implantacao-modal-project-name').textContent = activeImplantacaoProjectName;
        populateImplantacaoForm(activeImplantacaoRecord);
        updateImplantacaoActionButtons(activeImplantacaoRecord);
        if (typeof refreshImplantacaoDetalhamentoUploadSection === 'function') {
            await refreshImplantacaoDetalhamentoUploadSection(activeImplantacaoRecord);
        }
        toggleModal('implantacao-modal', true);
    } catch (error) {
        if (error.message?.includes('isNotApplicable')) {
            alertAppDialog('Execute supabase/feats/add-implementation-purchase-item-is-not-applicable.sql no Supabase SQL Editor (DEV e produção).');
        } else if (error.message?.includes('ImplementationPurchaseItem') || error.message?.includes('ThirdPartySubtype')) {
            alertAppDialog('Execute supabase/feats/add-third-party-subtype-and-implementation-purchase-item.sql no Supabase SQL Editor de produção.');
        } else if (error.message?.includes('Implementation') || error.message?.includes('does not exist')) {
            alertAppDialog('Tabela Implementation não encontrada. Consulte PENDING-PROD-SQL.md ou supabase/schema/.');
        } else {
            alertAppDialog('Erro ao abrir implantação: ' + error.message);
        }
    }
}

function closeImplementationModal() {
    setImplantacaoModalLoading(false);
    if (typeof resetImplantacaoDetalhamentoUploadSection === 'function') {
        resetImplantacaoDetalhamentoUploadSection();
    }
    if (typeof resetImplantacaoListUploadSections === 'function') {
        resetImplantacaoListUploadSections();
    }
    toggleModal('implantacao-modal', false);
    activeImplantacaoOrderProjectId = null;
    activeImplantacaoRecord = null;
    activeImplantacaoProjectName = '';
    activeImplementationPurchaseItems = [];
    activeImplantacaoCompraLinkedPurchaseItemIds = new Set();
    activeImplantacaoCompraLockedStandardPurchaseTypes = new Set();
    activeImplantacaoThirdPartyProjects = [];
    activeImplantacaoOrderProjectRequiresMandatoryTintaList = false;
    activeImplantacaoOrderProjectCharacteristicIds = new Set();
}
window.closeImplementationModal = closeImplementationModal;
window.openImplementationModal = openImplementationModal;
window.ensureImplementationRecordsForProjects = ensureImplementationRecordsForProjects;
window.fetchOrderProjectsInImplementationStatus = fetchOrderProjectsInImplementationStatus;
window.syncImplementationRecordsMapForProjects = syncImplementationRecordsMapForProjects;
window.closeImplantacaoModal = closeImplementationModal;
window.isImplantacaoModalOpen = isImplantacaoModalOpen;
window.canPpcpReplaceThirdPartyProjectFileInImplantacao = canPpcpReplaceThirdPartyProjectFileInImplantacao;
window.refreshImplantacaoModalThirdPartyState = refreshImplantacaoModalThirdPartyState;
window.openImplantacaoModal = openImplementationModal;
window.isImplementationPurchaseItemSentToCompras = isImplementationPurchaseItemSentToCompras;
window.loadImplantacaoCompraLinkedPurchaseItemIds = loadImplantacaoCompraLinkedPurchaseItemIds;
window.isImplantacaoMandatoryTintaListRequired = isImplantacaoMandatoryTintaListRequired;
window.isImplantacaoProvencalPaintListRequired = isImplantacaoProvencalPaintListRequired;
window.isImplantacaoStandardPurchaseItemFulfilledForProducao = isImplantacaoStandardPurchaseItemFulfilledForProducao;
window.isImplantacaoStandardPurchaseItemFulfilledForClose = isImplantacaoStandardPurchaseItemFulfilledForClose;
window.updateImplantacaoProvencalTintasSectionUi = updateImplantacaoProvencalTintasSectionUi;
window.ensureImplantacaoRecordsForProjects = ensureImplementationRecordsForProjects;
window.fetchOrderProjectsInImplantacaoStatus = fetchOrderProjectsInImplementationStatus;
window.syncImplantacaoRecordsMapForProjects = syncImplementationRecordsMapForProjects;

const fetchImplantacaoByOrderProjectId = fetchImplementationByOrderProjectId;
const openImplantacaoModal = openImplementationModal;
const closeImplantacaoModal = closeImplementationModal;
const ensureImplantacaoRecordsForProjects = ensureImplementationRecordsForProjects;
const fetchOrderProjectsInImplantacaoStatus = fetchOrderProjectsInImplementationStatus;
const syncImplantacaoRecordsMapForProjects = syncImplementationRecordsMapForProjects;

const implantacaoModalOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('implantacao-modal', {
        disableElementIds: [
            'btn-implantacao-enviar-producao',
            'btn-implantacao-enviar-compras',
            'btn-implantacao-encerrar',
            'btn-implantacao-print-label',
            'btn-implantacao-salvar',
            'btn-implantacao-detalhamento-select-file',
            'btn-implantacao-detalhamento-send',
            'btn-implantacao-compras-select-file',
            'btn-implantacao-compras-upload',
            'btn-implantacao-ferragens-select-file',
            'btn-implantacao-ferragens-upload',
            'btn-implantacao-tintas-select-file',
            'btn-implantacao-tintas-upload'
        ],
        closeButtonSelector: '#implantacao-modal button[onclick="closeImplantacaoModal()"]',
        // Não desabilitar input[type=file]: após upload o .click() do próximo "Escolher arquivo" deixa de abrir o seletor.
        disableFormSelector: '#implantacao-modal input:not([type="file"]):not([disabled]), #implantacao-modal textarea:not([disabled]), #implantacao-modal select:not([disabled])',
        disableDatasetKey: 'implantacaoLoadingDisabled'
    })
    : null;

function setImplantacaoModalLoading(active, message = 'Processando...', status = 'loading') {
    implantacaoModalOverlay?.setLoading(active, message, status);
    if (!active) {
        if (typeof ensureImplantacaoListFileInputsInteractable === 'function') {
            ensureImplantacaoListFileInputsInteractable();
        }
        updateImplantacaoActionButtons(activeImplantacaoRecord);
        if (typeof refreshImplantacaoDetalhamentoUploadSection === 'function') {
            refreshImplantacaoDetalhamentoUploadSection(activeImplantacaoRecord).catch(() => {});
        }
        if (typeof IMPLANTACAO_STANDARD_PURCHASE_UI !== 'undefined'
            && typeof updateImplantacaoListUploadButtons === 'function') {
            IMPLANTACAO_STANDARD_PURCHASE_UI.forEach(config => {
                updateImplantacaoListUploadButtons(config.purchaseType);
            });
        }
    }
}

function waitImplantacaoStatus(ms) {
    return waitAppOverlay(ms);
}

async function createImplantacaoForProject(orderProjectId) {
    await ensureImplantacaoRecord(orderProjectId, {
        designerId: currentUser?.id || null
    });
}

async function handleImplantacaoSalvar() {
    if (!activeImplantacaoRecord?.id) return;

    try {
        setImplantacaoModalLoading(true, 'Salvando implantação...');
        const data = await saveImplantacaoFormFields({ silent: false });
        populateImplantacaoForm(data);
        updateImplantacaoActionButtons(data);
        setImplantacaoModalLoading(true, 'Implantação salva com sucesso!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        setImplantacaoModalLoading(false);
    } catch (error) {
        setImplantacaoModalLoading(true, `Erro ao salvar: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        setImplantacaoModalLoading(false);
    }
}

async function handleImplantacaoEnviarProducao() {
    if (!activeImplantacaoRecord?.id || !activeImplantacaoOrderProjectId) return;

    const formValues = readImplantacaoFormValues();
    if (!formValues.isProjectChecked || !formValues.projectFilePath || !formValues.wpsOpCode) {
        alertAppDialog('Marque o checklist de Projeto, informe o caminho da pasta e o código da OP no WPS.');
        return;
    }

    const producaoListsMessage = buildImplantacaoEnviarProducaoListsMessage(formValues);
    if (producaoListsMessage) {
        alertAppDialog(producaoListsMessage);
        return;
    }

    const confirmed = await confirmAppDialog(
        'O status do projeto será alterado para enviado à produção.',
        {
            title: `Enviar "${activeImplantacaoProjectName}" para produção?`,
            confirmLabel: 'Enviar para produção'
        }
    );
    if (!confirmed) return;

    try {
        setImplantacaoModalLoading(true, 'Salvando listas e dados da implantação...');
        const savedPurchaseItems = await saveImplementationPurchaseItems(
            getImplementationPurchaseItemsForSave(),
            activeImplantacaoRecord.id
        );
        await loadImplantacaoCompraLinkedPurchaseItemIds(
            activeImplantacaoRecord.id,
            savedPurchaseItems,
            activeImplantacaoOrderProjectId
        );

        setImplantacaoModalLoading(true, 'Marcando implantação como Enviado para Produção...');
        const payload = buildImplantacaoUpdatePayload(formValues, {
            status: IMPLANTACAO_STATUS_ENVIADO_PRODUCAO
        });

        const { data, error } = await supabaseClient
            .from('Implementation')
            .update(payload)
            .eq('id', activeImplantacaoRecord.id)
            .select('*')
            .single();

        if (error) throw error;

        setImplantacaoModalLoading(true, 'Atualizando status do ambiente para Em Produção...');
        await updateOrderProjectStatusForImplantacao(
            activeImplantacaoOrderProjectId,
            IMPLANTACAO_PROJECT_STATUS_EM_PRODUCAO
        );

        const hasPaintList = typeof orderProjectImplementationHasPaintList === 'function'
            && await orderProjectImplementationHasPaintList(activeImplantacaoOrderProjectId, {
                purchaseItems: savedPurchaseItems
            });

        setImplantacaoModalLoading(true, hasPaintList
            ? 'Criando detalhamentos (Montagem e Pintura)...'
            : 'Criando detalhamento Montagem...');

        if (typeof createDetailingForProject === 'function') {
            await createDetailingForProject(activeImplantacaoOrderProjectId, {
                purchaseItems: savedPurchaseItems,
                onProgress: message => setImplantacaoModalLoading(true, message)
            });
        } else if (typeof createDetalhamentoForProject === 'function') {
            await createDetalhamentoForProject(activeImplantacaoOrderProjectId, {
                onProgress: message => setImplantacaoModalLoading(true, message)
            });
        }

        activeImplantacaoRecord = data;
        populateImplantacaoForm(data);
        if (typeof refreshImplantacaoDetalhamentoUploadSection === 'function') {
            setImplantacaoModalLoading(true, 'Atualizando arquivos de detalhamento na implantação...');
            await refreshImplantacaoDetalhamentoUploadSection(data);
        }

        if (typeof notifyImplantacaoEnviarProducaoEmail === 'function') {
            setImplantacaoModalLoading(true, 'Enviando e-mail de envio para produção...');
            let orderId = activeOrderId;
            let designerId = null;

            const { data: projectMeta } = await supabaseClient
                .from('OrderProject')
                .select('orderId, designerId')
                .eq('id', activeImplantacaoOrderProjectId)
                .maybeSingle();

            orderId = orderId || projectMeta?.orderId || null;
            designerId = projectMeta?.designerId || null;

            await notifyImplantacaoEnviarProducaoEmail({
                orderId,
                orderProjectId: activeImplantacaoOrderProjectId,
                designerId,
                wpsOpCode: formValues.wpsOpCode,
                projectFilePath: formValues.projectFilePath
            });
        }

        setImplantacaoModalLoading(true, 'Atualizando telas...');
        await refreshImplantacaoRelatedViews(activeImplantacaoOrderProjectId);

        updateImplantacaoActionButtons(data);
        setImplantacaoModalLoading(true, 'Envio para produção concluído!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        setImplantacaoModalLoading(false);
    } catch (error) {
        setImplantacaoModalLoading(true, `Erro ao enviar: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        setImplantacaoModalLoading(false);
    }
}

async function createImplantacaoThirdPartyProjectForSubtype(subtypeId) {
    const normalizedSubtypeId = Number(subtypeId);
    if (!normalizedSubtypeId || !activeImplantacaoOrderProjectId) return;

    if (!canActImplantacao(activeImplantacaoRecord)) {
        alertAppDialog('Sem permissão para criar projeto de terceiros.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (getImplantacaoThirdPartyProjectForSubtype(normalizedSubtypeId)) {
        renderImplantacaoTerceiroPurchaseItems();
        return;
    }

    try {
        setImplantacaoModalLoading(true, 'Criando projeto de terceiros...');

        const { data: orderProject, error: orderProjectError } = await supabaseClient
            .from('OrderProject')
            .select('id, orderId, designerId')
            .eq('id', activeImplantacaoOrderProjectId)
            .maybeSingle();

        if (orderProjectError || !orderProject) {
            throw new Error('Ambiente do pedido não encontrado.');
        }

        if (typeof createThirdPartyProjectsForSelectedSubtypes !== 'function') {
            throw new Error('Criação de projetos de terceiros indisponível.');
        }

        const result = await createThirdPartyProjectsForSelectedSubtypes({
            orderId: orderProject.orderId,
            orderProjectId: orderProject.id,
            designerId: orderProject.designerId,
            thirdPartySubtypeIds: [normalizedSubtypeId]
        });

        if (typeof fetchThirdPartyProjectsByOrderProjectId === 'function') {
            activeImplantacaoThirdPartyProjects = await fetchThirdPartyProjectsByOrderProjectId(
                activeImplantacaoOrderProjectId
            );
        }

        renderImplantacaoTerceiroPurchaseItems();
        updateImplantacaoActionButtons(activeImplantacaoRecord);

        const createdCount = result?.created?.length || 0;
        setImplantacaoModalLoading(
            true,
            createdCount ? 'Projeto de terceiros criado.' : 'Projeto de terceiros já existia.',
            'success'
        );
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
    } catch (error) {
        setImplantacaoModalLoading(true, error.message || 'Erro ao criar projeto.', 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
    } finally {
        setImplantacaoModalLoading(false);
    }
}

function formatImplantacaoPurchaseItemForComprasConfirm(item) {
    if (!item) return 'Item';
    if (item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TERCEIRO) {
        return `Terceiros — ${getImplantacaoTerceiroDisplayName(item)}`;
    }

    const config = IMPLANTACAO_STANDARD_PURCHASE_UI.find(row => row.purchaseType === item.purchaseType);
    const label = config?.label || item.purchaseType || 'Lista';
    if (item.isNotApplicable) return `${label} (não possui)`;
    return `${label} (PDF)`;
}

function buildImplantacaoEnviarComprasConfirmMessage(items = []) {
    const lines = items.map(item => `• ${formatImplantacaoPurchaseItemForComprasConfirm(item)}`);
    return `Os itens abaixo serão enviados às compras:\n\n${lines.join('\n')}`;
}

async function resolveImplementationPurchaseReasonId() {
    let result = await supabaseClient
        .from('PurchaseReason')
        .select('id, name, isSystem')
        .eq('isActive', true);

    if (result.error?.message?.includes('isSystem')) {
        result = await supabaseClient
            .from('PurchaseReason')
            .select('id, name')
            .eq('isActive', true);
    }

    if (result.error) {
        console.warn('resolveImplementationPurchaseReasonId:', result.error.message);
        return null;
    }

    const match = typeof findSystemPurchaseReason === 'function'
        ? findSystemPurchaseReason(result.data || [])
        : null;
    return match?.id ? Number(match.id) : null;
}

async function handleImplantacaoEnviarCompras() {
    if (!activeImplantacaoRecord?.id) return;

    const formValues = readImplantacaoFormValues();
    const itemsToSend = (formValues.purchaseItems || []).filter(canSendImplementationPurchaseItem);

    if (!itemsToSend.length) {
        const pendingApproval = (formValues.purchaseItems || []).filter(item => {
            if (item.purchaseType !== IMPLANTACAO_PURCHASE_TYPE_TERCEIRO || !item.isChecked) return false;
            const thirdPartyProject = getImplantacaoThirdPartyProjectForSubtype(item.thirdPartySubtypeId);
            return thirdPartyProject && thirdPartyProject.status !== THIRD_PARTY_PROJECT_STATUS_APPROVED;
        });

        if (pendingApproval.length) {
            alertAppDialog('Subtipos com projeto de terceiros vinculado só podem ser enviados após aprovação do consultor.');
            return;
        }

        alertAppDialog('Marque "Enviar para Compras" em ao menos uma lista com PDF já enviado, ou um terceiro com projeto aprovado.');
        return;
    }

    const blockedItems = itemsToSend.filter(item => {
        if (item.purchaseType !== IMPLANTACAO_PURCHASE_TYPE_TERCEIRO) return false;
        const thirdPartyProject = getImplantacaoThirdPartyProjectForSubtype(item.thirdPartySubtypeId);
        return thirdPartyProject && thirdPartyProject.status !== THIRD_PARTY_PROJECT_STATUS_APPROVED;
    });

    if (blockedItems.length) {
        alertAppDialog('Subtipos com projeto de terceiros vinculado só podem ser enviados após aprovação do consultor.');
        return;
    }

    const confirmed = await confirmAppDialog(
        buildImplantacaoEnviarComprasConfirmMessage(itemsToSend),
        {
            title: `Enviar para compras — ${activeImplantacaoProjectName || 'Projeto'}?`,
            confirmLabel: 'Enviar para compras',
            cancelLabel: 'Cancelar'
        }
    );
    if (!confirmed) return;

    try {
        setImplantacaoModalLoading(true, 'Registrando solicitações de compra...');
        const now = new Date().toISOString();

        const freshFormValues = readImplantacaoFormValues();
        const purchaseItemsForCompras = await getImplementationPurchaseItemsForComprasSend(freshFormValues);
        if (!purchaseItemsForCompras.length) {
            throw new Error('Nenhum item pôde ser enviado às compras. Verifique os checkboxes e tente novamente.');
        }

        const purchaseReasonId = await resolveImplementationPurchaseReasonId();

        const createdPurchases = await createComprasRecordsFromImplantacaoSend({
            implementationId: activeImplantacaoRecord.id,
            orderProjectId: activeImplantacaoOrderProjectId,
            purchaseItems: purchaseItemsForCompras,
            requestOrigin: 'implementation',
            purchaseReasonId,
            purchaseItemsAlreadyValidated: true
        });

        if (!createdPurchases.length) {
            throw new Error('Não foi possível gerar a solicitação de compra. Tente salvar e enviar novamente.');
        }

        const updatedPurchaseItems = activeImplementationPurchaseItems.map(item => {
            if (!purchaseItemsForCompras.some(row => Number(row.id) === Number(item.id))) {
                return item;
            }
            return {
                ...item,
                sentToCommercial: true,
                sentToCommercialAt: now
            };
        });

        await saveImplementationPurchaseItems(updatedPurchaseItems, activeImplantacaoRecord.id);
        await loadImplantacaoCompraLinkedPurchaseItemIds(
            activeImplantacaoRecord.id,
            activeImplementationPurchaseItems,
            activeImplantacaoOrderProjectId
        );

        setImplantacaoModalLoading(true, 'Salvando implantação...');
        const payload = buildImplantacaoUpdatePayload(formValues, {
            purchasesSentAt: now
        });

        const { data, error } = await supabaseClient
            .from('Implementation')
            .update(payload)
            .eq('id', activeImplantacaoRecord.id)
            .select('*')
            .single();

        if (error) throw error;

        activeImplantacaoRecord = data;
        populateImplantacaoForm(data);

        setImplantacaoModalLoading(true, 'Atualizando telas...');
        await refreshImplantacaoRelatedViews(activeImplantacaoOrderProjectId);

        if (purchaseItemsForCompras.length && typeof notifyCompraLiberacaoEmails === 'function') {
            setImplantacaoModalLoading(true, 'Enviando e-mail de liberação...');
            await notifyCompraLiberacaoEmails({
                items: purchaseItemsForCompras,
                orderProjectId: activeImplantacaoOrderProjectId
            });
        }

        setImplantacaoModalLoading(true, 'Envio para compras concluído!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        setImplantacaoModalLoading(false);
    } catch (error) {
        setImplantacaoModalLoading(true, `Erro ao enviar: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        setImplantacaoModalLoading(false);
    }
}

async function continueImplantacaoPurchaseRequest(draft, extras = {}) {
    if (!draft?.implementationId || !draft?.orderProjectId) {
        throw new Error('Implantação não encontrada para enviar às compras.');
    }

    const now = new Date().toISOString();
    const purchaseItemsForCompras = draft.purchaseItems || [];
    const createdPurchases = await createComprasRecordsFromImplantacaoSend({
        implementationId: draft.implementationId,
        orderProjectId: draft.orderProjectId,
        purchaseItems: purchaseItemsForCompras,
        requestOrigin: 'implementation',
        purchaseReasonId: extras.purchaseReasonId || null,
        observation: extras.observation || null,
        attachmentPath: extras.attachmentPath || null,
        attachmentFileName: extras.attachmentFileName || null,
        thirdPartySubtypeId: extras.thirdPartySubtypeId || null,
        purchaseItemsAlreadyValidated: true
    });

    if (!createdPurchases.length && purchaseItemsForCompras.length) {
        throw new Error('Não foi possível gerar a solicitação de compra.');
    }

    const sentIds = new Set(purchaseItemsForCompras.map(item => Number(item.id)));
    const updatedPurchaseItems = (draft.allPurchaseItems || []).map(item => {
        if (!sentIds.has(Number(item.id))) return item;
        return { ...item, sentToCommercial: true, sentToCommercialAt: now };
    });
    await saveImplementationPurchaseItems(updatedPurchaseItems, draft.implementationId);

    const payload = buildImplantacaoUpdatePayload(draft.formValues || {}, { purchasesSentAt: now });
    const { error } = await supabaseClient
        .from('Implementation')
        .update(payload)
        .eq('id', draft.implementationId);
    if (error) throw error;

    if (typeof refreshImplantacaoRelatedViews === 'function') {
        await refreshImplantacaoRelatedViews(draft.orderProjectId);
    }
    if (purchaseItemsForCompras.length && typeof notifyCompraLiberacaoEmails === 'function') {
        await notifyCompraLiberacaoEmails({
            items: purchaseItemsForCompras,
            orderProjectId: draft.orderProjectId
        });
    }
}

async function handleImplantacaoEncerrar() {
    if (!activeImplantacaoRecord?.id) return;

    const formValues = readImplantacaoFormValues();
    const standardItems = IMPLANTACAO_STANDARD_PURCHASE_UI.map(config => (
        formValues.purchaseItems.find(item => item.purchaseType === config.purchaseType)
    ));

    const allListsFulfilled = standardItems.every(item => isImplantacaoStandardPurchaseItemFulfilledForClose(item));
    if (!formValues.isProjectChecked || !allListsFulfilled) {
        if (isImplantacaoMandatoryTintaListRequired()) {
            const tintaItem = formValues.purchaseItems.find(
                item => item.purchaseType === IMPLANTACAO_PURCHASE_TYPE_TINTA
            );
            if (!isImplementationPurchaseItemSentToCompras(tintaItem)) {
                alertAppDialog(
                    'Projeto com Laca, Lâmina Natural, Provençal ou Pintura: envie a lista de tintas para compras antes de encerrar a implantação.'
                );
                return;
            }
        }
        alertAppDialog('Envie todas as listas (PDF) ou marque "Não possui" antes de encerrar a implantação.');
        return;
    }

    if (!allImplantacaoThirdPartyProjectsApprovedAndSent()) {
        alertAppDialog(
            'Projetos de terceiros obrigatórios precisam estar aprovados e enviados para compras, ou cancelados (por exemplo, após retirar a característica do projeto).'
        );
        return;
    }

    const confirmed = await confirmAppDialog(
        'Todos os checklists estão marcados. Esta ação encerra a implantação do projeto.',
        {
            title: `Encerrar implantação de "${activeImplantacaoProjectName}"?`,
            confirmLabel: 'Encerrar implantação',
            variant: 'danger'
        }
    );
    if (!confirmed) return;

    try {
        setImplantacaoModalLoading(true, 'Encerrando implantação...');
        await saveImplementationPurchaseItems(getImplementationPurchaseItemsForSave(), activeImplantacaoRecord.id);

        const payload = buildImplantacaoUpdatePayload(formValues, {
            status: IMPLANTACAO_STATUS_ENCERRADO
        });

        const { data, error } = await supabaseClient
            .from('Implementation')
            .update(payload)
            .eq('id', activeImplantacaoRecord.id)
            .select('*')
            .single();

        if (error) throw error;

        activeImplantacaoRecord = data;
        populateImplantacaoForm(data);

        setImplantacaoModalLoading(true, 'Atualizando telas...');
        await refreshImplantacaoRelatedViews(activeImplantacaoOrderProjectId);

        updateImplantacaoActionButtons(data);
        setImplantacaoModalLoading(true, 'Implantação encerrada com sucesso!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        setImplantacaoModalLoading(false);
    } catch (error) {
        setImplantacaoModalLoading(true, `Erro ao encerrar: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        setImplantacaoModalLoading(false);
    }
}

async function handleImplantacaoReabrir() {
    if (!activeImplantacaoRecord?.id) return;
    if (typeof isAdmin !== 'function' || !isAdmin()) return;

    const currentStatus = activeImplantacaoRecord?.status || '';
    if (currentStatus !== IMPLANTACAO_STATUS_ENCERRADO) return;

    const nextStatus = resolveImplantacaoStatusAfterReopen(activeImplantacaoRecord);
    const statusLabel = nextStatus === IMPLANTACAO_STATUS_ENVIADO_PRODUCAO
        ? 'Enviado para Produção'
        : 'Aberto';

    const confirmed = await confirmAppDialog(
        `A implantação voltará ao status "${statusLabel}" e poderá ser editada novamente.`,
        {
            title: `Reabrir implantação de "${activeImplantacaoProjectName}"?`,
            confirmLabel: 'Reabrir',
            variant: 'warning'
        }
    );
    if (!confirmed) return;

    try {
        setImplantacaoModalLoading(true, 'Reabrindo implantação...');

        const formValues = readImplantacaoFormValues();
        const payload = buildImplantacaoUpdatePayload(formValues, {
            status: nextStatus
        });

        const { data, error } = await supabaseClient
            .from('Implementation')
            .update(payload)
            .eq('id', activeImplantacaoRecord.id)
            .select('*')
            .single();

        if (error) throw error;

        activeImplantacaoRecord = data;
        populateImplantacaoForm(data);
        if (typeof refreshImplantacaoDetalhamentoUploadSection === 'function') {
            await refreshImplantacaoDetalhamentoUploadSection(data);
        }

        setImplantacaoModalLoading(true, 'Atualizando telas...');
        await refreshImplantacaoRelatedViews(activeImplantacaoOrderProjectId);

        updateImplantacaoActionButtons(data);
        setImplantacaoModalLoading(true, 'Implantação reaberta!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        setImplantacaoModalLoading(false);
    } catch (error) {
        setImplantacaoModalLoading(true, `Erro ao reabrir: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        setImplantacaoModalLoading(false);
    }
}

function bindImplementationEvents() {
    [
        'implantacao-projeto-path',
        'implantacao-wps-op-code'
    ].forEach(id => {
        document.getElementById(id)?.addEventListener('input', () => {
            updateImplantacaoActionButtons();
        });
    });

    document.getElementById('implantacao-projeto-checked')?.addEventListener('change', () => {
        updateImplantacaoActionButtons();
    });

    document.getElementById('implantacao-terceiros-items')?.addEventListener('change', (event) => {
        const checkbox = event.target.closest('.implantacao-terceiro-checked');
        if (!checkbox) return;
        const row = checkbox.closest('.implantacao-terceiro-item');
        const subtypeId = Number(row?.dataset.subtypeId);
        const thirdPartyProject = getImplantacaoThirdPartyProjectForSubtype(subtypeId);
        const existing = getImplantacaoTerceiroPurchaseItems().find(
            item => Number(item.thirdPartySubtypeId) === subtypeId
        );
        if (isImplementationPurchaseItemSentToCompras(existing)
            || thirdPartyProject?.status !== THIRD_PARTY_PROJECT_STATUS_APPROVED) {
            checkbox.checked = false;
            return;
        }
        updateImplantacaoActionButtons();
    });

    document.getElementById('implantacao-terceiros-items')?.addEventListener('click', (event) => {
        const detailButton = event.target.closest('.implantacao-terceiro-detail-link');
        if (!detailButton) return;
        event.preventDefault();
        openImplantacaoThirdPartyProjectDetail(Number(detailButton.dataset.thirdPartyProjectId));
    });

    document.getElementById('btn-implantacao-terceiro-create')?.addEventListener('click', () => {
        const select = document.getElementById('implantacao-terceiro-create-subtype');
        const subtypeId = Number(select?.value);
        if (!subtypeId) {
            alertAppDialog('Selecione um subtipo para criar o projeto.');
            return;
        }
        createImplantacaoThirdPartyProjectForSubtype(subtypeId);
    });

    document.getElementById('btn-implantacao-enviar-producao')
        ?.addEventListener('click', handleImplantacaoEnviarProducao);
    document.getElementById('btn-implantacao-enviar-compras')
        ?.addEventListener('click', handleImplantacaoEnviarCompras);
    document.getElementById('btn-implantacao-encerrar')
        ?.addEventListener('click', handleImplantacaoEncerrar);
    document.getElementById('btn-implantacao-reabrir')
        ?.addEventListener('click', handleImplantacaoReabrir);
    document.getElementById('btn-implantacao-salvar')
        ?.addEventListener('click', handleImplantacaoSalvar);

    if (typeof bindImplantacaoDetalhamentoUploadEvents === 'function') {
        bindImplantacaoDetalhamentoUploadEvents();
    }
    if (typeof bindImplantacaoListUploadEvents === 'function') {
        bindImplantacaoListUploadEvents();
    }
}

const bindImplantacaoEvents = bindImplementationEvents;
