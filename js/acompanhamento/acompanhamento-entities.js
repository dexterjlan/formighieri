function buildFollowUpDisplayRow(base) {
    return {
        entityType: base.entityType,
        entityId: base.entityId != null ? Number(base.entityId) : null,
        followUpId: base.followUpId != null ? Number(base.followUpId) : null,
        orderId: base.orderId != null ? Number(base.orderId) : null,
        orderProjectId: base.orderProjectId != null ? Number(base.orderProjectId) : null,
        orderCode: base.orderCode || '—',
        clientName: base.clientName || '—',
        projectName: base.projectName || '—',
        entityLabel: base.entityLabel || FOLLOW_UP_ENTITY_LABEL[base.entityType] || base.entityType,
        statusLabel: base.statusLabel || '—',
        statusClass: base.statusClass || 'bg-slate-100 text-slate-600',
        meta: base.meta || null
    };
}

function getFollowUpRevisionTypeLabel(revisionType) {
    const type = String(revisionType || '').trim();
    if (type === 'commercial_technical' || (typeof REVISION_TYPE_COMMERCIAL_TECHNICAL !== 'undefined'
        && type === REVISION_TYPE_COMMERCIAL_TECHNICAL)) {
        return 'Revisão Técnica';
    }
    if (type === 'commercial_commercial' || (typeof REVISION_TYPE_COMMERCIAL_COMMERCIAL !== 'undefined'
        && type === REVISION_TYPE_COMMERCIAL_COMMERCIAL)) {
        return 'Revisão Comercial';
    }
    if (type === 'technical_reviewer' || (typeof REVISION_TYPE_TECHNICAL_REVISOR !== 'undefined'
        && type === REVISION_TYPE_TECHNICAL_REVISOR)) {
        return 'Revisão Técnica (Revisor)';
    }
    if (type === 'third_party' || (typeof REVISION_TYPE_THIRD_PARTY !== 'undefined'
        && type === REVISION_TYPE_THIRD_PARTY)) {
        return 'Revisão Terceiro';
    }

    if (typeof mapDbRevisionTypeToLegacy === 'function') {
        const legacy = mapDbRevisionTypeToLegacy(revisionType);
        if (legacy === 'comercial') return 'Revisão Comercial';
        if (legacy === 'technical_reviewer') return 'Revisão Técnica (Revisor)';
        if (legacy === 'third_party') return 'Revisão Terceiro';
        if (legacy === 'tecnica') return 'Revisão Técnica';
    }

    return 'Revisão';
}

function formatFollowUpOrderRequestLabel(request) {
    const id = request?.id;
    const suffix = id ? ` #${id}` : '';
    const requestType = typeof getRequestType === 'function' ? getRequestType(request) : request?.requestType;
    if (requestType === 'detailing'
        || (typeof REQUEST_TYPE_DETAILING !== 'undefined' && requestType === REQUEST_TYPE_DETAILING)) {
        return `Requisição de Detalhamento${suffix}`;
    }
    const profile = String(request?.requestProfile || 'Projetista').trim();
    if (profile === 'Consultor') {
        return `Requisição do Consultor${suffix}`;
    }
    return `Requisição de Projeto${suffix}`;
}

function formatFollowUpPurchaseLabel(purchase) {
    const type = String(purchase?.purchaseType || 'Compra').trim();
    const id = purchase?.id;
    return id ? `Compra — ${type} #${id}` : `Compra — ${type}`;
}

function formatFollowUpPartRequestLabel(part) {
    const id = part?.id;
    const name = String(part?.pieceName || '').trim();
    if (name) {
        return id ? `Requisição de peça — ${name} #${id}` : `Requisição de peça — ${name}`;
    }
    return id ? `Requisição de peça #${id}` : 'Requisição de peça';
}

