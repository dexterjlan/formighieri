let acompanhamentoOrderCombobox = null;
let acompanhamentoSearchOrderId = null;
let acompanhamentoSearchProjectId = null;
let acompanhamentoMyListRows = [];
let acompanhamentoSearchRows = [];
let acompanhamentoFollowUpKeySet = new Set();
const acompanhamentoRowByKey = new Map();

function canAccessAcompanhamento() {
    if (typeof hasInstallerOrPickerOnlyAccess === 'function' && hasInstallerOrPickerOnlyAccess()) {
        return false;
    }
    return Boolean(currentUser?.id) && !(typeof isThirdParty === 'function' && isThirdParty());
}

function destroyAcompanhamentoOrderCombobox() {
    if (acompanhamentoOrderCombobox?.destroy) {
        acompanhamentoOrderCombobox.destroy();
    }
    acompanhamentoOrderCombobox = null;
}

function renderAcompanhamentoFollowUpTable(rows, options = {}) {
    const {
        emptyMessage = 'Nenhum item.',
        showAddButton = false,
        showRemoveButton = false
    } = options;

    if (!rows.length) {
        return `<p class="text-xs text-slate-400 text-center py-8">${escapeHtml(emptyMessage)}</p>`;
    }

    acompanhamentoRowByKey.clear();

    const body = rows.map(row => {
        const key = row.entityType === FOLLOW_UP_ENTITY_TYPE.FREE_TEXT
            ? `free:${row.followUpId}`
            : getFollowUpEntityKey(row.entityType, row.entityId);
        acompanhamentoRowByKey.set(key, row);
        const tracked = acompanhamentoFollowUpKeySet.has(key)
            || Boolean(row.followUpId);

        const actionButtons = [];
        actionButtons.push(`<button type="button" class="acompanhamento-detail-btn text-xs bg-slate-900 text-white hover:bg-slate-800 px-2.5 py-1 rounded-lg font-medium"
            data-entity-type="${escapeHtml(row.entityType)}"
            data-entity-id="${row.entityId != null ? row.entityId : ''}"
            data-follow-up-id="${row.followUpId || ''}"
            data-row-key="${escapeHtml(key)}">Detalhe</button>`);

        if (showAddButton && !tracked && row.entityType !== FOLLOW_UP_ENTITY_TYPE.FREE_TEXT) {
            actionButtons.push(`<button type="button" class="acompanhamento-add-btn text-xs bg-emerald-100 text-emerald-800 hover:bg-emerald-200 px-2.5 py-1 rounded-lg font-medium"
                data-entity-type="${escapeHtml(row.entityType)}"
                data-entity-id="${row.entityId}"
                data-order-id="${row.orderId || ''}"
                data-order-project-id="${row.orderProjectId || ''}">Adicionar</button>`);
        }
        if (showRemoveButton && (row.followUpId || tracked)) {
            actionButtons.push(`<button type="button" class="acompanhamento-remove-btn text-xs bg-red-100 text-red-800 hover:bg-red-200 px-2.5 py-1 rounded-lg font-medium"
                data-follow-up-id="${row.followUpId || ''}"
                data-entity-type="${escapeHtml(row.entityType)}"
                data-entity-id="${row.entityId != null ? row.entityId : ''}">Remover</button>`);
        }

        return `<tr class="border-t border-slate-100" data-row-key="${escapeHtml(key)}">
            <td class="p-3 font-mono text-xs text-slate-600">${escapeHtml(row.orderCode)}</td>
            <td class="p-3 text-slate-800">${escapeHtml(row.clientName)}</td>
            <td class="p-3 text-slate-800">${escapeHtml(row.projectName)}</td>
            <td class="p-3 text-slate-700">${escapeHtml(row.entityLabel)}</td>
            <td class="p-3"><span class="text-[10px] px-2 py-0.5 rounded-full font-semibold ${row.statusClass}">${escapeHtml(row.statusLabel)}</span></td>
            <td class="p-3"><div class="flex flex-wrap justify-end gap-1">${actionButtons.join('')}</div></td>
        </tr>`;
    }).join('');

    return `<div class="overflow-x-auto border border-slate-200 rounded-xl">
        <table class="w-full text-xs">
            <thead class="bg-slate-50 text-slate-500 uppercase">
                <tr>
                    <th class="text-left p-3 font-semibold">Pedido</th>
                    <th class="text-left p-3 font-semibold">Cliente</th>
                    <th class="text-left p-3 font-semibold">Projeto</th>
                    <th class="text-left p-3 font-semibold">Entidade</th>
                    <th class="text-left p-3 font-semibold">Status</th>
                    <th class="text-right p-3 font-semibold w-40">Ações</th>
                </tr>
            </thead>
            <tbody>${body}</tbody>
        </table>
    </div>`;
}

