const ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST = 'AwaitingRequest';
const ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST_LABEL = 'Aguardando Requisição';
const ORDER_PROJECT_SUBSTATUS_TECHNICAL_STATUS = 'Projeto Técnico';
const ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING = 'InternalAssemblyAwaiting';
const ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING_LABEL = 'Aguardando';
const ORDER_PROJECT_SUBSTATUS_MONTAGEM_INTERNA_STATUS = 'Montagem Interna';
const ORDER_PROJECT_SUBSTATUS_MONTAGEM_EXTERNA_STATUS = 'Montagem Externa';
const ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS = 'Em Produção';

const ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS = [
    { kind: 'ExternalAssemblyConstructionPending', label: 'Pendências de obra' }
];

const ORDER_PROJECT_PRODUCTION_SUBSTATUS_DEFINITIONS = [
    { kind: 'ProductionAwaitingMaterial', label: 'Ag. Material' },
    { kind: 'ProductionBeneficiamento', label: 'Beneficiamento' },
    { kind: 'ProductionAwaitingInternalAssembly', label: 'Ag. Mont. Int.' }
];

const ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_ACTIVE_KINDS = [
    'ProductionAwaitingMaterial',
    'ProductionBeneficiamento'
];

const ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_LIST_KINDS = [
    ...ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_ACTIVE_KINDS,
    'ProductionAwaitingInternalAssembly'
];

const ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS = [
    { kind: 'InternalAssemblyPainting', label: 'Pintura' },
    { kind: 'InternalAssemblyMetalwork', label: 'Serralheria' },
    { kind: 'InternalAssemblyUpholstery', label: 'Estofado' },
    { kind: 'InternalAssemblyGlass', label: 'Vidros' },
    { kind: 'InternalAssemblyAwaitingHardware', label: 'Aguardando Ferragens' }
];

const ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_LEGACY = [
    { kind: ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING, label: ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING_LABEL }
];

function getOrderProjectInternalAssemblySubstatusKindList() {
    return [
        ...ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS.map(item => item.kind),
        ...ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_LEGACY.map(item => item.kind)
    ];
}

function getOrderProjectInternalAssemblySubstatusLabel(kind) {
    const all = [...ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS, ...ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_LEGACY];
    const match = all.find(item => item.kind === kind);
    return match?.label || kind || 'Substatus';
}

function isOrderProjectInternalAssemblySubstatusKind(kind) {
    return getOrderProjectInternalAssemblySubstatusKindList().includes(kind);
}

function getOrderProjectExternalAssemblySubstatusKindList() {
    return ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS.map(item => item.kind);
}

function getOrderProjectExternalAssemblySubstatusLabel(kind) {
    const match = ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS.find(item => item.kind === kind);
    return match?.label || kind || 'Substatus';
}

function isOrderProjectExternalAssemblySubstatusKind(kind) {
    return getOrderProjectExternalAssemblySubstatusKindList().includes(kind);
}

function getOrderProjectProductionSubstatusKindList() {
    return ORDER_PROJECT_PRODUCTION_SUBSTATUS_DEFINITIONS.map(item => item.kind);
}

function getOrderProjectProductionSubstatusLabel(kind) {
    const match = ORDER_PROJECT_PRODUCTION_SUBSTATUS_DEFINITIONS.find(item => item.kind === kind);
    return match?.label || kind || 'Substatus';
}

function isOrderProjectProductionSubstatusKind(kind) {
    return getOrderProjectProductionSubstatusKindList().includes(kind);
}

function getNextOrderProjectProductionSubstatusKind(currentKind) {
    if (currentKind === 'ProductionAwaitingMaterial') return 'ProductionBeneficiamento';
    if (currentKind === 'ProductionBeneficiamento') return 'ProductionAwaitingInternalAssembly';
    return null;
}

function isOrderProjectSubstatusTableMissingError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('orderprojectsubstatus')
        && (message.includes('does not exist')
            || message.includes('schema cache')
            || message.includes('could not find'));
}

function formatOrderProjectSubstatusError(error) {
    if (isOrderProjectSubstatusTableMissingError(error)) {
        return 'Execute supabase/feats/add-internal-assembly-awaiting-substatus.sql no Supabase SQL Editor.';
    }
    const message = String(error?.message || error || '').toLowerCase();
    if (message.includes('productionawaitingmaterial')
        || message.includes('productionbeneficiamento')
        || message.includes('orderprojectsubstatus_kind_check')) {
        return 'Execute supabase/feats/add-production-substatus-em-producao.sql no Supabase SQL Editor.';
    }
    if (message.includes('note') && (message.includes('column') || message.includes('schema cache'))) {
        return 'Execute supabase/feats/add-order-project-substatus-note.sql no Supabase SQL Editor.';
    }
    if (message.includes('externalassemblyconstructionpending')
        || (message.includes('orderprojectsubstatus_kind_check') && message.includes('external'))) {
        return 'Execute supabase/feats/add-external-assembly-substatus-montagem-externa.sql no Supabase SQL Editor.';
    }
    return error?.message || 'Não foi possível atualizar o substatus do projeto.';
}

function isOrderProjectSubstatusDuplicateOpenError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    const code = String(error?.code || '');
    return code === '23505'
        || message.includes('duplicate key')
        || message.includes('unique constraint')
        || message.includes('one_open')
        || message.includes('already exists');
}

function buildInternalAssemblySubstatusAlreadyOpenMessage(kind) {
    const label = getOrderProjectInternalAssemblySubstatusLabel(kind);
    return `Já existe um substatus "${label}" em aberto. Encerre o atual antes de iniciar outro do mesmo tipo.`;
}

async function assertNoOpenInternalAssemblySubstatusOfKind(projectId, kind) {
    const id = Number(projectId);
    if (!id || !kind) return;

    const grouped = await fetchOpenSubstatusRowsByProjectIds([id], kind);
    if ((grouped[id] || []).length > 0) {
        throw new Error(buildInternalAssemblySubstatusAlreadyOpenMessage(kind));
    }
}

function isOrderProjectAwaitingRequest(project) {
    return Boolean(project?.awaitingRequestStartedAt) && !project?.awaitingRequestEndedAt;
}