function formatFollowUpDetailingLabel(detailing) {
    const typeLabel = typeof formatDetailingTypeLabel === 'function'
        ? formatDetailingTypeLabel(detailing?.detailingType)
        : (detailing?.detailingType || 'Detalhamento');
    const id = detailing?.id;
    return id ? `Detalhamento — ${typeLabel} #${id}` : `Detalhamento — ${typeLabel}`;
}

async function resolveFollowUpProjectIdsForSearch(orderId, orderProjectId) {
    const rootId = Number(orderProjectId);
    const ids = new Set();
    if (rootId) ids.add(rootId);

    const normalizedOrderId = Number(orderId);
    if (!normalizedOrderId || !rootId) {
        return [...ids];
    }

    let result = await supabaseClient
        .from('OrderProject')
        .select('id, isAggregator, aggregatorOrderProjectId')
        .eq('orderId', normalizedOrderId);

    if (result.error) {
        console.warn('resolveFollowUpProjectIdsForSearch:', result.error);
        return [...ids];
    }

    const projects = result.data || [];
    const selected = projects.find(project => Number(project.id) === rootId);

    if (selected && typeof isOrderProjectAggregator === 'function' && isOrderProjectAggregator(selected)) {
        if (typeof getOrderProjectAggregatorChildProjectsFromList === 'function') {
            getOrderProjectAggregatorChildProjectsFromList(projects, rootId)
                .forEach(child => ids.add(Number(child.id)));
        }
    }

    const parentId = Number(selected?.aggregatorOrderProjectId);
    if (parentId) {
        ids.add(parentId);
        if (typeof getOrderProjectAggregatorChildProjectsFromList === 'function') {
            getOrderProjectAggregatorChildProjectsFromList(projects, parentId)
                .forEach(child => ids.add(Number(child.id)));
        }
    }

    return [...ids].filter(Boolean);
}

function getFollowUpOrderProjectStatusLabel(projectOrWorkflow) {
    if (typeof getCommercialApprovalProjectStatusName === 'function') {
        const name = getCommercialApprovalProjectStatusName(projectOrWorkflow);
        if (name) return name;
    }
    if (typeof getOrderProjectStatusName === 'function') {
        const name = getOrderProjectStatusName(projectOrWorkflow);
        if (name) return name;
    }
    return projectOrWorkflow?.projectStatus?.name
        || projectOrWorkflow?.projectStatusName
        || '—';
}

function getFollowUpOrderProjectStatusBadgeClass(statusName) {
    if (typeof getOrderProjectStatusBadgeClass === 'function') {
        return getOrderProjectStatusBadgeClass(statusName);
    }
    if (typeof getPendenciasProjectStatusBadgeClass === 'function') {
        return getPendenciasProjectStatusBadgeClass(statusName);
    }
    return 'bg-slate-100 text-slate-600';
}

function getFollowUpRevisionStatusLabel(revision) {
    if (!revision) return '—';
    if (revision.status === 'closed' || revision.revisionCompletedAt) return 'Encerrada';
    if (revision.revisionStartedAt) return 'Iniciado';
    return 'Aberta';
}

function formatPartRequestStatusLabel(status) {
    const map = {
        Open: 'Aberto',
        Closed: 'Encerrado',
        Canceled: 'Cancelado'
    };
    return map[String(status || '').trim()] || status || '—';
}

async function fetchOrderProjectFollowUpContext(orderProjectId, orderId = null) {
    const projectId = Number(orderProjectId);
    if (!projectId) return null;

    const { data: project, error } = await supabaseClient
        .from('OrderProject')
        .select(`
            id, name, orderId,
            projectStatus:OrderProjectStatus(name),
            order:salesOrders(id, orderCode, client:Client(name))
        `)
        .eq('id', projectId)
        .maybeSingle();

    if (error || !project) {
        console.warn('fetchOrderProjectFollowUpContext:', error);
        return null;
    }

    const resolvedOrderId = Number(orderId || project.orderId || project.order?.id || 0) || null;

    return {
        orderProjectId: projectId,
        orderId: resolvedOrderId,
        projectName: project.name || '—',
        projectStatusName: project.projectStatus?.name || '',
        orderCode: project.order?.orderCode || '—',
        clientName: typeof getOrderClientName === 'function'
            ? (getOrderClientName(project.order) || '—')
            : (project.order?.client?.name || '—')
    };
}

