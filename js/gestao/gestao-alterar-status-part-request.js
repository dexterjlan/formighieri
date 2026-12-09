let gestaoAlterarStatusPartRequestCache = [];

const GESTAO_ALTERAR_STATUS_PART_REQUEST_SELECT = `
    id, pieceName, status, orderId, clientId,
    client:Client(name),
    order:salesOrders(orderCode, clientId, client:Client(name)),
    orderProject:OrderProject(orderId, order:salesOrders(orderCode, clientId, client:Client(name)))
`;

function getGestaoAlterarStatusPartRequestOrderCode(row) {
    return String(
        row?.order?.orderCode
        || row?.orderProject?.order?.orderCode
        || ''
    ).trim() || '—';
}

function getGestaoAlterarStatusPartRequestClientName(row) {
    return String(
        row?.client?.name
        || row?.order?.client?.name
        || row?.orderProject?.order?.client?.name
        || (typeof getOrderClientName === 'function' ? getOrderClientName(row?.order) : '')
        || ''
    ).trim() || '—';
}

function normalizeGestaoAlterarStatusPartRequestRow(row) {
    if (!row) return row;
    const order = row.order || row.orderProject?.order || null;
    return { ...row, order };
}

function getGestaoAlterarStatusPartRequestStatusName(row) {
    const status = row?.status;
    return typeof getPartRequestStatusLabel === 'function'
        ? getPartRequestStatusLabel(status)
        : (status || '—');
}

function getGestaoAlterarStatusPartRequestStatusValue(row) {
    return typeof normalizePartRequestStatus === 'function'
        ? normalizePartRequestStatus(row?.status)
        : (row?.status || 'Open');
}

function getGestaoPartRequestStatusOptionsHtml(selectedStatus = '') {
    const selected = typeof normalizePartRequestStatus === 'function'
        ? normalizePartRequestStatus(selectedStatus)
        : String(selectedStatus || 'Open');
    const flow = typeof PART_REQUEST_STATUS_FLOW !== 'undefined'
        ? PART_REQUEST_STATUS_FLOW
        : ['Open', 'Manufacturing', 'Quality', 'Shipping', 'Delivered'];

    return flow.map(value => {
        const label = typeof getPartRequestStatusLabel === 'function'
            ? getPartRequestStatusLabel(value)
            : value;
        return `
            <option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>
                ${escapeHtml(label)}
            </option>
        `;
    }).join('');
}

function setGestaoAlterarStatusPartRequestSaveButtonState(button, state = 'idle', pendingCount = 0) {
    if (!button) return;
    if (state === 'saving') {
        button.dataset.originalLabel = button.textContent;
        button.disabled = true;
        button.textContent = 'Salvando...';
        return;
    }
    button.disabled = pendingCount === 0;
    button.textContent = pendingCount > 0
        ? `Salvar alterações (${pendingCount})`
        : (button.dataset.originalLabel || 'Salvar alterações');
}

function collectGestaoAlterarStatusPartRequestPendingChanges() {
    const tbody = document.getElementById('gestao-alterar-status-part-request-list');
    if (!tbody) return [];

    const changes = [];
    tbody.querySelectorAll('tr[data-part-request-id]').forEach(row => {
        const partRequestId = Number(row.dataset.partRequestId);
        const select = row.querySelector('.gestao-alterar-status-part-request-new');
        const newStatus = String(select?.value || '').trim();
        const currentStatus = String(select?.dataset.currentStatus || '').trim();
        if (!partRequestId || !newStatus || newStatus === currentStatus) return;

        const record = gestaoAlterarStatusPartRequestCache.find(item => Number(item.id) === partRequestId);
        if (!record) return;

        changes.push({
            partRequestId,
            record,
            row,
            select,
            currentStatus,
            newStatus,
            currentStatusName: getGestaoAlterarStatusPartRequestStatusName({ status: currentStatus }),
            newStatusName: getGestaoAlterarStatusPartRequestStatusName({ status: newStatus })
        });
    });
    return changes;
}