function rebuildAcompanhamentoFollowUpKeySet(rawRows = []) {
    acompanhamentoFollowUpKeySet = new Set();
    rawRows.forEach(row => {
        if (row.entityType === FOLLOW_UP_ENTITY_TYPE.FREE_TEXT) {
            acompanhamentoFollowUpKeySet.add(`free:${row.id}`);
            return;
        }
        if (row.entityId) {
            acompanhamentoFollowUpKeySet.add(getFollowUpEntityKey(row.entityType, row.entityId));
        }
    });
}

function filterAcompanhamentoSearchProjects(projects = []) {
    if (typeof excludeInactivePendenciasProjects === 'function') {
        return excludeInactivePendenciasProjects(projects);
    }

    return (projects || []).filter(project => {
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
    });
}

async function loadAcompanhamentoProjectOptions(orderId) {
    const select = document.getElementById('acompanhamento-project-select');
    if (!select) return;

    const normalizedOrderId = Number(orderId);
    if (!normalizedOrderId) {
        select.innerHTML = '<option value="">Selecione um pedido</option>';
        select.disabled = true;
        acompanhamentoSearchProjectId = null;
        return;
    }

    select.disabled = false;
    select.innerHTML = '<option value="">Carregando projetos...</option>';

    const projectSelect = `
        id, name, isAggregator, aggregatorOrderProjectId,
        isComplementary, isReplaced, isReplacement, replacesProjectId, statusId,
        projectStatus:OrderProjectStatus(name)
    `;

    let result = await supabaseClient
        .from('OrderProject')
        .select(projectSelect)
        .eq('orderId', normalizedOrderId)
        .order('name', { ascending: true });

    if (result.error?.message?.includes('projectStatus')) {
        result = await supabaseClient
            .from('OrderProject')
            .select('id, name, isAggregator, aggregatorOrderProjectId, isComplementary, isReplaced, isReplacement, replacesProjectId, statusId')
            .eq('orderId', normalizedOrderId)
            .order('name', { ascending: true });
    }

    if (result.error) {
        select.innerHTML = `<option value="">Erro ao carregar</option>`;
        return;
    }

    const projects = filterAcompanhamentoSearchProjects(result.data || []);
    if (!projects.length) {
        select.innerHTML = '<option value="">Nenhum projeto neste pedido</option>';
        acompanhamentoSearchProjectId = null;
        return;
    }

    select.innerHTML = '<option value="">Selecione o projeto</option>'
        + projects.map(project => {
            const label = String(project.name || '').trim() || 'Projeto';
            return `<option value="${project.id}">${escapeHtml(label)}</option>`;
        }).join('');

    if (acompanhamentoSearchProjectId
        && projects.some(project => Number(project.id) === Number(acompanhamentoSearchProjectId))) {
        select.value = String(acompanhamentoSearchProjectId);
    } else {
        acompanhamentoSearchProjectId = null;
    }
}

function mountAcompanhamentoOrderCombobox() {
    destroyAcompanhamentoOrderCombobox();
    const wrap = document.getElementById('acompanhamento-order-wrap');
    const input = document.getElementById('acompanhamento-order-search');
    const list = document.getElementById('acompanhamento-order-list');
    if (!wrap || !input || !list || typeof mountOrderSearchCombobox !== 'function') return;

    acompanhamentoOrderCombobox = mountOrderSearchCombobox({
        wrap,
        input,
        list,
        selectedOrderId: acompanhamentoSearchOrderId,
        onSelect: order => {
            acompanhamentoSearchOrderId = order ? Number(order.id) : null;
            acompanhamentoSearchProjectId = null;
            void loadAcompanhamentoProjectOptions(acompanhamentoSearchOrderId);
        },
        onClear: () => {
            acompanhamentoSearchOrderId = null;
            acompanhamentoSearchProjectId = null;
            void loadAcompanhamentoProjectOptions(null);
        }
    });
}

