const GESTAO_CONTROL_PANEL_PURCHASE_TYPE_TERCEIRO = typeof IMPLANTACAO_PURCHASE_TYPE_TERCEIRO !== 'undefined'
    ? IMPLANTACAO_PURCHASE_TYPE_TERCEIRO
    : 'Terceiro';

const GESTAO_CONTROL_PANEL_MIN_STATUS_SORT_ORDER = 8;
const GESTAO_CONTROL_PANEL_MAX_STATUS_SORT_ORDER = 21;
const GESTAO_CONTROL_PANEL_ID_CHUNK_SIZE = 200;
const GESTAO_CONTROL_PANEL_PROJECT_QUERY_LIMIT = 2000;

const gestaoControlPanelOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('gestao-control-panel')
    : null;

let gestaoControlPanelOrdersCache = [];

function setGestaoControlPanelLoading(active, message = 'Carregando painel...', status = 'loading') {
    gestaoControlPanelOverlay?.setLoading(active, message, status);
}

function isGestaoControlPanelHiddenProject(project) {
    if (typeof isReplacedOrderProject === 'function' && isReplacedOrderProject(project)) return true;
    if (typeof isOrderProjectGroupedChild === 'function' && isOrderProjectGroupedChild(project)) return true;
    return Boolean(project?.isReplaced);
}

function getGestaoControlPanelEligibleStatusIds() {
    const statuses = typeof gestaoProjectStatusesCache !== 'undefined'
        ? gestaoProjectStatusesCache
        : [];

    return statuses
        .filter(status => {
            const sortOrder = Number(status.sortOrder);
            return sortOrder >= GESTAO_CONTROL_PANEL_MIN_STATUS_SORT_ORDER
                && sortOrder <= GESTAO_CONTROL_PANEL_MAX_STATUS_SORT_ORDER;
        })
        .map(status => Number(status.id))
        .filter(Boolean);
}

function getGestaoControlPanelFilters() {
    const combobox = typeof getOrderSearchFilterCombobox === 'function'
        ? getOrderSearchFilterCombobox('gestao-control-panel')
        : null;
    const selectedOrder = combobox?.getSelectedOrder?.() || null;

    return {
        selectedOrderId: selectedOrder?.id ? Number(selectedOrder.id) : null,
        orderCode: typeof getOrderSearchFilterComboboxTerm === 'function'
            ? getOrderSearchFilterComboboxTerm('gestao-control-panel', 'gestao-control-panel-filter-order-search')
            : '',
        clientName: document.getElementById('gestao-control-panel-filter-client')?.value.trim() || ''
    };
}

function initGestaoControlPanelOrderCombobox() {
    if (typeof initOrderSearchFilterCombobox !== 'function') return;
    initOrderSearchFilterCombobox('gestao-control-panel', {
        wrap: document.getElementById('gestao-control-panel-filter-order-wrap'),
        input: document.getElementById('gestao-control-panel-filter-order-search'),
        list: document.getElementById('gestao-control-panel-filter-order-list')
    });
}

function resetGestaoControlPanelFilters() {
    if (typeof clearOrderSearchFilterCombobox === 'function') {
        clearOrderSearchFilterCombobox('gestao-control-panel');
    }
    const clientInput = document.getElementById('gestao-control-panel-filter-client');
    if (clientInput) clientInput.value = '';
}

function matchesGestaoControlPanelOrderFilters(order, filters = {}) {
    const selectedOrderId = Number(filters.selectedOrderId || 0);
    if (selectedOrderId && Number(order?.id) !== selectedOrderId) {
        return false;
    }

    const orderCode = String(filters.orderCode || '').trim().toLowerCase();
    if (orderCode && !selectedOrderId) {
        const code = String(order?.orderCode || '').trim().toLowerCase();
        if (!code.includes(orderCode)) return false;
    }

    const clientName = String(filters.clientName || '').trim().toLowerCase();
    if (clientName) {
        const client = typeof getOrderClientName === 'function'
            ? String(getOrderClientName(order) || '').trim().toLowerCase()
            : String(order?.client?.name || '').trim().toLowerCase();
        if (!client.includes(clientName)) return false;
    }

    return true;
}