function canManageOrderProjectAwaitingRequest(project) {
    if (!project?.id) return false;
    const statusName = typeof getOrderProjectStatusName === 'function'
        ? getOrderProjectStatusName(project)
        : (project.projectStatus?.name || '');
    if (statusName !== ORDER_PROJECT_SUBSTATUS_TECHNICAL_STATUS) return false;
    if (typeof isAdmin === 'function' && isAdmin()) return true;
    if (typeof isGestorProjetos === 'function' && isGestorProjetos()) return true;
    return currentUser?.role === 'Projetista'
        && Number(project.designerId) === Number(currentUser?.id);
}

const ORDER_PROJECT_SUBSTATUS_TAG_CLASS = 'inline-block text-[10px] px-1.5 py-0.5 rounded font-semibold border border-amber-300/80 bg-amber-50 text-amber-900 shrink-0';

function truncateOrderProjectSubstatusTooltip(text, maxLength = 500) {
    const value = String(text || '').trim();
    if (value.length <= maxLength) return value;
    return `${value.slice(0, maxLength - 1)}…`;
}

function getOrderProjectSubstatusTagTitle(defaultTitle, note) {
    const text = truncateOrderProjectSubstatusTooltip(note);
    return text || defaultTitle;
}

function renderOrderProjectSubstatusTagHtml(label, title = 'Substatus em aberto', substatusId = null) {
    const idAttr = substatusId ? ` data-order-project-substatus-id="${Number(substatusId)}"` : '';
    return `<span class="${ORDER_PROJECT_SUBSTATUS_TAG_CLASS}" title="${escapeHtml(title)}"${idAttr}>${escapeHtml(label)}</span>`;
}

function normalizeOrderProjectSubstatusNote(value) {
    const text = String(value ?? '').trim();
    return text || null;
}

function renderOrderProjectAwaitingRequestFlagHtml() {
    return renderOrderProjectSubstatusTagHtml(
        'Aguardando requisição',
        'Substatus em aberto desde o início registrado'
    );
}

function renderOrderProjectProductionSubstatusFlagHtml(openRow = null) {
    if (!openRow?.kind) return '';
    const label = getOrderProjectProductionSubstatusLabel(openRow.kind);
    return renderOrderProjectSubstatusTagHtml(
        label,
        'Substatus em produção',
        openRow.id
    );
}

function renderOrderProjectExternalAssemblySubstatusFlagsHtml(openRows = []) {
    const rows = Array.isArray(openRows) ? openRows : [];
    if (!rows.length) return '';

    const countByKind = {};
    const sampleByKind = {};
    rows.forEach(row => {
        const kind = row?.kind;
        if (!kind) return;
        countByKind[kind] = (countByKind[kind] || 0) + 1;
        if (!sampleByKind[kind]) sampleByKind[kind] = row;
    });

    return Object.entries(countByKind).map(([kind, count]) => {
        const baseLabel = getOrderProjectExternalAssemblySubstatusLabel(kind);
        const label = count > 1 ? `${baseLabel} (${count})` : baseLabel;
        const sample = sampleByKind[kind];
        const title = getOrderProjectSubstatusTagTitle(
            'Substatus em montagem externa',
            sample?.note
        );
        return renderOrderProjectSubstatusTagHtml(label, title, sample?.id);
    }).join('');
}

function renderOrderProjectInternalAssemblySubstatusFlagsHtml(openRows = []) {
    const rows = Array.isArray(openRows) ? openRows : [];
    if (!rows.length) return '';

    const countByKind = {};
    const sampleByKind = {};
    rows.forEach(row => {
        const kind = row?.kind;
        if (!kind) return;
        countByKind[kind] = (countByKind[kind] || 0) + 1;
        if (!sampleByKind[kind]) sampleByKind[kind] = row;
    });

    return Object.entries(countByKind).map(([kind, count]) => {
        const baseLabel = getOrderProjectInternalAssemblySubstatusLabel(kind);
        const label = count > 1 ? `${baseLabel} (${count})` : baseLabel;
        const sample = sampleByKind[kind];
        const title = getOrderProjectSubstatusTagTitle(
            'Substatus em montagem interna',
            sample?.note
        );
        return renderOrderProjectSubstatusTagHtml(label, title, sample?.id);
    }).join('');
}

function applyProductionSubstatusOpenToProject(project, openRow = null) {
    if (!project) return project;
    project.productionSubstatusOpen = openRow || null;
    project.productionSubstatusKind = openRow?.kind || null;
    project.productionSubstatusId = openRow?.id || null;
    return project;
}

function applyInternalAssemblySubstatusOpenToProject(project, openRows = []) {
    if (!project) return project;
    const openMontagem = openRows || [];
    project.internalAssemblySubstatusOpen = openMontagem;
    project.internalAssemblySubstatusOpenCount = openMontagem.length;
    project.internalAssemblyAwaitingOpen = openMontagem;
    project.internalAssemblyAwaitingOpenCount = openMontagem.length;
    project.internalAssemblyAwaitingOpenIds = openMontagem.map(row => row.id);
    return project;
}

function applyExternalAssemblySubstatusOpenToProject(project, openRows = []) {
    if (!project) return project;
    const openRowsList = openRows || [];
    project.externalAssemblySubstatusOpen = openRowsList;
    project.externalAssemblySubstatusOpenCount = openRowsList.length;
    return project;
}

async function syncOrderProjectInternalAssemblySubstatusForProject(projectId) {
    const id = Number(projectId);
    if (!id) return null;

    const grouped = await fetchOpenInternalAssemblySubstatusByProjectIds([id]);
    const openRows = grouped[id] || [];

    if (typeof orderProjectsCache !== 'undefined' && Array.isArray(orderProjectsCache)) {
        const project = orderProjectsCache.find(item => Number(item.id) === id);
        if (project) applyInternalAssemblySubstatusOpenToProject(project, openRows);
    }

    return openRows;
}

function renderOrderProjectInternalAssemblyAwaitingFlagHtml(openCount = 1) {
    const count = Number(openCount) || 0;
    if (!count) return '—';
    const label = count > 1 ? `Substatus (${count})` : 'Substatus';
    return renderOrderProjectSubstatusTagHtml(label, 'Substatus em montagem interna');
}

function resolveOrderProjectForSubstatusDisplay(project, options = {}) {
    const id = Number(project?.id);
    if (!id) return project;

    const byId = options.projectsById;
    if (byId && byId[id]) return byId[id];

    if (typeof programacaoProducaoCache !== 'undefined' && programacaoProducaoCache.projectsById?.[id]) {
        return programacaoProducaoCache.projectsById[id];
    }

    if (typeof orderProjectsCache !== 'undefined' && Array.isArray(orderProjectsCache)) {
        const fromOrder = orderProjectsCache.find(item => Number(item.id) === id);
        if (fromOrder) return fromOrder;
    }

    return project;
}