async function fetchFollowUpCandidatesForOrderProject(orderProjectId, context = null) {
    const ctx = context || await fetchOrderProjectFollowUpContext(orderProjectId);
    if (!ctx) return [];

    const projectId = ctx.orderProjectId;
    const projectIds = await resolveFollowUpProjectIdsForSearch(ctx.orderId, projectId);
    const rows = [];

    const orderRequestSelect = 'id, status, requestType, requestProfile, orderId, orderProjectId';
    let orderRequestQuery = supabaseClient
        .from('OrderRequest')
        .select(orderRequestSelect)
        .order('id', { ascending: false });

    if (ctx.orderId) {
        const orderRequestFilter = projectIds.length === 1
            ? `orderProjectId.eq.${projectIds[0]},and(orderId.eq.${ctx.orderId},orderProjectId.is.null)`
            : `orderProjectId.in.(${projectIds.join(',')}),and(orderId.eq.${ctx.orderId},orderProjectId.is.null)`;
        orderRequestQuery = orderRequestQuery.or(orderRequestFilter);
    } else if (projectIds.length === 1) {
        orderRequestQuery = orderRequestQuery.eq('orderProjectId', projectIds[0]);
    } else {
        orderRequestQuery = orderRequestQuery.in('orderProjectId', projectIds);
    }

    let requestsResult = await orderRequestQuery;

    if (requestsResult.error && ctx.orderId) {
        requestsResult = await supabaseClient
            .from('OrderRequest')
            .select(orderRequestSelect)
            .in('orderProjectId', projectIds)
            .order('id', { ascending: false });
    }

    const [
        partsResult,
        purchasesResult,
        revisionsResult,
        thirdPartyResult,
        measurementLinksResult,
        conferenceLinksResult,
        eaiLinksResult,
        detailingsResult,
        approvalResult
    ] = await Promise.all([
        supabaseClient.from('PartRequest').select('id, status, pieceName, orderProjectId').in('orderProjectId', projectIds).order('id', { ascending: false }),
        supabaseClient.from('Purchase').select('id, status, purchaseType, orderProjectId').in('orderProjectId', projectIds).order('id', { ascending: false }),
        supabaseClient.from('Revision').select('id, status, revisionType, revisionStartedAt, revisionCompletedAt, orderProjectId').in('orderProjectId', projectIds).order('id', { ascending: false }),
        supabaseClient.from('ThirdPartyProject').select('id, status, name, orderProjectId, thirdPartySubtype:ThirdPartySubtype(name)').in('orderProjectId', projectIds).order('id', { ascending: false }),
        supabaseClient.from('MeasurementProject').select('orderProjectId, measurementId, measurement:Measurement(id, status, name)').in('orderProjectId', projectIds),
        supabaseClient.from('PreliminaryDesignConferenceProject').select('orderProjectId, conferenceId, conference:PreliminaryDesignConference(id, status)').in('orderProjectId', projectIds),
        supabaseClient.from('ExternalAssemblyInspectionProject').select('orderProjectId, inspectionId, inspection:ExternalAssemblyInspection(id, status)').in('orderProjectId', projectIds),
        supabaseClient.from('Detailing').select('id, status, detailingType, orderProjectId').in('orderProjectId', projectIds).order('id', { ascending: false }),
        typeof queryCommercialWorkflowProjects === 'function' && ctx.orderId
            ? queryCommercialWorkflowProjects(ctx.orderId)
            : Promise.resolve({ data: [], error: null })
    ]);

    if (requestsResult.error) {
        console.warn('fetchFollowUpCandidatesForOrderProject OrderRequest:', requestsResult.error);
    }

    (requestsResult.data || []).forEach(request => {
        const linkedProjectId = Number(request.orderProjectId) || projectId;
        const statusName = typeof normalizeRequestStatus === 'function'
            ? normalizeRequestStatus(request)
            : (request.status || '—');
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.ORDER_REQUEST,
            entityId: request.id,
            orderId: ctx.orderId,
            orderProjectId: linkedProjectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: formatFollowUpOrderRequestLabel(request),
            statusLabel: statusName,
            statusClass: typeof getRequestStatusBadgeClass === 'function'
                ? getRequestStatusBadgeClass(statusName)
                : 'bg-slate-100 text-slate-600',
            meta: { request }
        }));
    });

    (partsResult.data || []).forEach(part => {
        const statusLabel = formatPartRequestStatusLabel(part.status);
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.PART_REQUEST,
            entityId: part.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: formatFollowUpPartRequestLabel(part),
            statusLabel,
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { part }
        }));
    });

    (purchasesResult.data || []).forEach(purchase => {
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.PURCHASE,
            entityId: purchase.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: formatFollowUpPurchaseLabel(purchase),
            statusLabel: purchase.status || '—',
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { purchase }
        }));
    });

    (revisionsResult.data || []).forEach(revision => {
        const typeLabel = getFollowUpRevisionTypeLabel(revision.revisionType);
        const statusLabel = getFollowUpRevisionStatusLabel(revision);
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.REVISION,
            entityId: revision.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: revision.id ? `${typeLabel} #${revision.id}` : typeLabel,
            statusLabel,
            statusClass: statusLabel === 'Encerrada'
                ? 'bg-emerald-100 text-emerald-800'
                : (statusLabel === 'Iniciado' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'),
            meta: { revision }
        }));
    });

    (thirdPartyResult.data || []).forEach(project => {
        const label = typeof getThirdPartyProjectLabel === 'function'
            ? getThirdPartyProjectLabel(project)
            : (project.name || project.thirdPartySubtype?.name || `Terceiro #${project.id}`);
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.THIRD_PARTY_PROJECT,
            entityId: project.id,
            orderId: ctx.orderId,
            orderProjectId: Number(project.orderProjectId) || projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: label.startsWith('Projeto terceiro') ? label : `Projeto terceiro — ${label}`,
            statusLabel: project.status || '—',
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { thirdPartyProject: project }
        }));
    });

    (measurementLinksResult.data || []).forEach(link => {
        const measurement = link.measurement;
        if (!measurement?.id) return;
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.MEASUREMENT,
            entityId: measurement.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: measurement.name
                ? `Medição — ${measurement.name} #${measurement.id}`
                : `Medição / vistoria #${measurement.id}`,
            statusLabel: measurement.status || '—',
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { measurement }
        }));
    });

    (conferenceLinksResult.data || []).forEach(link => {
        const conference = link.conference;
        if (!conference?.id) return;
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.PRELIMINARY_DESIGN_CONFERENCE,
            entityId: conference.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: `Conferência de anteprojeto #${conference.id}`,
            statusLabel: conference.status || '—',
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { conference }
        }));
    });

    (eaiLinksResult.data || []).forEach(link => {
        const inspection = link.inspection;
        if (!inspection?.id) return;
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.EXTERNAL_ASSEMBLY_INSPECTION,
            entityId: inspection.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: `Vistoria montagem externa #${inspection.id}`,
            statusLabel: inspection.status || '—',
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { inspection }
        }));
    });

    (detailingsResult.data || []).forEach(detailing => {
        const typeLabel = typeof formatDetailingTypeLabel === 'function'
            ? formatDetailingTypeLabel(detailing.detailingType)
            : (detailing.detailingType || 'Detalhamento');
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.DETAILING,
            entityId: detailing.id,
            orderId: ctx.orderId,
            orderProjectId: projectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: ctx.projectName,
            entityLabel: formatFollowUpDetailingLabel(detailing),
            statusLabel: detailing.status || '—',
            statusClass: 'bg-slate-100 text-slate-700',
            meta: { detailing }
        }));
    });

  const approvals = (approvalResult.data || []).filter(item => Number(item.orderProjectId) === projectId
        || Number(item.id) === projectId);
    approvals.forEach(approval => {
        const orderProjectId = Number(approval.orderProjectId || approval.id);
        const projectDisplayName = approval.orderProject?.name || ctx.projectName;
        const statusLabel = getFollowUpOrderProjectStatusLabel(approval)
            || getFollowUpOrderProjectStatusLabel(ctx)
            || '—';
        rows.push(buildFollowUpDisplayRow({
            entityType: FOLLOW_UP_ENTITY_TYPE.COMMERCIAL_APPROVAL,
            entityId: orderProjectId,
            orderId: ctx.orderId,
            orderProjectId,
            orderCode: ctx.orderCode,
            clientName: ctx.clientName,
            projectName: projectDisplayName || ctx.projectName,
            entityLabel: 'Projeto',
            statusLabel,
            statusClass: getFollowUpOrderProjectStatusBadgeClass(statusLabel),
            meta: { approval }
        }));
    });

    return rows;
}

