let convOrderProjectsCache = [];
let convModalContext = getDefaultConvModalContext();

function getDefaultConvModalContext() {
    return {
        requestType: REQUEST_TYPE_PROJECT,
        lockOrderProjectId: null,
        lockOrderProjectLabel: null,
        lockDesignerId: null,
        source: 'order',
        orderLabel: null
    };
}

function setConvModalSubtitle(label) {
    const el = document.getElementById('conv-modal-subtitle');
    if (!el) return;
    const text = String(label || '').trim();
    el.textContent = text;
    el.classList.toggle('hidden', !text);
}

function isConvModalDetailingContext() {
    return convModalContext?.requestType === REQUEST_TYPE_DETAILING
        || convModalContext?.source === 'detailing';
}

function applyConvModalContextFromRequest(conv) {
    convModalContext = {
        requestType: getRequestType(conv),
        lockOrderProjectId: conv?.orderProjectId || null,
        lockOrderProjectLabel: conv?.orderProject?.name || null,
        lockDesignerId: conv?.designerId || null,
        source: isDetailingRequest(conv) ? 'detailing' : 'order'
    };
}

function getConvModalTitle(conv, mode) {
    const detailing = conv ? isDetailingRequest(conv) : isConvModalDetailingContext();
    if (mode === 'create') {
        return detailing ? 'Nova Requisição de Detalhamento' : 'Nova Requisição';
    }
    if (mode === 'view') {
        return detailing ? 'Detalhes da Requisição de Detalhamento' : 'Detalhes da Requisição';
    }
    if (mode === 'respond') {
        return detailing ? 'Responder Requisição de Detalhamento' : 'Responder Requisição';
    }
    return detailing ? 'Editar Requisição de Detalhamento' : 'Editar Requisição';
}

function upsertConversationIntoCache(request) {
    if (!request?.id) return;
    const id = Number(request.id);
    const index = conversationsCache.findIndex(item => Number(item.id) === id);
    if (index >= 0) {
        conversationsCache[index] = { ...conversationsCache[index], ...request };
        return;
    }
    conversationsCache = [...conversationsCache, request];
}

async function refreshRequestRelatedViews() {
    const queryView = document.getElementById('conversations-query-view');
    if (queryView && !queryView.classList.contains('hidden') && typeof searchConversations === 'function') {
        searchConversations();
    } else if (activeOrderId) {
        await loadConversations(activeOrderId);
    }

    await refreshPendenciasRequestListsIfVisible();

    if (typeof refreshDetalhamentoRequestsIfModalOpen === 'function') {
        await refreshDetalhamentoRequestsIfModalOpen();
    }
}

async function refreshPendenciasRequestListsIfVisible() {
    const pendenciasView = document.getElementById('pendencias-view');
    if (!pendenciasView || pendenciasView.classList.contains('hidden')) return;

    if (pendenciasActiveSection === 'consultor'
        && pendenciasActiveItem === 'requisicoes'
        && typeof loadPendenciasConsultorRequisicoes === 'function') {
        await loadPendenciasConsultorRequisicoes();
        return;
    }

    if (pendenciasActiveSection === 'projetista'
        && pendenciasActiveItem === 'requisicao'
        && typeof loadPendenciasRequisicao === 'function') {
        await loadPendenciasRequisicao();
    }
}

function isProjectEligibleForConvPicker(project) {
    if (typeof isOrderProjectGroupedChild === 'function' && isOrderProjectGroupedChild(project)) {
        return false;
    }
    if (typeof isComplementaryOrderProject === 'function' && isComplementaryOrderProject(project)) {
        return false;
    }
    if (typeof isReplacedOrderProject === 'function' && isReplacedOrderProject(project)) {
        return false;
    }
    return true;
}

function filterProjectsForConvPicker(projects, selectedId) {
    const selectedNum = Number(selectedId);
    return (projects || []).filter(project =>
        isProjectEligibleForConvPicker(project)
        || (selectedNum && Number(project.id) === selectedNum)
    );
}

function shouldRetryDesignerRequestOrderSelect(error) {
    const message = error?.message || '';
    return message.includes('isComplementary')
        || message.includes('isReplaced')
        || message.includes('projectStatus')
        || message.includes('OrderProjectStatus')
        || message.includes('sortOrder')
        || message.includes('salesOrders')
        || message.includes('consultor')
        || message.includes('Client');
}

async function fetchOrderProjectsPagesForRequest(selectColumns) {
    const pageSize = 1000;
    const projects = [];
    let from = 0;

    while (true) {
        let query = supabaseClient
            .from('OrderProject')
            .select(selectColumns);

        if (selectColumns.includes('isComplementary')) {
            query = query.eq('isComplementary', false);
        }
        if (selectColumns.includes('isReplaced')) {
            query = query.eq('isReplaced', false);
        }

        const { data, error } = await query
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);

        if (error) {
            return { error, projects };
        }

        projects.push(...(data || []));
        if (!data || data.length < pageSize) {
            return { error: null, projects };
        }
        from += pageSize;
    }
}

async function fetchEligibleOrdersForCurrentDesignerRequest() {
    if (currentUser?.role !== 'Projetista') {
        return { error: null, orders: [] };
    }

    const orderEmbed = typeof getOrderSalesOrderEmbed === 'function'
        ? getOrderSalesOrderEmbed()
        : 'order:salesOrders(id, orderCode, clientId, consultantUserId, client:Client(name), consultor:appUsers!consultantUserId(name))';

    const selects = [
        `id, orderId, designerId, statusId, isComplementary, isReplaced, aggregatorOrderProjectId, projectStatus:OrderProjectStatus(id, name, sortOrder), ${orderEmbed}`,
        `id, orderId, designerId, statusId, isComplementary, isReplaced, projectStatus:OrderProjectStatus(id, name), ${orderEmbed}`,
        `id, orderId, designerId, statusId, projectStatus:OrderProjectStatus(id, name, sortOrder), ${orderEmbed}`,
        `id, orderId, designerId, statusId, ${orderEmbed}`,
        'id, orderId, designerId, statusId'
    ];

    let projects = [];
    let lastError = null;

    for (const selectColumns of selects) {
        const result = await fetchOrderProjectsPagesForRequest(selectColumns);
        if (!result.error) {
            projects = result.projects;
            lastError = null;
            break;
        }

        lastError = result.error;
        if (!shouldRetryDesignerRequestOrderSelect(result.error)) {
            return { error: result.error, orders: [] };
        }
    }

    if (lastError) {
        return { error: lastError, orders: [] };
    }

    const eligible = projects.filter(project => isProjectEligibleForConvPicker(project));

    const ordersById = new Map();
    eligible.forEach(project => {
        const nestedOrder = project.order;
        const orderId = Number(nestedOrder?.id || project.orderId);
        if (!orderId || ordersById.has(orderId)) return;
        ordersById.set(orderId, nestedOrder?.id ? nestedOrder : { id: orderId });
    });

    const missingIds = [...ordersById.entries()]
        .filter(([, order]) => !order.orderCode)
        .map(([orderId]) => orderId);

    if (missingIds.length) {
        const orderSelect = typeof getSalesOrderMinimalEmbedSelect === 'function'
            ? getSalesOrderMinimalEmbedSelect()
            : 'id, orderCode, clientId, consultantUserId, client:Client(name), consultor:appUsers!consultantUserId(name)';
        const chunkSize = 100;

        for (let index = 0; index < missingIds.length; index += chunkSize) {
            const chunk = missingIds.slice(index, index + chunkSize);
            const { data: orders, error } = await supabaseClient
                .from('salesOrders')
                .select(orderSelect)
                .in('id', chunk);

            if (error) {
                return { error, orders: [] };
            }

            (orders || []).forEach(order => ordersById.set(Number(order.id), order));
        }
    }

    const orders = [...ordersById.values()]
        .filter(order => order?.id)
        .sort((a, b) => String(b.orderCode || '').localeCompare(
            String(a.orderCode || ''),
            'pt-BR',
            { numeric: true }
        ));

    return { error: null, orders };
}