function isOrderProjectInternalAssemblySubstatusOpen(project) {
    return Number(project?.internalAssemblySubstatusOpenCount) > 0;
}

function getOrderProjectOpenSubstatusFilterLabels(project) {
    if (!project) return [];
    const labels = [];
    if (isOrderProjectAwaitingRequest(project)) {
        labels.push(ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST_LABEL);
    }
    (project.internalAssemblySubstatusOpen || []).forEach(row => {
        labels.push(getOrderProjectInternalAssemblySubstatusLabel(row.kind));
    });
    (project.externalAssemblySubstatusOpen || []).forEach(row => {
        labels.push(getOrderProjectExternalAssemblySubstatusLabel(row.kind));
    });
    if (project.productionSubstatusOpen?.kind) {
        labels.push(getOrderProjectProductionSubstatusLabel(project.productionSubstatusOpen.kind));
    }
    return labels;
}

function renderOrderProjectOpenSubstatusFlagsHtml(project, options = {}) {
    const resolved = resolveOrderProjectForSubstatusDisplay(project, options);
    if (!resolved) return '';
    const parts = [];
    if (isOrderProjectAwaitingRequest(resolved)) {
        parts.push(renderOrderProjectAwaitingRequestFlagHtml());
    }
    if (isOrderProjectInternalAssemblySubstatusOpen(resolved)) {
        const montagemHtml = renderOrderProjectInternalAssemblySubstatusFlagsHtml(
            resolved.internalAssemblySubstatusOpen
        );
        if (montagemHtml) parts.push(montagemHtml);
    }
    if (resolved.productionSubstatusOpen?.kind) {
        const productionHtml = renderOrderProjectProductionSubstatusFlagHtml(resolved.productionSubstatusOpen);
        if (productionHtml) parts.push(productionHtml);
    }
    if (Number(resolved.externalAssemblySubstatusOpenCount) > 0) {
        const extHtml = renderOrderProjectExternalAssemblySubstatusFlagsHtml(
            resolved.externalAssemblySubstatusOpen
        );
        if (extHtml) parts.push(extHtml);
    }
    if (!parts.length) return '';
    return `<span class="order-project-substatus-flags inline-flex flex-wrap items-center gap-1">${parts.join('')}</span>`;
}

function isOrderProjectInternalAssemblyAwaitingOpen(project) {
    return isOrderProjectInternalAssemblySubstatusOpen(project);
}

async function fetchOpenSubstatusRowsByProjectIds(projectIds = [], kind) {
    const ids = [...new Set((projectIds || []).map(Number).filter(Boolean))];
    if (!ids.length || !kind) return {};

    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .select('id, orderProjectId, kind, startedAt, endedAt, note')
        .in('orderProjectId', ids)
        .eq('kind', kind)
        .is('endedAt', null)
        .order('startedAt', { ascending: true });

    if (error) {
        if (isOrderProjectSubstatusTableMissingError(error)) {
            console.warn('fetchOpenSubstatusRowsByProjectIds:', formatOrderProjectSubstatusError(error));
            return {};
        }
        throw error;
    }

    const grouped = {};
    (data || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (!grouped[projectId]) grouped[projectId] = [];
        grouped[projectId].push(row);
    });
    return grouped;
}

async function fetchOpenProductionSubstatusByProjectIds(projectIds = []) {
    const ids = [...new Set((projectIds || []).map(Number).filter(Boolean))];
    const kinds = getOrderProjectProductionSubstatusKindList();
    if (!ids.length || !kinds.length) return {};

    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .select('id, orderProjectId, kind, startedAt, endedAt, note')
        .in('orderProjectId', ids)
        .in('kind', kinds)
        .is('endedAt', null)
        .order('startedAt', { ascending: true })
        .order('id', { ascending: true });

    if (error) {
        if (isOrderProjectSubstatusTableMissingError(error)) {
            console.warn('fetchOpenProductionSubstatusByProjectIds:', formatOrderProjectSubstatusError(error));
            return {};
        }
        throw error;
    }

    const grouped = {};
    (data || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (grouped[projectId]) return;
        grouped[projectId] = row;
    });
    return grouped;
}

async function fetchOpenExternalAssemblySubstatusByProjectIds(projectIds = []) {
    const ids = [...new Set((projectIds || []).map(Number).filter(Boolean))];
    const kinds = getOrderProjectExternalAssemblySubstatusKindList();
    if (!ids.length || !kinds.length) return {};

    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .select('id, orderProjectId, kind, startedAt, endedAt, note')
        .in('orderProjectId', ids)
        .in('kind', kinds)
        .is('endedAt', null)
        .order('startedAt', { ascending: true });

    if (error) {
        if (isOrderProjectSubstatusTableMissingError(error)) {
            console.warn('fetchOpenExternalAssemblySubstatusByProjectIds:', formatOrderProjectSubstatusError(error));
            return {};
        }
        throw error;
    }

    const grouped = {};
    (data || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (!grouped[projectId]) grouped[projectId] = [];
        grouped[projectId].push(row);
    });
    return grouped;
}

async function fetchOpenInternalAssemblySubstatusByProjectIds(projectIds = []) {
    const ids = [...new Set((projectIds || []).map(Number).filter(Boolean))];
    const kinds = getOrderProjectInternalAssemblySubstatusKindList();
    if (!ids.length || !kinds.length) return {};

    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .select('id, orderProjectId, kind, startedAt, endedAt, note')
        .in('orderProjectId', ids)
        .in('kind', kinds)
        .is('endedAt', null)
        .order('startedAt', { ascending: true });

    if (error) {
        if (isOrderProjectSubstatusTableMissingError(error)) {
            console.warn('fetchOpenInternalAssemblySubstatusByProjectIds:', formatOrderProjectSubstatusError(error));
            return {};
        }
        throw error;
    }

    const grouped = {};
    (data || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (!grouped[projectId]) grouped[projectId] = [];
        grouped[projectId].push(row);
    });
    return grouped;
}

async function fetchOpenAwaitingRequestByProjectIds(projectIds = []) {
    const grouped = await fetchOpenSubstatusRowsByProjectIds(projectIds, ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST);
    return Object.fromEntries(
        Object.entries(grouped).map(([projectId, rows]) => [Number(projectId), rows[0] || null])
    );
}