async function enrichUserFollowUpRows(followUpRows = []) {
    if (!followUpRows.length) return [];

    const enriched = [];

    for (const row of followUpRows) {
        if (row.entityType === FOLLOW_UP_ENTITY_TYPE.FREE_TEXT) {
            const ctx = row.orderProjectId
                ? await fetchOrderProjectFollowUpContext(row.orderProjectId, row.orderId)
                : null;
            enriched.push(buildFollowUpDisplayRow({
                followUpId: row.id,
                entityType: FOLLOW_UP_ENTITY_TYPE.FREE_TEXT,
                entityId: null,
                orderId: row.orderId || ctx?.orderId || null,
                orderProjectId: row.orderProjectId || null,
                orderCode: ctx?.orderCode || '—',
                clientName: ctx?.clientName || '—',
                projectName: ctx?.projectName || (row.orderProjectId ? '—' : 'Nota livre'),
                entityLabel: row.freeTextTitle || 'Nota',
                statusLabel: row.freeTextNote ? 'Com observação' : '—',
                statusClass: 'bg-violet-100 text-violet-800',
                meta: { freeTextNote: row.freeTextNote }
            }));
            continue;
        }

        const projectId = row.orderProjectId;
        const candidates = projectId
            ? await fetchFollowUpCandidatesForOrderProject(projectId)
            : [];
        const match = candidates.find(item => item.entityType === row.entityType
            && Number(item.entityId) === Number(row.entityId));

        if (match) {
            enriched.push({ ...match, followUpId: row.id });
            continue;
        }

        const ctx = projectId
            ? await fetchOrderProjectFollowUpContext(projectId, row.orderId)
            : null;
        const isOrderProjectFollowUp = row.entityType === FOLLOW_UP_ENTITY_TYPE.COMMERCIAL_APPROVAL;
        const fallbackStatus = isOrderProjectFollowUp && ctx
            ? getFollowUpOrderProjectStatusLabel(ctx)
            : '—';
        enriched.push(buildFollowUpDisplayRow({
            followUpId: row.id,
            entityType: row.entityType,
            entityId: row.entityId,
            orderId: row.orderId || ctx?.orderId || null,
            orderProjectId: projectId || (isOrderProjectFollowUp ? Number(row.entityId) : null),
            orderCode: ctx?.orderCode || '—',
            clientName: ctx?.clientName || '—',
            projectName: ctx?.projectName || '—',
            entityLabel: isOrderProjectFollowUp
                ? 'Projeto'
                : `${FOLLOW_UP_ENTITY_LABEL[row.entityType] || row.entityType} #${row.entityId}`,
            statusLabel: fallbackStatus,
            statusClass: isOrderProjectFollowUp
                ? getFollowUpOrderProjectStatusBadgeClass(fallbackStatus)
                : 'bg-slate-100 text-slate-500'
        }));
    }

    return enriched;
}

