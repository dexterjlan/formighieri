let gestaoCancelDetailingRowsCache = [];

const gestaoCancelDetailingOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('gestao-cancel-detailing')
    : null;

const GESTAO_CANCEL_DETAILING_STATUS_CANCELADO = typeof DETALHAMENTO_STATUS_CANCELADO !== 'undefined'
    ? DETALHAMENTO_STATUS_CANCELADO
    : 'Cancelado';

const GESTAO_CANCEL_DETAILING_STATUS_PRONTO = 'Pronto';

const GESTAO_CANCEL_DETAILING_STATUS_AGUARDANDO = 'Aguardando Detalhamento';
const GESTAO_CANCEL_DETAILING_STATUS_EM_ANDAMENTO = 'Detalhamento';

function getGestaoCancelDetailingSelect() {
    const orderSelect = typeof getSalesOrderMinimalEmbedSelect === 'function'
        ? getSalesOrderMinimalEmbedSelect()
        : 'id, orderCode, clientId, client:Client(name)';
    return `
        id, orderProjectId, detailingType, status, startedAt, createdAt,
        orderProject:OrderProject(
            id, orderId, projectCode, name, statusId,
            order:salesOrders(${orderSelect}),
            projectStatus:OrderProjectStatus(id, name)
        )
    `;
}

function setGestaoCancelDetailingLoading(active, message = 'Processando...', status = 'loading') {
    gestaoCancelDetailingOverlay?.setLoading(active, message, status);
}

function getGestaoCancelDetailingFilters() {
    return {
        orderCode: typeof getOrderSearchFilterComboboxTerm === 'function'
            ? getOrderSearchFilterComboboxTerm('gestao-cancel-detailing', 'gestao-cancel-detailing-filter-order-search')
            : '',
        clientName: document.getElementById('gestao-cancel-detailing-filter-client')?.value.trim() || ''
    };
}

function initGestaoCancelDetailingOrderCombobox() {
    if (typeof initOrderSearchFilterCombobox !== 'function') return;
    initOrderSearchFilterCombobox('gestao-cancel-detailing', {
        wrap: document.getElementById('gestao-cancel-detailing-filter-order-wrap'),
        input: document.getElementById('gestao-cancel-detailing-filter-order-search'),
        list: document.getElementById('gestao-cancel-detailing-filter-order-list')
    });
}

function getGestaoCancelDetailingProjectStatusName(row) {
    const project = row?.orderProject;
    return project?.projectStatus?.name
        || (typeof gestaoProjectStatusesCache !== 'undefined'
            ? gestaoProjectStatusesCache.find(status => Number(status.id) === Number(project?.statusId))?.name
            : null)
        || '—';
}

function matchesGestaoCancelDetailingFilters(row, filters = {}) {
    const orderCode = String(filters.orderCode || '').trim().toLowerCase();
    const clientName = String(filters.clientName || '').trim().toLowerCase();
    const order = row?.orderProject?.order;

    if (orderCode) {
        const code = String(order?.orderCode || '').trim().toLowerCase();
        if (!code.includes(orderCode)) return false;
    }
    if (clientName) {
        const client = typeof getOrderClientName === 'function'
            ? String(getOrderClientName(order) || '').trim().toLowerCase()
            : String(order?.client?.name || '').trim().toLowerCase();
        if (!client.includes(clientName)) return false;
    }
    return true;
}

function canGestaoValidateDetailingStatus(status) {
    const normalized = String(status || '').trim();
    return normalized !== GESTAO_CANCEL_DETAILING_STATUS_PRONTO
        && normalized !== GESTAO_CANCEL_DETAILING_STATUS_CANCELADO;
}

function canGestaoCancelDetailingStatus(status) {
    const normalized = String(status || '').trim();
    if (typeof isDetailingStatusCanceled === 'function' && isDetailingStatusCanceled(normalized)) {
        return false;
    }
    return normalized !== GESTAO_CANCEL_DETAILING_STATUS_CANCELADO;
}

function canGestaoReopenDetailingStatus(status) {
    const normalized = String(status || '').trim();
    return normalized === GESTAO_CANCEL_DETAILING_STATUS_PRONTO
        || normalized === GESTAO_CANCEL_DETAILING_STATUS_CANCELADO;
}