function syncGestaoAlterarStatusPartRequestSaveButton() {
    const button = document.getElementById('gestao-alterar-status-part-request-save-all');
    setGestaoAlterarStatusPartRequestSaveButtonState(
        button,
        'idle',
        collectGestaoAlterarStatusPartRequestPendingChanges().length
    );
}

function escapeGestaoAlterarStatusPartRequestIlike(value) {
    return String(value || '')
        .replace(/\\/g, '\\\\')
        .replace(/%/g, '\\%')
        .replace(/_/g, '\\_');
}

async function fetchGestaoAlterarStatusPartRequests(filters = {}) {
    const pieceName = String(filters.pieceName || '').trim();
    const orderCode = String(filters.orderCode || '').trim();
    const clientName = String(filters.clientName || '').trim();

    if (!pieceName && !orderCode && !clientName) {
        return { rows: [], requiresFilter: true };
    }

    let orderIds = null;
    const orderById = {};

    if (orderCode || clientName) {
        const orderSelect = clientName
            ? `id, orderCode, clientId, client:Client!inner(name)`
            : (typeof getSalesOrderMinimalEmbedSelect === 'function'
                ? getSalesOrderMinimalEmbedSelect()
                : 'id, orderCode, clientId');

        let orderQuery = supabaseClient
            .from('salesOrders')
            .select(orderSelect)
            .order('orderCode', { ascending: true })
            .limit(200);

        if (orderCode) {
            orderQuery = orderQuery.ilike('orderCode', `%${escapeGestaoAlterarStatusPartRequestIlike(orderCode)}%`);
        }
        if (clientName) {
            orderQuery = orderQuery.ilike('client.name', `%${escapeGestaoAlterarStatusPartRequestIlike(clientName)}%`);
        }

        const { data: orders, error: ordersError } = await orderQuery;
        if (ordersError) throw new Error(ordersError.message);
        if (!orders?.length) {
            return { rows: [], requiresFilter: false };
        }
        orders.forEach(order => {
            orderById[Number(order.id)] = order;
        });
        orderIds = orders.map(order => order.id);
    }

    let query = supabaseClient
        .from('PartRequest')
        .select(GESTAO_ALTERAR_STATUS_PART_REQUEST_SELECT)
        .order('id', { ascending: false })
        .limit(200);

    if (orderIds?.length) {
        query = query.in('orderId', orderIds);
    }

    if (pieceName) {
        if (/^\d+$/.test(pieceName)) {
            query = query.eq('id', Number(pieceName));
        } else {
            query = query.ilike('pieceName', `%${escapeGestaoAlterarStatusPartRequestIlike(pieceName)}%`);
        }
    }

    let result = await query;
    if (result.error?.message?.includes('orderProject')) {
        let fallbackQuery = supabaseClient
            .from('PartRequest')
            .select('id, pieceName, status, orderId, clientId, client:Client(name), order:salesOrders(orderCode, client:Client(name))')
            .order('id', { ascending: false })
            .limit(200);
        if (orderIds?.length) fallbackQuery = fallbackQuery.in('orderId', orderIds);
        if (pieceName) {
            if (/^\d+$/.test(pieceName)) fallbackQuery = fallbackQuery.eq('id', Number(pieceName));
            else fallbackQuery = fallbackQuery.ilike('pieceName', `%${escapeGestaoAlterarStatusPartRequestIlike(pieceName)}%`);
        }
        result = await fallbackQuery;
    }

    if (result.error) throw new Error(result.error.message);

    let rows = (result.data || []).map(normalizeGestaoAlterarStatusPartRequestRow);

    if (clientName && !orderCode && !orderIds) {
        const needle = clientName.toLowerCase();
        rows = rows.filter(row => getGestaoAlterarStatusPartRequestClientName(row).toLowerCase().includes(needle));
    }

    if (orderIds?.length) {
        rows = rows.filter(row => {
            const orderId = Number(row.orderId)
                || Number(row.orderProject?.orderId)
                || Number(row.orderProject?.order?.id);
            return orderId && orderIds.includes(orderId);
        });
    }

    rows.forEach(row => {
        if (row.orderId && orderById[Number(row.orderId)]) {
            row.order = row.order || orderById[Number(row.orderId)];
        }
    });

    return { rows, requiresFilter: false };
}