async function attachOpenOrderProjectSubstatuses(projects = []) {
    const list = projects || [];
    if (!list.length) return list;

    const projectIds = list.map(project => project.id);
    const [awaitingByProject, montagemByProject, productionByProject, externalByProject] = await Promise.all([
        fetchOpenAwaitingRequestByProjectIds(projectIds),
        fetchOpenInternalAssemblySubstatusByProjectIds(projectIds),
        fetchOpenProductionSubstatusByProjectIds(projectIds),
        fetchOpenExternalAssemblySubstatusByProjectIds(projectIds)
    ]);

    list.forEach(project => {
        const openAwaiting = awaitingByProject[Number(project.id)];
        project.awaitingRequestSubstatusId = openAwaiting?.id || null;
        project.awaitingRequestStartedAt = openAwaiting?.startedAt || null;
        project.awaitingRequestEndedAt = openAwaiting?.endedAt || null;

        const openMontagem = montagemByProject[Number(project.id)] || [];
        applyInternalAssemblySubstatusOpenToProject(project, openMontagem);
        applyProductionSubstatusOpenToProject(project, productionByProject[Number(project.id)] || null);
        applyExternalAssemblySubstatusOpenToProject(
            project,
            externalByProject[Number(project.id)] || []
        );
    });
    return list;
}

async function syncOrderProjectExternalAssemblySubstatusForProject(projectId) {
    const id = Number(projectId);
    if (!id) return null;

    const grouped = await fetchOpenExternalAssemblySubstatusByProjectIds([id]);
    const openRows = grouped[id] || [];

    if (typeof orderProjectsCache !== 'undefined' && Array.isArray(orderProjectsCache)) {
        const project = orderProjectsCache.find(item => Number(item.id) === id);
        if (project) applyExternalAssemblySubstatusOpenToProject(project, openRows);
    }

    return openRows;
}

function buildExternalAssemblySubstatusAlreadyOpenMessage(kind) {
    const label = getOrderProjectExternalAssemblySubstatusLabel(kind);
    return `Já existe um substatus "${label}" em aberto. Encerre o atual antes de iniciar outro.`;
}

async function assertNoOpenExternalAssemblySubstatusOfKind(projectId, kind) {
    const id = Number(projectId);
    if (!id || !kind) return;

    const grouped = await fetchOpenSubstatusRowsByProjectIds([id], kind);
    if ((grouped[id] || []).length > 0) {
        throw new Error(buildExternalAssemblySubstatusAlreadyOpenMessage(kind));
    }
}

async function startOrderProjectExternalAssemblySubstatus(projectId, kind, note = null) {
    const id = Number(projectId);
    if (!id) throw new Error('Projeto inválido.');
    if (!isOrderProjectExternalAssemblySubstatusKind(kind)) {
        throw new Error('Tipo de substatus inválido.');
    }

    await assertNoOpenExternalAssemblySubstatusOfKind(id, kind);

    const now = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .insert({
            orderProjectId: id,
            kind,
            note: normalizeOrderProjectSubstatusNote(note),
            startedAt: now,
            startedById: currentUser?.id || null,
            createdAt: now,
            updatedAt: now
        })
        .select('id, orderProjectId, kind, startedAt, note')
        .single();

    if (error) {
        if (isOrderProjectSubstatusDuplicateOpenError(error)) {
            throw new Error(buildExternalAssemblySubstatusAlreadyOpenMessage(kind));
        }
        throw new Error(formatOrderProjectSubstatusError(error));
    }

    return data;
}

async function endOrderProjectExternalAssemblySubstatusById(substatusId, projectId = null) {
    const id = Number(substatusId);
    if (!id) throw new Error('Substatus inválido.');

    const kinds = getOrderProjectExternalAssemblySubstatusKindList();
    const now = new Date().toISOString();
    let query = supabaseClient
        .from('OrderProjectSubstatus')
        .update({
            endedAt: now,
            endedById: currentUser?.id || null,
            updatedAt: now
        })
        .eq('id', id)
        .in('kind', kinds)
        .is('endedAt', null);

    if (projectId) {
        query = query.eq('orderProjectId', Number(projectId));
    }

    const { data, error } = await query.select('id, kind, endedAt').maybeSingle();
    if (error) throw new Error(formatOrderProjectSubstatusError(error));
    if (!data) throw new Error('Não há substatus em aberto para encerrar.');
    return data;
}

async function updateOrderProjectExternalAssemblySubstatusNote(substatusId, note, projectId = null) {
    const id = Number(substatusId);
    if (!id) throw new Error('Substatus inválido.');

    const kinds = getOrderProjectExternalAssemblySubstatusKindList();
    const now = new Date().toISOString();
    let query = supabaseClient
        .from('OrderProjectSubstatus')
        .update({
            note: normalizeOrderProjectSubstatusNote(note),
            updatedAt: now
        })
        .eq('id', id)
        .in('kind', kinds)
        .is('endedAt', null);

    if (projectId) {
        query = query.eq('orderProjectId', Number(projectId));
    }

    const { data, error } = await query.select('id, kind, note, orderProjectId').maybeSingle();
    if (error) throw new Error(formatOrderProjectSubstatusError(error));
    if (!data) throw new Error('Não é possível alterar a observação de um substatus encerrado.');

    const targetProjectId = Number(projectId || data.orderProjectId);
    if (targetProjectId) {
        await syncOrderProjectExternalAssemblySubstatusForProject(targetProjectId);
        if (typeof refreshOrderProjectSubstatusFlagsInOrderList === 'function') {
            refreshOrderProjectSubstatusFlagsInOrderList(targetProjectId);
        }
    }

    return data;
}

async function assertNoOpenExternalAssemblySubstatusForMontagemExternaExit(projectId) {
    const id = Number(projectId);
    if (!id) return;

    const grouped = await fetchOpenExternalAssemblySubstatusByProjectIds([id]);
    const openRows = grouped[id] || [];
    const openCount = openRows.length;
    if (openCount > 0) {
        const labels = [...new Set(openRows.map(row => getOrderProjectExternalAssemblySubstatusLabel(row.kind)))];
        const detail = labels.length ? ` (${labels.join(', ')})` : '';
        throw new Error(
            openCount === 1
                ? `Encerre o substatus em aberto${detail} antes de finalizar a montagem externa.`
                : `Encerre os ${openCount} substatus em aberto${detail} antes de finalizar a montagem externa.`
        );
    }
}