function formatConvDesignerOptionLabel(user) {
    if (!user) return '';
    const isFactoryCoord = (user.role === 'Fábrica' || user.role === 'Marceneiro') && Boolean(user.isCoordination);
    return isFactoryCoord ? `${user.name} (Coordenação)` : (user.name || '');
}

async function fetchConvDesignerSelectUsers() {
    const [projetistasResult, coordinationResult] = await Promise.all([
        supabaseClient
            .from('appUsers')
            .select('id, name, role, isCoordination')
            .eq('role', 'Projetista')
            .eq('isActive', true)
            .order('name', { ascending: true }),
        supabaseClient
            .from('appUsers')
            .select('id, name, role, isCoordination')
            .eq('isActive', true)
            .eq('isCoordination', true)
    ]);

    const byId = new Map();
    (projetistasResult.data || []).forEach(user => byId.set(Number(user.id), user));

    let coordinationUsers = coordinationResult.data || [];
    if (coordinationResult.error?.message?.includes('isCoordination')) {
        coordinationUsers = [];
    } else {
        coordinationUsers = coordinationUsers.filter(
            user => user.role === 'Fábrica' || user.role === 'Marceneiro'
        );
    }
    coordinationUsers.forEach(user => {
        if (!byId.has(Number(user.id))) byId.set(Number(user.id), user);
    });

    return [...byId.values()].sort((a, b) => String(a.name || '').localeCompare(
        String(b.name || ''),
        'pt-BR',
        { sensitivity: 'base' }
    ));
}

async function loadProjetistas() {
    const select = document.getElementById("conv-designer");
    select.disabled = false;
    select.classList.remove('bg-slate-100', 'cursor-not-allowed');

    if (currentUser?.role === 'Projetista') {
        select.innerHTML = `<option value="${currentUser.id}">${currentUser.name}</option>`;
        select.value = String(currentUser.id);
        select.disabled = true;
        select.classList.add('bg-slate-100', 'cursor-not-allowed');
        return;
    }

    const designers = await fetchConvDesignerSelectUsers();
    select.innerHTML = '<option value="">Selecione...</option>';

    if (!designers.length) {
        select.innerHTML += '<option value="" disabled>Nenhum projetista cadastrado</option>';
        return;
    }

    designers.forEach(user => {
        const label = escapeHtml(formatConvDesignerOptionLabel(user));
        select.innerHTML += `<option value="${user.id}">${label}</option>`;
    });

    if (isConvModalFactoryCoordinationProjetistaFlow()) {
        select.value = String(currentUser.id);
    }
}

function resetConvResponseFields() {
    const consultorResponse = document.getElementById('conv-response');
    const designerResponse = document.getElementById('conv-designer-response');
    document.getElementById('conv-response-wrap').classList.add('hidden');
    document.getElementById('conv-designer-response-wrap').classList.add('hidden');
    if (consultorResponse) {
        consultorResponse.value = '';
        setConvFieldDisabled(consultorResponse, false);
    }
    if (designerResponse) {
        designerResponse.value = '';
        setConvFieldDisabled(designerResponse, false);
    }
    document.getElementById('conv-response-date-display').textContent = '—';
    document.getElementById('conv-designer-response-date-display').textContent = '—';
}

function setupConvResponseFields(conv) {
    resetConvResponseFields();
    if (!conv) return;

    const canEditConsultor = isRequestWaitingConsultor(conv) && canRespondAsConsultor(conv);
    if (canEditConsultor || conv.commercialResponse) {
        document.getElementById('conv-response-wrap').classList.remove('hidden');
        document.getElementById('conv-response').value = conv.commercialResponse || '';
        const responseDate = conv.commercialResponse ? getResponseDisplayDate(conv) : null;
        document.getElementById('conv-response-date-display').textContent =
            responseDate ? formatDate(responseDate) : '—';
        setConvFieldDisabled(document.getElementById('conv-response'), !canEditConsultor);
    }

    const canEditDesigner = isRequestWaitingProjetista(conv) && canEditProjetistaResponse(conv);
    if (canEditDesigner || conv.designerResponse) {
        document.getElementById('conv-designer-response-wrap').classList.remove('hidden');
        document.getElementById('conv-designer-response').value = conv.designerResponse || '';
        const responseDate = conv.designerResponse ? getResponseDisplayDate(conv) : null;
        document.getElementById('conv-designer-response-date-display').textContent =
            responseDate ? formatDate(responseDate) : '—';
        setConvFieldDisabled(document.getElementById('conv-designer-response'), !canEditDesigner);
    }
}

function resolveConvOrderProjectsOrderId(orderId) {
    const fromArg = Number(orderId);
    if (Number.isFinite(fromArg) && fromArg > 0) return fromArg;
    const fromActive = Number(activeOrderId);
    if (Number.isFinite(fromActive) && fromActive > 0) return fromActive;
    return null;
}

function ensureConvOrderProjectOptionInSelect(conv) {
    const select = document.getElementById('conv-order-project');
    if (!select || !conv?.orderProjectId) return;

    const projectId = Number(conv.orderProjectId);
    const value = String(projectId);
    if ([...select.options].some(option => option.value === value)) {
        select.value = value;
        return;
    }

    const project = conv.orderProject || getConvOrderProjectById(projectId);
    const name = String(project?.name || convModalContext.lockOrderProjectLabel || '').trim() || 'Projeto';
    const env = project?.environmentType?.name ? ` (${project.environmentType.name})` : '';
    const option = document.createElement('option');
    option.value = value;
    option.textContent = `${name}${env}`;
    select.appendChild(option);
    select.value = value;
}