function resolveGestaoReopenDetailingTargetStatus(startedAt) {
    return startedAt
        ? GESTAO_CANCEL_DETAILING_STATUS_EM_ANDAMENTO
        : GESTAO_CANCEL_DETAILING_STATUS_AGUARDANDO;
}

function formatGestaoReopenDetailingTargetLabel(targetStatus) {
    return targetStatus === GESTAO_CANCEL_DETAILING_STATUS_EM_ANDAMENTO
        ? 'Detalhamento (em andamento)'
        : 'Aguardando Detalhamento';
}

async function fetchGestaoCancelDetailingRows(filters = {}) {
    let { data, error } = await supabaseClient
        .from('Detailing')
        .select(getGestaoCancelDetailingSelect())
        .order('createdAt', { ascending: false })
        .limit(500);

    if (error?.message?.includes('projectStatus')) {
        ({ data, error } = await supabaseClient
            .from('Detailing')
            .select(`
                id, orderProjectId, detailingType, status, startedAt, createdAt,
                orderProject:OrderProject(
                    id, orderId, projectCode, name, statusId,
                    order:salesOrders(id, orderCode, clientId, client:Client(name))
                )
            `)
            .order('createdAt', { ascending: false })
            .limit(500));
    }

    if (error?.message?.includes('detailingType')) {
        ({ data, error } = await supabaseClient
            .from('Detailing')
            .select(`
                id, orderProjectId, status, startedAt, createdAt,
                orderProject:OrderProject(
                    id, orderId, projectCode, name, statusId,
                    order:salesOrders(id, orderCode, clientId, client:Client(name))
                )
            `)
            .order('createdAt', { ascending: false })
            .limit(500));
    }

    if (error?.message?.includes('Detailing')) {
        throw new Error('Tabela Detailing não encontrada.');
    }
    if (error) throw new Error(error.message);

    return (data || [])
        .filter(row => matchesGestaoCancelDetailingFilters(row, filters))
        .filter(row => !(typeof isOrderProjectGroupedChild === 'function'
            && isOrderProjectGroupedChild(row.orderProject)));
}

function renderGestaoCancelDetailingEmptyRow(message) {
    return `
        <tr>
            <td colspan="7" class="p-6 text-center text-xs text-slate-500">${escapeHtml(message)}</td>
        </tr>
    `;
}