async function startOrderProjectInternalAssemblySubstatus(projectId, kind, note = null) {
    const id = Number(projectId);
    if (!id) throw new Error('Projeto inválido.');
    if (!isOrderProjectInternalAssemblySubstatusKind(kind)) {
        throw new Error('Tipo de substatus inválido.');
    }

    await assertNoOpenInternalAssemblySubstatusOfKind(id, kind);

    const now = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .insert({
            orderProjectId: id,
            kind,
            note: normalizeOrderProjectSubstatusNote(note),
            startedAt: now,
            startedById: currentUser?.id || null,
            createdAt: now,
            updatedAt: now
        })
        .select('id, orderProjectId, kind, startedAt, note')
        .single();

    if (error) {
        if (isOrderProjectSubstatusDuplicateOpenError(error)) {
            throw new Error(buildInternalAssemblySubstatusAlreadyOpenMessage(kind));
        }
        throw new Error(formatOrderProjectSubstatusError(error));
    }

    return data;
}

async function startOrderProjectInternalAssemblyAwaiting(projectId) {
    return startOrderProjectInternalAssemblySubstatus(projectId, ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING);
}

async function endOrderProjectInternalAssemblySubstatusById(substatusId, projectId = null) {
    const id = Number(substatusId);
    if (!id) throw new Error('Substatus inválido.');

    const kinds = getOrderProjectInternalAssemblySubstatusKindList();
    const now = new Date().toISOString();
    let query = supabaseClient
        .from('OrderProjectSubstatus')
        .update({
            endedAt: now,
            endedById: currentUser?.id || null,
            updatedAt: now
        })
        .eq('id', id)
        .in('kind', kinds)
        .is('endedAt', null);

    if (projectId) {
        query = query.eq('orderProjectId', Number(projectId));
    }

    const { data, error } = await query.select('id, kind, endedAt').maybeSingle();
    if (error) throw new Error(formatOrderProjectSubstatusError(error));
    if (!data) throw new Error('Não há substatus em aberto para encerrar.');
    return data;
}

async function endOrderProjectInternalAssemblyAwaitingById(substatusId, projectId = null) {
    return endOrderProjectInternalAssemblySubstatusById(substatusId, projectId);
}

async function updateOrderProjectInternalAssemblySubstatusNote(substatusId, note, projectId = null) {
    const id = Number(substatusId);
    if (!id) throw new Error('Substatus inválido.');

    const kinds = getOrderProjectInternalAssemblySubstatusKindList();
    const now = new Date().toISOString();
    let query = supabaseClient
        .from('OrderProjectSubstatus')
        .update({
            note: normalizeOrderProjectSubstatusNote(note),
            updatedAt: now
        })
        .eq('id', id)
        .in('kind', kinds)
        .is('endedAt', null);

    if (projectId) {
        query = query.eq('orderProjectId', Number(projectId));
    }

    const { data, error } = await query.select('id, kind, note, orderProjectId').maybeSingle();
    if (error) throw new Error(formatOrderProjectSubstatusError(error));
    if (!data) throw new Error('Não é possível alterar a observação de um substatus encerrado.');

    const targetProjectId = Number(projectId || data.orderProjectId);
    if (targetProjectId) {
        await syncOrderProjectInternalAssemblySubstatusForProject(targetProjectId);
        if (typeof refreshOrderProjectSubstatusFlagsInOrderList === 'function') {
            refreshOrderProjectSubstatusFlagsInOrderList(targetProjectId);
        }
    }

    return data;
}

async function assertNoOpenInternalAssemblySubstatusForExpedicao(projectId) {
    const id = Number(projectId);
    if (!id) return;

    const grouped = await fetchOpenInternalAssemblySubstatusByProjectIds([id]);
    const openRows = grouped[id] || [];
    const openCount = openRows.length;
    if (openCount > 0) {
        const labels = [...new Set(openRows.map(row => getOrderProjectInternalAssemblySubstatusLabel(row.kind)))];
        const detail = labels.length ? ` (${labels.join(', ')})` : '';
        throw new Error(
            openCount === 1
                ? `Encerre o substatus em aberto${detail} antes de enviar à expedição.`
                : `Encerre os ${openCount} substatus em aberto${detail} antes de enviar à expedição.`
        );
    }
}

async function startOrderProjectAwaitingRequest(projectId) {
    const id = Number(projectId);
    if (!id) throw new Error('Projeto inválido.');

    const now = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .insert({
            orderProjectId: id,
            kind: ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST,
            startedAt: now,
            startedById: currentUser?.id || null,
            createdAt: now,
            updatedAt: now
        })
        .select('id, orderProjectId, startedAt')
        .single();

    if (error) {
        const message = String(error.message || '').toLowerCase();
        if (message.includes('one_open') || message.includes('duplicate') || message.includes('unique')) {
            throw new Error('Este projeto já está aguardando requisição.');
        }
        throw new Error(formatOrderProjectSubstatusError(error));
    }

    return data;
}

async function assertNoOpenOrderProjectProductionSubstatus(projectId) {
    const id = Number(projectId);
    if (!id) return;

    const grouped = await fetchOpenProductionSubstatusByProjectIds([id]);
    if (grouped[id]) {
        throw new Error('Já existe um substatus de produção em aberto para este projeto.');
    }
}

async function startOrderProjectProductionSubstatus(projectId, kind) {
    const id = Number(projectId);
    if (!id) throw new Error('Projeto inválido.');
    if (!isOrderProjectProductionSubstatusKind(kind)) {
        throw new Error('Tipo de substatus de produção inválido.');
    }

    await assertNoOpenOrderProjectProductionSubstatus(id);

    const now = new Date().toISOString();
    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .insert({
            orderProjectId: id,
            kind,
            startedAt: now,
            startedById: currentUser?.id || null,
            createdAt: now,
            updatedAt: now
        })
        .select('id, orderProjectId, kind, startedAt')
        .single();

    if (error) {
        if (isOrderProjectSubstatusDuplicateOpenError(error)) {
            throw new Error(`Já existe um substatus "${getOrderProjectProductionSubstatusLabel(kind)}" em aberto.`);
        }
        throw new Error(formatOrderProjectSubstatusError(error));
    }

    return data;
}

