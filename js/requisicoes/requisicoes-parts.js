const PART_REQUEST_STATUS_OPEN = 'Open';
const PART_REQUEST_STATUS_MANUFACTURING = 'Manufacturing';
const PART_REQUEST_STATUS_QUALITY = 'Quality';
const PART_REQUEST_STATUS_SHIPPING = 'Shipping';
const PART_REQUEST_STATUS_DELIVERED = 'Delivered';

const PART_REQUEST_STATUS_FLOW = [
    PART_REQUEST_STATUS_OPEN,
    PART_REQUEST_STATUS_MANUFACTURING,
    PART_REQUEST_STATUS_QUALITY,
    PART_REQUEST_STATUS_SHIPPING,
    PART_REQUEST_STATUS_DELIVERED
];

const PART_REQUEST_STATUSES = [
    { value: PART_REQUEST_STATUS_OPEN, label: 'Aberto' },
    { value: PART_REQUEST_STATUS_MANUFACTURING, label: 'Fabricando' },
    { value: PART_REQUEST_STATUS_QUALITY, label: 'Qualidade' },
    { value: PART_REQUEST_STATUS_SHIPPING, label: 'Expedição' },
    { value: PART_REQUEST_STATUS_DELIVERED, label: 'Entregue' },
    { value: 'Submitted', label: 'Fabricando' }
];

const PART_REQUEST_STATUS_BADGE = {
    Open: 'bg-slate-100 text-slate-700',
    Manufacturing: 'bg-amber-100 text-amber-800',
    Quality: 'bg-violet-100 text-violet-800',
    Shipping: 'bg-sky-100 text-sky-800',
    Delivered: 'bg-emerald-100 text-emerald-800',
    Submitted: 'bg-amber-100 text-amber-800'
};

const PART_REQUEST_STATUS_HISTORY_CHANGED_BY_EMBED =
    'changedBy:appUsers!PartRequestStatusHistory_changedById_fkey(id, name)';

const PART_REQUEST_SELECT = `
    id, pieceName, description, thicknessMm, material, drawingJson, status,
    factoryEmployeeId, montadorId, deliveryDueDate, orderProjectId,
    externalAssemblyInspectionId, assistanceRequestId, partRequestReasonId, trackingCode,
    clientId, orderId, createdAt, updatedAt, createdById,
    partRequestReason:PurchaseReason(id, name, isSystem),
    client:Client(id, name),
    order:salesOrders(id, orderCode, clientId, client:Client(id, name)),
    orderProject:OrderProject(id, name, projectCode, cabinetMakerId, cabinetMaker:CabinetMaker(id, name)),
    factoryEmployee:FactoryEmployee(id, name, factoryRole:FactoryRole(id, name)),
    montador:Installer(id, name),
    createdBy:appUsers!PartRequest_createdById_fkey(id, name)
`;

const PART_REQUEST_SELECT_FALLBACK = `
    id, pieceName, description, thicknessMm, material, drawingJson, status,
    factoryEmployeeId, cabinetMakerId, montadorId, deliveryDueDate,
    externalAssemblyInspectionId, assistanceRequestId, partRequestReasonId, trackingCode, orderProjectId,
    clientId, orderId, createdAt, updatedAt, createdById,
    client:Client(id, name),
    order:salesOrders(id, orderCode, clientId, client:Client(id, name)),
    cabinetMaker:CabinetMaker(id, name)
`;

const REQUISICOES_PART_REQUEST_TABLE_ID = 'requisicoes-part-request';

let partRequestsCache = [];
let partRequestEditingId = null;
let partRequestEditingRecord = null;
let partRequestOrderProjectsCache = [];
let partRequestEventsBound = false;
let partRequestModalLayoutBound = false;
let partRequestListLayoutBound = false;
/** Temporário: permite editar vínculo e metadados em qualquer status (reverter depois). */
const PART_REQUEST_TEMP_EDIT_ANY_STATUS = true;
let partRequestOrderCombobox = null;
/** Ao criar peça a partir da vistoria: reabre a lista ao salvar/fechar. */
let partRequestExternalAssemblyContext = null;
const partRequestModalOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('part-request-modal', {
        closeButtonSelector: '#btn-part-request-close'
    })
    : null;

function partRequestSqlHint() {
    return 'Execute os scripts listados em PENDING-PROD-SQL.md no Supabase SQL Editor (DEV).';
}

async function loadPartRequestReasons() {
    if (typeof loadRequisicoesPurchaseReasons === 'function') {
        return loadRequisicoesPurchaseReasons();
    }
    const { data, error } = await supabaseClient
        .from('PurchaseReason')
        .select('id, name, isActive, isSystem, sortOrder')
        .order('sortOrder', { ascending: true })
        .order('name', { ascending: true });
    if (error) throw error;
    return data || [];
}

function filterPartRequestReasonsForManualForm(reasons = []) {
    if (typeof filterPurchaseReasonsForManualRequest === 'function') {
        return filterPurchaseReasonsForManualRequest(reasons);
    }
    return (reasons || []).filter(reason => !reason?.isSystem);
}

function getPartRequestReasonDisplayName(record) {
  return String(record?.partRequestReason?.name || '').trim();
}

function isPartRequestVistoriaReason(record) {
    if (typeof isRequisicoesPurchaseVistoriaReason === 'function') {
        return isRequisicoesPurchaseVistoriaReason(record?.partRequestReason);
    }
    const name = String(record?.partRequestReason?.name || '').trim().toLowerCase();
    return name === 'vistoria';
}

function isPartRequestAssistenciaReason(record) {
    if (typeof isRequisicoesPurchaseAssistenciaReason === 'function') {
        return isRequisicoesPurchaseAssistenciaReason(record?.partRequestReason);
    }
    const name = String(record?.partRequestReason?.name || '').trim().toLowerCase();
    return name === 'assistência' || name === 'assistencia';
}

function isPartRequestOriginLinkedRow(record) {
    if (!record) return false;
    if (Number(record.externalAssemblyInspectionId) > 0) return true;
    if (Number(record.assistanceRequestId) > 0) return true;
    return isPartRequestVistoriaReason(record) || isPartRequestAssistenciaReason(record);
}

async function resolvePartRequestVistoriaReasonId() {
    if (typeof resolveRequisicoesVistoriaPurchaseReasonId === 'function') {
        return resolveRequisicoesVistoriaPurchaseReasonId();
    }
    return null;
}

async function resolvePartRequestAssistenciaReasonId() {
    if (typeof resolveRequisicoesAssistenciaPurchaseReasonId === 'function') {
        return resolveRequisicoesAssistenciaPurchaseReasonId();
    }
    return null;
}

function syncPartRequestReasonUi(record = null, createDraft = null) {
    const manualWrap = document.getElementById('part-request-reason-wrap');
    const lockedWrap = document.getElementById('part-request-reason-locked-wrap');
    const select = document.getElementById('part-request-reason-select');
    const lockedInput = document.getElementById('part-request-reason-locked');
    const hidden = document.getElementById('part-request-reason-id');
    const lockedEai = isPartRequestExternalAssemblyLocked(record);
    const reasonId = Number(record?.partRequestReasonId)
        || Number(createDraft?.partRequestReasonId)
        || Number(partRequestExternalAssemblyContext?.partRequestReasonId)
        || null;
    const reasonLabel = getPartRequestReasonDisplayName(record)
        || String(createDraft?.partRequestReasonLabel || '').trim()
        || (lockedEai ? 'Vistoria' : '');

    if (lockedWrap) lockedWrap.classList.toggle('hidden', !lockedEai);
    if (manualWrap) manualWrap.classList.toggle('hidden', lockedEai);
    if (lockedEai) {
        if (lockedInput) lockedInput.value = reasonLabel || 'Vistoria';
        if (hidden) hidden.value = reasonId ? String(reasonId) : '';
        return;
    }
    if (hidden) hidden.value = '';
    if (select && reasonId) select.value = String(reasonId);
}

async function ensurePartRequestReasonSelectPopulated(record = null) {
    const select = document.getElementById('part-request-reason-select');
    if (!select || isPartRequestExternalAssemblyLocked(record)) return;
    try {
        const reasons = await loadPartRequestReasons();
        const options = filterPartRequestReasonsForManualForm(reasons);
        select.innerHTML = `<option value="">Selecione…</option>${options.map(reason => `
            <option value="${reason.id}">${escapeHtml(reason.name)}</option>
        `).join('')}`;
        const reasonId = Number(record?.partRequestReasonId);
        if (reasonId) select.value = String(reasonId);
    } catch (error) {
        console.warn('ensurePartRequestReasonSelectPopulated:', error);
    }
}

function resolvePartRequestReasonIdFromForm() {
    if (isPartRequestExternalAssemblyLocked()) {
        const hidden = Number(document.getElementById('part-request-reason-id')?.value);
        if (Number.isFinite(hidden) && hidden > 0) return hidden;
        return Number(partRequestExternalAssemblyContext?.partRequestReasonId) || null;
    }
    const selectVal = Number(document.getElementById('part-request-reason-select')?.value);
    return Number.isFinite(selectVal) && selectVal > 0 ? selectVal : null;
}

async function ensurePartRequestTrackingCode(record) {
    const existing = normalizeScannableTrackingCode(record?.trackingCode);
    if (existing) return existing;
    const id = Number(record?.id);
    if (!id || typeof generatePartRequestTrackingCode !== 'function') return '';

    const { data: persisted, error: fetchError } = await supabaseClient
        .from('PartRequest')
        .select('trackingCode')
        .eq('id', id)
        .maybeSingle();
    if (!fetchError && persisted) {
        const fromDb = normalizeScannableTrackingCode(persisted.trackingCode);
        if (fromDb) {
            if (record) record.trackingCode = fromDb;
            const cached = partRequestsCache.find(item => Number(item.id) === id);
            if (cached) cached.trackingCode = fromDb;
            return fromDb;
        }
    }

    const code = generatePartRequestTrackingCode();
    const now = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('PartRequest')
        .update({ trackingCode: code, updatedAt: now, updatedById: currentUser?.id || null })
        .eq('id', id)
        .or('trackingCode.is.null,trackingCode.eq.')
        .select('trackingCode')
        .maybeSingle();

    if (error?.message?.includes('trackingCode')) {
        console.warn('ensurePartRequestTrackingCode:', error.message);
        return '';
    }
    if (error) throw error;

    const saved = normalizeScannableTrackingCode(data?.trackingCode) || code;
    if (record) record.trackingCode = saved;
    const cached = partRequestsCache.find(item => Number(item.id) === id);
    if (cached) cached.trackingCode = saved;
    if (partRequestEditingRecord && Number(partRequestEditingRecord.id) === id) {
        partRequestEditingRecord.trackingCode = saved;
    }
    return saved;
}

function isPartRequestExternalAssemblyLocked(record = partRequestEditingRecord) {
    if (Number(record?.externalAssemblyInspectionId) > 0) return true;
    return Number(partRequestExternalAssemblyContext?.externalAssemblyInspectionId) > 0;
}

function getPartRequestExternalAssemblyLockedProjectId() {
    return Number(partRequestExternalAssemblyContext?.orderProjectId) || null;
}

function getPartRequestExternalAssemblyLockedProjectLabel() {
    return String(partRequestExternalAssemblyContext?.projectLabel || '').trim();
}