function renderGestaoCancelDetailingList(rows = gestaoCancelDetailingRowsCache) {
    const tbody = document.getElementById('gestao-cancel-detailing-list');
    const countEl = document.getElementById('gestao-cancel-detailing-count');
    if (!tbody) return;

    if (countEl) {
        countEl.textContent = `${rows.length} projeto${rows.length === 1 ? '' : 's'}`;
    }

    if (!rows.length) {
        tbody.innerHTML = renderGestaoCancelDetailingEmptyRow(
            'Nenhum detalhamento encontrado para os filtros informados.'
        );
        return;
    }

    tbody.innerHTML = rows.map(row => {
        const project = row.orderProject || {};
        const projectName = project.name || '—';
        const projectStatus = getGestaoCancelDetailingProjectStatusName(row);
        const projectStatusClass = typeof getOrderProjectStatusBadgeClass === 'function'
            ? getOrderProjectStatusBadgeClass(projectStatus)
            : 'bg-slate-100 text-slate-700';
        const detailingStatus = row.status || '—';
        const detailingStatusClass = typeof getDetalhamentoStatusBadgeClass === 'function'
            ? getDetalhamentoStatusBadgeClass(detailingStatus)
            : 'bg-slate-100 text-slate-700';
        const typeLabel = typeof formatDetailingTypeLabel === 'function'
            ? formatDetailingTypeLabel(row.detailingType)
            : 'Montagem';

        const showValidate = canGestaoValidateDetailingStatus(detailingStatus);
        const showCancel = canGestaoCancelDetailingStatus(detailingStatus);
        const showReopen = canGestaoReopenDetailingStatus(detailingStatus);
        const reopenTargetStatus = resolveGestaoReopenDetailingTargetStatus(row.startedAt);
        const reopenButtonHtml = showReopen
            ? `<button type="button"
                    class="gestao-change-detailing-reopen text-[10px] bg-indigo-700 text-white hover:bg-indigo-800 px-2.5 py-1 rounded-lg font-medium whitespace-nowrap"
                    data-detailing-id="${row.id}"
                    data-project-name="${escapeHtml(projectName)}"
                    data-order-code="${escapeHtml(project.order?.orderCode || '')}"
                    data-detailing-type-label="${escapeHtml(typeLabel)}"
                    data-started-at="${escapeHtml(row.startedAt || '')}"
                    data-target-status="${escapeHtml(reopenTargetStatus)}">
                    Reabrir
                </button>`
            : '';
        const validateButtonHtml = showValidate
            ? `<button type="button"
                    class="gestao-change-detailing-validate text-[10px] bg-teal-700 text-white hover:bg-teal-800 px-2.5 py-1 rounded-lg font-medium whitespace-nowrap"
                    data-detailing-id="${row.id}"
                    data-project-id="${Number(project.id)}"
                    data-project-name="${escapeHtml(projectName)}"
                    data-order-code="${escapeHtml(project.order?.orderCode || '')}"
                    data-detailing-type-label="${escapeHtml(typeLabel)}"
                    data-current-status="${escapeHtml(detailingStatus)}">
                    Validar
                </button>`
            : '';
        const cancelButtonHtml = showCancel
            ? `<button type="button"
                    class="gestao-cancel-detailing-cancel text-[10px] bg-rose-700 text-white hover:bg-rose-800 px-2.5 py-1 rounded-lg font-medium whitespace-nowrap"
                    data-detailing-id="${row.id}"
                    data-project-id="${Number(project.id)}"
                    data-project-name="${escapeHtml(projectName)}"
                    data-order-code="${escapeHtml(project.order?.orderCode || '')}"
                    data-detailing-type-label="${escapeHtml(typeLabel)}">
                    Cancelar
                </button>`
            : '';
        const actionsHtml = validateButtonHtml || cancelButtonHtml || reopenButtonHtml
            ? `<div class="flex flex-wrap justify-end gap-1">${reopenButtonHtml}${validateButtonHtml}${cancelButtonHtml}</div>`
            : '<span class="text-[10px] text-slate-300">—</span>';

        return `
            <tr data-detailing-id="${row.id}" data-project-id="${project.id}">
                <td class="p-3 font-mono text-xs text-indigo-800 whitespace-nowrap">${escapeHtml(project.order?.orderCode || '—')}</td>
                <td class="p-3 text-xs text-slate-700">${escapeHtml(typeof getOrderClientName === 'function' ? (getOrderClientName(project.order) || '—') : '—')}</td>
                <td class="p-3 text-xs text-slate-800">${escapeHtml(projectName)}</td>
                <td class="p-3 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(typeLabel)}</td>
                <td class="p-3 whitespace-nowrap">
                    <span class="inline-flex text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${detailingStatusClass}">
                        ${escapeHtml(detailingStatus)}
                    </span>
                </td>
                <td class="p-3 whitespace-nowrap">
                    <span class="inline-flex text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${projectStatusClass}">
                        ${escapeHtml(projectStatus)}
                    </span>
                </td>
                <td class="p-3 text-right">${actionsHtml}</td>
            </tr>
        `;
    }).join('');
}

async function loadGestaoCancelDetailingList() {
    const tbody = document.getElementById('gestao-cancel-detailing-list');
    const countEl = document.getElementById('gestao-cancel-detailing-count');
    if (!tbody || !isAdmin()) return;

    tbody.innerHTML = renderGestaoCancelDetailingEmptyRow('Carregando...');
    if (countEl) countEl.textContent = '…';

    try {
        if (typeof loadGestaoProjectStatuses === 'function' && !(gestaoProjectStatusesCache || []).length) {
            await loadGestaoProjectStatuses();
        }

        const filters = getGestaoCancelDetailingFilters();
        gestaoCancelDetailingRowsCache = await fetchGestaoCancelDetailingRows(filters);
        renderGestaoCancelDetailingList(gestaoCancelDetailingRowsCache);
    } catch (error) {
        console.error('loadGestaoCancelDetailingList:', error);
        gestaoCancelDetailingRowsCache = [];
        if (countEl) countEl.textContent = '0 projetos';
        tbody.innerHTML = renderGestaoCancelDetailingEmptyRow(`Erro ao buscar: ${error.message}`);
    }
}