function chunkGestaoControlPanelIds(ids = [], size = GESTAO_CONTROL_PANEL_ID_CHUNK_SIZE) {
    const unique = [...new Set(ids.map(id => Number(id)).filter(Boolean))];
    const chunks = [];
    for (let index = 0; index < unique.length; index += size) {
        chunks.push(unique.slice(index, index + size));
    }
    return chunks;
}

async function fetchGestaoControlPanelRowsInChunks(table, select, column, ids) {
    const rows = [];
    for (const chunk of chunkGestaoControlPanelIds(ids)) {
        const { data, error } = await supabaseClient
            .from(table)
            .select(select)
            .in(column, chunk);

        if (error) {
            if (error.message?.includes(table)) return rows;
            throw error;
        }
        rows.push(...(data || []));
    }
    return rows;
}

function getGestaoControlPanelProjectStatusLabel(project) {
    return project?.projectStatus?.name
        || (typeof gestaoProjectStatusesCache !== 'undefined'
            ? gestaoProjectStatusesCache.find(status => Number(status.id) === Number(project?.statusId))?.name
            : null)
        || '—';
}

function getGestaoControlPanelCharacteristicLabels(rows = []) {
    if (typeof getProjectCharacteristicLabelsFromRows === 'function') {
        return getProjectCharacteristicLabelsFromRows(rows);
    }
    return (rows || [])
        .map(row => row.characteristic?.name)
        .filter(Boolean);
}

function buildGestaoControlPanelPurchaseLookup(purchases = []) {
    const byImplItemId = new Map();
    const byImplIdAndType = new Map();

    (purchases || []).forEach(purchase => {
        const implItemId = Number(purchase.implementationPurchaseItemId || 0);
        if (implItemId > 0) {
            byImplItemId.set(implItemId, purchase);
        }

        const implId = Number(purchase.implementationId || 0);
        const purchaseType = String(purchase.purchaseType || '').trim();
        if (implId > 0 && purchaseType) {
            const key = `${implId}::${purchaseType}`;
            if (!byImplIdAndType.has(key)) {
                byImplIdAndType.set(key, purchase);
            }
        }
    });

    return { byImplItemId, byImplIdAndType };
}

function resolveGestaoControlPanelPurchaseForItem(item, implementationId, lookup) {
    if (!item || !lookup) return null;

    const itemId = Number(item.id || 0);
    if (itemId > 0 && lookup.byImplItemId.has(itemId)) {
        return lookup.byImplItemId.get(itemId);
    }

    const implId = Number(implementationId || 0);
    const purchaseType = String(item.purchaseType || '').trim();
    if (implId > 0 && purchaseType) {
        return lookup.byImplIdAndType.get(`${implId}::${purchaseType}`) || null;
    }

    return null;
}

function isGestaoControlPanelImplItemSentToCompras(item, implementationId, lookup) {
    if (!item) return false;
    if (item.sentToCommercial === true) return true;
    return Boolean(resolveGestaoControlPanelPurchaseForItem(item, implementationId, lookup));
}

function isGestaoControlPanelStandalonePurchase(purchase) {
    return Number(purchase?.implementationPurchaseItemId || 0) <= 0;
}

function renderGestaoControlPanelBadge(label, badgeClass = 'bg-slate-100 text-slate-700') {
    const text = String(label ?? '').trim() || '—';
    return `<span class="gestao-control-panel-badge ${badgeClass}">${escapeHtml(text)}</span>`;
}