async function ensurePartRequestOrderProjectInCache(orderProjectId, projectLabel = '') {
    const normalizedId = Number(orderProjectId);
    if (!normalizedId) return null;

    const existing = partRequestOrderProjectsCache.find(row => Number(row.id) === normalizedId);
    if (existing) return existing;

    let result = await supabaseClient
        .from('OrderProject')
        .select('id, name, projectCode, cabinetMakerId, parentProjectId, replacedByProjectId, orderId, cabinetMaker:CabinetMaker(id, name)')
        .eq('id', normalizedId)
        .maybeSingle();

    if (result.error?.message?.match(/cabinetMaker|relationship|schema cache/i)) {
        result = await supabaseClient
            .from('OrderProject')
            .select('id, name, projectCode, cabinetMakerId, parentProjectId, replacedByProjectId, orderId')
            .eq('id', normalizedId)
            .maybeSingle();
    }

    let project = result.data || null;
    if (!project && projectLabel) {
        project = {
            id: normalizedId,
            name: projectLabel,
            projectCode: ''
        };
    }
    if (!project) return null;

    partRequestOrderProjectsCache = [
        project,
        ...partRequestOrderProjectsCache.filter(row => Number(row.id) !== normalizedId)
    ];
    return project;
}

function getPartRequestProjectOptionLabel(project) {
    const name = String(project?.name || '').trim() || 'Projeto';
    const code = String(project?.projectCode || '').trim();
    return code ? `${code} — ${name}` : name;
}

function filterPartRequestSelectableOrderProjects(projects = []) {
    return (projects || []).filter(project => {
        if (typeof isOrderProjectGroupedChild === 'function' && isOrderProjectGroupedChild(project)) {
            return false;
        }
        if (typeof isReplacedOrderProject === 'function' && isReplacedOrderProject(project)) {
            return false;
        }
        return true;
    });
}

function getPartRequestProjectCabinetMakerName(project) {
    if (!project) return '';
    return String(project.cabinetMaker?.name || '').trim();
}

async function fetchPartRequestOrderProjects(orderId) {
    const normalizedOrderId = Number(orderId);
    if (!normalizedOrderId) return [];

    let result = await supabaseClient
        .from('OrderProject')
        .select('id, name, projectCode, cabinetMakerId, parentProjectId, replacedByProjectId, cabinetMaker:CabinetMaker(id, name)')
        .eq('orderId', normalizedOrderId)
        .order('name', { ascending: true });

    if (result.error?.message?.match(/cabinetMaker|relationship|schema cache/i)) {
        result = await supabaseClient
            .from('OrderProject')
            .select('id, name, projectCode, cabinetMakerId, parentProjectId, replacedByProjectId')
            .eq('orderId', normalizedOrderId)
            .order('name', { ascending: true });
    }

    if (result.error) {
        console.error('fetchPartRequestOrderProjects:', result.error);
        return [];
    }

    const rows = result.data || [];
    if (typeof enrichOrderProjectsForList === 'function') {
        return filterPartRequestSelectableOrderProjects(await enrichOrderProjectsForList(rows));
    }
    return filterPartRequestSelectableOrderProjects(rows);
}

function clearPartRequestOrderProjectUi() {
    partRequestOrderProjectsCache = [];
    const wrap = document.getElementById('part-request-order-project-wrap');
    const select = document.getElementById('part-request-order-project-id');
    const makerWrap = document.getElementById('part-request-project-cabinet-maker-wrap');
    const makerName = document.getElementById('part-request-project-cabinet-maker-name');
    if (wrap) wrap.classList.add('hidden');
    if (select) {
        select.innerHTML = '<option value="">Selecione…</option>';
        select.value = '';
        select.disabled = false;
    }
    if (makerWrap) makerWrap.classList.add('hidden');
    if (makerName) makerName.textContent = '';
}

function syncPartRequestProjectCabinetMakerDisplay(project) {
    const makerWrap = document.getElementById('part-request-project-cabinet-maker-wrap');
    const makerName = document.getElementById('part-request-project-cabinet-maker-name');
    if (!makerWrap || !makerName) return;

    const label = getPartRequestProjectCabinetMakerName(project);
    if (!label) {
        makerWrap.classList.add('hidden');
        makerName.textContent = '';
        return;
    }
    makerName.textContent = label;
    makerWrap.classList.remove('hidden');
}

function syncPartRequestOrderProjectSelection(selectedProjectId = null) {
    const select = document.getElementById('part-request-order-project-id');
    if (!select) return;
    const normalized = selectedProjectId != null ? Number(selectedProjectId) : Number(select.value);
    if (normalized) {
        select.value = String(normalized);
    }
    const project = partRequestOrderProjectsCache.find(item => Number(item.id) === normalized) || null;
    syncPartRequestProjectCabinetMakerDisplay(project);
}

async function refreshPartRequestOrderProjects(orderId, selectedProjectId = null) {
    const wrap = document.getElementById('part-request-order-project-wrap');
    const select = document.getElementById('part-request-order-project-id');
    if (!wrap || !select) return;

    const normalizedOrderId = Number(orderId);
    if (!normalizedOrderId) {
        clearPartRequestOrderProjectUi();
        return;
    }

    partRequestOrderProjectsCache = await fetchPartRequestOrderProjects(normalizedOrderId);

    const normalizedSelected = selectedProjectId != null ? Number(selectedProjectId) : null;
    if (normalizedSelected) {
        const labelHint = isPartRequestExternalAssemblyLocked()
            ? getPartRequestExternalAssemblyLockedProjectLabel()
            : '';
        await ensurePartRequestOrderProjectInCache(normalizedSelected, labelHint);
    }

    if (!partRequestOrderProjectsCache.length) {
        wrap.classList.remove('hidden');
        select.innerHTML = '<option value="">Nenhum projeto neste pedido</option>';
        select.value = '';
        select.disabled = true;
        syncPartRequestProjectCabinetMakerDisplay(null);
        return;
    }

    const options = partRequestOrderProjectsCache.map(project => {
        const selected = selectedProjectId != null && Number(project.id) === Number(selectedProjectId);
        return `<option value="${project.id}"${selected ? ' selected' : ''}>${escapeHtml(getPartRequestProjectOptionLabel(project))}</option>`;
    }).join('');

    select.innerHTML = `<option value="">Selecione…</option>${options}`;
    wrap.classList.remove('hidden');
    select.disabled = false;

    const selectionToApply = normalizedSelected
        || (Number(select.value) || null);
    if (selectionToApply) {
        select.value = String(selectionToApply);
    }
    syncPartRequestOrderProjectSelection(selectionToApply);
}

function getPartRequestOrderProjectLabelFromRecord(record = partRequestEditingRecord) {
    if (!record?.orderProject) return '';
    return getPartRequestProjectOptionLabel(record.orderProject);
}

function getPartRequestProjectCabinetMakerNameFromRecord(record = partRequestEditingRecord) {
    if (!record) return '';
    if (record.orderProject) {
        const fromProject = getPartRequestProjectCabinetMakerName(record.orderProject);
        if (fromProject) return fromProject;
    }
    const selectedId = Number(document.getElementById('part-request-order-project-id')?.value);
    if (selectedId) {
        const project = partRequestOrderProjectsCache.find(item => Number(item.id) === selectedId);
        return getPartRequestProjectCabinetMakerName(project);
    }
    return '';
}

function toPartRequestDateInputValue(dateStr) {
    if (!dateStr) return '';
    const raw = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';
    return date.toISOString().slice(0, 10);
}

function fromPartRequestDateInputValue(value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
    return trimmed;
}

function formatPartRequestDeliveryDueLabel(deliveryDueDate) {
    const raw = fromPartRequestDateInputValue(toPartRequestDateInputValue(deliveryDueDate));
    if (!raw) return '—';
    if (typeof formatDate === 'function') {
        return formatDate(`${raw}T12:00:00`);
    }
    const [year, month, day] = raw.split('-');
    return `${day}/${month}/${year}`;
}

function getPartRequestStatusLabel(status) {
    const normalized = status === 'Submitted' ? PART_REQUEST_STATUS_MANUFACTURING : status;
    return PART_REQUEST_STATUSES.find(row => row.value === normalized || row.value === status)?.label || status || '—';
}

function canActPartRequestWorkflow(user = currentUser) {
    return typeof canAccessRequisicoesPartRequest === 'function' && canAccessRequisicoesPartRequest(user);
}

function normalizePartRequestStatus(status) {
    if (status === 'Submitted') return PART_REQUEST_STATUS_MANUFACTURING;
    return status || PART_REQUEST_STATUS_OPEN;
}

function getPartRequestForwardStatus(status) {
    const normalized = normalizePartRequestStatus(status);
    const index = PART_REQUEST_STATUS_FLOW.indexOf(normalized);
    if (index < 0 || index >= PART_REQUEST_STATUS_FLOW.length - 1) return null;
    return PART_REQUEST_STATUS_FLOW[index + 1];
}

function getPartRequestBackwardStatus(status) {
    const normalized = normalizePartRequestStatus(status);
    if (normalized === PART_REQUEST_STATUS_QUALITY) return PART_REQUEST_STATUS_MANUFACTURING;
    return null;
}

function isPartRequestModalOpenFor(record) {
    if (!record?.id) return false;
    const modalEl = document.getElementById('part-request-modal');
    if (!modalEl || modalEl.classList.contains('hidden')) return false;
    return Number(partRequestEditingId) === Number(record.id);
}

function getPartRequestFactoryEmployeeId(record = partRequestEditingRecord) {
    if (isPartRequestModalOpenFor(record)) {
        const raw = document.getElementById('part-request-executor-id')?.value?.trim() || '';
        if (raw) return Number(raw);
    }
    const persisted = record?.factoryEmployeeId ?? record?.factoryEmployee?.id;
    return persisted ? Number(persisted) : null;
}

function getPartRequestExecutorDisplayName(record = partRequestEditingRecord) {
    if (typeof getFactoryEmployeeNameFromRecord === 'function') {
        return getFactoryEmployeeNameFromRecord(record);
    }
    return record?.factoryEmployee?.name || record?.cabinetMaker?.name || '—';
}

function getPartRequestMontadorId(record = partRequestEditingRecord) {
    if (isPartRequestModalOpenFor(record)) {
        const raw = document.getElementById('part-request-montador-id')?.value?.trim() || '';
        if (raw) return Number(raw);
    }
    const persisted = record?.montadorId ?? record?.montador?.id;
    return persisted ? Number(persisted) : null;
}

function partRequestNeedsExecutorForTransition(record, targetStatus) {
    return targetStatus === PART_REQUEST_STATUS_MANUFACTURING
        && normalizePartRequestStatus(record?.status) === PART_REQUEST_STATUS_OPEN;
}

function canTransitionPartRequestToStatus(record, targetStatus) {
    if (partRequestNeedsExecutorForTransition(record, targetStatus)) {
        return Boolean(getPartRequestFactoryEmployeeId(record));
    }
    return true;
}

function canEditPartRequestExecutor(record = partRequestEditingRecord) {
    if (!canActPartRequestWorkflow()) return false;
    const status = normalizePartRequestStatus(record?.status);
    return status !== PART_REQUEST_STATUS_DELIVERED;
}

function isPartRequestTempEditAnyStatusEnabled() {
    return PART_REQUEST_TEMP_EDIT_ANY_STATUS === true;
}

function canEditPartRequestClientOrder(record = partRequestEditingRecord) {
    if (isPartRequestExternalAssemblyLocked(record)) return false;
    if (!canUsePartRequestScreen()) return false;
    if (!record?.id) return true;
    if (!isPartRequestTempEditAnyStatusEnabled()) {
        return canEditPartRequestMetadata(record);
    }
    return canActPartRequestWorkflow() || isPartRequestOwner(record);
}