async function loadConvOrderProjects(selectedId, orderId = null) {
    const select = document.getElementById('conv-order-project');
    if (!select) return;

    const resolvedOrderId = resolveConvOrderProjectsOrderId(orderId);
    const projects = resolvedOrderId
        ? await fetchOrderProjectsForOrder(resolvedOrderId)
        : [];

    const filteredProjects = filterProjectsForConvPicker(projects, selectedId);

    convOrderProjectsCache = filteredProjects;

    select.innerHTML = '<option value="">Selecione...</option>';

    if (!filteredProjects.length) {
        const emptyLabel = !projects.length
            ? 'Nenhum projeto cadastrado no pedido'
            : 'Nenhum projeto elegível para requisição neste pedido';
        select.innerHTML += `<option value="" disabled>${emptyLabel}</option>`;
        return;
    }

    [...filteredProjects]
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
        .forEach(p => {
            const env = p.environmentType?.name ? ` (${p.environmentType.name})` : '';
            const complementar = isComplementaryOrderProject(p);
            const label = `${p.name}${env}${complementar ? ' — complementar' : ''}`;
            select.innerHTML += `<option value="${p.id}" ${complementar ? 'disabled' : ''}>${escapeHtml(label)}</option>`;
        });

    if (selectedId) {
        select.value = String(selectedId);
    }
}

function getConvOrderProjectIdValue() {
    const value = document.getElementById('conv-order-project')?.value;
    return value ? Number(value) : null;
}

function getConvOrderProjectById(projectId) {
    if (!projectId) return null;
    return convOrderProjectsCache.find(project => Number(project.id) === Number(projectId)) || null;
}

function shouldLockConvDesignerFromProject() {
    if (isConvModalDetailingContext()) return false;
    if (editingConversationId) return false;
    if (currentUser?.role === 'Projetista') return false;
    if (currentUser?.role === 'Consultor') return true;
    if (currentUser?.role === 'Admin') {
        return document.getElementById('conv-profile')?.value === 'Consultor';
    }
    return false;
}

async function ensureDesignerInConvSelect(designerId) {
    const select = document.getElementById('conv-designer');
    if (!select || !designerId) return;

    const exists = [...select.options].some(option => Number(option.value) === Number(designerId));
    if (exists) return;

    const { data: user } = await supabaseClient
        .from('appUsers')
        .select('id, name, role, isCoordination')
        .eq('id', designerId)
        .maybeSingle();

    if (user) {
        const option = document.createElement('option');
        option.value = String(user.id);
        option.textContent = formatConvDesignerOptionLabel(user);
        select.appendChild(option);
    }
}

async function applyConvDesignerFromSelectedProject() {
    const designerSelect = document.getElementById('conv-designer');
    if (!designerSelect) return;

    if (!shouldLockConvDesignerFromProject()) {
        setConvFieldDisabled(designerSelect, false);
        return;
    }

    const project = getConvOrderProjectById(getConvOrderProjectIdValue());
    const projectDesignerId = project?.designerId ? Number(project.designerId) : null;

    if (!projectDesignerId) {
        setConvFieldDisabled(designerSelect, false);
        return;
    }

    await ensureDesignerInConvSelect(projectDesignerId);
    designerSelect.value = String(projectDesignerId);
    setConvFieldDisabled(designerSelect, true);
}

async function applyConvModalDetailingLocks() {
    if (!isConvModalDetailingContext()) return;

    const projectId = convModalContext.lockOrderProjectId;
    const designerId = convModalContext.lockDesignerId;
    const projectSelect = document.getElementById('conv-order-project');
    const designerSelect = document.getElementById('conv-designer');

    if (projectId && projectSelect) {
        const exists = [...projectSelect.options].some(option => Number(option.value) === Number(projectId));
        if (!exists) {
            const option = document.createElement('option');
            option.value = String(projectId);
            option.textContent = convModalContext.lockOrderProjectLabel || 'Projeto';
            projectSelect.appendChild(option);
        }
        projectSelect.value = String(projectId);
    }
    if (designerId) {
        await ensureDesignerInConvSelect(designerId);
        if (designerSelect) designerSelect.value = String(designerId);
    }
}

async function openConvModal(options = {}) {
    convModalContext = {
        ...getDefaultConvModalContext(),
        ...options
    };
    if (options.orderId) {
        activeOrderId = Number(options.orderId);
    }

    editingConversationId = null;
    document.getElementById("conv-modal-title").textContent = getConvModalTitle(null, 'create');
    setConvModalSubtitle(convModalContext.orderLabel);
    document.getElementById("conv-form-submit").textContent = "Criar Requisição";
    document.getElementById("conv-form-submit")?.classList.remove('hidden');
    document.getElementById("conv-form").reset();
    resetConvResponseFields();
    resetConvActivities();
    resetConvAttachments();
    setupConvProfileFields(false);
    updateRequestActivityModalControls(null);
    updateConvModalEncerrarButton();
    updateConvAttachmentModalControls(null);
    await Promise.all([
        loadProjetistas(),
        loadConvOrderProjects(convModalContext.lockOrderProjectId)
    ]);
    await applyConvModalDetailingLocks();
    setupConvModalFieldLocks(null);
    syncConvDesignerFieldVisibility(true);
    toggleModal('conv-modal', true);
}

function closeConvModal() {
    setConvFormLoading(false);
    editingConversationId = null;
    convModalContext = getDefaultConvModalContext();
    setConvModalSubtitle('');
    if (typeof hideConvModalConsultantLine === 'function') {
        hideConvModalConsultantLine();
    }
    syncConvDesignerFieldVisibility(false);
    document.getElementById("conv-form-submit")?.classList.remove('hidden');
    toggleModal('conv-modal', false);
}

function canUserEditOrderRequestByProfile(conv) {
    if (!conv) return false;
    const requestProfile = conv.requestProfile || 'Projetista';

    if (requestProfile === 'Projetista') {
        return typeof isOrderRequestProjetistaActor === 'function'
            && isOrderRequestProjetistaActor(conv);
    }

    if (requestProfile === 'Consultor') {
        if (currentUser?.role === 'Consultor' && isOrderConsultorForRequest(conv)) {
            return true;
        }
        return typeof isProjetistaRespondingToConsultorRequest === 'function'
            && isProjetistaRespondingToConsultorRequest(conv);
    }

    return false;
}

function canEditConversation(conv) {
    if (isRequestClosed(conv)) return false;
    if (currentUser.role === 'Admin') return true;

    if (!canUserEditOrderRequestByProfile(conv)) return false;

    const hasCompleted = typeof requestHasAnyCompletedActivity === 'function'
        && requestHasAnyCompletedActivity(conv);
    if (!hasCompleted) return true;

    return isConvRespondOnlyMode(conv);
}

function canRespondAsConsultor(conv) {
    return isRequestWaitingConsultor(conv) && isOrderConsultorForRequest(conv);
}

function canRespondAsProjetista(conv) {
    return isRequestWaitingProjetista(conv) && canEditProjetistaResponse(conv);
}

function isConsultorRespondingToProjetistaRequest(conv) {
    if (!conv || currentUser?.role === 'Admin') return false;
    return (conv.requestProfile || 'Projetista') === 'Projetista'
        && isRequestWaitingConsultor(conv)
        && canRespondAsConsultor(conv);
}

function isProjetistaRespondingToConsultorRequest(conv) {
    if (!conv || currentUser?.role === 'Admin') return false;
    return (conv.requestProfile || 'Projetista') === 'Consultor'
        && isRequestWaitingProjetista(conv)
        && canEditProjetistaResponse(conv);
}