async function endOrderProjectProductionSubstatusById(substatusId, projectId = null) {
    const id = Number(substatusId);
    if (!id) throw new Error('Substatus inválido.');

    const kinds = getOrderProjectProductionSubstatusKindList();
    const now = new Date().toISOString();
    let query = supabaseClient
        .from('OrderProjectSubstatus')
        .update({
            endedAt: now,
            endedById: currentUser?.id || null,
            updatedAt: now
        })
        .eq('id', id)
        .in('kind', kinds)
        .is('endedAt', null);

    if (projectId) {
        query = query.eq('orderProjectId', Number(projectId));
    }

    const { data, error } = await query.select('id, kind, endedAt, orderProjectId').maybeSingle();
    if (error) throw new Error(formatOrderProjectSubstatusError(error));
    if (!data) throw new Error('Não há substatus de produção em aberto para encerrar.');
    return data;
}

async function ensureOrderProjectProductionSubstatusStarted(projectId) {
    const id = Number(projectId);
    if (!id) return null;

    const grouped = await fetchOpenProductionSubstatusByProjectIds([id]);
    if (grouped[id]) return grouped[id];

    return startOrderProjectProductionSubstatus(id, 'ProductionAwaitingMaterial');
}

async function endOpenOrderProjectProductionAwaitingInternalAssembly(projectId) {
    const id = Number(projectId);
    if (!id) return null;

    const grouped = await fetchOpenProductionSubstatusByProjectIds([id]);
    const open = grouped[id];
    if (!open || open.kind !== 'ProductionAwaitingInternalAssembly') return null;
    return endOrderProjectProductionSubstatusById(open.id, id);
}

async function advanceOrderProjectProductionSubstatus(projectId) {
    const id = Number(projectId);
    if (!id) throw new Error('Projeto inválido.');

    const grouped = await fetchOpenProductionSubstatusByProjectIds([id]);
    const open = grouped[id];
    if (!open) {
        throw new Error('Não há substatus de produção em aberto para avançar.');
    }

    const nextKind = getNextOrderProjectProductionSubstatusKind(open.kind);
    if (!nextKind) {
        throw new Error('Este substatus não pode ser avançado nesta tela.');
    }

    if (!ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_ACTIVE_KINDS.includes(open.kind)) {
        throw new Error('Este substatus não pode ser avançado nesta tela.');
    }

    await endOrderProjectProductionSubstatusById(open.id, id);
    const started = await startOrderProjectProductionSubstatus(id, nextKind);
    await syncOrderProjectProductionSubstatusForProject(id);
    if (typeof refreshOrderProjectSubstatusFlagsInOrderList === 'function') {
        refreshOrderProjectSubstatusFlagsInOrderList(id);
    }
    return started;
}

async function syncOrderProjectProductionSubstatusForProject(projectId) {
    const id = Number(projectId);
    if (!id) return null;

    const grouped = await fetchOpenProductionSubstatusByProjectIds([id]);
    const openRow = grouped[id] || null;

    if (typeof orderProjectsCache !== 'undefined' && Array.isArray(orderProjectsCache)) {
        const project = orderProjectsCache.find(item => Number(item.id) === id);
        if (project) applyProductionSubstatusOpenToProject(project, openRow);
    }

    if (typeof programacaoProducaoCache !== 'undefined' && programacaoProducaoCache.projectsById?.[id]) {
        applyProductionSubstatusOpenToProject(programacaoProducaoCache.projectsById[id], openRow);
    }

    return openRow;
}

async function applyOrderProjectSubstatusOnStatusChange(projectId, { newStatusName, previousStatusName } = {}) {
    const id = Number(projectId);
    if (!id) return;

    const newName = String(newStatusName || '').trim();
    if (newName === ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS) {
        await ensureOrderProjectProductionSubstatusStarted(id);
    }

    if (newName === ORDER_PROJECT_SUBSTATUS_MONTAGEM_INTERNA_STATUS) {
        await endOpenOrderProjectProductionAwaitingInternalAssembly(id);
    }

    await syncOrderProjectProductionSubstatusForProject(id);
}

async function applyOrderProjectSubstatusOnStatusIdChange(projectId, newStatusId, previousStatusId = null) {
    if (typeof loadOrderProjectStatusesCache === 'function') {
        await loadOrderProjectStatusesCache();
    }
    const newStatus = typeof getOrderProjectStatusesByIds === 'function'
        ? getOrderProjectStatusesByIds([newStatusId])[0]
        : null;
    const previousStatus = typeof getOrderProjectStatusesByIds === 'function' && previousStatusId
        ? getOrderProjectStatusesByIds([previousStatusId])[0]
        : null;

    await applyOrderProjectSubstatusOnStatusChange(projectId, {
        newStatusName: newStatus?.name || '',
        previousStatusName: previousStatus?.name || ''
    });
}

function getOrderProjectProductionSubstatusOpenKind(project) {
    return project?.productionSubstatusKind || project?.productionSubstatusOpen?.kind || null;
}

function isOrderProjectBeneficiamentoEligible(project) {
    if (!project?.id) return false;
    const statusName = typeof getOrderProjectStatusName === 'function'
        ? getOrderProjectStatusName(project)
        : (project.projectStatus?.name || '');
    if (statusName !== ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS) return false;
    return ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_LIST_KINDS.includes(
        getOrderProjectProductionSubstatusOpenKind(project)
    );
}

function isOrderProjectBeneficiamentoAwaitingInternalAssembly(project) {
    return isOrderProjectBeneficiamentoEligible(project)
        && getOrderProjectProductionSubstatusOpenKind(project) === 'ProductionAwaitingInternalAssembly';
}

function canAdvanceOrderProjectProductionSubstatus(project) {
    if (typeof canAccessFabricaBeneficiamento !== 'function' || !canAccessFabricaBeneficiamento()) {
        return false;
    }
    return ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_ACTIVE_KINDS.includes(
        getOrderProjectProductionSubstatusOpenKind(project)
    );
}

function canStartMontagemInternaFromBeneficiamento(project) {
    return isOrderProjectBeneficiamentoAwaitingInternalAssembly(project)
        && typeof canAccessFabricaBeneficiamento === 'function'
        && canAccessFabricaBeneficiamento();
}

async function endOrderProjectAwaitingRequest(project) {
    const substatusId = Number(project?.awaitingRequestSubstatusId);
    const projectId = Number(project?.id);
    if (!projectId) throw new Error('Projeto inválido.');

    const now = new Date().toISOString();
    let query = supabaseClient
        .from('OrderProjectSubstatus')
        .update({
            endedAt: now,
            endedById: currentUser?.id || null,
            updatedAt: now
        })
        .eq('kind', ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST)
        .is('endedAt', null);

    query = substatusId
        ? query.eq('id', substatusId)
        : query.eq('orderProjectId', projectId);

    const { data, error } = await query.select('id, endedAt').maybeSingle();
    if (error) throw new Error(formatOrderProjectSubstatusError(error));
    if (!data) throw new Error('Não há substatus em aberto para reiniciar este projeto.');
    return data;
}