function canEditPartRequestMetadata(record = partRequestEditingRecord) {
    if (!record?.id) return true;
    return canEditPartRequestDrawing(record);
}

function renderPartRequestStatusBadge(status) {
    const label = getPartRequestStatusLabel(status);
    const normalized = status === 'Submitted' ? PART_REQUEST_STATUS_MANUFACTURING : status;
    const badgeClass = PART_REQUEST_STATUS_BADGE[normalized] || PART_REQUEST_STATUS_BADGE[status] || 'bg-slate-100 text-slate-700';
    return `<span class="inline-flex text-[10px] px-2 py-1 rounded-full font-bold uppercase ${badgeClass}">${escapeHtml(label)}</span>`;
}

function renderPartRequestStatusTransitionButton(record, targetStatus, { back = false } = {}) {
    if (!record?.id || !targetStatus) return '';
    const label = back
        ? `Voltar para ${getPartRequestStatusLabel(targetStatus)}`
        : getPartRequestStatusLabel(targetStatus);
    const blocked = !canTransitionPartRequestToStatus(record, targetStatus);
    const className = back
        ? 'part-request-status-back-btn text-[11px] font-medium px-2 py-1 rounded-lg bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200'
        : 'part-request-status-forward-btn text-[11px] font-medium px-2 py-1 rounded-lg bg-indigo-100 text-indigo-800 hover:bg-indigo-200';
    const stateClass = blocked ? ' opacity-50 cursor-not-allowed' : '';
    const titleAttr = blocked && partRequestNeedsExecutorForTransition(record, targetStatus)
        ? ' title="Selecione um executor"'
        : '';
    return `<button type="button" class="${className}${stateClass}"${titleAttr}${blocked ? ' disabled' : ''} data-part-request-id="${record.id}" data-part-request-target-status="${escapeHtml(targetStatus)}">${escapeHtml(label)}</button>`;
}

function renderPartRequestListStatusButtons(record) {
    if (!canActPartRequestWorkflow() || !record?.id) return '';
    const forward = getPartRequestForwardStatus(record.status);
    const back = getPartRequestBackwardStatus(record.status);
    const parts = [];
    if (forward) parts.push(renderPartRequestStatusTransitionButton(record, forward));
    if (back) parts.push(renderPartRequestStatusTransitionButton(record, back, { back: true }));
    return parts.join('');
}

/** Botão de avançar status na lista (mesmo rótulo do modal). */
function renderPartRequestListForwardStatusButton(record) {
    if (!canActPartRequestWorkflow() || !record?.id) return '';
    const forward = getPartRequestForwardStatus(record.status);
    if (!forward) return '';
    return renderPartRequestStatusTransitionButton(record, forward);
}

function renderPartRequestModalStatusActions(record = partRequestEditingRecord) {
    const host = document.getElementById('part-request-status-actions');
    if (!host) return;
    if (!record?.id || !canActPartRequestWorkflow()) {
        host.innerHTML = '';
        return;
    }
    host.innerHTML = renderPartRequestListStatusButtons(record);
}

async function ensurePartRequestExecutorOptions(selectedId = null) {
    const select = document.getElementById('part-request-executor-id');
    if (!select) return;
    const normalizedSelected = selectedId ?? getPartRequestFactoryEmployeeId(partRequestEditingRecord);
    const canEdit = canEditPartRequestExecutor(partRequestEditingRecord);
    // Lista completa de funcionários da fábrica (todas as funções), não só marceneiros.
    await loadFactoryEmployees(false);
    select.innerHTML = typeof getFactoryEmployeeOptionsHtml === 'function'
        ? getFactoryEmployeeOptionsHtml(normalizedSelected, {
            activeOnly: canEdit,
            includeInactiveSelected: true
        })
        : '<option value="">Selecione…</option>';
    if (normalizedSelected) select.value = String(normalizedSelected);
    select.disabled = !canEditPartRequestExecutor(partRequestEditingRecord);
}

async function ensurePartRequestMontadorOptions(selectedId = null) {
    const select = document.getElementById('part-request-montador-id');
    if (!select) return;
    const montadores = typeof loadGestaoMontadores === 'function'
        ? await loadGestaoMontadores(true)
        : (typeof getGestaoActiveMontadores === 'function' ? getGestaoActiveMontadores() : []);
    const rows = (montadores || []).filter(item => item.isActive !== false);
    const options = rows.map(item => (
        `<option value="${item.id}">${escapeHtml(item.name || '')}</option>`
    )).join('');
    select.innerHTML = `<option value="">Selecione…</option>${options}`;
    const normalizedId = selectedId ?? getPartRequestMontadorId(partRequestEditingRecord);
    select.value = normalizedId ? String(normalizedId) : '';
    select.disabled = !canEditPartRequestMontador(partRequestEditingRecord);
}

function canEditPartRequestMontador(record = partRequestEditingRecord) {
    if (!canActPartRequestWorkflow()) return canEditPartRequestMetadata(record);
    const status = normalizePartRequestStatus(record?.status);
    if (status === PART_REQUEST_STATUS_OPEN && canEditPartRequestMetadata(record)) return true;
    return canEditPartRequestExecutor(record);
}

function syncPartRequestExecutorField(record = partRequestEditingRecord) {
    const select = document.getElementById('part-request-executor-id');
    if (!select) return;
    const selectedId = record?.factoryEmployeeId || record?.factoryEmployee?.id || '';
    select.value = selectedId ? String(selectedId) : '';
    select.disabled = !canEditPartRequestExecutor(record);
}

function syncPartRequestMontadorField(record = partRequestEditingRecord) {
    const select = document.getElementById('part-request-montador-id');
    if (!select) return;
    const selectedId = record?.montadorId || record?.montador?.id || '';
    select.value = selectedId ? String(selectedId) : '';
    select.disabled = !canEditPartRequestMontador(record);
}

function syncPartRequestDeliveryDueField(record = partRequestEditingRecord) {
    const input = document.getElementById('part-request-delivery-due-date');
    if (!input) return;
    input.value = toPartRequestDateInputValue(record?.deliveryDueDate);
    const editable = !record || canEditPartRequestMetadata(record);
    input.disabled = !editable;
    input.readOnly = !editable;
}

function syncPartRequestModalChrome(record = partRequestEditingRecord) {
    const status = record?.status || PART_REQUEST_STATUS_OPEN;
    document.getElementById('part-request-status-label').innerHTML = renderPartRequestStatusBadge(status);
    renderPartRequestModalStatusActions(record);
    const historyBtn = document.getElementById('btn-part-request-status-history');
    if (historyBtn) {
        historyBtn.classList.toggle('hidden', !record?.id);
    }
    const saveBtn = document.getElementById('btn-part-request-save');
    const canFullEdit = canEditPartRequestMetadata(record);
    const canExecutor = canEditPartRequestExecutor(record);
    const canMontador = canEditPartRequestMontador(record);
    const canClientOrder = canEditPartRequestClientOrder(record);
    if (saveBtn) {
        const canSave = canFullEdit || canExecutor || canMontador || (record?.id && canClientOrder);
        saveBtn.classList.toggle('hidden', !canSave);
        saveBtn.textContent = 'Salvar';
    }
    syncPartRequestExecutorField(record);
    syncPartRequestMontadorField(record);
    syncPartRequestDeliveryDueField(record);
    syncPartRequestPrintButton(record);
}

async function fetchPartRequestStatusHistory(partRequestId) {
    const normalizedId = Number(partRequestId);
    if (!normalizedId) return [];

    const { data, error } = await supabaseClient
        .from('PartRequestStatusHistory')
        .select(`
            id,
            partRequestId,
            previousStatus,
            newStatus,
            changedAt,
            changedById,
            previousStatusDurationSeconds,
            observation,
            ${PART_REQUEST_STATUS_HISTORY_CHANGED_BY_EMBED}
        `)
        .eq('partRequestId', normalizedId)
        .order('changedAt', { ascending: true });

    if (error) {
        if (error.message?.includes('PartRequestStatusHistory')) {
            throw new Error('Execute supabase/feats/part-request-workflow-status-history.sql no Supabase SQL Editor.');
        }
        throw error;
    }

    return data || [];
}

function adaptPartRequestStatusHistoryEntries(entries = []) {
    return entries.map(entry => ({
        ...entry,
        previousStatusId: entry.previousStatus ? 1 : null,
        newStatus: { name: getPartRequestStatusLabel(entry.newStatus) },
        previousStatus: entry.previousStatus
            ? { name: getPartRequestStatusLabel(entry.previousStatus) }
            : null
    }));
}

function resolvePartRequestPrintId(record = null) {
    const raw = record?.id ?? partRequestEditingId ?? partRequestEditingRecord?.id;
    const id = Number(raw);
    return Number.isFinite(id) && id > 0 ? id : null;
}

function canPrintPartRequestFromModal(record = partRequestEditingRecord) {
    return Boolean(resolvePartRequestPrintId(record));
}

function syncPartRequestPrintButton(record = partRequestEditingRecord) {
    const btn = document.getElementById('btn-part-request-print');
    if (!btn) return;
    const canPrint = canPrintPartRequestFromModal(record);
    btn.disabled = !canPrint;
    btn.classList.toggle('opacity-50', !canPrint);
    btn.classList.toggle('cursor-not-allowed', !canPrint);
    btn.title = canPrint ? '' : 'Salve a solicitação antes de imprimir.';
}

function buildPartRequestStatusHistorySubtitle(record = partRequestEditingRecord) {
    const requestId = Number(record?.id || partRequestEditingId);
    const pieceName = String(record?.pieceName || '').trim() || '—';
    const orderCode = record?.order?.orderCode || '';
    const orderPart = orderCode ? ` · Pedido ${orderCode}` : '';
    return `Peça #${requestId || '—'} · ${pieceName}${orderPart}`;
}

function raiseProjectStatusHistoryModalAboveOpenModals() {
    const historyModal = document.getElementById('order-project-status-history-modal');
    if (!historyModal) return;
    let maxZ = 50;
    document.querySelectorAll('body .fixed.inset-0').forEach(el => {
        if (el === historyModal || el.classList.contains('hidden')) return;
        const z = Number.parseInt(window.getComputedStyle(el).zIndex, 10);
        if (Number.isFinite(z) && z > maxZ) maxZ = z;
    });
    historyModal.style.zIndex = String(maxZ + 1);
}

function resetProjectStatusHistoryModalZIndex() {
    const historyModal = document.getElementById('order-project-status-history-modal');
    if (historyModal) historyModal.style.zIndex = '';
}

async function openPartRequestStatusHistoryModal(record = partRequestEditingRecord) {
    const partRequestId = Number(record?.id);
    if (!partRequestId) return;

    const subtitle = document.getElementById('project-status-history-subtitle');
    const flow = document.getElementById('project-status-history-flow');
    if (subtitle) subtitle.textContent = buildPartRequestStatusHistorySubtitle(record);
    if (flow) flow.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">Carregando histórico...</p>';

    raiseProjectStatusHistoryModalAboveOpenModals();
    toggleModal('order-project-status-history-modal', true);
    if (flow) flow.innerHTML = '';

    try {
        const entries = adaptPartRequestStatusHistoryEntries(
            await fetchPartRequestStatusHistory(partRequestId)
        );
        if (typeof setProjectStatusHistoryContent === 'function') {
            setProjectStatusHistoryContent('project-status-history-flow', entries, 'flow');
        } else if (flow) {
            flow.innerHTML = '<p class="text-xs text-slate-500">Histórico indisponível.</p>';
        }
    } catch (error) {
        if (flow) {
            flow.innerHTML = `<p class="text-xs text-rose-700">${escapeHtml(error.message || 'Erro ao carregar histórico.')}</p>`;
        }
    }
}