function isConvRespondOnlyMode(conv) {
    if (!conv) return false;
    const hasCompleted = typeof requestHasAnyCompletedActivity === 'function'
        && requestHasAnyCompletedActivity(conv);
    if (!hasCompleted) return false;
    return isConsultorRespondingToProjetistaRequest(conv)
        || isProjetistaRespondingToConsultorRequest(conv);
}

function setConvFieldDisabled(el, disabled) {
    if (!el) return;
    el.disabled = disabled;
    el.classList.toggle('bg-slate-100', disabled);
    el.classList.toggle('cursor-not-allowed', disabled);
}

function syncConvDesignerFieldVisibility(isCreate) {
    const wrap = document.getElementById('conv-designer-wrap');
    const select = document.getElementById('conv-designer');
    if (!wrap || !select) return;

    const hide = Boolean(isCreate) && currentUser?.role === 'Projetista';
    wrap.classList.toggle('hidden', hide);
    select.required = !hide;
}

function setupConvModalFieldLocks(conv) {
    const isEdit = Boolean(conv);
    const respondOnly = currentUser?.role === 'Admin'
        ? false
        : isConvRespondOnlyMode(conv);
    const lockRequestField = respondOnly || (isRequestFromConference(conv) && currentUser?.role !== 'Admin');
    const lockDetailingFields = !isEdit && isConvModalDetailingContext();

    const hasProject = Boolean(conv?.orderProjectId);
    const lockSelectedProject = !isEdit && Boolean(convModalContext.lockOrderProjectId);
    setConvFieldDisabled(
        document.getElementById('conv-order-project'),
        (isEdit && hasProject) || lockDetailingFields || lockSelectedProject
    );

    if (isEdit || currentUser?.role === 'Projetista' || lockDetailingFields) {
        setConvFieldDisabled(document.getElementById('conv-designer'), true);
    } else {
        applyConvDesignerFromSelectedProject();
    }

    setConvFieldDisabled(document.getElementById('conv-request'), lockRequestField);

    const submitBtn = document.getElementById('conv-form-submit');
    if (submitBtn && isEdit) {
        submitBtn.textContent = respondOnly ? 'Salvar' : 'Salvar Alterações';
    }

    if (typeof updateConvModalEncerrarButton === 'function') {
        updateConvModalEncerrarButton();
    }
}

async function editConversation(id) {
    let conv = conversationsCache.find(c => Number(c.id) === Number(id));
    if (!conv) return;
    if (typeof attachRequestActivitiesToConv === 'function') {
        conv = await attachRequestActivitiesToConv(conv);
    }
    if (!canEditConversation(conv)) return;

    applyConvModalContextFromRequest(conv);
    editingConversationId = id;
    const respondOnly = currentUser?.role === 'Admin'
        ? false
        : isConvRespondOnlyMode(conv);
    document.getElementById("conv-modal-title").textContent = getConvModalTitle(
        conv,
        respondOnly ? 'respond' : 'edit'
    );
    setConvModalSubtitle('');
    document.getElementById("conv-form-submit").textContent = respondOnly
        ? 'Salvar'
        : 'Salvar Alterações';
    document.getElementById("conv-form-submit")?.classList.remove('hidden');
    setupConvProfileFields(true, conv);
    setupConvResponseFields(conv);
    await Promise.all([
        loadProjetistas(),
        loadConvOrderProjects(conv.orderProjectId, conv.orderId),
        loadRequestActivitiesForModal(id),
        loadOrderRequestAttachmentsForModal(id)
    ]);
    ensureConvOrderProjectOptionInSelect(conv);
    document.getElementById("conv-designer").value = String(conv.designerId);
    document.getElementById("conv-request").value = conv.designerRequest;
    updateRequestActivityModalControls(conv);
    updateConvAttachmentModalControls(conv);
    updateConvModalActivitiesHint();
    setupConvModalFieldLocks(conv);
    syncConvDesignerFieldVisibility(false);
    if (typeof updateConvModalEncerrarButton === 'function') {
        updateConvModalEncerrarButton();
    }
    toggleModal('conv-modal', true);
}

async function viewConversationDetails(id) {
    const conv = conversationsCache.find(c => Number(c.id) === Number(id));
    if (!conv) return;

    applyConvModalContextFromRequest(conv);
    editingConversationId = id;
    document.getElementById("conv-modal-title").textContent = getConvModalTitle(conv, 'view');
    setConvModalSubtitle('');
    document.getElementById("conv-form-submit")?.classList.add('hidden');
    setupConvProfileFields(true, conv);
    setupConvResponseFields(conv);
    await Promise.all([
        loadProjetistas(),
        loadConvOrderProjects(conv.orderProjectId, conv.orderId),
        loadRequestActivitiesForModal(id),
        loadOrderRequestAttachmentsForModal(id)
    ]);
    ensureConvOrderProjectOptionInSelect(conv);
    document.getElementById("conv-designer").value = String(conv.designerId || '');
    document.getElementById("conv-request").value = conv.designerRequest || '';
    updateRequestActivityModalControls(conv);
    updateConvAttachmentModalControls(conv);
    updateConvModalActivitiesHint();

    [
        'conv-order-project',
        'conv-designer',
        'conv-request'
    ].forEach(fieldId => setConvFieldDisabled(document.getElementById(fieldId), true));

    document.querySelectorAll('#conv-modal textarea, #conv-modal input:not([type="hidden"]), #conv-modal select, #conv-modal button[data-request-activity], #conv-modal [data-add-request-attachment], #conv-modal [data-remove-request-attachment], #conv-modal [data-add-request-activity-image], #conv-modal [data-remove-request-draft-attachment], #conv-modal [data-remove-request-existing-attachment], #conv-modal [data-remove-existing-attachment]').forEach(element => {
        if (element.id === 'conv-form-submit') return;
        setConvFieldDisabled(element, true);
        element.disabled = true;
    });

    if (typeof updateConvModalEncerrarButton === 'function') {
        updateConvModalEncerrarButton();
    }
    syncConvDesignerFieldVisibility(false);
    toggleModal('conv-modal', true);
}

function formatOrderRequestCardDate(value) {
    if (!value) return '—';
    return typeof formatDate === 'function' ? formatDate(value) : String(value);
}

function buildOrderRequestCardDatesFooter(conv) {
    const requestDate = formatOrderRequestCardDate(conv?.createdAt);
    const responseDate = formatOrderRequestCardDate(getResponseDisplayDate(conv));
    return `
        <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-start gap-x-4 gap-y-1 text-[10px] text-slate-500">
            <span><span class="font-semibold text-slate-600">Data da requisição:</span> ${escapeHtml(requestDate)}</span>
            <span><span class="font-semibold text-slate-600">Data da resposta:</span> ${escapeHtml(responseDate)}</span>
        </div>
    `;
}