function resetGestaoCancelDetailingFilters() {
    if (typeof clearOrderSearchFilterCombobox === 'function') {
        clearOrderSearchFilterCombobox('gestao-cancel-detailing');
    }
    const clientInput = document.getElementById('gestao-cancel-detailing-filter-client');
    if (clientInput) clientInput.value = '';
}

async function updateGestaoDetailingStatus(detailingId, newStatus, options = {}) {
    if (!isAdmin()) {
        alertAppDialog('Somente administradores podem alterar o status do detalhamento por esta tela.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    const key = Number(detailingId);
    if (!key || !newStatus) {
        alertAppDialog('Detalhamento inválido.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    const now = new Date().toISOString();
    const userId = currentUser?.id || null;
    const payload = {
        status: newStatus,
        updatedAt: now,
        updatedById: userId
    };

    if (newStatus === GESTAO_CANCEL_DETAILING_STATUS_PRONTO) {
        payload.completedAt = now;
    }
    if (options.clearCompletedAt) {
        payload.completedAt = null;
    }

    try {
        setGestaoCancelDetailingLoading(true, options.loadingMessage || 'Salvando...');

        const { data, error } = await supabaseClient
            .from('Detailing')
            .update(payload)
            .eq('id', key)
            .select('id, orderProjectId, status, designerId, orderProject:OrderProject(name)')
            .maybeSingle();

        if (error) {
            if (newStatus === GESTAO_CANCEL_DETAILING_STATUS_CANCELADO
                && /Detailing_status_check|check constraint|violates check/i.test(error.message || '')) {
                throw new Error(
                    'Status Cancelado ainda não existe no banco. Execute supabase/feats/add-detailing-status-cancelado.sql no Supabase SQL Editor.'
                );
            }
            throw error;
        }

        if (newStatus === GESTAO_CANCEL_DETAILING_STATUS_PRONTO
            && typeof notifyMatrixDetailingCompleted === 'function'
            && data?.orderProjectId) {
            setGestaoCancelDetailingLoading(true, 'Enviando notificação...', 'loading');
            try {
                await notifyMatrixDetailingCompleted({
                    orderProjectId: data.orderProjectId,
                    designerId: data.designerId,
                    projectName: data.orderProject?.name || options.projectName || '',
                    designerName: currentUser?.name || ''
                });
            } catch (notifyError) {
                console.warn('updateGestaoDetailingStatus (Matrix):', notifyError);
            }
        }

        setGestaoCancelDetailingLoading(true, 'Atualizando lista...', 'loading');
        await loadGestaoCancelDetailingList();
        setGestaoCancelDetailingLoading(true, options.successMessage || 'Status atualizado.', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        setGestaoCancelDetailingLoading(false);
    } catch (error) {
        console.error('updateGestaoDetailingStatus:', error);
        setGestaoCancelDetailingLoading(true, `Erro: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        setGestaoCancelDetailingLoading(false);
    }
}

async function validateGestaoDetailingRecord(detailingId, projectName, orderCode, detailingTypeLabel, currentStatus) {
    const key = Number(detailingId);
    if (!key) return;

    const normalizedStatus = String(currentStatus || '').trim();
    if (normalizedStatus === GESTAO_CANCEL_DETAILING_STATUS_PRONTO) {
        alertAppDialog('Este detalhamento já está validado (Pronto).');
        return;
    }

    const label = [orderCode, projectName].filter(Boolean).join(' — ') || projectName || 'projeto';
    const typePart = detailingTypeLabel ? ` (${detailingTypeLabel})` : '';
    const confirmed = await confirmAppDialog(
        `Validar o detalhamento${typePart} de "${label}"? O status passará para Pronto. O projeto não será alterado.`,
        { title: 'Validar detalhamento', confirmLabel: 'Validar' }
    );
    if (!confirmed) return;

    await updateGestaoDetailingStatus(key, GESTAO_CANCEL_DETAILING_STATUS_PRONTO, {
        projectName,
        loadingMessage: 'Validando detalhamento...',
        successMessage: 'Detalhamento validado (Pronto).'
    });
}

async function reopenGestaoDetailingRecord(detailingId, projectName, orderCode, detailingTypeLabel, targetStatus) {
    const key = Number(detailingId);
    if (!key || !targetStatus) return;

    const label = [orderCode, projectName].filter(Boolean).join(' — ') || projectName || 'projeto';
    const typePart = detailingTypeLabel ? ` (${detailingTypeLabel})` : '';
    const statusLabel = formatGestaoReopenDetailingTargetLabel(targetStatus);
    const confirmed = await confirmAppDialog(
        `Reabrir o detalhamento${typePart} de "${label}"? O status voltará para ${statusLabel}, permitindo editar novamente no FGP.`,
        { title: 'Reabrir detalhamento', confirmLabel: 'Reabrir' }
    );
    if (!confirmed) return;

    await updateGestaoDetailingStatus(key, targetStatus, {
        clearCompletedAt: true,
        loadingMessage: 'Reabrindo detalhamento...',
        successMessage: 'Detalhamento reaberto para edição.'
    });
}

async function cancelGestaoDetailingRecord(detailingId, projectName, orderCode, detailingTypeLabel) {
    const key = Number(detailingId);
    if (!key) return;

    const label = [orderCode, projectName].filter(Boolean).join(' — ') || projectName || 'projeto';
    const typePart = detailingTypeLabel ? ` (${detailingTypeLabel})` : '';
    const confirmed = await confirmAppDialog(
        `Cancelar o detalhamento${typePart} de "${label}"? O status passará para Cancelado. O projeto não será alterado.`,
        { title: 'Cancelar detalhamento', confirmLabel: 'Cancelar detalhamento', variant: 'danger' }
    );
    if (!confirmed) return;

    await updateGestaoDetailingStatus(key, GESTAO_CANCEL_DETAILING_STATUS_CANCELADO, {
        loadingMessage: 'Cancelando detalhamento...',
        successMessage: 'Detalhamento cancelado.'
    });
}

function showGestaoCancelDetailingPanel() {
    if (!isAdmin()) {
        alertAppDialog('Somente administradores podem acessar Alterar Status Detalhamento.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (typeof showSystemSettings === 'function') {
        void showSystemSettings('cancel-detailing');
    }
}

function bindGestaoCancelDetailingEvents() {
    document.getElementById('settings-nav-cancel-detailing')?.addEventListener('click', () => {
        showGestaoCancelDetailingPanel();
    });

    document.getElementById('gestao-cancel-detailing-filter-form')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        await loadGestaoCancelDetailingList();
    });

    document.getElementById('gestao-cancel-detailing-filter-clear')?.addEventListener('click', async () => {
        resetGestaoCancelDetailingFilters();
        await loadGestaoCancelDetailingList();
    });

    document.getElementById('gestao-cancel-detailing-list')?.addEventListener('click', async (event) => {
        const reopenButton = event.target.closest('.gestao-change-detailing-reopen');
        if (reopenButton) {
            await reopenGestaoDetailingRecord(
                Number(reopenButton.dataset.detailingId),
                reopenButton.dataset.projectName || '',
                reopenButton.dataset.orderCode || '',
                reopenButton.dataset.detailingTypeLabel || '',
                reopenButton.dataset.targetStatus || ''
            );
            return;
        }

        const validateButton = event.target.closest('.gestao-change-detailing-validate');
        if (validateButton) {
            await validateGestaoDetailingRecord(
                Number(validateButton.dataset.detailingId),
                validateButton.dataset.projectName || '',
                validateButton.dataset.orderCode || '',
                validateButton.dataset.detailingTypeLabel || '',
                validateButton.dataset.currentStatus || ''
            );
            return;
        }

        const cancelButton = event.target.closest('.gestao-cancel-detailing-cancel');
        if (!cancelButton) return;
        await cancelGestaoDetailingRecord(
            Number(cancelButton.dataset.detailingId),
            cancelButton.dataset.projectName || '',
            cancelButton.dataset.orderCode || '',
            cancelButton.dataset.detailingTypeLabel || ''
        );
    });
}

bindGestaoCancelDetailingEvents();
initGestaoCancelDetailingOrderCombobox();

window.loadGestaoCancelDetailingList = loadGestaoCancelDetailingList;