function renderGestaoAlterarStatusPartRequestList(rows = gestaoAlterarStatusPartRequestCache) {
    const tbody = document.getElementById('gestao-alterar-status-part-request-list');
    const countEl = document.getElementById('gestao-alterar-status-part-request-count');
    if (!tbody) return;

    if (countEl) {
        countEl.textContent = `${rows.length} peça(s)`;
    }

    if (!rows.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-6 text-center text-xs text-slate-500">
                    Nenhuma requisição de peça encontrada para os filtros informados.
                </td>
            </tr>
        `;
        syncGestaoAlterarStatusPartRequestSaveButton();
        return;
    }

    tbody.innerHTML = rows.map(row => {
        const currentStatusValue = getGestaoAlterarStatusPartRequestStatusValue(row);
        const currentStatusName = getGestaoAlterarStatusPartRequestStatusName(row);
        return `
            <tr data-part-request-id="${row.id}">
                <td class="p-3 text-xs text-slate-800">${escapeHtml(row.pieceName || '—')}</td>
                <td class="p-3 font-mono text-xs text-indigo-800 whitespace-nowrap">${escapeHtml(getGestaoAlterarStatusPartRequestOrderCode(row))}</td>
                <td class="p-3 text-xs text-slate-700">${escapeHtml(getGestaoAlterarStatusPartRequestClientName(row))}</td>
                <td class="p-3 text-xs text-slate-600 whitespace-nowrap">${escapeHtml(currentStatusName)}</td>
                <td class="p-3">
                    <select class="gestao-alterar-status-part-request-new w-full min-w-[160px] px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-500"
                        data-current-status="${escapeHtml(currentStatusValue)}">
                        ${getGestaoPartRequestStatusOptionsHtml(currentStatusValue)}
                    </select>
                </td>
            </tr>
        `;
    }).join('');

    tbody.querySelectorAll('.gestao-alterar-status-part-request-new').forEach(select => {
        select.addEventListener('change', syncGestaoAlterarStatusPartRequestSaveButton);
    });
    syncGestaoAlterarStatusPartRequestSaveButton();
}

async function saveGestaoAlterarStatusPartRequestPendingChanges() {
    if (!canAccessGestao()) return;

    const changes = collectGestaoAlterarStatusPartRequestPendingChanges();
    if (!changes.length) {
        alertAppDialog('Nenhuma alteração de status para salvar.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    const summaryLines = changes.slice(0, 8).map(change => (
        `• #${change.partRequestId} ${change.record.pieceName || '—'}: ${change.currentStatusName} → ${change.newStatusName}`
    ));
    const extraCount = changes.length - summaryLines.length;
    const extraLine = extraCount > 0 ? `\n... e mais ${extraCount} peça(s).` : '';

    const confirmed = await confirmAppDialog(
        `Confirmar alteração de status de ${changes.length} requisição(ões) de peça?\n\n${summaryLines.join('\n')}${extraLine}`
    );
    if (!confirmed) return;

    await withGestaoCadastroSaveOverlay(
        document.getElementById('gestao-alterar-status-part-request-panel'),
        async () => {
            const button = document.getElementById('gestao-alterar-status-part-request-save-all');
            setGestaoAlterarStatusPartRequestSaveButtonState(button, 'saving');
            const now = new Date().toISOString();
            const errors = [];

            for (const change of changes) {
                const { error } = await supabaseClient
                    .from('PartRequest')
                    .update({
                        status: change.newStatus,
                        updatedAt: now,
                        updatedById: currentUser?.id || null
                    })
                    .eq('id', change.partRequestId);

                if (error) {
                    errors.push(`#${change.partRequestId}: ${error.message}`);
                    continue;
                }

                change.record.status = change.newStatus;
                if (change.select) {
                    change.select.dataset.currentStatus = change.newStatus;
                }
                const statusCell = change.row?.querySelector('td:nth-child(4)');
                if (statusCell) {
                    statusCell.textContent = change.newStatusName;
                }
            }

            syncGestaoAlterarStatusPartRequestSaveButton();

            if (errors.length) {
                alertAppDialog(
                    `${changes.length - errors.length} peça(s) atualizada(s). Falhas:\n${errors.join('\n')}`,
                    { variant: 'warning', title: 'Aviso' }
                );
                return;
            }

            alertAppDialog(`${changes.length} peça(s) atualizada(s) com sucesso.`, { variant: 'success', title: 'Sucesso' });
        }
    );
}