function buildRequestResponseSection(conv, activities = []) {
    const status = normalizeRequestStatus(conv);
    const hasActivities = activities.length > 0;
    const allComplete = allRequestActivitiesCompleted(activities);
    const replyBlocked = hasActivities && !allComplete;
    const replyHint = hasActivities
        ? `<p data-reply-hint="${conv.id}" class="${allComplete ? 'hidden' : ''} text-[10px] text-amber-700">Marque todas as atividades como realizadas para responder.</p>`
        : '';

    if (status === 'Encerrado') {
        const sections = [];
        if (conv.commercialResponse) {
            sections.push(`
                <div class="bg-emerald-50 p-3 rounded-lg text-xs">
                    <p class="font-bold text-emerald-600 uppercase text-[9px] mb-1">Resposta do Consultor:</p>
                    <p class="text-slate-800 font-medium">${conv.commercialResponse}</p>
                </div>
            `);
        }
        if (conv.designerResponse) {
            sections.push(`
                <div class="bg-sky-50 p-3 rounded-lg text-xs">
                    <p class="font-bold text-sky-600 uppercase text-[9px] mb-1">Resposta do Projetista:</p>
                    <p class="text-slate-800 font-medium">${conv.designerResponse}</p>
                </div>
            `);
        }
        return sections.join('') || '<p class="text-xs text-slate-400 italic">Requisição encerrada.</p>';
    }

    if (canRespondAsConsultor(conv)) {
        return `
            <div class="space-y-2">
                <label class="block text-xs font-semibold text-slate-500">Resposta do Consultor</label>
                <textarea id="reply-consultor-${conv.id}" rows="2"
                    class="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-amber-600"
                    placeholder="Digite a resposta do consultor...">${escapeHtml(conv.commercialResponse || '')}</textarea>
                ${replyHint}
                <div class="flex flex-wrap gap-2">
                    <button type="button" data-save-request-activities="${conv.id}" onclick="saveRequestActivitiesFromCard(${conv.id})"
                        class="bg-slate-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium hover:bg-slate-700">
                        Salvar
                    </button>
                    <button type="button" data-reply-btn="consultor-${conv.id}" onclick="replyConsultorConversation('${conv.id}')"
                        class="bg-amber-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium hover:bg-amber-700 ${replyBlocked ? 'opacity-50 cursor-not-allowed' : ''}"
                        ${replyBlocked ? 'disabled' : ''}>
                        Responder e Encerrar
                    </button>
                </div>
            </div>
        `;
    }

    if (canRespondAsProjetista(conv)) {
        return `
            <div class="space-y-2">
                <label class="block text-xs font-semibold text-slate-500">Resposta do Projetista</label>
                <textarea id="reply-projetista-${conv.id}" rows="2"
                    class="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                    placeholder="Digite a resposta do projetista...">${escapeHtml(conv.designerResponse || '')}</textarea>
                ${replyHint}
                <div class="flex flex-wrap gap-2">
                    <button type="button" data-save-request-activities="${conv.id}" onclick="saveRequestActivitiesFromCard(${conv.id})"
                        class="bg-slate-600 text-white text-xs px-3 py-1.5 rounded-lg font-medium hover:bg-slate-700">
                        Salvar
                    </button>
                    <button type="button" data-reply-btn="projetista-${conv.id}" onclick="replyProjetistaConversation('${conv.id}')"
                        class="bg-sky-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium hover:bg-sky-800 ${replyBlocked ? 'opacity-50 cursor-not-allowed' : ''}"
                        ${replyBlocked ? 'disabled' : ''}>
                        Responder e Encerrar
                    </button>
                </div>
            </div>
        `;
    }

    if (status === 'Aguardando Consultor') {
        return '<p class="text-xs text-slate-400 italic">Aguardando retorno do consultor...</p>';
    }

    return '<p class="text-xs text-slate-400 italic">Aguardando retorno do projetista...</p>';
}

window.openConvModal = openConvModal;
window.closeConvModal = closeConvModal;
window.isConvModalDetailingContext = isConvModalDetailingContext;
window.upsertConversationIntoCache = upsertConversationIntoCache;
window.editConversation = editConversation;
window.viewConversationDetails = viewConversationDetails;
window.fetchEligibleOrdersForCurrentDesignerRequest = fetchEligibleOrdersForCurrentDesignerRequest;