function bindAcompanhamentoTableActions(root) {
    if (!root) return;

    root.querySelectorAll('.acompanhamento-detail-btn').forEach(button => {
        button.addEventListener('click', () => {
            const row = acompanhamentoRowByKey.get(button.dataset.rowKey);
            if (row) void openFollowUpEntityDetail(row);
        });
    });

    root.querySelectorAll('.acompanhamento-add-btn').forEach(button => {
        button.addEventListener('click', async () => {
            const result = await addEntityToUserFollowUp(button.dataset.entityType, button.dataset.entityId, {
                orderId: button.dataset.orderId,
                orderProjectId: button.dataset.orderProjectId
            });
            if (!result.ok) {
                alertAppDialog(result.error || 'Não foi possível adicionar.');
                return;
            }
            await refreshAcompanhamentoScreen();
        });
    });

    root.querySelectorAll('.acompanhamento-remove-btn').forEach(button => {
        button.addEventListener('click', async () => {
            const followUpId = Number(button.dataset.followUpId);
            if (followUpId) {
                const confirmed = await confirmAppDialog('Remover este item do seu acompanhamento?', {
                    title: 'Remover',
                    confirmLabel: 'Remover'
                });
                if (!confirmed) return;
                const { error } = await deleteUserFollowUpRow(followUpId);
                if (error) {
                    alertAppDialog(error.message || 'Erro ao remover.');
                    return;
                }
                await refreshAcompanhamentoScreen();
                return;
            }

            const entityType = button.dataset.entityType;
            const entityId = Number(button.dataset.entityId);
            const rows = await fetchUserFollowUpRows();
            const match = rows.find(item => item.entityType === entityType && Number(item.entityId) === entityId);
            if (!match) return;
            const { error } = await deleteUserFollowUpRow(match.id);
            if (error) {
                alertAppDialog(error.message || 'Erro ao remover.');
                return;
            }
            await refreshAcompanhamentoScreen();
        });
    });
}

async function refreshAcompanhamentoScreen() {
    const content = document.getElementById('acompanhamento-content');
    if (!content) return;

    try {
        const rawRows = await fetchUserFollowUpRows();
        rebuildAcompanhamentoFollowUpKeySet(rawRows);
        acompanhamentoMyListRows = await enrichUserFollowUpRows(rawRows);

        const myListMount = document.getElementById('acompanhamento-my-list-mount');
        const searchMount = document.getElementById('acompanhamento-search-results-mount');
        if (myListMount) {
            myListMount.innerHTML = renderAcompanhamentoFollowUpTable(acompanhamentoMyListRows, {
                emptyMessage: 'Nenhum item no seu acompanhamento. Use a busca por pedido/projeto ou adicione uma nota.',
                showRemoveButton: true
            });
            bindAcompanhamentoTableActions(myListMount);
        }
        if (searchMount && acompanhamentoSearchRows.length) {
            searchMount.innerHTML = renderAcompanhamentoFollowUpTable(acompanhamentoSearchRows, {
                emptyMessage: 'Nenhuma entidade encontrada para este projeto.',
                showAddButton: true,
                showRemoveButton: true
            });
            bindAcompanhamentoTableActions(searchMount);
        }
    } catch (error) {
        content.innerHTML = `<p class="text-xs text-red-500 text-center py-10">${escapeHtml(error.message || 'Erro ao carregar acompanhamento.')}</p>`;
    }
}

async function runAcompanhamentoProjectSearch() {
    const projectSelect = document.getElementById('acompanhamento-project-select');
    const projectId = Number(projectSelect?.value || acompanhamentoSearchProjectId);
    if (!projectId) {
        alertAppDialog('Selecione o projeto.');
        return;
    }

    acompanhamentoSearchProjectId = projectId;
    const mount = document.getElementById('acompanhamento-search-results-mount');
    if (mount) {
        mount.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Buscando...</p>';
    }

    try {
        acompanhamentoSearchRows = await fetchFollowUpCandidatesForOrderProject(projectId);
        if (mount) {
            mount.innerHTML = renderAcompanhamentoFollowUpTable(acompanhamentoSearchRows, {
                emptyMessage: 'Nenhuma entidade associada a este projeto.',
                showAddButton: true,
                showRemoveButton: true
            });
            bindAcompanhamentoTableActions(mount);
        }
    } catch (error) {
        if (mount) {
            mount.innerHTML = `<p class="text-xs text-red-500 text-center py-6">${escapeHtml(error.message || 'Erro na busca.')}</p>`;
        }
    }
}