async function updatePartRequestStatus(id, status, extraFields = {}) {
    const normalizedId = Number(id);
    if (!normalizedId) return;
    const now = new Date().toISOString();
    const payload = {
        status,
        updatedAt: now,
        updatedById: currentUser?.id || null,
        ...extraFields
    };
    const { error } = await supabaseClient
        .from('PartRequest')
        .update(payload)
        .eq('id', normalizedId);
    if (error) throw error;
}

async function transitionPartRequestStatus(record, targetStatus) {
    if (!record?.id || !targetStatus) return;
    if (!canActPartRequestWorkflow()) {
        alertAppDialog('Você não pode alterar o status desta peça.');
        return;
    }
    const current = normalizePartRequestStatus(record.status);
    const forward = getPartRequestForwardStatus(current);
    const back = getPartRequestBackwardStatus(current);
    const allowed = targetStatus === forward || targetStatus === back;
    if (!allowed) {
        alertAppDialog('Transição de status não permitida.');
        return;
    }
    if (!canTransitionPartRequestToStatus(record, targetStatus)) {
        alertAppDialog('Selecione um executor antes de marcar como Fabricando.');
        return;
    }
    const confirmMessage = targetStatus === back
        ? `Voltar esta peça para ${getPartRequestStatusLabel(targetStatus)}?`
        : `Marcar como ${getPartRequestStatusLabel(targetStatus)}?`;
    if (!(await confirmAppDialog(confirmMessage, { title: 'Status da peça' }))) return;

    const modalEl = document.getElementById('part-request-modal');
    const modalOpen = modalEl && !modalEl.classList.contains('hidden');

    const extraFields = {};
    const factoryEmployeeId = getPartRequestFactoryEmployeeId(record);
    if (factoryEmployeeId && (!record.factoryEmployeeId || Number(record.factoryEmployeeId) !== factoryEmployeeId)) {
        extraFields.factoryEmployeeId = factoryEmployeeId;
    }

    try {
        if (modalOpen) setPartRequestModalLoading(true, 'Atualizando status...');
        await updatePartRequestStatus(record.id, targetStatus, extraFields);
        if (modalOpen) {
            setPartRequestModalLoading(true, 'Atualizado!', 'success');
            await new Promise(resolve => setTimeout(resolve, 400));
            setPartRequestModalLoading(false);
            if (typeof partRequestDrawioDispose === 'function') partRequestDrawioDispose();
            toggleModal('part-request-modal', false);
        }
        await loadPartRequests({ silent: true });
    } catch (error) {
        if (modalOpen) setPartRequestModalLoading(false);
        const missing = /PartRequestStatusHistory|PartRequest_status_check|schema cache/i.test(error.message || '');
        alertAppDialog(missing ? `${error.message}. ${partRequestSqlHint()}` : `Erro ao atualizar status: ${error.message}`);
    }
}

function isPartRequestOwner(record = partRequestEditingRecord) {
    if (!record?.id) return true;
    if (typeof isAdmin === 'function' && isAdmin()) return true;
    const ownerId = Number(record.createdById ?? record.createdBy?.id);
    const userId = Number(currentUser?.id);
    if (!ownerId || !userId) return false;
    return ownerId === userId;
}

function canEditPartRequestDrawing(record = partRequestEditingRecord) {
    if (isPartRequestTempEditAnyStatusEnabled()) {
        if (!record?.id) return true;
        return isPartRequestOwner(record)
            || (typeof isAdmin === 'function' && isAdmin())
            || canActPartRequestWorkflow();
    }
    const status = record?.status || PART_REQUEST_STATUS_OPEN;
    if (status !== PART_REQUEST_STATUS_OPEN) return false;
    return isPartRequestOwner(record);
}

function getPartRequestClientIdForOrderFilter() {
    const clientId = Number(document.getElementById('part-request-client-id')?.value);
    return Number.isFinite(clientId) && clientId > 0 ? clientId : null;
}

function partRequestOrderMatchesClientFilter(order, clientId) {
    if (!clientId) return true;
    const orderClientId = Number(order?.clientId) || Number(order?.client?.id);
    return orderClientId === clientId;
}

function getPartRequestSelectedOrderCodeFromForm() {
    if (partRequestOrderCombobox?.getSelectedOrderCode) {
        const code = partRequestOrderCombobox.getSelectedOrderCode();
        if (code) return code;
    }
    const order = partRequestOrderCombobox?.getSelectedOrder?.();
    if (order?.orderCode) return String(order.orderCode).trim();
    return '';
}

async function ensurePartRequestOrderInComboboxCache(orderId) {
    const normalizedId = Number(orderId);
    if (!normalizedId || typeof fetchOrderSearchComboboxOrders !== 'function') return;

    const orders = await fetchOrderSearchComboboxOrders();
    if (orders.some(order => Number(order.id) === normalizedId)) return;

    const { data, error } = await supabaseClient
        .from('salesOrders')
        .select('id, orderCode, clientId, client:Client(id, name)')
        .eq('id', normalizedId)
        .maybeSingle();

    if (error || !data) return;
    if (typeof appendOrderSearchComboboxOrder === 'function') {
        appendOrderSearchComboboxOrder(data);
    }
}

function destroyPartRequestOrderCombobox() {
    if (partRequestOrderCombobox?.destroy) {
        partRequestOrderCombobox.destroy();
    }
    partRequestOrderCombobox = null;
}

function initPartRequestOrderCombobox(selectedOrderId = null, selectedOrderCode = '') {
    destroyPartRequestOrderCombobox();

    const wrap = document.getElementById('part-request-order-wrap');
    const input = document.getElementById('part-request-order-search');
    const list = document.getElementById('part-request-order-list');
    if (!wrap || !input || !list || typeof mountOrderSearchCombobox !== 'function') return;

    const canEditOrder = !isPartRequestExternalAssemblyLocked()
        && (!partRequestEditingRecord
            || canEditPartRequestClientOrder(partRequestEditingRecord)
            || canEditPartRequestMetadata(partRequestEditingRecord));
    input.disabled = !canEditOrder;
    input.readOnly = !canEditOrder;

    partRequestOrderCombobox = mountOrderSearchCombobox({
        wrap,
        input,
        list,
        selectedOrderId: selectedOrderId ? Number(selectedOrderId) : null,
        selectedOrderCode: selectedOrderCode || undefined,
        filterOrders: pool => {
            const clientId = getPartRequestClientIdForOrderFilter();
            if (!clientId) return pool;
            return (pool || []).filter(order => partRequestOrderMatchesClientFilter(order, clientId));
        },
        onSelect: order => {
            const hidden = document.getElementById('part-request-order-id');
            if (hidden) hidden.value = order?.id ? String(order.id) : '';
            if (order) {
                const lockedProjectId = isPartRequestExternalAssemblyLocked()
                    ? (getPartRequestExternalAssemblyLockedProjectId()
                        || Number(document.getElementById('part-request-order-project-id')?.value) || null)
                    : null;
                void applyPartRequestOrder({
                    id: order.id,
                    orderCode: order.orderCode,
                    clientId: order.clientId || order.client?.id,
                    client: order.client
                }, lockedProjectId);
            } else {
                clearPartRequestOrderProjectUi();
            }
            syncPartRequestClientClearButton(computePartRequestClientActionsLocked());
        },
        onClear: () => {
            const hidden = document.getElementById('part-request-order-id');
            if (hidden) hidden.value = '';
            clearPartRequestOrderProjectUi();
            syncPartRequestClientClearButton(computePartRequestClientActionsLocked());
        }
    });
}

function setPartRequestModalLoading(active, message = 'Processando...', status = 'loading') {
    partRequestModalOverlay?.setLoading(active, message, status);
}