async function ensureFollowUpOrderContext(orderId) {
    const normalizedOrderId = Number(orderId);
    if (!normalizedOrderId) return;
    if (typeof activeOrderId !== 'undefined') {
        activeOrderId = normalizedOrderId;
    }
}

async function fetchOrderRequestForFollowUpDetail(requestId) {
    const id = Number(requestId);
    if (!id) return null;

    const selectWithProject = `
        *,
        order:salesOrders(${typeof getSalesOrderMinimalEmbedSelect === 'function' ? getSalesOrderMinimalEmbedSelect() : 'id, orderCode'}),
        orderProject:OrderProject(id, name, projectCode, environmentType:EnvironmentType(name))
    `;

    let result = await supabaseClient
        .from('OrderRequest')
        .select(selectWithProject)
        .eq('id', id)
        .maybeSingle();

    if (result.error?.message?.includes('orderProject')) {
        result = await supabaseClient
            .from('OrderRequest')
            .select(`*, order:salesOrders(${typeof getSalesOrderMinimalEmbedSelect === 'function' ? getSalesOrderMinimalEmbedSelect() : 'id, orderCode'})`)
            .eq('id', id)
            .maybeSingle();
    }

    if (result.error?.message?.includes('salesOrders')) {
        result = await supabaseClient
            .from('OrderRequest')
            .select('*, orderProject:OrderProject(id, name, projectCode)')
            .eq('id', id)
            .maybeSingle();
    }

    if (result.error || !result.data) {
        console.warn('fetchOrderRequestForFollowUpDetail:', result.error);
        return null;
    }

    return result.data;
}