async function loadConversations(orderId, options = {}) {
    const listElementId = options.listElementId || 'conversations-list';
    const orderProjectId = options.orderProjectId || null;
    const isOrderTab = listElementId === 'conversations-list';
    await ensureSystemSettingsLoaded();

    try {
        let convsResult = await supabaseClient
            .from('OrderRequest')
            .select('*, orderProject:OrderProject(id, name, environmentType:EnvironmentType(name))')
            .eq('orderId', orderId)
            .order('createdAt', { ascending: true });

        if (convsResult.error?.message?.includes('orderProject')) {
            convsResult = await supabaseClient
                .from('OrderRequest')
                .select('*')
                .eq('orderId', orderId)
                .order('createdAt', { ascending: true });
        }

        const [{ data: convs, error }, { data: orderInfo }] = await Promise.all([
            Promise.resolve(convsResult),
            supabaseClient
                .from('salesOrders')
                .select('consultantUserId, consultor:appUsers!consultantUserId(name)')
                .eq('id', orderId)
                .single()
        ]);

        const consultantName = getOrderConsultantNameFromRecord(orderInfo) || getOrderConsultantName(orderId) || '-';

        const list = document.getElementById(listElementId);
        const visibleConvs = orderProjectId
            ? (convs || []).filter(item => Number(item.orderProjectId || item.orderProject?.id) === Number(orderProjectId))
            : (convs || []);

        if (!list) return;

        if (error || !visibleConvs.length) {
            if (isOrderTab) conversationsCache = [];
            list.innerHTML = '<p class="text-xs text-slate-400 text-center py-6 bg-white rounded-xl border border-slate-200 shadow-sm">Nenhuma requisição técnica para este pedido.</p>';
            if (isOrderTab) updateOrderTabCounts(undefined, undefined, undefined, 0);
            return;
        }

        conversationsCache = visibleConvs;
        if (isOrderTab) updateOrderTabCounts(undefined, undefined, undefined, visibleConvs.length);

        const designerIds = [...new Set(conversationsCache.map(c => c.designerId).filter(Boolean))];
        let projetistaNames = {};

        if (designerIds.length) {
            const { data: users } = await supabaseClient
                .from('appUsers')
                .select('id, name')
                .in('id', designerIds);

            users?.forEach(u => {
                projetistaNames[u.id] = u.name;
            });
        }

        const requestIds = conversationsCache.map(c => c.id);
        const [activitiesByRequest, attachmentsByRequest] = await Promise.all([
            fetchRequestActivitiesByRequestIds(requestIds),
            fetchOrderRequestAttachmentsByRequestIds(requestIds)
        ]);
        const activityIds = Object.values(activitiesByRequest)
            .flat()
            .map(activity => Number(activity.id))
            .filter(Boolean);
        const driveByActivity = typeof fetchRequestActivityDriveFilesByActivityIds === 'function'
            ? await fetchRequestActivityDriveFilesByActivityIds(activityIds)
            : {};

        list.innerHTML = "";

        sortOrderRequests(visibleConvs).forEach(c => {
            const status = normalizeRequestStatus(c);
            const canEdit = canEditConversation(c);
            const statusClass = getRequestStatusBadgeClass(status);
            const cardBgClass = getRequestHighlightBgClass(c);
            const div = document.createElement("div");
            div.className = `${cardBgClass} collapsible-list-card rounded-xl border shadow-sm overflow-hidden`;

            const requestTitle = c.requestProfile === 'Consultor'
                ? 'Solicitação do Consultor'
                : 'Solicitação do Projetista';

            const projectLabel = c.orderProject?.name
                ? `<div class="text-xs font-medium text-violet-700">🏠 Projeto: ${escapeHtml(c.orderProject.name)}</div>`
                : '';

            div.innerHTML = `
                <div class="collapsible-list-header flex justify-between items-center gap-2 border-b border-slate-100 px-5 py-3 bg-white/40 cursor-pointer">
                    <div class="flex items-start gap-2 min-w-0 flex-1">
                        <button type="button" class="list-card-toggle shrink-0 w-5 h-5 flex items-center justify-center text-slate-500 hover:text-slate-800 text-[10px]"
                            aria-label="Expandir">▶</button>
                        <div class="flex flex-col gap-0.5 min-w-0">
                            <div class="text-xs font-bold text-slate-700">👤 Projetista: ${projetistaNames[c.designerId] || '-'}</div>
                            <div class="text-xs font-bold text-slate-600">📋 Consultor: ${consultantName}</div>
                            ${projectLabel}
                        </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        ${canEdit ? `<button type="button" onclick="editConversation(${c.id})"
                            class="text-xs bg-slate-100 text-slate-600 hover:bg-slate-200 px-2.5 py-1 rounded-lg font-medium">Editar</button>` : ''}
                        ${typeof getRequestTypeBadgeHtml === 'function' ? getRequestTypeBadgeHtml(c) : ''}
                        <span class="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${statusClass}">${status}</span>
                    </div>
                </div>
                <div class="collapsible-list-body hidden px-5 py-4 space-y-3">
                    <div class="bg-white/70 p-3 rounded-lg text-xs">
                        <p class="font-bold text-slate-400 uppercase text-[9px] mb-1">${requestTitle}:</p>
                        <p class="text-slate-800 font-medium">${c.designerRequest}</p>
                    </div>
                </div>
            `;

            const requestAttachments = attachmentsByRequest[c.id] || [];
            const { legacy, byActivity: storageByActivity } = typeof partitionOrderRequestAttachments === 'function'
                ? partitionOrderRequestAttachments(requestAttachments)
                : { legacy: requestAttachments, byActivity: {} };
            const byActivity = typeof mergeRequestActivityAttachmentMaps === 'function'
                ? mergeRequestActivityAttachmentMaps(storageByActivity, driveByActivity)
                : storageByActivity;

            const body = div.querySelector('.collapsible-list-body');
            appendRequestActivitiesToCard(body, c, activitiesByRequest[c.id] || [], byActivity);
            appendOrderRequestAttachmentsToCard(body, c.id, legacy);
            body.insertAdjacentHTML('beforeend', buildRequestResponseSection(c, activitiesByRequest[c.id] || []));
            body.insertAdjacentHTML('beforeend', buildOrderRequestCardDatesFooter(c));
            list.appendChild(div);
        });

        bindCollapsibleListCardToggles(list);
    } finally {
        if (isOrderTab && typeof refreshOrdersListSummary === 'function') {
            await refreshOrdersListSummary();
        }
    }
}

async function replyConsultorConversation(id) {
    const input = document.getElementById(`reply-consultor-${id}`);
    if (!input || !input.value.trim()) return;

    const conv = conversationsCache.find(c => String(c.id) === String(id));
    const responseText = input.value.trim();
    const cardActivities = collectRequestActivitiesFromCard(id);

    if (!validateRequestActivitiesBeforeReply(cardActivities)) return;

    setRequestReplyLoading(id, 'consultor', true, 'Salvando resposta...');

    try {
        const now = new Date().toISOString();
        if (cardActivities.length && canPersistRequestActivities(conv)) {
            await persistRequestActivities(id, cardActivities);
        }

        const { error } = await supabaseClient
            .from('OrderRequest')
            .update({
                commercialResponse: responseText,
                responseAt: now,
                status: 'Encerrado',
                updatedAt: now,
                updatedById: currentUser.id
            })
            .eq('id', id);

        if (error) {
            alertAppDialog('Erro ao responder requisição: ' + error.message);
            return;
        }

        if (conv) {
            setRequestReplyLoading(id, 'consultor', true, 'Enviando notificação por e-mail...');
            await notifyOrderRequestEmail('answered', {
                ...conv,
                commercialResponse: responseText,
                status: 'Encerrado',
                activities: cardActivities
            });
        }

        await refreshRequestRelatedViews();
    } finally {
        setRequestReplyLoading(id, 'consultor', false);
    }
}

async function replyProjetistaConversation(id) {
    const input = document.getElementById(`reply-projetista-${id}`);
    if (!input || !input.value.trim()) return;

    const conv = conversationsCache.find(c => String(c.id) === String(id));
    const responseText = input.value.trim();
    const cardActivities = collectRequestActivitiesFromCard(id);

    if (!validateRequestActivitiesBeforeReply(cardActivities)) return;

    setRequestReplyLoading(id, 'projetista', true, 'Salvando resposta...');

    try {
        const now = new Date().toISOString();
        if (cardActivities.length && canPersistRequestActivities(conv)) {
            await persistRequestActivities(id, cardActivities);
        }

        let payload = {
            designerResponse: responseText,
            responseAt: now,
            status: 'Encerrado',
            updatedAt: now,
            updatedById: currentUser.id
        };

        let usedDesignerResponseField = true;
        let { error } = await supabaseClient
            .from('OrderRequest')
            .update(payload)
            .eq('id', id);

        if (error && error.message?.includes('designerResponse')) {
            usedDesignerResponseField = false;
            ({ error } = await supabaseClient
                .from('OrderRequest')
                .update({
                    commercialResponse: responseText,
                    responseAt: now,
                    status: 'Encerrado',
                    updatedAt: now,
                    updatedById: currentUser.id
                })
                .eq('id', id));
        }

        if (error) {
            alertAppDialog('Erro ao responder requisição: ' + error.message);
            return;
        }

        if (conv) {
            setRequestReplyLoading(id, 'projetista', true, 'Enviando notificação por e-mail...');
            await notifyOrderRequestEmail('answered', {
                ...conv,
                designerResponse: usedDesignerResponseField ? responseText : null,
                commercialResponse: usedDesignerResponseField ? conv.commercialResponse : responseText,
                status: 'Encerrado',
                activities: cardActivities
            });
        }

        await refreshRequestRelatedViews();
    } finally {
        setRequestReplyLoading(id, 'projetista', false);
    }
}

window.replyConsultorConversation = replyConsultorConversation;
window.replyProjetistaConversation = replyProjetistaConversation;
window.replyConversation = replyConsultorConversation;