function getOrderProjectSubstatusKindsForStatusName(statusName) {
    const name = String(statusName || '').trim();
    if (name === ORDER_PROJECT_SUBSTATUS_TECHNICAL_STATUS) {
        return [ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST];
    }
    if (name === ORDER_PROJECT_SUBSTATUS_MONTAGEM_INTERNA_STATUS) {
        return getOrderProjectInternalAssemblySubstatusKindList();
    }
    if (name === ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS) {
        return getOrderProjectProductionSubstatusKindList();
    }
    if (name === ORDER_PROJECT_SUBSTATUS_MONTAGEM_EXTERNA_STATUS) {
        return getOrderProjectExternalAssemblySubstatusKindList();
    }
    return [];
}

function getOrderProjectSubstatusKindLabel(kind) {
    if (kind === ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST) {
        return ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST_LABEL;
    }
    if (isOrderProjectProductionSubstatusKind(kind)) {
        return getOrderProjectProductionSubstatusLabel(kind);
    }
    if (isOrderProjectExternalAssemblySubstatusKind(kind)) {
        return getOrderProjectExternalAssemblySubstatusLabel(kind);
    }
    return getOrderProjectInternalAssemblySubstatusLabel(kind);
}

function orderProjectSubstatusOverlapsStatusSegment(row, segmentStart, segmentEnd) {
    if (!row?.startedAt) return false;
    const segmentStartMs = new Date(segmentStart).getTime();
    const segmentEndMs = segmentEnd ? new Date(segmentEnd).getTime() : Date.now();
    const subStartMs = new Date(row.startedAt).getTime();
    const subEndMs = row.endedAt ? new Date(row.endedAt).getTime() : Date.now();
    if (Number.isNaN(segmentStartMs) || Number.isNaN(subStartMs)) return false;
    return subStartMs < segmentEndMs && subEndMs > segmentStartMs;
}

function filterOrderProjectSubstatusForStatusSegment(substatusRows, statusName, segmentStart, segmentEnd) {
    const kinds = getOrderProjectSubstatusKindsForStatusName(statusName);
    if (!kinds.length) return [];

    return (substatusRows || [])
        .filter(row => kinds.includes(row.kind))
        .filter(row => orderProjectSubstatusOverlapsStatusSegment(row, segmentStart, segmentEnd))
        .sort((a, b) => {
            const diff = new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime();
            return diff !== 0 ? diff : Number(a.id) - Number(b.id);
        });
}

async function fetchOrderProjectSubstatusHistory(orderProjectId) {
    const id = Number(orderProjectId);
    if (!id) return [];

    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .select('id, orderProjectId, kind, startedAt, endedAt, note, startedById, endedById')
        .eq('orderProjectId', id)
        .order('startedAt', { ascending: true })
        .order('id', { ascending: true });

    if (error) {
        if (isOrderProjectSubstatusTableMissingError(error)) return [];
        console.warn('fetchOrderProjectSubstatusHistory:', formatOrderProjectSubstatusError(error));
        return [];
    }

    const rows = data || [];
    const userIds = [...new Set(rows.flatMap(row => [row.startedById, row.endedById].filter(Boolean)))];
    let userById = {};
    if (userIds.length) {
        const { data: users } = await supabaseClient
            .from('appUsers')
            .select('id, name')
            .in('id', userIds);
        userById = Object.fromEntries((users || []).map(user => [user.id, user]));
    }

    return rows.map(row => ({
        ...row,
        startedBy: userById[row.startedById] || null,
        endedBy: userById[row.endedById] || null
    }));
}

async function refreshSurfacesAfterOrderProjectSubstatusChange() {
    const pendenciasView = document.getElementById('pendencias-view');
    const pendenciasVisible = pendenciasView && !pendenciasView.classList.contains('hidden');
    if (pendenciasVisible && typeof loadPendenciasProjetoTecnico === 'function'
        && typeof pendenciasActiveItem !== 'undefined' && pendenciasActiveItem === 'projeto-tecnico') {
        await loadPendenciasProjetoTecnico();
    }
    if (pendenciasVisible && typeof loadPendenciasEmMontagem === 'function'
        && typeof pendenciasActiveItem !== 'undefined' && pendenciasActiveItem === 'em-montagem') {
        await loadPendenciasEmMontagem();
    }
    if (pendenciasVisible && typeof loadPendenciasMontagemExterna === 'function'
        && typeof pendenciasActiveSection !== 'undefined' && pendenciasActiveSection === 'gestor-fabrica'
        && typeof pendenciasActiveItem !== 'undefined' && pendenciasActiveItem === 'montagem-externa') {
        await loadPendenciasMontagemExterna();
    }

    const ordersView = document.getElementById('orders-view') || document.getElementById('dashboard-view');
    const ordersVisible = !ordersView || !ordersView.classList.contains('hidden');
    if (ordersVisible && typeof refreshOrderProjectListAfterAction === 'function' && typeof activeOrderId !== 'undefined' && activeOrderId) {
        await refreshOrderProjectListAfterAction();
    }
}

async function promptStartOrderProjectAwaitingRequest(projectId) {
    const confirmed = await confirmAppDialog(
        'Registrar que este projeto está aguardando requisição? O status do projeto não muda.'
    );
    if (!confirmed) return;

    try {
        await startOrderProjectAwaitingRequest(projectId);
        await refreshSurfacesAfterOrderProjectSubstatusChange();
    } catch (error) {
        alertAppDialog(error.message || 'Não foi possível registrar o substatus.');
    }
}

async function promptEndOrderProjectAwaitingRequest(project) {
    const confirmed = await confirmAppDialog(
        'Reiniciar o projeto? A data de fim do substatus Aguardando Requisição será registrada. O status do projeto não muda.'
    );
    if (!confirmed) return;

    try {
        await endOrderProjectAwaitingRequest(project);
        await refreshSurfacesAfterOrderProjectSubstatusChange();
    } catch (error) {
        alertAppDialog(error.message || 'Não foi possível reiniciar o projeto.');
    }
}