async function openFollowUpOrderRequestDetail(requestId) {
    const id = Number(requestId);
    if (!id) return;

    let request = await fetchOrderRequestForFollowUpDetail(id);
    if (!request) {
        alertAppDialog('Requisição não encontrada.');
        return;
    }

    if (typeof attachRequestActivitiesToConv === 'function') {
        request = await attachRequestActivitiesToConv(request);
    }

    if (typeof upsertConversationIntoCache === 'function') {
        upsertConversationIntoCache(request);
    }

    await ensureFollowUpOrderContext(request.orderId);

    if (typeof canEditConversation === 'function' && canEditConversation(request) && typeof editConversation === 'function') {
        await editConversation(id);
        return;
    }

    if (typeof viewConversationDetails === 'function') {
        await viewConversationDetails(id);
        return;
    }

    alertAppDialog('Não foi possível abrir a requisição.');
}

async function openFollowUpPartRequestDetail(partRequestId) {
    const id = Number(partRequestId);
    if (!id) return;

    if (typeof fetchPartRequestRecordById !== 'function') {
        alertAppDialog('Não foi possível carregar a solicitação de peça.');
        return;
    }

    const record = await fetchPartRequestRecordById(id);
    if (!record) {
        alertAppDialog('Solicitação de peça não encontrada.');
        return;
    }

    await ensureFollowUpOrderContext(record.orderId);

    if (typeof openPartRequestForm === 'function') {
        await openPartRequestForm(record);
        return;
    }

    alertAppDialog('Não foi possível abrir a solicitação de peça.');
}