function bumpPartRequestModalLayout() {
    const modal = document.getElementById('part-request-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    window.dispatchEvent(new Event('resize'));
}

function getPartRequestClientDisplayName(record) {
    const direct = String(record?.client?.name || '').trim();
    if (direct) return direct;
    const fromOrder = typeof getOrderClientName === 'function'
        ? String(getOrderClientName(record?.order) || '').trim()
        : '';
    return fromOrder || '—';
}

function bindPartRequestModalLayoutWatch() {
    if (partRequestModalLayoutBound) return;
    partRequestModalLayoutBound = true;
    window.addEventListener('orientationchange', () => {
        window.setTimeout(bumpPartRequestModalLayout, 120);
    });
}

function mapPartRequestInteractiveRow(record) {
    return {
        id: record?.id,
        record,
        pieceName: String(record?.pieceName || '').trim() || '—',
        description: String(record?.description || '').trim(),
        thicknessLabel: record?.thicknessMm != null ? `${record.thicknessMm} mm` : '—',
        material: String(record?.material || '').trim() || '—',
        orderCode: record?.order?.orderCode || '—',
        reasonName: getPartRequestReasonDisplayName(record) || '—',
        clientName: getPartRequestClientDisplayName(record),
        executorName: getPartRequestExecutorDisplayName(record),
        montadorName: record?.montador?.name || '—',
        deliveryDueLabel: formatPartRequestDeliveryDueLabel(record?.deliveryDueDate),
        status: record?.status || '',
        statusLabel: getPartRequestStatusLabel(record?.status),
        createdAt: record?.createdAt || null,
        createdLabel: typeof formatDateTime === 'function'
            ? formatDateTime(record?.createdAt)
            : (typeof formatDate === 'function' ? formatDate(record?.createdAt) : '—')
    };
}

function getRequisicoesPartRequestColumns() {
    const actionColumn = typeof getPendenciasInteractiveActionColumn === 'function'
        ? getPendenciasInteractiveActionColumn
        : (options) => ({
            key: 'action',
            label: options.label || 'Ação',
            type: 'action',
            align: options.align || 'right',
            render: options.render
        });

    return [
        {
            key: 'id',
            label: 'ID',
            thClass: 'w-[3.25rem] max-w-[3.25rem]',
            cellClass: 'p-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap w-[3.25rem] max-w-[3.25rem]'
        },
        { key: 'pieceName', label: 'Peça', cellClass: 'p-3 text-xs font-medium text-slate-900' },
        {
            key: 'orderCode',
            label: 'Pedido',
            thClass: 'w-[4.75rem] max-w-[4.75rem]',
            cellClass: 'p-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap w-[4.75rem] max-w-[4.75rem]'
        },
        { key: 'clientName', label: 'Cliente', cellClass: 'p-3 text-xs text-slate-700' },
        { key: 'reasonName', label: 'Motivo', cellClass: 'p-3 text-xs text-slate-600' },
        {
            key: 'deliveryDueLabel',
            label: 'Prazo entrega',
            sortKey: 'deliveryDueDate',
            cellClass: 'p-3 text-xs text-slate-600 whitespace-nowrap'
        },
        { key: 'montadorName', label: 'Montador', cellClass: 'p-3 text-xs text-slate-600' },
        { key: 'executorName', label: 'Executor', cellClass: 'p-3 text-xs text-slate-600' },
        {
            key: 'statusLabel',
            label: 'Status',
            sortKey: 'status',
            cellClass: 'p-3',
            render: row => renderPartRequestStatusBadge(row.status)
        },
        {
            key: 'createdLabel',
            label: 'Criado',
            sortKey: 'createdAt',
            cellClass: 'p-3 text-xs text-slate-600 whitespace-nowrap'
        },
        actionColumn({
            label: 'Ações',
            align: 'left',
            render: row => {
                const record = row.record || partRequestsCache.find(item => Number(item.id) === Number(row.id));
                const forwardStatusBtn = record ? renderPartRequestListForwardStatusButton(record) : '';
                return `<div class="flex flex-wrap gap-1.5 items-center">
                    ${forwardStatusBtn}
                    <button type="button" class="part-request-edit-btn text-[11px] font-medium text-indigo-700 hover:text-indigo-900" data-part-request-id="${row.id}">Abrir</button>
                    <button type="button" class="part-request-print-list-btn text-[11px] font-medium px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200" data-part-request-id="${row.id}">Imprimir</button>
                </div>`;
            }
        })
    ];
}

function shouldUseRequisicoesPartRequestMobileLayout() {
    if (typeof isMobileViewport === 'function' && isMobileViewport()) return true;
    if (typeof isTabletTouchViewport === 'function' && isTabletTouchViewport()) return true;
    return false;
}

function partRequestRowMatchesMobileSearch(row, queryNorm) {
    if (!queryNorm) return true;
    const haystack = typeof normalizeProgramacoesMobileSearchText === 'function'
        ? normalizeProgramacoesMobileSearchText([
            row.pieceName,
            row.orderCode,
            row.clientName,
            row.executorName,
            row.montadorName,
            row.material,
            row.thicknessLabel,
            row.deliveryDueLabel,
            row.statusLabel,
            row.id
        ].join(' '))
        : String([
            row.pieceName,
            row.orderCode,
            row.clientName,
            row.statusLabel,
            row.id
        ].join(' ')).toLowerCase();
    return haystack.includes(queryNorm);
}

function renderRequisicoesPartRequestMobileCard(row) {
    const detailFields = [
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Pedido', row.orderCode)
            : '',
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Cliente', row.clientName)
            : '',
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Prazo', row.deliveryDueLabel)
            : '',
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Executor', row.executorName)
            : '',
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Montador', row.montadorName)
            : '',
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Material', row.material)
            : '',
        typeof renderProgramacoesMobileInlineField === 'function'
            ? renderProgramacoesMobileInlineField('Espessura', row.thicknessLabel)
            : ''
    ].join('');

    const createdLine = row.createdLabel && row.createdLabel !== '—'
        ? `<p class="requisicoes-part-request-mobile__created text-[11px] text-slate-400 mt-1">${escapeHtml(row.createdLabel)}</p>`
        : '';

    const forwardStatusBtn = row.record ? renderPartRequestListForwardStatusButton(row.record) : '';
    const actionsHtml = `
        <div class="requisicoes-part-request-mobile__actions">
            ${forwardStatusBtn}
            <button type="button"
                class="part-request-edit-btn requisicoes-part-request-mobile__btn requisicoes-part-request-mobile__btn--primary"
                data-part-request-id="${Number(row.id)}">Abrir</button>
            <button type="button"
                class="part-request-print-list-btn requisicoes-part-request-mobile__btn"
                data-part-request-id="${Number(row.id)}">Imprimir</button>
        </div>
    `;

    return `
        <article class="programacoes-projects-mobile__card requisicoes-part-request-mobile__card" data-part-request-id="${Number(row.id)}">
            <div class="programacoes-projects-mobile__headline requisicoes-part-request-mobile__headline">
                <p class="programacoes-projects-mobile__order">
                    <span class="font-semibold text-slate-900">${escapeHtml(String(row.pieceName || '—'))}</span>
                    <span class="text-slate-300" aria-hidden="true">·</span>
                    <span class="font-mono text-slate-500">Nº ${escapeHtml(String(row.id || '—'))}</span>
                </p>
                <p class="programacoes-projects-mobile__client">
                    <span class="font-mono">${escapeHtml(String(row.orderCode || '—'))}</span>
                    <span class="text-slate-300" aria-hidden="true"> · </span>
                    ${escapeHtml(String(row.clientName || '—'))}
                </p>
                ${createdLine}
            </div>
            <div class="programacoes-projects-mobile__status">${renderPartRequestStatusBadge(row.status)}</div>
            <div class="programacoes-projects-mobile__details">${detailFields}</div>
            ${actionsHtml}
        </article>
    `;
}

function renderRequisicoesPartRequestMobileScreen(content, options = {}) {
    const rows = (partRequestsCache || []).map(mapPartRequestInteractiveRow);
    const headerActionsHtml = `
        <button type="button" id="btn-part-request-new"
            class="text-xs bg-slate-900 text-white px-4 py-2.5 rounded-lg font-medium hover:bg-slate-800 w-full sm:w-auto justify-center min-h-[2.75rem]">
            Nova solicitação
        </button>
    `;

    if (typeof renderProgramacoesMobileListScreen !== 'function') {
        renderPartRequestScreenDesktop(content, options);
        return;
    }

    renderProgramacoesMobileListScreen(content, {
        screenId: 'requisicoes-peca',
        title: 'Peça',
        subtitle: 'Solicitações de fabricação com desenho draw.io, material e vínculo ao pedido.',
        headerActionsHtml,
        rows,
        emptyMessage: 'Nenhuma solicitação de fabricação de peça.',
        searchPlaceholder: 'Buscar peça, pedido, cliente, executor, status…',
        rowMatchesSearch: partRequestRowMatchesMobileSearch,
        renderCard: renderRequisicoesPartRequestMobileCard,
        onScreenReady(screenContent) {
            screenContent.querySelector('.programacoes-projects-mobile__preview-hint')?.remove();
            if (!options.sqlError) return;
            const shell = screenContent.querySelector('.programacoes-projects-mobile');
            const header = shell?.querySelector('.p-4.border-b');
            if (!header) return;
            const hint = document.createElement('div');
            hint.id = 'part-request-sql-hint';
            hint.className = 'text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2';
            hint.textContent = options.sqlError;
            header.appendChild(hint);
        }
    });
}

function renderPartRequestScreenDesktop(content, options = {}) {
    if (!content) content = document.getElementById('requisicoes-content');
    if (!content) return;

    content.innerHTML = `
        <section class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="font-bold text-sm text-slate-900">Peça</h2>
                    <p class="text-xs text-slate-400 mt-0.5">Solicite a fabricação de uma peça avulsa: desenho (draw.io), espessura, material e vínculo ao pedido quando houver.</p>
                </div>
                <button type="button" id="btn-part-request-new" class="text-xs bg-slate-900 text-white px-4 py-2 rounded-lg font-medium hover:bg-slate-800">Nova solicitação</button>
            </div>
            <div id="part-request-sql-hint" class="${options.sqlError ? '' : 'hidden'} text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                ${escapeHtml(options.sqlError || '')}
            </div>
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div id="part-request-table-mount" class="p-0"></div>
            </div>
        </section>
    `;

    mountRequisicoesPartRequestTable(document.getElementById('part-request-table-mount'));
}

function mountRequisicoesPartRequestTable(container) {
    if (!container || typeof mountInteractiveTable !== 'function') return;
    mountInteractiveTable(container, {
        tableId: REQUISICOES_PART_REQUEST_TABLE_ID,
        rows: (partRequestsCache || []).map(mapPartRequestInteractiveRow),
        columns: getRequisicoesPartRequestColumns(),
        defaultSort: [],
        emptyMessage: 'Nenhuma solicitação de fabricação de peça.',
        filteredEmptyMessage: 'Nenhum registro com os filtros aplicados.',
        minWidth: '1040px'
    });
}

function renderPartRequestScreen(options = {}) {
    const content = document.getElementById('requisicoes-content');
    if (!content) return;

    if (shouldUseRequisicoesPartRequestMobileLayout()) {
        renderRequisicoesPartRequestMobileScreen(content, options);
        return;
    }

    renderPartRequestScreenDesktop(content, options);
}

function isRequisicoesPartRequestSectionActive() {
    const section = typeof requisicoesActiveSection !== 'undefined'
        ? requisicoesActiveSection
        : '';
    return section === 'parts' || section === 'part';
}

function bindPartRequestListLayoutWatch() {
    if (partRequestListLayoutBound) return;
    partRequestListLayoutBound = true;
    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
            if (!isRequisicoesPartRequestSectionActive()) return;
            if (typeof renderPartRequestScreen === 'function') {
                renderPartRequestScreen();
            }
        }, 200);
    });
}

function canUsePartRequestScreen() {
    return typeof canAccessRequisicoesPartRequest === 'function' && canAccessRequisicoesPartRequest();
}

async function fetchPartRequestRecordById(partRequestId) {
    const key = Number(partRequestId);
    if (!key) return null;

    let result = await supabaseClient
        .from('PartRequest')
        .select(PART_REQUEST_SELECT)
        .eq('id', key)
        .maybeSingle();

    if (result.error && /relationship|embed|FactoryEmployee|OrderProject|schema cache/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('PartRequest')
            .select(PART_REQUEST_SELECT_FALLBACK)
            .eq('id', key)
            .maybeSingle();
    }

    if (result.error) {
        console.warn('fetchPartRequestRecordById:', result.error);
        return null;
    }
    return result.data || null;
}

async function fetchPartRequestsByExternalAssemblyInspectionId(inspectionId) {
    const key = Number(inspectionId);
    if (!key) return { rows: [], missingColumn: false, error: null };

    let result = await supabaseClient
        .from('PartRequest')
        .select(PART_REQUEST_SELECT)
        .eq('externalAssemblyInspectionId', key)
        .order('id', { ascending: false });

    if (result.error && /relationship|embed|FactoryEmployee|OrderProject|externalAssemblyInspectionId|schema cache/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('PartRequest')
            .select(PART_REQUEST_SELECT_FALLBACK)
            .eq('externalAssemblyInspectionId', key)
            .order('id', { ascending: false });
    }

    if (result.error?.message?.includes('externalAssemblyInspectionId')) {
        return { rows: [], missingColumn: true, error: null };
    }
    if (result.error) {
        return { rows: [], missingColumn: false, error: result.error };
    }
    return { rows: result.data || [], missingColumn: false, error: null };
}

async function fetchPartRequestsByOrderProjectIds(orderProjectIds = []) {
    const ids = [...new Set((orderProjectIds || []).map(id => Number(id)).filter(id => id > 0))];
    if (!ids.length) return { rows: [], error: null };

    let result = await supabaseClient
        .from('PartRequest')
        .select(PART_REQUEST_SELECT)
        .in('orderProjectId', ids)
        .order('id', { ascending: false });

    if (result.error && /relationship|embed|FactoryEmployee|OrderProject|orderProjectId|schema cache/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('PartRequest')
            .select(PART_REQUEST_SELECT_FALLBACK)
            .in('orderProjectId', ids)
            .order('id', { ascending: false });
    }

    if (result.error) {
        return { rows: [], error: result.error };
    }
    return { rows: result.data || [], error: null };
}

async function openPartRequestFormFromExternalAssemblyInspection(draft = {}) {
    const reopenList = typeof draft.reopenList === 'function'
        ? draft.reopenList
        : (typeof openExternalAssemblyInspectionPartRequestsModal === 'function'
            ? () => openExternalAssemblyInspectionPartRequestsModal()
            : null);
    const vistoriaReasonId = await resolvePartRequestVistoriaReasonId().catch(() => null);
    partRequestExternalAssemblyContext = {
        externalAssemblyInspectionId: Number(draft.externalAssemblyInspectionId)
            || Number(draft.record?.externalAssemblyInspectionId)
            || null,
        partRequestReasonId: Number(draft.record?.partRequestReasonId)
            || vistoriaReasonId
            || null,
        partRequestReasonLabel: 'Vistoria',
        orderProjectId: Number(draft.orderProjectId)
            || Number(draft.record?.orderProjectId)
            || Number(draft.record?.orderProject?.id)
            || null,
        projectLabel: String(draft.projectLabel || '').trim()
            || getPartRequestOrderProjectLabelFromRecord(draft.record),
        reopenList
    };
    const { record, ...createDraft } = draft;
    if (reopenList) {
        toggleModal('eai-part-requests-modal', false);
    }
    await openPartRequestForm(record || null, record ? null : createDraft);
}