async function loadGestaoAlterarStatusPartRequestList() {
    const tbody = document.getElementById('gestao-alterar-status-part-request-list');
    const countEl = document.getElementById('gestao-alterar-status-part-request-count');
    if (!tbody || !canAccessGestao()) return;

    const pieceName = document.getElementById('gestao-alterar-status-part-request-filter-piece')?.value.trim() || '';
    const orderCode = typeof getOrderSearchFilterComboboxTerm === 'function'
        ? getOrderSearchFilterComboboxTerm(
            'gestao-alterar-status-part-request',
            'gestao-alterar-status-part-request-filter-order-search'
        )
        : '';
    const clientName = document.getElementById('gestao-alterar-status-part-request-filter-client')?.value.trim() || '';

    if (!pieceName && !orderCode && !clientName) {
        gestaoAlterarStatusPartRequestCache = [];
        if (countEl) countEl.textContent = '0 peça(s)';
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-6 text-center text-xs text-slate-500">
                    Informe peça, pedido e/ou cliente para buscar requisições.
                </td>
            </tr>
        `;
        syncGestaoAlterarStatusPartRequestSaveButton();
        return;
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="5" class="p-6 text-center text-xs text-slate-500">Carregando peças...</td>
        </tr>
    `;
    syncGestaoAlterarStatusPartRequestSaveButton();

    try {
        const result = await fetchGestaoAlterarStatusPartRequests({ pieceName, orderCode, clientName });
        gestaoAlterarStatusPartRequestCache = result.rows || [];
        renderGestaoAlterarStatusPartRequestList(gestaoAlterarStatusPartRequestCache);
    } catch (error) {
        console.error('loadGestaoAlterarStatusPartRequestList:', error);
        gestaoAlterarStatusPartRequestCache = [];
        if (countEl) countEl.textContent = '0 peça(s)';
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-6 text-center text-xs text-red-600">
                    Erro ao carregar peças: ${escapeHtml(error.message)}
                </td>
            </tr>
        `;
        syncGestaoAlterarStatusPartRequestSaveButton();
    }
}

function resetGestaoAlterarStatusPartRequestFilters() {
    const pieceInput = document.getElementById('gestao-alterar-status-part-request-filter-piece');
    if (pieceInput) pieceInput.value = '';
    if (typeof clearOrderSearchFilterCombobox === 'function') {
        clearOrderSearchFilterCombobox('gestao-alterar-status-part-request');
    }
    const clientInput = document.getElementById('gestao-alterar-status-part-request-filter-client');
    if (clientInput) clientInput.value = '';
    loadGestaoAlterarStatusPartRequestList();
}

function initGestaoAlterarStatusPartRequestOrderCombobox() {
    if (typeof initOrderSearchFilterCombobox !== 'function') return;
    initOrderSearchFilterCombobox('gestao-alterar-status-part-request', {
        wrap: document.getElementById('gestao-alterar-status-part-request-filter-order-wrap'),
        input: document.getElementById('gestao-alterar-status-part-request-filter-order-search'),
        list: document.getElementById('gestao-alterar-status-part-request-filter-order-list')
    });
}

function bindGestaoAlterarStatusPartRequestEvents() {
    document.getElementById('gestao-alterar-status-part-request-filter-form')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        await loadGestaoAlterarStatusPartRequestList();
    });

    document.getElementById('gestao-alterar-status-part-request-filter-clear')?.addEventListener('click', () => {
        resetGestaoAlterarStatusPartRequestFilters();
    });

    document.getElementById('gestao-alterar-status-part-request-save-all')?.addEventListener('click', () => {
        saveGestaoAlterarStatusPartRequestPendingChanges();
    });
}

bindGestaoAlterarStatusPartRequestEvents();
initGestaoAlterarStatusPartRequestOrderCombobox();

window.loadGestaoAlterarStatusPartRequestList = loadGestaoAlterarStatusPartRequestList;