async function openFollowUpEntityDetail(row) {
    if (!row || row.entityType === FOLLOW_UP_ENTITY_TYPE.FREE_TEXT) {
        const note = row?.meta?.freeTextNote;
        alertAppDialog(note ? String(note) : 'Nota sem texto adicional.');
        return;
    }

    await ensureFollowUpOrderContext(row.orderId);

    const entityId = Number(row.entityId);
    if (!entityId) return;

    switch (row.entityType) {
        case FOLLOW_UP_ENTITY_TYPE.ORDER_REQUEST:
            await openFollowUpOrderRequestDetail(entityId);
            return;
        case FOLLOW_UP_ENTITY_TYPE.PART_REQUEST:
            await openFollowUpPartRequestDetail(entityId);
            return;
        case FOLLOW_UP_ENTITY_TYPE.PURCHASE:
            if (typeof openPurchaseModal === 'function') {
                await openPurchaseModal(entityId);
            }
            return;
        case FOLLOW_UP_ENTITY_TYPE.REVISION:
            if (typeof openPesquisasRevisionDetail === 'function') {
                let revision = row.meta?.revision;
                if (!revision) {
                    const { data } = await supabaseClient
                        .from('Revision')
                        .select('id, status, revisionType, revisionStartedAt, revisionCompletedAt, orderProjectId, thirdPartyProjectId')
                        .eq('id', entityId)
                        .maybeSingle();
                    revision = data;
                }
                if (revision && typeof pesquisasRevisionsCache !== 'undefined') {
                    const idx = pesquisasRevisionsCache.findIndex(item => Number(item.id) === entityId);
                    if (idx < 0) {
                        pesquisasRevisionsCache = [...pesquisasRevisionsCache, {
                            ...revision,
                            orderProjectId: revision.orderProjectId || row.orderProjectId,
                            orderProject: { id: row.orderProjectId, name: row.projectName }
                        }];
                    }
                }
                await openPesquisasRevisionDetail(entityId);
            }
            return;
        case FOLLOW_UP_ENTITY_TYPE.THIRD_PARTY_PROJECT:
            if (typeof fetchThirdPartyProjectsByOrderProjectId === 'function' && row.orderProjectId) {
                const list = await fetchThirdPartyProjectsByOrderProjectId(row.orderProjectId);
                const project = (list || []).find(item => Number(item.id) === entityId);
                if (project && typeof openThirdPartyProjectDetailModal === 'function') {
                    await openThirdPartyProjectDetailModal(project);
                    return;
                }
            }
            alertAppDialog('Projeto terceiro não encontrado.');
            return;
        case FOLLOW_UP_ENTITY_TYPE.MEASUREMENT:
            if (typeof openMeasurementModal === 'function') {
                await openMeasurementModal(entityId, { readOnly: false });
            }
            return;
        case FOLLOW_UP_ENTITY_TYPE.PRELIMINARY_DESIGN_CONFERENCE:
            if (typeof openPreliminaryDesignConferenceFromPendencias === 'function') {
                await openPreliminaryDesignConferenceFromPendencias(entityId);
            }
            return;
        case FOLLOW_UP_ENTITY_TYPE.EXTERNAL_ASSEMBLY_INSPECTION:
            if (typeof openExternalAssemblyInspectionListModal === 'function' && row.orderProjectId) {
                await openExternalAssemblyInspectionListModal(row.orderProjectId, row.projectName);
            }
            return;
        case FOLLOW_UP_ENTITY_TYPE.DETAILING:
            if (typeof openPesquisasDetailingDetail === 'function') {
                await openPesquisasDetailingDetail(row.orderProjectId, row.projectName, {
                    detailingId: entityId
                });
                return;
            }
            if (typeof openDetailingModal === 'function') {
                await openDetailingModal(row.orderProjectId, row.projectName);
            }
            return;
        case FOLLOW_UP_ENTITY_TYPE.COMMERCIAL_APPROVAL: {
            const projectId = Number(row.orderProjectId || entityId);
            if (!projectId) {
                alertAppDialog('Projeto não encontrado.');
                return;
            }
            if (typeof openProjectViewModal === 'function') {
                await openProjectViewModal(projectId);
                return;
            }
            alertAppDialog('Não foi possível abrir o projeto.');
            return;
        }
        default:
            alertAppDialog('Abertura desta entidade ainda não configurada.');
    }
}

window.fetchFollowUpCandidatesForOrderProject = fetchFollowUpCandidatesForOrderProject;
window.enrichUserFollowUpRows = enrichUserFollowUpRows;
window.openFollowUpEntityDetail = openFollowUpEntityDetail;
window.fetchOrderProjectFollowUpContext = fetchOrderProjectFollowUpContext;