async function loadPartRequests(options = {}) {
    if (!canUsePartRequestScreen()) {
        alertAppDialog('Você não tem acesso à solicitação de peça.');
        if (typeof selectRequisicoesSection === 'function') selectRequisicoesSection('projects');
        return;
    }
    const content = document.getElementById('requisicoes-content');
    if (content && !options.silent) {
        content.innerHTML = '<p class="text-xs text-slate-400 text-center py-10">Carregando peças...</p>';
    }

    let result = await supabaseClient
        .from('PartRequest')
        .select(PART_REQUEST_SELECT)
        .order('id', { ascending: false });

    if (result.error && /relationship|embed|appUsers|FactoryEmployee|FactoryRole|CabinetMaker|Installer|OrderProject|partRequestReason|PurchaseReason|factoryEmployeeId|orderProjectId|deliveryDueDate|montadorId|schema cache/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('PartRequest')
            .select(PART_REQUEST_SELECT_FALLBACK)
            .order('id', { ascending: false });
    }

    if (result.error) {
        partRequestsCache = [];
        const missing = /PartRequest|schema cache|does not exist/i.test(result.error.message || '');
        renderPartRequestScreen({
            sqlError: missing ? `${partRequestSqlHint()} ${result.error.message}` : `Erro: ${result.error.message}`
        });
        return;
    }

    partRequestsCache = result.data || [];
    renderPartRequestScreen();
}

function resetPartRequestForm() {
    partRequestEditingId = null;
    partRequestEditingRecord = null;
    document.getElementById('part-request-form')?.reset();
    const clientId = document.getElementById('part-request-client-id');
    const orderId = document.getElementById('part-request-order-id');
    const orderSearch = document.getElementById('part-request-order-search');
    if (clientId) clientId.value = '';
    if (orderId) orderId.value = '';
    if (orderSearch) orderSearch.value = '';
    destroyPartRequestOrderCombobox();
    document.getElementById('part-request-modal-id')?.classList.add('hidden');
    const modalIdValue = document.getElementById('part-request-modal-id-value');
    if (modalIdValue) modalIdValue.textContent = '';
    document.getElementById('part-request-status-label').innerHTML =
        renderPartRequestStatusBadge(PART_REQUEST_STATUS_OPEN);
    const executorSelect = document.getElementById('part-request-executor-id');
    if (executorSelect) executorSelect.value = '';
    const montadorSelect = document.getElementById('part-request-montador-id');
    if (montadorSelect) montadorSelect.value = '';
    const deliveryInput = document.getElementById('part-request-delivery-due-date');
    if (deliveryInput) deliveryInput.value = '';
    const statusActions = document.getElementById('part-request-status-actions');
    if (statusActions) statusActions.innerHTML = '';
    document.getElementById('btn-part-request-status-history')?.classList.add('hidden');
    clearPartRequestOrderProjectUi();
    syncPartRequestReasonUi();
    void ensurePartRequestReasonSelectPopulated();
    syncPartRequestFormReadOnly(false);
    syncPartRequestPrintButton(null);
}

function syncPartRequestFormReadOnly(readOnly) {
    const ids = [
        'part-request-piece-name',
        'part-request-description',
        'part-request-thickness-mm',
        'part-request-material',
        'btn-part-request-client-picker',
        'btn-part-request-client-clear',
        'part-request-order-search',
        'btn-part-request-save',
        'btn-part-request-print',
        'part-request-executor-id',
        'part-request-montador-id',
        'part-request-delivery-due-date',
        'part-request-order-project-id',
        'part-request-reason-select'
    ];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (el.tagName === 'BUTTON') {
            if (id === 'btn-part-request-print') return;
            el.disabled = readOnly;
        } else {
            el.readOnly = readOnly;
            el.disabled = readOnly;
        }
    });
    const drawHost = document.getElementById('part-request-drawio-host');
    if (drawHost) {
        drawHost.classList.toggle('part-request-drawio-host--readonly', readOnly);
    }
    const executorSelect = document.getElementById('part-request-executor-id');
    if (executorSelect && partRequestEditingRecord) {
        executorSelect.disabled = readOnly && !canEditPartRequestExecutor(partRequestEditingRecord);
    }
    const montadorSelect = document.getElementById('part-request-montador-id');
    if (montadorSelect && partRequestEditingRecord) {
        montadorSelect.disabled = readOnly && !canEditPartRequestMontador(partRequestEditingRecord);
    }
    const deliveryInput = document.getElementById('part-request-delivery-due-date');
    if (deliveryInput && partRequestEditingRecord) {
        const metaEditable = canEditPartRequestMetadata(partRequestEditingRecord);
        deliveryInput.disabled = readOnly || !metaEditable;
        deliveryInput.readOnly = readOnly || !metaEditable;
    }
    const lockedEai = isPartRequestExternalAssemblyLocked();
    const clientOrderEditable = !lockedEai && (
        !partRequestEditingRecord
        || canEditPartRequestClientOrder(partRequestEditingRecord)
        || canEditPartRequestMetadata(partRequestEditingRecord)
    );
    const clientPicker = document.getElementById('btn-part-request-client-picker');
    const clientActionsLocked = computePartRequestClientActionsLocked();
    if (clientPicker) {
        clientPicker.disabled = lockedEai || (partRequestEditingRecord ? clientActionsLocked : false);
    }
    syncPartRequestClientClearButton(clientActionsLocked);
    const orderSearch = document.getElementById('part-request-order-search');
    if (orderSearch) {
        const orderLocked = lockedEai || (partRequestEditingRecord && (readOnly || !clientOrderEditable));
        orderSearch.disabled = orderLocked;
        orderSearch.readOnly = orderLocked;
        if (orderLocked) {
            orderSearch.classList.add('bg-slate-50', 'text-slate-700');
        } else {
            orderSearch.classList.remove('bg-slate-50', 'text-slate-700');
        }
    }
    const projectSelect = document.getElementById('part-request-order-project-id');
    if (projectSelect) {
        const projectLocked = lockedEai || (partRequestEditingRecord && (readOnly || !clientOrderEditable));
        projectSelect.disabled = projectLocked;
        if (projectLocked) {
            projectSelect.classList.add('bg-slate-50', 'text-slate-700');
        } else {
            projectSelect.classList.remove('bg-slate-50', 'text-slate-700');
        }
    }
    syncPartRequestModalChrome(partRequestEditingRecord);
    syncPartRequestPrintButton(partRequestEditingRecord);
}

function resolvePartRequestOrderIdFromForm() {
    const fromHidden = Number(document.getElementById('part-request-order-id')?.value);
    if (Number.isFinite(fromHidden) && fromHidden > 0) return fromHidden;
    const selected = partRequestOrderCombobox?.getSelectedOrder?.();
    const fromCombobox = Number(selected?.id);
    return Number.isFinite(fromCombobox) && fromCombobox > 0 ? fromCombobox : null;
}

function resolvePartRequestClientIdFromForm() {
    const fromHidden = Number(document.getElementById('part-request-client-id')?.value);
    if (Number.isFinite(fromHidden) && fromHidden > 0) return fromHidden;
    const selected = partRequestOrderCombobox?.getSelectedOrder?.();
    const fromOrder = Number(selected?.clientId) || Number(selected?.client?.id);
    if (Number.isFinite(fromOrder) && fromOrder > 0) return fromOrder;
    return null;
}

async function collectPartRequestFormMeta() {
    const pieceName = document.getElementById('part-request-piece-name')?.value.trim() || '';
    const description = document.getElementById('part-request-description')?.value.trim() || '';
    const thicknessRaw = document.getElementById('part-request-thickness-mm')?.value.trim() || '';
    const material = document.getElementById('part-request-material')?.value.trim() || '';
    let clientId = resolvePartRequestClientIdFromForm();
    const orderId = resolvePartRequestOrderIdFromForm();
    if (!clientId && orderId) {
        const selected = partRequestOrderCombobox?.getSelectedOrder?.();
        if (selected && Number(selected.id) === Number(orderId)) {
            const fromOrder = Number(selected.clientId) || Number(selected.client?.id);
            if (Number.isFinite(fromOrder) && fromOrder > 0) clientId = fromOrder;
        }
        if (!clientId && partRequestEditingRecord?.order) {
            const fromEmbed = Number(partRequestEditingRecord.order.clientId)
                || Number(partRequestEditingRecord.order.client?.id);
            if (Number.isFinite(fromEmbed) && fromEmbed > 0) clientId = fromEmbed;
        }
    }
    const orderProjectRaw = document.getElementById('part-request-order-project-id')?.value || '';
    const orderProjectId = orderProjectRaw ? Number(orderProjectRaw) : null;
    const factoryEmployeeRaw = document.getElementById('part-request-executor-id')?.value || '';
    const factoryEmployeeId = factoryEmployeeRaw ? Number(factoryEmployeeRaw) : null;
    const montadorRaw = document.getElementById('part-request-montador-id')?.value || '';
    const montadorId = montadorRaw ? Number(montadorRaw) : null;
    const deliveryDueDate = fromPartRequestDateInputValue(
        document.getElementById('part-request-delivery-due-date')?.value
    );
    const partRequestReasonId = resolvePartRequestReasonIdFromForm();

    const metadataEditable = !partRequestEditingRecord || canEditPartRequestMetadata(partRequestEditingRecord);
    if (metadataEditable && !pieceName) {
        alertAppDialog('Informe o nome da peça.');
        return null;
    }
    if (metadataEditable && !isPartRequestExternalAssemblyLocked() && !partRequestReasonId) {
        alertAppDialog('Selecione o motivo da requisição.');
        return null;
    }

    let thicknessMm = null;
    if (metadataEditable && thicknessRaw) {
        thicknessMm = Number(thicknessRaw.replace(',', '.'));
        if (!Number.isFinite(thicknessMm) || thicknessMm <= 0) {
            alertAppDialog('Espessura inválida (use mm).');
            return null;
        }
    }

    const base = {
        pieceName,
        description,
        thicknessMm,
        material: material || null,
        clientId,
        orderId,
        orderProjectId: orderId && Number.isFinite(orderProjectId) ? orderProjectId : null,
        factoryEmployeeId: Number.isFinite(factoryEmployeeId) ? factoryEmployeeId : null,
        montadorId: Number.isFinite(montadorId) ? montadorId : null,
        deliveryDueDate,
        partRequestReasonId
    };

    if (partRequestEditingRecord && !canEditPartRequestMetadata(partRequestEditingRecord)) {
        const partial = {
            factoryEmployeeId: base.factoryEmployeeId,
            montadorId: base.montadorId
        };
        if (canEditPartRequestClientOrder(partRequestEditingRecord)) {
            partial.clientId = clientId;
            partial.orderId = orderId;
            partial.orderProjectId = base.orderProjectId;
        }
        return partial;
    }

    let drawingJson = null;
    try {
        if (typeof partRequestDrawioGetDocumentPayload !== 'function') {
            throw new Error('Editor draw.io indisponível.');
        }
        drawingJson = await partRequestDrawioGetDocumentPayload();
    } catch (error) {
        alertAppDialog(`Não foi possível exportar o desenho: ${error.message}`);
        return null;
    }

    return { ...base, drawingJson };
}