function setRequestReplyLoading(id, role, isLoading, message = 'Respondendo...') {
    const btn = document.querySelector(`[data-reply-btn="${role}-${id}"]`);
    const input = document.getElementById(`reply-${role}-${id}`);

    if (btn) {
        if (!btn.dataset.originalText) {
            btn.dataset.originalText = btn.textContent.trim();
        }
        btn.disabled = isLoading;
        btn.textContent = isLoading ? message : btn.dataset.originalText;
        btn.classList.toggle('opacity-60', isLoading);
        btn.classList.toggle('cursor-not-allowed', isLoading);
    }

    if (input) {
        input.disabled = isLoading;
        input.classList.toggle('opacity-60', isLoading);
    }
}

const convFormOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('conv-form')
    : null;

function setConvFormLoading(active, message = 'Processando...', status = 'loading') {
    const submitBtn = document.getElementById('conv-form-submit');
    const encerrarBtn = document.getElementById('conv-form-encerrar');
    const cancelBtn = document.querySelector('#conv-form button[type="button"]');
    const addActivityBtn = document.getElementById('btn-add-request-activity');
    const saveActivitiesBtn = document.getElementById('btn-save-conv-activities');
    const addAttachmentBtn = document.getElementById('btn-add-conv-attachment');
    const fields = document.querySelectorAll('#conv-form input, #conv-form select, #conv-form textarea');
    const show = Boolean(active);

    convFormOverlay?.setLoading(active, message, status);

    [submitBtn, encerrarBtn, cancelBtn, addActivityBtn, saveActivitiesBtn, addAttachmentBtn].forEach(btn => {
        if (!btn) return;
        btn.disabled = show;
        btn.classList.toggle('opacity-60', show);
        btn.classList.toggle('cursor-not-allowed', show);
    });
    fields.forEach(field => { field.disabled = show; });

    if (!show && editingConversationId) {
        const conv = conversationsCache.find(c => Number(c.id) === Number(editingConversationId));
        setupConvModalFieldLocks(conv);
        updateConvAttachmentModalControls(conv);
    }
}