window.ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST = ORDER_PROJECT_SUBSTATUS_AWAITING_REQUEST;
window.ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING = ORDER_PROJECT_SUBSTATUS_INTERNAL_ASSEMBLY_AWAITING;
window.ORDER_PROJECT_SUBSTATUS_MONTAGEM_INTERNA_STATUS = ORDER_PROJECT_SUBSTATUS_MONTAGEM_INTERNA_STATUS;
window.ORDER_PROJECT_SUBSTATUS_MONTAGEM_EXTERNA_STATUS = ORDER_PROJECT_SUBSTATUS_MONTAGEM_EXTERNA_STATUS;
window.ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS = ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS;
window.ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS = ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS;
window.ORDER_PROJECT_PRODUCTION_SUBSTATUS_DEFINITIONS = ORDER_PROJECT_PRODUCTION_SUBSTATUS_DEFINITIONS;
window.ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_ACTIVE_KINDS = ORDER_PROJECT_PRODUCTION_BENEFICIAMENTO_ACTIVE_KINDS;
window.ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS = ORDER_PROJECT_INTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS;
window.getOrderProjectProductionSubstatusKindList = getOrderProjectProductionSubstatusKindList;
window.getOrderProjectProductionSubstatusLabel = getOrderProjectProductionSubstatusLabel;
window.isOrderProjectBeneficiamentoEligible = isOrderProjectBeneficiamentoEligible;
window.isOrderProjectBeneficiamentoAwaitingInternalAssembly = isOrderProjectBeneficiamentoAwaitingInternalAssembly;
window.canAdvanceOrderProjectProductionSubstatus = canAdvanceOrderProjectProductionSubstatus;
window.canStartMontagemInternaFromBeneficiamento = canStartMontagemInternaFromBeneficiamento;
window.fetchOpenProductionSubstatusByProjectIds = fetchOpenProductionSubstatusByProjectIds;
window.ensureOrderProjectProductionSubstatusStarted = ensureOrderProjectProductionSubstatusStarted;
window.advanceOrderProjectProductionSubstatus = advanceOrderProjectProductionSubstatus;
window.applyOrderProjectSubstatusOnStatusChange = applyOrderProjectSubstatusOnStatusChange;
window.applyOrderProjectSubstatusOnStatusIdChange = applyOrderProjectSubstatusOnStatusIdChange;
window.syncOrderProjectProductionSubstatusForProject = syncOrderProjectProductionSubstatusForProject;
window.renderOrderProjectProductionSubstatusFlagHtml = renderOrderProjectProductionSubstatusFlagHtml;
window.getOrderProjectInternalAssemblySubstatusKindList = getOrderProjectInternalAssemblySubstatusKindList;
window.getOrderProjectInternalAssemblySubstatusLabel = getOrderProjectInternalAssemblySubstatusLabel;
window.isOrderProjectAwaitingRequest = isOrderProjectAwaitingRequest;
window.isOrderProjectInternalAssemblySubstatusOpen = isOrderProjectInternalAssemblySubstatusOpen;
window.isOrderProjectInternalAssemblyAwaitingOpen = isOrderProjectInternalAssemblyAwaitingOpen;
window.canManageOrderProjectAwaitingRequest = canManageOrderProjectAwaitingRequest;
window.renderOrderProjectAwaitingRequestFlagHtml = renderOrderProjectAwaitingRequestFlagHtml;
window.renderOrderProjectInternalAssemblySubstatusFlagsHtml = renderOrderProjectInternalAssemblySubstatusFlagsHtml;
window.getOrderProjectOpenSubstatusFilterLabels = getOrderProjectOpenSubstatusFilterLabels;
window.resolveOrderProjectForSubstatusDisplay = resolveOrderProjectForSubstatusDisplay;
window.renderOrderProjectOpenSubstatusFlagsHtml = renderOrderProjectOpenSubstatusFlagsHtml;
window.renderOrderProjectInternalAssemblyAwaitingFlagHtml = renderOrderProjectInternalAssemblyAwaitingFlagHtml;
window.attachOpenOrderProjectSubstatuses = attachOpenOrderProjectSubstatuses;
window.startOrderProjectInternalAssemblySubstatus = startOrderProjectInternalAssemblySubstatus;
window.updateOrderProjectInternalAssemblySubstatusNote = updateOrderProjectInternalAssemblySubstatusNote;
window.syncOrderProjectInternalAssemblySubstatusForProject = syncOrderProjectInternalAssemblySubstatusForProject;
window.startOrderProjectInternalAssemblyAwaiting = startOrderProjectInternalAssemblyAwaiting;
window.endOrderProjectInternalAssemblySubstatusById = endOrderProjectInternalAssemblySubstatusById;
window.endOrderProjectInternalAssemblyAwaitingById = endOrderProjectInternalAssemblyAwaitingById;
window.assertNoOpenInternalAssemblySubstatusForExpedicao = assertNoOpenInternalAssemblySubstatusForExpedicao;
window.getOrderProjectExternalAssemblySubstatusKindList = getOrderProjectExternalAssemblySubstatusKindList;
window.getOrderProjectExternalAssemblySubstatusLabel = getOrderProjectExternalAssemblySubstatusLabel;
window.renderOrderProjectExternalAssemblySubstatusFlagsHtml = renderOrderProjectExternalAssemblySubstatusFlagsHtml;
window.startOrderProjectExternalAssemblySubstatus = startOrderProjectExternalAssemblySubstatus;
window.updateOrderProjectExternalAssemblySubstatusNote = updateOrderProjectExternalAssemblySubstatusNote;
window.endOrderProjectExternalAssemblySubstatusById = endOrderProjectExternalAssemblySubstatusById;
window.syncOrderProjectExternalAssemblySubstatusForProject = syncOrderProjectExternalAssemblySubstatusForProject;
window.assertNoOpenExternalAssemblySubstatusForMontagemExternaExit = assertNoOpenExternalAssemblySubstatusForMontagemExternaExit;
window.promptStartOrderProjectAwaitingRequest = promptStartOrderProjectAwaitingRequest;
window.promptEndOrderProjectAwaitingRequest = promptEndOrderProjectAwaitingRequest;
window.getOrderProjectSubstatusKindsForStatusName = getOrderProjectSubstatusKindsForStatusName;
window.getOrderProjectSubstatusKindLabel = getOrderProjectSubstatusKindLabel;
window.filterOrderProjectSubstatusForStatusSegment = filterOrderProjectSubstatusForStatusSegment;
window.fetchOrderProjectSubstatusHistory = fetchOrderProjectSubstatusHistory;