function hasPartRequestOrderSelected() {
    const orderId = Number(document.getElementById('part-request-order-id')?.value);
    if (Number.isFinite(orderId) && orderId > 0) return true;
    return Boolean(partRequestOrderCombobox?.getSelectedOrder?.());
}

function computePartRequestClientActionsLocked() {
    if (isPartRequestExternalAssemblyLocked()) return true;
    if (!partRequestEditingRecord) return false;
    const readOnly = !canEditPartRequestDrawing(partRequestEditingRecord);
    const clientOrderEditable = canEditPartRequestClientOrder(partRequestEditingRecord)
        || canEditPartRequestMetadata(partRequestEditingRecord);
    return readOnly || !clientOrderEditable;
}

function syncPartRequestClientClearButton(clientActionsLocked = false) {
    const clientClearBtn = document.getElementById('btn-part-request-client-clear');
    if (!clientClearBtn) return;
    const orderFilled = hasPartRequestOrderSelected();
    clientClearBtn.disabled = clientActionsLocked || orderFilled;
    clientClearBtn.title = orderFilled
        ? 'Remova ou troque o pedido antes de limpar o cliente'
        : 'Limpar cliente';
}

function clearPartRequestClient() {
    if (isPartRequestExternalAssemblyLocked()) return;
    if (hasPartRequestOrderSelected()) {
        alertAppDialog('Limpe ou altere o pedido antes de remover o cliente.');
        return;
    }
    setPartRequestClient(null);
    if (partRequestOrderCombobox?.reloadOrders) {
        void partRequestOrderCombobox.reloadOrders();
    }
}

function setPartRequestClient(client) {
    const nameInput = document.getElementById('part-request-client-name');
    const idInput = document.getElementById('part-request-client-id');
    if (nameInput) nameInput.value = client?.name || '';
    if (idInput) idInput.value = client?.id ? String(client.id) : '';

    const selected = partRequestOrderCombobox?.getSelectedOrder?.();
    const clientId = client?.id ? Number(client.id) : null;
    if (selected && clientId && !partRequestOrderMatchesClientFilter(selected, clientId)) {
        partRequestOrderCombobox?.clear?.();
        const orderIdInput = document.getElementById('part-request-order-id');
        if (orderIdInput) orderIdInput.value = '';
        clearPartRequestOrderProjectUi();
    }
}

async function applyPartRequestOrder(order, selectedProjectId = null) {
    if (!order) return;
    const orderIdInput = document.getElementById('part-request-order-id');
    const previousOrderId = Number(orderIdInput?.value) || null;
    const nextOrderId = order.id ? Number(order.id) : null;
    if (orderIdInput) orderIdInput.value = nextOrderId ? String(nextOrderId) : '';
    const resolvedClientId = order.clientId || order.client?.id || null;
    const resolvedClientName = order.client?.name
        || (typeof getOrderClientName === 'function' ? getOrderClientName(order) : '')
        || '';
    if (resolvedClientId || resolvedClientName) {
        setPartRequestClient({ id: resolvedClientId, name: resolvedClientName });
    }
    if (!nextOrderId) {
        clearPartRequestOrderProjectUi();
        return;
    }
    const explicitProjectId = selectedProjectId != null ? Number(selectedProjectId) : null;
    const keepProjectId = explicitProjectId
        ? explicitProjectId
        : (previousOrderId === nextOrderId
            ? Number(document.getElementById('part-request-order-project-id')?.value) || null
            : null);
    await refreshPartRequestOrderProjects(nextOrderId, keepProjectId);
}

async function openPartRequestForm(record = null, createDraft = null) {
    if (!canUsePartRequestScreen()) {
        alertAppDialog('Você não tem acesso à solicitação de peça.');
        return;
    }
    resetPartRequestForm();
    await ensurePartRequestReasonSelectPopulated(record);
    const title = document.getElementById('part-request-modal-title');
    if (title) title.textContent = record
        ? 'Editar solicitação de fabricação'
        : 'Solicitação de fabricação — peça com defeito';

    const modalIdRow = document.getElementById('part-request-modal-id');
    const modalIdValue = document.getElementById('part-request-modal-id-value');
    if (record?.id) {
        modalIdRow?.classList.remove('hidden');
        if (modalIdValue) modalIdValue.textContent = String(record.id);
    } else {
        modalIdRow?.classList.add('hidden');
        if (modalIdValue) modalIdValue.textContent = '';
    }

    const readOnly = record && !canEditPartRequestDrawing(record);
    await Promise.all([
        ensurePartRequestExecutorOptions(record?.factoryEmployeeId || record?.factoryEmployee?.id),
        ensurePartRequestMontadorOptions(record?.montadorId || record?.montador?.id)
    ]);
    if (record) {
        partRequestEditingId = Number(record.id);
        partRequestEditingRecord = record;
        document.getElementById('part-request-piece-name').value = record.pieceName || '';
        document.getElementById('part-request-description').value = record.description || '';
        if (record.thicknessMm != null) {
            document.getElementById('part-request-thickness-mm').value = String(record.thicknessMm);
        }
        document.getElementById('part-request-material').value = record.material || '';
        syncPartRequestExecutorField(record);
        syncPartRequestMontadorField(record);
        syncPartRequestDeliveryDueField(record);
        const clientIdForForm = record.clientId
            || record.order?.clientId
            || record.order?.client?.id
            || null;
        const clientNameForForm = getPartRequestClientDisplayName(record);
        if (clientIdForForm || clientNameForForm !== '—') {
            setPartRequestClient({
                id: clientIdForForm,
                name: record.client?.name || record.order?.client?.name || clientNameForForm
            });
        }
        if (record.orderId) {
            await ensurePartRequestOrderInComboboxCache(record.orderId);
            await applyPartRequestOrder({
                id: record.orderId,
                orderCode: record.order?.orderCode,
                clientId: clientIdForForm,
                client: record.client || record.order?.client
            }, record.orderProjectId || record.orderProject?.id);
            initPartRequestOrderCombobox(record.orderId, record.order?.orderCode || '');
        } else {
            clearPartRequestOrderProjectUi();
            initPartRequestOrderCombobox();
        }
    } else if (createDraft?.orderId) {
        const clientId = Number(createDraft.clientId) || null;
        const clientName = String(createDraft.clientName || '').trim();
        if (clientId || clientName) {
            setPartRequestClient({ id: clientId, name: clientName });
        }
        await ensurePartRequestOrderInComboboxCache(createDraft.orderId);
        const draftProjectId = Number(createDraft.orderProjectId)
            || getPartRequestExternalAssemblyLockedProjectId()
            || null;
        await applyPartRequestOrder({
            id: createDraft.orderId,
            orderCode: createDraft.orderCode,
            clientId,
            client: clientId ? { id: clientId, name: clientName } : null
        }, draftProjectId);
        initPartRequestOrderCombobox(createDraft.orderId, createDraft.orderCode || '');
        if (isPartRequestExternalAssemblyLocked() && draftProjectId) {
            await refreshPartRequestOrderProjects(createDraft.orderId, draftProjectId);
        }
    } else {
        initPartRequestOrderCombobox();
    }

    syncPartRequestReasonUi(record, createDraft);
    if (isPartRequestExternalAssemblyLocked() && !partRequestExternalAssemblyContext?.partRequestReasonId) {
        const vistoriaReasonId = await resolvePartRequestVistoriaReasonId().catch(() => null);
        if (vistoriaReasonId && partRequestExternalAssemblyContext) {
            partRequestExternalAssemblyContext.partRequestReasonId = vistoriaReasonId;
        }
        syncPartRequestReasonUi(record, createDraft);
    }

    toggleModal('part-request-modal', true);
    syncPartRequestModalChrome(record);

    const xml = typeof partRequestDrawioExtractXmlFromRecord === 'function'
        ? partRequestDrawioExtractXmlFromRecord(record)
        : null;
    const legacyFabric = record?.drawingJson
        && (record.drawingJson.fabric || record.drawingJson.engine === 'fabric');
    if (legacyFabric) {
        alertAppDialog('Desenho antigo (Fabric). Abra em branco ou redesenhe no draw.io.', {
            variant: 'warning',
            title: 'Aviso'
        });
    }

    requestAnimationFrame(() => {
        const ok = typeof partRequestDrawioInit === 'function' && partRequestDrawioInit({
            xml,
            readOnly
        });
        if (!ok) {
            alertAppDialog('Editor draw.io indisponível.', { variant: 'warning', title: 'Aviso' });
            return;
        }
        syncPartRequestFormReadOnly(readOnly);
        bumpPartRequestModalLayout();
        window.setTimeout(bumpPartRequestModalLayout, 200);
    });
}

async function savePartRequest(event) {
    event.preventDefault();
    const canFullEdit = !partRequestEditingRecord || canEditPartRequestMetadata(partRequestEditingRecord);
    const canExecutor = partRequestEditingRecord && canEditPartRequestExecutor(partRequestEditingRecord);
    const canMontador = partRequestEditingRecord && canEditPartRequestMontador(partRequestEditingRecord);
    const canClientOrder = partRequestEditingRecord && canEditPartRequestClientOrder(partRequestEditingRecord);
    if (partRequestEditingRecord && !canFullEdit && !canExecutor && !canMontador && !canClientOrder) {
        alertAppDialog('Esta requisição não pode ser alterada.');
        return;
    }

    const payload = await collectPartRequestFormMeta();
    if (!payload) return;

    if (isPartRequestExternalAssemblyLocked() && partRequestEditingId) {
        delete payload.clientId;
        delete payload.orderId;
        delete payload.orderProjectId;
    }

    const now = new Date().toISOString();
    const userId = currentUser?.id || null;

    try {
        setPartRequestModalLoading(true, 'Salvando...');
        let savedId = partRequestEditingId;

        if (partRequestEditingId) {
            const updatePayload = {
                ...payload,
                updatedAt: now,
                updatedById: userId
            };
            const { error } = await supabaseClient
                .from('PartRequest')
                .update(updatePayload)
                .eq('id', partRequestEditingId);
            if (error) throw error;
        } else {
            const insertRow = {
                ...payload,
                status: PART_REQUEST_STATUS_OPEN,
                trackingCode: typeof generatePartRequestTrackingCode === 'function'
                    ? generatePartRequestTrackingCode()
                    : null,
                createdAt: now,
                updatedAt: now,
                createdById: userId,
                updatedById: userId
            };
            const inspectionId = Number(partRequestExternalAssemblyContext?.externalAssemblyInspectionId);
            if (inspectionId > 0) {
                insertRow.externalAssemblyInspectionId = inspectionId;
            }
            if (payload.partRequestReasonId) {
                insertRow.partRequestReasonId = payload.partRequestReasonId;
            } else if (inspectionId > 0) {
                const vistoriaReasonId = await resolvePartRequestVistoriaReasonId().catch(() => null);
                if (vistoriaReasonId) insertRow.partRequestReasonId = vistoriaReasonId;
            }
            let insertResult = await supabaseClient
                .from('PartRequest')
                .insert(insertRow)
                .select('id')
                .single();
            if (insertResult.error?.message?.includes('externalAssemblyInspectionId')) {
                throw new Error(`Coluna externalAssemblyInspectionId ausente. ${partRequestSqlHint()}`);
            }
            if (insertResult.error?.message?.includes('partRequestReasonId')) {
                delete insertRow.partRequestReasonId;
                insertResult = await supabaseClient
                    .from('PartRequest')
                    .insert(insertRow)
                    .select('id')
                    .single();
            }
            if (insertResult.error?.message?.includes('trackingCode')) {
                delete insertRow.trackingCode;
                insertResult = await supabaseClient
                    .from('PartRequest')
                    .insert(insertRow)
                    .select('id')
                    .single();
            }
            if (insertResult.error?.message?.includes('trackingCode')) {
                throw new Error(`Coluna trackingCode ausente. ${partRequestSqlHint()}`);
            }
            const { data: created, error } = insertResult;
            if (error) throw error;
            savedId = created.id;
        }

        setPartRequestModalLoading(true, 'Salvo!', 'success');
        await new Promise(resolve => setTimeout(resolve, 600));
        setPartRequestModalLoading(false);
        if (typeof partRequestDrawioAckSaved === 'function') partRequestDrawioAckSaved();
        if (typeof partRequestDrawioDispose === 'function') partRequestDrawioDispose();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        toggleModal('part-request-modal', false);
        const eaiCtx = partRequestExternalAssemblyContext;
        partRequestExternalAssemblyContext = null;
        if (eaiCtx?.reopenList) {
            await eaiCtx.reopenList();
            return;
        }
        await loadPartRequests({ silent: true });
    } catch (error) {
        setPartRequestModalLoading(false);
        const missing = /PartRequest|factoryEmployeeId|orderProjectId|deliveryDueDate|montadorId|schema cache|does not exist/i.test(error.message || '');
        alertAppDialog(missing ? `${error.message}. ${partRequestSqlHint()}` : `Erro ao salvar: ${error.message}`);
    }
}