async function encerrarConversationFromModal() {
    const existing = editingConversationId
        ? conversationsCache.find(conv => Number(conv.id) === Number(editingConversationId))
        : null;

    if (!existing || !canEncerrarConvModalRequest(existing)) {
        alertAppDialog('Preencha a resposta e marque todas as atividades como realizadas antes de encerrar.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    const requestActivities = collectRequestActivitiesFromDom().filter(activity => activity.description);
    if (!validateRequestActivitiesBeforeReply(requestActivities)) {
        return;
    }

    const responseText = getConvModalDraftResponseText(existing);
    if (!responseText) {
        alertAppDialog('Preencha a resposta antes de encerrar.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    const confirmed = await confirmAppDialog(
        'A requisição será encerrada e não poderá mais ser respondida.',
        {
            title: 'Encerrar requisição?',
            confirmLabel: 'Encerrar',
            variant: 'warning'
        }
    );
    if (!confirmed) return;

    const now = new Date().toISOString();
    const updatePayload = {
        designerId: existing.designerId,
        designerRequest: existing.designerRequest,
        orderProjectId: existing.orderProjectId ?? null,
        status: 'Encerrado',
        responseAt: existing.responseAt || now,
        updatedAt: now,
        updatedById: currentUser.id
    };

    if (canRespondAsConsultor(existing)) {
        updatePayload.commercialResponse = responseText;
    } else if (canRespondAsProjetista(existing)) {
        updatePayload.designerResponse = responseText;
    }

    try {
        setConvFormLoading(true, 'Encerrando requisição...');

        let { error } = await supabaseClient
            .from('OrderRequest')
            .update(updatePayload)
            .eq('id', editingConversationId);

        if (error?.message?.includes('orderProjectId')) {
            const { orderProjectId: _omit, ...payloadWithoutProject } = updatePayload;
            ({ error } = await supabaseClient
                .from('OrderRequest')
                .update(payloadWithoutProject)
                .eq('id', editingConversationId));
        }

        if (error) {
            alertAppDialog('Erro ao encerrar requisição: ' + error.message);
            return;
        }

        if (canPersistRequestActivities(existing)) {
            await persistRequestActivities(editingConversationId, requestActivities);
        }

        setConvFormLoading(true, 'Enviando notificação por e-mail...');
        await notifyOrderRequestEmail('answered', {
            ...existing,
            designerRequest: existing.designerRequest,
            orderProjectId: existing.orderProjectId ?? null,
            commercialResponse: updatePayload.commercialResponse ?? existing.commercialResponse,
            designerResponse: updatePayload.designerResponse ?? existing.designerResponse,
            status: 'Encerrado',
            activities: requestActivities
        });

        setConvFormLoading(true, 'Atualizando telas...');
        await refreshRequestRelatedViews();

        setConvFormLoading(true, 'Requisição encerrada!', 'success');
        await new Promise(resolve => setTimeout(resolve, 900));
        closeConvModal();
    } finally {
        setConvFormLoading(false);
    }
}

window.encerrarConversationFromModal = encerrarConversationFromModal;

function bindConversationEvents() {
    bindConvAttachmentEvents();

    document.getElementById('conv-order-project')?.addEventListener('change', async () => {
        applyConvDesignerFromSelectedProject();
    });

    document.getElementById("conv-form").addEventListener("submit", async function (e) {
        e.preventDefault();

        const designerId = document.getElementById("conv-designer").value;
        const designerRequest = document.getElementById("conv-request").value.trim();
        const orderProjectId = getConvOrderProjectIdValue();
        const requestActivities = collectRequestActivitiesFromDom().filter(a => a.description);

        const existing = editingConversationId
            ? conversationsCache.find(c => Number(c.id) === Number(editingConversationId))
            : null;
        const respondOnly = existing
            && currentUser?.role !== 'Admin'
            && isConvRespondOnlyMode(existing);
        const lockDesignerRequest = Boolean(existing && (
            respondOnly || (isRequestFromConference(existing) && currentUser?.role !== 'Admin')
        ));

        if (!orderProjectId) {
            alertAppDialog('Selecione o projeto da requisição.');
            document.getElementById('conv-order-project')?.focus();
            return;
        }

        if (isConvModalDetailingContext() && !editingConversationId && !designerId) {
            alertAppDialog('A requisição de detalhamento precisa do projetista e do projeto.');
            return;
        }

        if (!lockDesignerRequest && !designerRequest) {
            alertAppDialog("Informe a solicitação.");
            return;
        }

        setConvFormLoading(true, 'Validando requisição...');

        try {
            const canProceed = await validateConsultorRequestAgainstOpenApproval(
                respondOnly ? (existing?.orderProjectId || orderProjectId) : orderProjectId,
                existing
            );
            if (!canProceed) return;

            if (editingConversationId) {
                setConvFormLoading(true, 'Salvando requisição...');

                if (respondOnly) {
                    const updatePayload = {
                        designerId: existing.designerId,
                        designerRequest: existing.designerRequest,
                        orderProjectId: existing.orderProjectId || orderProjectId,
                        updatedAt: new Date().toISOString(),
                        updatedById: currentUser.id
                    };

                    let { error } = await supabaseClient
                        .from('OrderRequest')
                        .update(updatePayload)
                        .eq('id', editingConversationId);

                    if (error?.message?.includes('orderProjectId')) {
                        const { orderProjectId: _omit, ...payloadWithoutProject } = updatePayload;
                        ({ error } = await supabaseClient
                            .from('OrderRequest')
                            .update(payloadWithoutProject)
                            .eq('id', editingConversationId));
                    }

                    if (error) {
                        alertAppDialog('Erro ao salvar requisição: ' + error.message);
                        return;
                    }

                    if (canPersistRequestActivities(existing)) {
                        await persistRequestActivitiesWithAttachments(
                            editingConversationId,
                            requestActivities,
                            existing.orderId || activeOrderId,
                            existing.orderProjectId
                        );
                    }

                    const responseText = getConvModalDraftResponseText(existing);
                    if (responseText) {
                        const { error: responseError } = await persistRequestDraftResponse(
                            editingConversationId,
                            existing,
                            responseText
                        );
                        if (responseError) {
                            alertAppDialog('Erro ao salvar resposta: ' + responseError.message);
                            return;
                        }
                        if (canRespondAsConsultor(existing)) {
                            existing.commercialResponse = responseText;
                        } else if (canRespondAsProjetista(existing)) {
                            existing.designerResponse = responseText;
                        }
                    }
                } else {
                const updatePayload = {
                    designerId: existing.designerId,
                    designerRequest: lockDesignerRequest ? existing.designerRequest : designerRequest,
                    orderProjectId: existing.orderProjectId || orderProjectId,
                    updatedAt: new Date().toISOString(),
                    updatedById: currentUser.id
                };

                if (existing && isRequestWaitingConsultor(existing) && canRespondAsConsultor(existing)) {
                    const commercialResponse = document.getElementById("conv-response").value.trim();
                    updatePayload.commercialResponse = commercialResponse || null;
                    if (commercialResponse) {
                        updatePayload.responseAt = existing.responseAt || new Date().toISOString();
                        updatePayload.status = 'Encerrado';
                    } else {
                        updatePayload.responseAt = null;
                        updatePayload.status = getInitialRequestStatus(existing.requestProfile);
                    }
                }

                if (existing && isRequestWaitingProjetista(existing) && canEditProjetistaResponse(existing)) {
                    const designerResponse = document.getElementById("conv-designer-response").value.trim();
                    updatePayload.designerResponse = designerResponse || null;
                    if (designerResponse) {
                        updatePayload.responseAt = existing.responseAt || new Date().toISOString();
                        updatePayload.status = 'Encerrado';
                    } else {
                        updatePayload.responseAt = null;
                        updatePayload.status = getInitialRequestStatus(existing.requestProfile);
                    }
                }

                if (updatePayload.status === 'Encerrado'
                    && !validateRequestActivitiesBeforeReply(requestActivities)) {
                    return;
                }

                let { error } = await supabaseClient
                    .from('OrderRequest')
                    .update(updatePayload)
                    .eq('id', editingConversationId);

                if (error?.message?.includes('orderProjectId')) {
                    const { orderProjectId: _omit, ...payloadWithoutProject } = updatePayload;
                    ({ error } = await supabaseClient
                        .from('OrderRequest')
                        .update(payloadWithoutProject)
                        .eq('id', editingConversationId));
                }

                if (error) {
                    alertAppDialog("Erro ao salvar requisição: " + error.message);
                    return;
                }

                if (canPersistRequestActivities(existing)) {
                    setConvFormLoading(true, 'Salvando imagens...');
                    await persistRequestActivitiesWithAttachments(
                        editingConversationId,
                        requestActivities,
                        existing.orderId || activeOrderId,
                        existing.orderProjectId || orderProjectId
                    );
                }

                if (existing && updatePayload.status === 'Encerrado') {
                    setConvFormLoading(true, 'Enviando notificação por e-mail...');
                    await notifyOrderRequestEmail('answered', {
                        ...existing,
                        designerRequest: lockDesignerRequest ? existing.designerRequest : designerRequest,
                        orderProjectId: existing.orderProjectId ?? null,
                        commercialResponse: updatePayload.commercialResponse ?? existing.commercialResponse,
                        designerResponse: updatePayload.designerResponse ?? existing.designerResponse,
                        status: 'Encerrado',
                        activities: requestActivities
                    });
                }
                }
            } else {
                const requestProfile = getRequestProfileForCreate();
                if (!requestProfile) {
                    alertAppDialog("Selecione o perfil da requisição (Projetista ou Consultor).");
                    document.getElementById("conv-profile")?.focus();
                    return;
                }

                setConvFormLoading(true, 'Criando requisição...');

                const payload = {
                    orderId: activeOrderId,
                    designerId,
                    designerRequest,
                    orderProjectId,
                    requestProfile,
                    requestType: isConvModalDetailingContext()
                        ? REQUEST_TYPE_DETAILING
                        : REQUEST_TYPE_PROJECT,
                    status: getInitialRequestStatus(requestProfile),
                    createdById: currentUser.id,
                    updatedById: currentUser.id
                };

                let insertPayload = payload;
                let createdRequest = null;
                let { data, error } = await supabaseClient
                    .from('OrderRequest')
                    .insert([insertPayload])
                    .select('*')
                    .single();

                if (error?.message?.includes('requestType')) {
                    const { requestType: _omitType, ...payloadWithoutType } = insertPayload;
                    insertPayload = payloadWithoutType;
                    ({ data, error } = await supabaseClient
                        .from('OrderRequest')
                        .insert([insertPayload])
                        .select('*')
                        .single());
                }

                createdRequest = data;

                if (error) {
                    alertAppDialog("Erro ao criar requisição: " + error.message);
                    return;
                }

                if (createdRequest) {
                    setConvFormLoading(true, 'Salvando imagens...');
                    await persistRequestActivitiesWithAttachments(
                        createdRequest.id,
                        requestActivities,
                        activeOrderId,
                        orderProjectId
                    );
                    setConvFormLoading(true, 'Enviando notificação por e-mail...');
                    await notifyOrderRequestEmail('created', {
                        ...createdRequest,
                        activities: requestActivities
                    });
                }
            }

            setConvFormLoading(true, 'Atualizando telas...');
            await refreshRequestRelatedViews();

            setConvFormLoading(true, editingConversationId ? 'Requisição salva com sucesso!' : 'Requisição criada com sucesso!', 'success');
            await new Promise(resolve => setTimeout(resolve, 900));

            closeConvModal();
            document.getElementById("conv-form").reset();
            resetConvAttachments();
        } catch (error) {
            setConvFormLoading(true, `Erro ao salvar requisição: ${error.message}`, 'error');
            await new Promise(resolve => setTimeout(resolve, 2200));
        } finally {
            setConvFormLoading(false);
        }
    });
}