function renderAcompanhamentoScreen() {
    const content = document.getElementById('acompanhamento-content');
    if (!content) return;

    content.innerHTML = `
        <div class="space-y-4">
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4 md:p-5">
                <h2 class="font-bold text-sm text-slate-900">Meu acompanhamento</h2>
                <p class="text-xs text-slate-400 mt-1">Itens que você marcou para acompanhar em um só lugar.</p>
                <div id="acompanhamento-my-list-mount" class="mt-4"></div>
                <form id="acompanhamento-free-text-form" class="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                    <div class="md:col-span-1">
                        <label class="block text-xs font-semibold text-slate-500 uppercase mb-1" for="acompanhamento-free-text-title">Nota livre — título</label>
                        <input type="text" id="acompanhamento-free-text-title" maxlength="200"
                            class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Ex.: Cobrar fornecedor X">
                    </div>
                    <div class="md:col-span-1">
                        <label class="block text-xs font-semibold text-slate-500 uppercase mb-1" for="acompanhamento-free-text-note">Observação</label>
                        <input type="text" id="acompanhamento-free-text-note" maxlength="500"
                            class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Opcional">
                    </div>
                    <div class="flex items-end">
                        <button type="submit" class="w-full bg-violet-700 text-white text-xs py-2.5 rounded-lg font-semibold hover:bg-violet-800">Adicionar nota</button>
                    </div>
                </form>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4 md:p-5">
                <h2 class="font-bold text-sm text-slate-900">Buscar por pedido e projeto</h2>
                <p class="text-xs text-slate-400 mt-1">Liste requisições, compras, revisões, terceiros e outros vínculos do projeto.</p>
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
                    <div class="relative" id="acompanhamento-order-wrap">
                        <label class="block text-xs font-semibold text-slate-500 uppercase mb-1" for="acompanhamento-order-search">Pedido</label>
                        <input type="text" id="acompanhamento-order-search" autocomplete="off" role="combobox"
                            class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                            placeholder="Código ou cliente">
                        <div id="acompanhamento-order-list"
                            class="hidden absolute z-30 mt-1 w-full max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg"
                            role="listbox"></div>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-500 uppercase mb-1" for="acompanhamento-project-select">Projeto</label>
                        <select id="acompanhamento-project-select" disabled
                            class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                            <option value="">Selecione um pedido</option>
                        </select>
                    </div>
                    <div class="flex items-end">
                        <button type="button" id="acompanhamento-search-btn"
                            class="w-full bg-slate-900 text-white text-xs py-2.5 rounded-lg font-semibold hover:bg-slate-800">Buscar</button>
                    </div>
                </div>
                <div id="acompanhamento-search-results-mount" class="mt-4"></div>
            </div>
        </div>
    `;

    mountAcompanhamentoOrderCombobox();
    void loadAcompanhamentoProjectOptions(acompanhamentoSearchOrderId);

    content.querySelector('#acompanhamento-search-btn')?.addEventListener('click', () => {
        void runAcompanhamentoProjectSearch();
    });

    content.querySelector('#acompanhamento-project-select')?.addEventListener('change', event => {
        acompanhamentoSearchProjectId = Number(event.target.value) || null;
    });

    content.querySelector('#acompanhamento-free-text-form')?.addEventListener('submit', async event => {
        event.preventDefault();
        const titleEl = document.getElementById('acompanhamento-free-text-title');
        const noteEl = document.getElementById('acompanhamento-free-text-note');
        const result = await addFreeTextUserFollowUp(titleEl?.value, noteEl?.value, {
            orderId: acompanhamentoSearchOrderId,
            orderProjectId: acompanhamentoSearchProjectId
        });
        if (!result.ok) {
            alertAppDialog(result.error || 'Não foi possível salvar a nota.');
            return;
        }
        if (titleEl) titleEl.value = '';
        if (noteEl) noteEl.value = '';
        await refreshAcompanhamentoScreen();
    });

    void refreshAcompanhamentoScreen();
}

function showAcompanhamento() {
    if (!canAccessAcompanhamento()) {
        alertAppDialog('Você não tem acesso ao acompanhamento.');
        return;
    }

    hideSubViews();
    document.getElementById('acompanhamento-view')?.classList.remove('hidden');
    updateMainNavActive('acompanhamento');
    updateAdminNav();
    renderAcompanhamentoScreen();

    if (typeof saveAppNavState === 'function') {
        saveAppNavState({ view: 'acompanhamento' });
    }
}

function updateAcompanhamentoNav() {
    const btn = document.getElementById('btn-acompanhamento');
    if (!btn) return;
    btn.classList.toggle('hidden', !canAccessAcompanhamento());
}

function bindAcompanhamentoEvents() {
    document.getElementById('btn-acompanhamento')?.addEventListener('click', () => {
        showAcompanhamento();
    });
}

window.canAccessAcompanhamento = canAccessAcompanhamento;
window.showAcompanhamento = showAcompanhamento;
window.updateAcompanhamentoNav = updateAcompanhamentoNav;