function buildPartRequestPrintMeta(record = null) {
    const fromRecord = Boolean(record?.id);
    const meta = {
        requestId: resolvePartRequestPrintId(record),
        pieceName: fromRecord
            ? record.pieceName
            : (document.getElementById('part-request-piece-name')?.value.trim() || ''),
        statusLabel: fromRecord
            ? getPartRequestStatusLabel(record.status)
            : getPartRequestStatusLabel(partRequestEditingRecord?.status || PART_REQUEST_STATUS_OPEN),
        clientName: fromRecord
            ? getPartRequestClientDisplayName(record)
            : (document.getElementById('part-request-client-name')?.value.trim() || ''),
        orderCode: fromRecord
            ? (record.order?.orderCode || '')
            : getPartRequestSelectedOrderCodeFromForm(),
        thicknessMm: fromRecord
            ? record.thicknessMm
            : document.getElementById('part-request-thickness-mm')?.value.trim(),
        material: fromRecord
            ? record.material
            : document.getElementById('part-request-material')?.value.trim(),
        description: fromRecord
            ? record.description
            : document.getElementById('part-request-description')?.value.trim(),
        createdLabel: fromRecord && record.createdAt && typeof formatDateTime === 'function'
            ? formatDateTime(record.createdAt)
            : (fromRecord && record.createdAt && typeof formatDate === 'function'
                ? formatDate(record.createdAt)
                : '—'),
        createdByName: fromRecord
            ? (record.createdBy?.name || '—')
            : (currentUser?.name || '—'),
        executorName: fromRecord
            ? getPartRequestExecutorDisplayName(record)
            : '',
        montadorName: fromRecord ? (record.montador?.name || '') : '',
        deliveryDueLabel: fromRecord
            ? formatPartRequestDeliveryDueLabel(record.deliveryDueDate)
            : formatPartRequestDeliveryDueLabel(
                fromPartRequestDateInputValue(document.getElementById('part-request-delivery-due-date')?.value)
            ),
        projectLabel: fromRecord
            ? getPartRequestOrderProjectLabelFromRecord(record)
            : '',
        projectCabinetMakerName: fromRecord
            ? getPartRequestProjectCabinetMakerNameFromRecord(record)
            : '',
        trackingCode: fromRecord
            ? normalizeScannableTrackingCode(record.trackingCode)
            : normalizeScannableTrackingCode(partRequestEditingRecord?.trackingCode)
    };
    const executorSelect = document.getElementById('part-request-executor-id');
    const executorOption = executorSelect?.selectedOptions?.[0];
    if (!meta.executorName && executorOption?.value) {
        meta.executorName = executorOption.textContent?.trim() || '';
    }
    const montadorSelect = document.getElementById('part-request-montador-id');
    const montadorOption = montadorSelect?.selectedOptions?.[0];
    const projectSelect = document.getElementById('part-request-order-project-id');
    const projectOption = projectSelect?.selectedOptions?.[0];
    if (!meta.projectLabel && projectOption?.value) {
        meta.projectLabel = projectOption.textContent?.trim() || '';
    }
    if (!meta.projectCabinetMakerName) {
        meta.projectCabinetMakerName = getPartRequestProjectCabinetMakerNameFromRecord() || '';
    }
    if (!meta.montadorName && montadorOption?.value) {
        meta.montadorName = montadorOption.textContent?.trim() || '';
    }
    if (!meta.requestId) {
        meta.requestId = resolvePartRequestPrintId(record);
    }
    return meta;
}

async function printPartRequestFromRecord(record) {
    try {
        await ensurePartRequestTrackingCode(record);
    } catch (error) {
        alertAppDialog(`Não foi possível gerar o código da requisição: ${error.message}`);
        return;
    }
    const xml = typeof partRequestDrawioExtractXmlFromRecord === 'function'
        ? partRequestDrawioExtractXmlFromRecord(record)
        : null;
    if (!xml) {
        alertAppDialog('Requisição sem desenho draw.io (ou formato antigo).');
        return;
    }
    await partRequestDrawioPrintWithXml(xml, buildPartRequestPrintMeta(record));
}

async function printPartRequestFromForm() {
    if (!canPrintPartRequestFromModal()) {
        alertAppDialog('Salve a solicitação antes de imprimir.', { variant: 'warning', title: 'Aviso' });
        return;
    }
    const printRecord = partRequestEditingRecord
        || (partRequestEditingId ? { id: partRequestEditingId } : null);
    if (printRecord?.id) {
        try {
            await ensurePartRequestTrackingCode(printRecord);
        } catch (error) {
            alertAppDialog(`Não foi possível gerar o código da requisição: ${error.message}`);
            return;
        }
    }
    const meta = buildPartRequestPrintMeta(printRecord);
    try {
        setPartRequestModalLoading(true, 'Gerando impressão...');
        const png = await partRequestDrawioExportPng();
        await printPartRequestDrawingPage(meta, png);
    } catch (error) {
        alertAppDialog(`Erro ao imprimir: ${error.message}`);
    } finally {
        setPartRequestModalLoading(false);
    }
}

function bindPartRequestEvents() {
    if (partRequestEventsBound) return;
    partRequestEventsBound = true;
    bindPartRequestModalLayoutWatch();
    bindPartRequestListLayoutWatch();

    document.getElementById('requisicoes-content')?.addEventListener('click', event => {
        if (event.target.closest('#btn-part-request-new')) {
            openPartRequestForm();
            return;
        }
        const editBtn = event.target.closest('.part-request-edit-btn');
        if (editBtn) {
            const record = partRequestsCache.find(item => Number(item.id) === Number(editBtn.dataset.partRequestId));
            if (record) openPartRequestForm(record);
            return;
        }
        const printBtn = event.target.closest('.part-request-print-list-btn');
        if (printBtn) {
            const record = partRequestsCache.find(item => Number(item.id) === Number(printBtn.dataset.partRequestId));
            if (record) void printPartRequestFromRecord(record);
            return;
        }
        const statusBtn = event.target.closest('.part-request-status-forward-btn, .part-request-status-back-btn');
        if (statusBtn) {
            const record = partRequestsCache.find(
                item => Number(item.id) === Number(statusBtn.dataset.partRequestId)
            );
            const targetStatus = statusBtn.dataset.partRequestTargetStatus;
            if (record && targetStatus) {
                void transitionPartRequestStatus(record, targetStatus);
            }
        }
    });

    document.getElementById('part-request-form')?.addEventListener('submit', savePartRequest);
    document.getElementById('part-request-status-actions')?.addEventListener('click', event => {
        const statusBtn = event.target.closest('.part-request-status-forward-btn, .part-request-status-back-btn');
        if (!statusBtn || !partRequestEditingRecord) return;
        const targetStatus = statusBtn.dataset.partRequestTargetStatus;
        if (targetStatus) void transitionPartRequestStatus(partRequestEditingRecord, targetStatus);
    });
    document.getElementById('btn-part-request-close')?.addEventListener('click', () => {
        const eaiCtx = partRequestExternalAssemblyContext;
        partRequestExternalAssemblyContext = null;
        destroyPartRequestOrderCombobox();
        if (typeof partRequestDrawioDispose === 'function') {
            partRequestDrawioDispose('part-request-drawio-host', { clearModified: false });
        }
        toggleModal('part-request-modal', false);
        if (eaiCtx?.reopenList) void eaiCtx.reopenList();
    });
    document.getElementById('btn-part-request-print')?.addEventListener('click', () => {
        void printPartRequestFromForm();
    });
    document.getElementById('btn-part-request-status-history')?.addEventListener('click', () => {
        if (partRequestEditingRecord) void openPartRequestStatusHistoryModal(partRequestEditingRecord);
    });
    ['btn-close-project-status-history', 'btn-close-project-status-history-footer'].forEach(id => {
        document.getElementById(id)?.addEventListener('click', resetProjectStatusHistoryModalZIndex);
    });
    document.getElementById('part-request-order-project-id')?.addEventListener('change', () => {
        syncPartRequestOrderProjectSelection();
    });
    document.getElementById('part-request-executor-id')?.addEventListener('change', () => {
        if (partRequestEditingRecord) renderPartRequestModalStatusActions(partRequestEditingRecord);
    });
    document.getElementById('part-request-montador-id')?.addEventListener('change', () => {
        if (partRequestEditingRecord) renderPartRequestModalStatusActions(partRequestEditingRecord);
    });
    document.getElementById('btn-part-request-client-picker')?.addEventListener('click', () => {
        if (typeof openClientePickerModal !== 'function') return;
        if (partRequestEditingRecord && !canEditPartRequestClientOrder(partRequestEditingRecord)) return;
        openClientePickerModal(client => {
            setPartRequestClient(client);
            if (partRequestOrderCombobox?.reloadOrders) {
                void partRequestOrderCombobox.reloadOrders();
            }
        });
    });
    document.getElementById('btn-part-request-client-clear')?.addEventListener('click', () => {
        if (partRequestEditingRecord && !canEditPartRequestClientOrder(partRequestEditingRecord)) return;
        clearPartRequestClient();
    });
}

window.loadPartRequests = loadPartRequests;
window.openPartRequestForm = openPartRequestForm;
window.fetchPartRequestsByOrderProjectIds = fetchPartRequestsByOrderProjectIds;
window.fetchPartRequestsByExternalAssemblyInspectionId = fetchPartRequestsByExternalAssemblyInspectionId;
window.fetchPartRequestRecordById = fetchPartRequestRecordById;
window.openPartRequestFormFromExternalAssemblyInspection = openPartRequestFormFromExternalAssemblyInspection;
window.isPartRequestOriginLinkedRow = isPartRequestOriginLinkedRow;
window.bindPartRequestEvents = bindPartRequestEvents;
window.openPartRequestStatusHistoryModal = openPartRequestStatusHistoryModal;