function renderGestaoControlPanelYesNoBadge(sent) {
    return sent
        ? renderGestaoControlPanelBadge('Sim', 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200/80')
        : renderGestaoControlPanelBadge('Não', 'bg-amber-100 text-amber-800 ring-1 ring-amber-200/80');
}

function getGestaoControlPanelProjectStatusBadgeClass(project) {
    const label = getGestaoControlPanelProjectStatusLabel(project);
    if (typeof getOrderProjectStatusBadgeClass === 'function') {
        return getOrderProjectStatusBadgeClass(label);
    }
    return 'bg-slate-100 text-slate-700';
}

function renderGestaoControlPanelProjectStatusBadge(project) {
    const label = getGestaoControlPanelProjectStatusLabel(project);
    const statusBadge = renderGestaoControlPanelBadge(label, getGestaoControlPanelProjectStatusBadgeClass(project));
    const substatusFlags = typeof renderOrderProjectOpenSubstatusFlagsHtml === 'function'
        ? renderOrderProjectOpenSubstatusFlagsHtml(project)
        : '';
    if (!substatusFlags) return statusBadge;
    return `<span class="inline-flex flex-wrap items-center justify-end gap-1">${statusBadge}${substatusFlags}</span>`;
}

function renderGestaoControlPanelThirdPartyStatusBadge(status) {
    const label = typeof getThirdPartyProjectStatusLabel === 'function'
        ? getThirdPartyProjectStatusLabel(status)
        : (status || '—');
    const badgeClass = typeof getThirdPartyProjectStatusBadgeClass === 'function'
        ? getThirdPartyProjectStatusBadgeClass(status)
        : 'bg-slate-100 text-slate-700';
    return renderGestaoControlPanelBadge(label, badgeClass);
}

function renderGestaoControlPanelCompraStatusBadge(status) {
    const label = String(status || '—').trim() || '—';
    const badgeClass = typeof getCompraStatusBadgeClass === 'function'
        ? getCompraStatusBadgeClass(label)
        : 'bg-slate-100 text-slate-700';
    return renderGestaoControlPanelBadge(label, badgeClass);
}

function renderGestaoControlPanelImplantacaoStatusBadge(status) {
    const label = String(status || '—').trim() || '—';
    const badgeClass = typeof getImplantacaoStatusBadgeClass === 'function'
        ? getImplantacaoStatusBadgeClass(label)
        : 'bg-teal-100 text-teal-800';
    return renderGestaoControlPanelBadge(label, badgeClass);
}

function formatGestaoControlPanelDeliveryDate(value) {
    if (typeof formatGestaoDate === 'function') {
        return formatGestaoDate(value);
    }
    return value || '—';
}

function getGestaoControlPanelDeliveryLabel(project, order) {
    const orderId = Number(project?.orderId || order?.id || 0);
    const hasPhases = typeof orderHasDeliveryPhases === 'function'
        ? orderHasDeliveryPhases(orderId)
        : (typeof getOrderPhasesForOrder === 'function' && (getOrderPhasesForOrder(orderId) || []).length >= 2);

    if (hasPhases && typeof getOrderProjectPhaseDisplay === 'function') {
        const phase = getOrderProjectPhaseDisplay(project, orderId);
        if (phase?.dateLabel) {
            const phaseName = String(phase.name || 'Fase').trim() || 'Fase';
            return `${phaseName}: ${phase.dateLabel}`;
        }
    }

    const dateLabel = formatGestaoControlPanelDeliveryDate(order?.clientDeliveryDate);
    return `Entrega: ${dateLabel}`;
}

function renderGestaoControlPanelDeliveryBadge(project, order) {
    const label = getGestaoControlPanelDeliveryLabel(project, order);
    return renderGestaoControlPanelBadge(
        label,
        'bg-sky-100 text-sky-900 ring-1 ring-sky-200/80'
    );
}

function summarizeGestaoControlPanelOrderStatuses(projects = []) {
    const counts = new Map();
    (projects || []).forEach(project => {
        const label = getGestaoControlPanelProjectStatusLabel(project);
        counts.set(label, (counts.get(label) || 0) + 1);
    });
    return [...counts.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
        .map(([label, count]) => {
            const badgeClass = typeof getOrderProjectStatusBadgeClass === 'function'
                ? getOrderProjectStatusBadgeClass(label)
                : 'bg-slate-100 text-slate-700';
            const suffix = count > 1 ? ` (${count})` : '';
            return renderGestaoControlPanelBadge(`${label}${suffix}`, badgeClass);
        })
        .join('');
}

function renderGestaoControlPanelChipList(labels = [], emptyLabel = 'Nenhuma') {
    if (!labels.length) {
        return `<span class="text-xs text-slate-400">${escapeHtml(emptyLabel)}</span>`;
    }
    return `
        <div class="gestao-control-panel-chip-list">
            ${labels.map(label => `
                <span class="gestao-control-panel-chip">${escapeHtml(label)}</span>
            `).join('')}
        </div>
    `;
}

function getGestaoControlPanelThirdPartySubtypeId(row) {
    return Number(row?.thirdPartySubtypeId || row?.thirdPartySubtype?.id || 0) || null;
}

function resolveGestaoControlPanelThirdPartyCompra(thirdPartyRow, context = {}) {
    const orderProjectId = Number(thirdPartyRow?.orderProjectId || 0);
    const subtypeId = getGestaoControlPanelThirdPartySubtypeId(thirdPartyRow);
    if (!orderProjectId || !subtypeId) {
        return { sent: false, purchaseStatus: null };
    }

    const projectPurchases = context.purchasesByProjectId?.get(orderProjectId) || [];
    const directPurchase = projectPurchases.find(purchase =>
        String(purchase.purchaseType || '') === GESTAO_CONTROL_PANEL_PURCHASE_TYPE_TERCEIRO
        && Number(purchase.thirdPartySubtypeId) === subtypeId
    );
    if (directPurchase) {
        return { sent: true, purchaseStatus: directPurchase.status || null };
    }

    const implementation = context.implementationByProjectId?.get(orderProjectId);
    const implementationId = Number(implementation?.id || 0);
    if (!implementationId) {
        return { sent: false, purchaseStatus: null };
    }

    const implItems = context.implPurchaseItemsByImplementationId?.get(implementationId) || [];
    const terceiroItem = implItems.find(item =>
        String(item.purchaseType || '') === GESTAO_CONTROL_PANEL_PURCHASE_TYPE_TERCEIRO
        && Number(item.thirdPartySubtypeId) === subtypeId
    );

    if (!terceiroItem) {
        const purchaseByItemOnly = projectPurchases.find(purchase =>
            Number(purchase.implementationPurchaseItemId) > 0
            && String(purchase.purchaseType || '') === GESTAO_CONTROL_PANEL_PURCHASE_TYPE_TERCEIRO
            && Number(purchase.thirdPartySubtypeId) === subtypeId
        );
        if (purchaseByItemOnly) {
            return { sent: true, purchaseStatus: purchaseByItemOnly.status || null };
        }
        return { sent: false, purchaseStatus: null };
    }

    const purchaseLookup = context.purchaseLookup;
    const sent = isGestaoControlPanelImplItemSentToCompras(
        terceiroItem,
        implementationId,
        purchaseLookup
    );
    const linkedPurchase = resolveGestaoControlPanelPurchaseForItem(
        terceiroItem,
        implementationId,
        purchaseLookup
    ) || projectPurchases.find(purchase =>
        Number(purchase.implementationPurchaseItemId) === Number(terceiroItem.id)
    );

    return {
        sent,
        purchaseStatus: linkedPurchase?.status || null
    };
}

function renderGestaoControlPanelThirdPartyRows(rows = [], context = {}) {
    if (!rows.length) {
        return '<p class="gestao-control-panel-empty">Nenhum projeto de terceiro.</p>';
    }

    return `
        <div class="gestao-control-panel-table-wrap">
            <table class="gestao-control-panel-table">
                <thead>
                    <tr>
                        <th>Terceiro</th>
                        <th>Status</th>
                        <th>Enviado p/ compras</th>
                        <th>Status compra</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(row => {
                        const name = row.thirdPartySubtype?.name || `Terceiro #${row.id}`;
                        const compra = resolveGestaoControlPanelThirdPartyCompra(row, context);
                        return `
                            <tr>
                                <td class="gestao-control-panel-table__primary">${escapeHtml(name)}</td>
                                <td>${renderGestaoControlPanelThirdPartyStatusBadge(row.status)}</td>
                                <td>${renderGestaoControlPanelYesNoBadge(compra.sent)}</td>
                                <td>${compra.sent
                                    ? renderGestaoControlPanelCompraStatusBadge(compra.purchaseStatus)
                                    : renderGestaoControlPanelBadge('—', 'bg-slate-100 text-slate-500')
                                }</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function renderGestaoControlPanelImplantacaoBlock(implementation, purchaseItems = [], purchaseLookup) {
    if (!implementation) {
        return `
            <p class="gestao-control-panel-empty gestao-control-panel-empty--muted">
                Implantação não aberta.
            </p>
        `;
    }

    const implStatus = implementation.status || '—';
    const sentAt = implementation.purchasesSentAt
        ? (typeof formatGestaoDate === 'function'
            ? formatGestaoDate(implementation.purchasesSentAt)
            : implementation.purchasesSentAt)
        : null;

    const items = (purchaseItems || []).slice().sort((a, b) => {
        const typeCompare = String(a.purchaseType || '').localeCompare(String(b.purchaseType || ''), 'pt-BR');
        if (typeCompare !== 0) return typeCompare;
        return Number(a.id || 0) - Number(b.id || 0);
    });

    let listsHtml = '<p class="gestao-control-panel-empty">Nenhuma lista de compra na implantação.</p>';
    if (items.length) {
        listsHtml = `
            <div class="gestao-control-panel-table-wrap">
                <table class="gestao-control-panel-table">
                    <thead>
                        <tr>
                            <th>Lista</th>
                            <th>Enviada p/ compras</th>
                            <th>Status compra</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${items.map(item => {
                            const purchase = resolveGestaoControlPanelPurchaseForItem(
                                item,
                                implementation.id,
                                purchaseLookup
                            );
                            const sent = isGestaoControlPanelImplItemSentToCompras(
                                item,
                                implementation.id,
                                purchaseLookup
                            );
                            const listLabel = item.purchaseType === 'Terceiro'
                                ? `Terceiro${item.thirdPartySubtype?.name ? ` (${item.thirdPartySubtype.name})` : ''}`
                                : String(item.purchaseType || '—');
                            return `
                                <tr>
                                    <td class="gestao-control-panel-table__primary">${escapeHtml(listLabel)}</td>
                                    <td>${renderGestaoControlPanelYesNoBadge(sent)}</td>
                                    <td>${renderGestaoControlPanelCompraStatusBadge(purchase?.status)}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    return `
        <div class="gestao-control-panel-impl-block">
            <div class="gestao-control-panel-impl-block__header">
                <span class="gestao-control-panel-section__title gestao-control-panel-section__title--inline">Implantação</span>
                ${renderGestaoControlPanelImplantacaoStatusBadge(implStatus)}
                ${sentAt ? `<span class="gestao-control-panel-impl-block__meta">Compras enviadas em ${escapeHtml(sentAt)}</span>` : ''}
            </div>
            ${listsHtml}
        </div>
    `;
}

function renderGestaoControlPanelStandalonePurchases(rows = []) {
    const standalone = (rows || []).filter(isGestaoControlPanelStandalonePurchase);
    if (!standalone.length) {
        return '<p class="text-xs text-slate-400">Nenhuma requisição de compra avulsa.</p>';
    }

    return `
        <div class="gestao-control-panel-table-wrap">
            <table class="gestao-control-panel-table">
                <thead>
                    <tr>
                        <th>Tipo</th>
                        <th>Origem</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${standalone.map(purchase => {
                        const origin = String(purchase.requestOrigin || 'manual').trim() === 'manual'
                            ? 'Avulsa'
                            : String(purchase.requestOrigin || '—');
                        return `
                            <tr>
                                <td class="gestao-control-panel-table__primary">${escapeHtml(purchase.purchaseType || '—')}</td>
                                <td>${renderGestaoControlPanelBadge(origin, 'bg-slate-100 text-slate-700')}</td>
                                <td>${renderGestaoControlPanelCompraStatusBadge(purchase.status)}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function renderGestaoControlPanelProjectCard(project, order = {}, context = {}) {
    const panelContext = context?.characteristicsByProjectId ? context : (order.context || {});
    const characteristics = getGestaoControlPanelCharacteristicLabels(
        panelContext.characteristicsByProjectId?.get(Number(project.id)) || []
    );
    const thirdPartyRows = panelContext.thirdPartyByProjectId?.get(Number(project.id)) || [];
    const implementation = panelContext.implementationByProjectId?.get(Number(project.id)) || null;
    const implementationId = Number(implementation?.id || 0);
    const purchaseItems = implementationId
        ? (panelContext.implPurchaseItemsByImplementationId?.get(implementationId) || [])
        : [];
    const projectPurchases = panelContext.purchasesByProjectId?.get(Number(project.id)) || [];
    const projectTitle = project.name || 'Projeto';

    return `
        <details class="gestao-control-panel-project" open>
            <summary class="gestao-control-panel-project__summary">
                <span class="gestao-control-panel-project__chevron" aria-hidden="true"></span>
                <span class="gestao-control-panel-project__title-wrap">
                    <span class="gestao-control-panel-project__title">${escapeHtml(projectTitle)}</span>
                    <span class="gestao-control-panel-project__meta">
                        ${renderGestaoControlPanelDeliveryBadge(project, order)}
                    </span>
                </span>
                <span class="gestao-control-panel-project__status">
                    ${renderGestaoControlPanelProjectStatusBadge(project)}
                </span>
            </summary>
            <div class="gestao-control-panel-project__body">
                <section class="gestao-control-panel-section gestao-control-panel-section--characteristics">
                    <p class="gestao-control-panel-section__title">Características</p>
                    ${renderGestaoControlPanelChipList(characteristics)}
                </section>
                <div class="gestao-control-panel-project__grid">
                    <section class="gestao-control-panel-section gestao-control-panel-section--terceiros">
                        <p class="gestao-control-panel-section__title">Projetos de terceiros</p>
                        ${renderGestaoControlPanelThirdPartyRows(thirdPartyRows, panelContext)}
                    </section>
                    <section class="gestao-control-panel-section gestao-control-panel-section--compras">
                        <p class="gestao-control-panel-section__title">Compras avulsas</p>
                        ${renderGestaoControlPanelStandalonePurchases(projectPurchases)}
                    </section>
                </div>
                <section class="gestao-control-panel-section gestao-control-panel-section--impl">
                    <p class="gestao-control-panel-section__title">Implantação e listas</p>
                    ${renderGestaoControlPanelImplantacaoBlock(implementation, purchaseItems, panelContext.purchaseLookup)}
                </section>
            </div>
        </details>
    `;
}

function renderGestaoControlPanelOrders(orders = []) {
    const container = document.getElementById('gestao-control-panel-content');
    const countEl = document.getElementById('gestao-control-panel-count');
    if (!container) return;

    if (countEl) {
        const projectCount = orders.reduce((sum, order) => sum + (order.projects?.length || 0), 0);
        countEl.textContent = `${orders.length} pedido(s) · ${projectCount} projeto(s)`;
    }

    if (!orders.length) {
        container.innerHTML = `
            <p class="gestao-control-panel-empty gestao-control-panel-empty--state">
                Nenhum pedido com projeto entre os status ${GESTAO_CONTROL_PANEL_MIN_STATUS_SORT_ORDER} e ${GESTAO_CONTROL_PANEL_MAX_STATUS_SORT_ORDER} para os filtros informados.
            </p>
        `;
        return;
    }

    container.innerHTML = orders.map(order => {
        const clientName = typeof getOrderClientName === 'function'
            ? getOrderClientName(order)
            : (order.client?.name || '—');
        const projectsHtml = (order.projects || [])
            .map(project => renderGestaoControlPanelProjectCard(project, order))
            .join('');

        const statusSummary = summarizeGestaoControlPanelOrderStatuses(order.projects);
        const projectCount = order.projects?.length || 0;

        return `
            <details class="gestao-control-panel-order" open>
                <summary class="gestao-control-panel-order__summary">
                    <span class="gestao-control-panel-order__chevron" aria-hidden="true"></span>
                    <span class="gestao-control-panel-order__main">
                        <span class="gestao-control-panel-order__code">Pedido ${escapeHtml(order.orderCode || '—')}</span>
                        <span class="gestao-control-panel-order__client">${escapeHtml(clientName)}</span>
                    </span>
                    <span class="gestao-control-panel-order__aside">
                        <span class="gestao-control-panel-badge bg-indigo-100 text-indigo-900 ring-1 ring-indigo-200/80">
                            ${projectCount} projeto${projectCount === 1 ? '' : 's'}
                        </span>
                        <span class="gestao-control-panel-order__statuses">${statusSummary}</span>
                    </span>
                </summary>
                <div class="gestao-control-panel-order__body">
                    ${projectsHtml}
                </div>
            </details>
        `;
    }).join('');
}

async function fetchGestaoControlPanelData(filters = {}) {
    if (typeof loadGestaoProjectStatuses === 'function') {
        await loadGestaoProjectStatuses(false);
    }

    const eligibleStatusIds = getGestaoControlPanelEligibleStatusIds();
    if (!eligibleStatusIds.length) {
        return { orders: [], missingStatuses: true };
    }

    const orderSelect = typeof getSalesOrderMinimalEmbedSelect === 'function'
        ? getSalesOrderMinimalEmbedSelect('clientDeliveryDate')
        : 'id, orderCode, clientId, clientDeliveryDate, client:Client(name)';

    let projectQuery = supabaseClient
        .from('OrderProject')
        .select(`
            id, orderId, projectCode, name, statusId, deliveryPhaseId, parentProjectId, isComplementary, isReplaced,
            projectStatus:OrderProjectStatus(id, name, sortOrder),
            order:salesOrders(${orderSelect})
        `)
        .in('statusId', eligibleStatusIds)
        .order('orderId', { ascending: true })
        .order('name', { ascending: true })
        .limit(GESTAO_CONTROL_PANEL_PROJECT_QUERY_LIMIT);

    let { data: projects, error: projectsError } = await projectQuery;

    if (projectsError?.message?.includes('projectStatus')) {
        ({ data: projects, error: projectsError } = await supabaseClient
            .from('OrderProject')
            .select(`
                id, orderId, projectCode, name, statusId, deliveryPhaseId, parentProjectId, isComplementary, isReplaced,
                order:salesOrders(${orderSelect})
            `)
            .in('statusId', eligibleStatusIds)
            .order('orderId', { ascending: true })
            .order('name', { ascending: true })
            .limit(GESTAO_CONTROL_PANEL_PROJECT_QUERY_LIMIT));
    }

    if (projectsError) throw new Error(projectsError.message);

    const visibleProjects = (projects || []).filter(project => !isGestaoControlPanelHiddenProject(project));
    const grouped = new Map();

    visibleProjects.forEach(project => {
        const order = project.order;
        const orderId = Number(project.orderId || order?.id || 0);
        if (!orderId) return;

        if (!grouped.has(orderId)) {
            grouped.set(orderId, {
                ...order,
                id: orderId,
                projects: []
            });
        }
        grouped.get(orderId).projects.push(project);
    });

    let orders = [...grouped.values()].filter(order =>
        matchesGestaoControlPanelOrderFilters(order, filters)
    );

    orders.sort((a, b) => String(a.orderCode || '').localeCompare(String(b.orderCode || ''), 'pt-BR', { numeric: true }));

    const projectIds = orders.flatMap(order => (order.projects || []).map(project => Number(project.id))).filter(Boolean);
    const orderIds = orders.map(order => Number(order.id)).filter(Boolean);

    if (typeof loadOrderPhasesForOrders === 'function' && orderIds.length) {
        await loadOrderPhasesForOrders(orders);
    }

    const [
        characteristicsMap,
        thirdPartyRows,
        implementations,
        purchases
    ] = await Promise.all([
        typeof fetchOrderProjectCharacteristicsMap === 'function'
            ? fetchOrderProjectCharacteristicsMap(projectIds)
            : Promise.resolve(new Map()),
        projectIds.length
            ? fetchGestaoControlPanelRowsInChunks(
                'ThirdPartyProject',
                'id, orderProjectId, status, thirdPartySubtypeId, thirdPartySubtype:ThirdPartySubtype(id, name)',
                'orderProjectId',
                projectIds
            )
            : Promise.resolve([]),
        projectIds.length
            ? fetchGestaoControlPanelRowsInChunks(
                'Implementation',
                'id, orderProjectId, status, purchasesSentAt',
                'orderProjectId',
                projectIds
            )
            : Promise.resolve([]),
        projectIds.length
            ? fetchGestaoControlPanelRowsInChunks(
                'Purchase',
                'id, orderProjectId, implementationId, implementationPurchaseItemId, purchaseType, thirdPartySubtypeId, status, requestOrigin',
                'orderProjectId',
                projectIds
            )
            : Promise.resolve([])
    ]);

    const implementationByProjectId = new Map();
    const implementationIds = [];
    (implementations || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (!projectId) return;
        implementationByProjectId.set(projectId, row);
        if (row.id) implementationIds.push(Number(row.id));
    });

    const implPurchaseItems = implementationIds.length
        ? await fetchGestaoControlPanelRowsInChunks(
            'ImplementationPurchaseItem',
            'id, implementationId, purchaseType, sentToCommercial, thirdPartySubtypeId, thirdPartySubtype:ThirdPartySubtype(id, name)',
            'implementationId',
            implementationIds
        )
        : [];

    const implPurchaseItemsByImplementationId = new Map();
    (implPurchaseItems || []).forEach(row => {
        const implId = Number(row.implementationId);
        if (!implPurchaseItemsByImplementationId.has(implId)) {
            implPurchaseItemsByImplementationId.set(implId, []);
        }
        implPurchaseItemsByImplementationId.get(implId).push(row);
    });

    const thirdPartyByProjectId = new Map();
    (thirdPartyRows || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (!thirdPartyByProjectId.has(projectId)) thirdPartyByProjectId.set(projectId, []);
        thirdPartyByProjectId.get(projectId).push(row);
    });

    const purchasesByProjectId = new Map();
    (purchases || []).forEach(row => {
        const projectId = Number(row.orderProjectId);
        if (!purchasesByProjectId.has(projectId)) purchasesByProjectId.set(projectId, []);
        purchasesByProjectId.get(projectId).push(row);
    });

    const purchaseLookup = buildGestaoControlPanelPurchaseLookup(purchases);

    const allProjects = orders.flatMap(order => order.projects || []);
    if (allProjects.length && typeof attachOpenOrderProjectSubstatuses === 'function') {
        await attachOpenOrderProjectSubstatuses(allProjects);
    }

    orders = orders.map(order => ({
        ...order,
        context: {
            characteristicsByProjectId: characteristicsMap,
            thirdPartyByProjectId,
            implementationByProjectId,
            implPurchaseItemsByImplementationId,
            purchasesByProjectId,
            purchaseLookup
        }
    }));

    return { orders, missingStatuses: false };
}

async function loadGestaoControlPanelList() {
    const filters = getGestaoControlPanelFilters();

    try {
        setGestaoControlPanelLoading(true, 'Carregando painel...');
        const { orders, missingStatuses } = await fetchGestaoControlPanelData(filters);
        gestaoControlPanelOrdersCache = orders;

        if (missingStatuses) {
            renderGestaoControlPanelOrders([]);
            const container = document.getElementById('gestao-control-panel-content');
            if (container) {
                container.innerHTML = `
                    <p class="text-sm text-amber-700 p-4 border border-amber-200 rounded-xl bg-amber-50">
                        Não foi possível determinar os status de projeto (ordem ${GESTAO_CONTROL_PANEL_MIN_STATUS_SORT_ORDER}–${GESTAO_CONTROL_PANEL_MAX_STATUS_SORT_ORDER}). Verifique o cadastro em Configurações.
                    </p>
                `;
            }
            return;
        }

        renderGestaoControlPanelOrders(orders);
    } catch (error) {
        console.error('loadGestaoControlPanelList:', error);
        if (typeof alertAppDialog === 'function') {
            alertAppDialog(error?.message || 'Erro ao carregar o Painel de Controle.');
        }
        renderGestaoControlPanelOrders([]);
    } finally {
        setGestaoControlPanelLoading(false);
    }
}

function bindGestaoControlPanelEvents() {
    document.getElementById('gestao-control-panel-filter-form')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        await loadGestaoControlPanelList();
    });

    document.getElementById('gestao-control-panel-filter-clear')?.addEventListener('click', async () => {
        resetGestaoControlPanelFilters();
        await loadGestaoControlPanelList();
    });

    document.getElementById('gestao-control-panel-refresh')?.addEventListener('click', async () => {
        await loadGestaoControlPanelList();
    });
}

bindGestaoControlPanelEvents();
initGestaoControlPanelOrderCombobox();

window.loadGestaoControlPanelList = loadGestaoControlPanelList;
window.initGestaoControlPanelOrderCombobox = initGestaoControlPanelOrderCombobox;