let gestaoOrdersCache = [];
let gestaoEnvironmentTypesCache = [];
let gestaoProjetistasCache = [];
let gestaoProjectStatusesCache = [];
let gestaoMarceneirosCache = [];
let gestaoMontadoresCache = [];
let gestaoProjectCharacteristicsCache = [];
let editingGestaoOrderId = null;
let gestaoOrderProjectsDraft = [];
let editingGestaoProjectDraftIndex = null;

const gestaoProjectFormOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('gestao-project-form', {
        disableElementIds: [
            'gestao-project-form-submit',
            'btn-gestao-cancel-project',
            'btn-gestao-abort-order-project',
            'btn-gestao-remove-project',
            'btn-gestao-back-order-form'
        ]
    })
    : null;

function setGestaoProjectFormLoading(active, message = 'Processando...', status = 'loading') {
    gestaoProjectFormOverlay?.setLoading(active, message, status);
}

const GESTAO_CADASTRO_NAV_KEYS = ['pedido', 'agrupar-projetos', 'clientes', 'architects', 'addr', 'marceneiros', 'factory-roles', 'factory-employees', 'montadores', 'characteristics', 'third-party-subtypes', 'purchase-reasons', 'wps-item-types', 'order-project-appliance-types', 'woodwork-checklist-items'];

const GESTAO_ALTERACAO_STATUS_NAV_KEYS = [
    'alterar-status-projeto',
    'alterar-status-terceiros',
    'alterar-status-detalhamento',
    'alterar-status-part-request'
];

function setGestaoCadastroSaveOverlayLoading(active, message = 'Salvando...', status = 'loading') {
    if (typeof getAppGlobalOverlayConfig !== 'function') return;
    setModalOverlayLoading(getAppGlobalOverlayConfig(), active, message, status);
}

async function withGestaoCadastroSaveOverlay(_anchor, task, message = 'Salvando...') {
    if (typeof task !== 'function') return task?.();

    try {
        setGestaoCadastroSaveOverlayLoading(true, message, 'loading');
        return await task();
    } finally {
        setGestaoCadastroSaveOverlayLoading(false);
    }
}

window.withGestaoCadastroSaveOverlay = withGestaoCadastroSaveOverlay;
window.setGestaoCadastroSaveOverlayLoading = setGestaoCadastroSaveOverlayLoading;
const GESTAO_COMMERCIAL_FINANCE_NAV_KEYS = ['comercial-meta-venda', 'comercial-vendas', 'comercial-comissao-venda'];

function formatGestaoDate(dateStr) {
    if (!dateStr) return '—';
    const part = String(dateStr).split('T')[0];
    const [year, month, day] = part.split('-');
    if (!year || !month || !day) return '—';
    return `${day}/${month}/${year}`;
}

function toGestaoInputDate(dateStr) {
    if (!dateStr) return '';
    return String(dateStr).split('T')[0];
}

function updateGestaoProjectsEmptyState() {
    const tbody = document.getElementById('gestao-projects-rows');
    const emptyMsg = document.getElementById('gestao-projects-empty-msg');
    const hasRows = tbody?.querySelectorAll('tr').length > 0;
    emptyMsg?.classList.toggle('hidden', hasRows);
}

function setGestaoCadastrosNavExpanded(expanded) {
    const items = document.getElementById('gestao-nav-cadastros-items');
    const chevron = document.getElementById('gestao-nav-cadastros-chevron');
    if (!items) return;

    items.classList.toggle('hidden', !expanded);
    if (chevron) chevron.textContent = expanded ? '▼' : '▶';
}

function setGestaoAlteracaoStatusNavExpanded(expanded) {
    const items = document.getElementById('gestao-nav-alteracao-status-items');
    if (!items) return;

    items.classList.toggle('hidden', !expanded);
}

function collapseGestaoNavBranches() {
    setGestaoCadastrosNavExpanded(false);
    setGestaoAlteracaoStatusNavExpanded(false);
    if (typeof setGestaoCommercialFinanceNavExpanded === 'function') {
        setGestaoCommercialFinanceNavExpanded(false);
    }
}

function ensureGestaoCancelDetailingPanelInGestaoView() {
    const panel = document.getElementById('gestao-cancel-detailing-panel');
    const host = document.querySelector('#gestao-view-layout > .flex-1.min-w-0');
    if (!panel || !host || panel.parentElement === host) return;
    host.appendChild(panel);
}

function ensureGestaoViewVisible() {
    const view = document.getElementById('gestao-view');
    if (!view?.classList.contains('hidden')) return;
    if (typeof hideSubViews === 'function') hideSubViews();
    view.classList.remove('hidden');
    updateGestaoCalendarLayout({ fromGestao: true });
    if (typeof updateMainNavActive === 'function') updateMainNavActive('gestao');
}

function setGestaoNavActive(navKey) {
    ensureGestaoViewVisible();
    const navMap = {
        pedido: document.getElementById('gestao-nav-pedido'),
        'alterar-status-projeto': document.getElementById('gestao-nav-alterar-status-projeto'),
        'alterar-status-terceiros': document.getElementById('gestao-nav-alterar-status-terceiros'),
        'alterar-status-detalhamento': document.getElementById('gestao-nav-alterar-status-detalhamento'),
        'alterar-status-part-request': document.getElementById('gestao-nav-alterar-status-part-request'),
        'agrupar-projetos': document.getElementById('gestao-nav-agrupar-projetos'),
        clientes: document.getElementById('gestao-nav-clientes'),
        architects: document.getElementById('gestao-nav-architects'),
        addr: document.getElementById('gestao-nav-addr'),
        marceneiros: document.getElementById('gestao-nav-marceneiros'),
        'factory-roles': document.getElementById('gestao-nav-factory-roles'),
        'factory-employees': document.getElementById('gestao-nav-factory-employees'),
        montadores: document.getElementById('gestao-nav-montadores'),
        characteristics: document.getElementById('gestao-nav-characteristics'),
        'third-party-subtypes': document.getElementById('gestao-nav-third-party-subtypes'),
        'purchase-reasons': document.getElementById('gestao-nav-purchase-reasons'),
        'wps-item-types': document.getElementById('gestao-nav-wps-item-types'),
        'order-project-appliance-types': document.getElementById('gestao-nav-order-project-appliance-types'),
        'woodwork-checklist-items': document.getElementById('gestao-nav-woodwork-checklist-items'),
        'montagem-programacao': document.getElementById('gestao-nav-montagem-programacao'),
        'control-panel': document.getElementById('gestao-nav-control-panel'),
        dashboard: document.getElementById('gestao-nav-dashboard'),
        kanban: document.getElementById('gestao-nav-kanban'),
        'cronograma-pedido': document.getElementById('gestao-nav-cronograma-pedido'),
        'project-scheduling': document.getElementById('gestao-nav-project-scheduling'),
        relatorios: document.getElementById('gestao-nav-relatorios'),
        performance: document.getElementById('gestao-nav-performance'),
        'comercial-meta-venda': document.getElementById('gestao-nav-comercial-meta-venda'),
        'comercial-vendas': document.getElementById('gestao-nav-comercial-vendas'),
        'comercial-comissao-venda': document.getElementById('gestao-nav-comercial-comissao')
    };

    Object.entries(navMap).forEach(([key, button]) => {
        if (!button) return;
        button.classList.toggle('is-active', key === navKey);
    });

    if (typeof saveAppNavState === 'function') {
        saveAppNavState({ view: 'gestao', gestaoNav: navKey });
    }

    const cadastrosActive = GESTAO_CADASTRO_NAV_KEYS.includes(navKey);
    const cadastrosToggle = document.getElementById('gestao-nav-cadastros-toggle');
    const alteracaoStatusActive = GESTAO_ALTERACAO_STATUS_NAV_KEYS.includes(navKey);
    const alteracaoStatusToggle = document.getElementById('gestao-nav-alteracao-status-toggle');
    const commercialFinanceActive = GESTAO_COMMERCIAL_FINANCE_NAV_KEYS.includes(navKey);
    const commercialFinanceToggle = document.getElementById('gestao-nav-comercial-financeiro-toggle');

    if (cadastrosToggle) {
        cadastrosToggle.classList.remove('is-active');
    }

    if (alteracaoStatusToggle) {
        alteracaoStatusToggle.classList.remove('is-active');
    }

    if (commercialFinanceToggle) {
        commercialFinanceToggle.classList.remove('is-active');
    }

    updateGestaoCadastrosNavVisibility();
}

function updateGestaoCadastrosNavVisibility() {
    const clientesBtn = document.getElementById('gestao-nav-clientes');
    if (clientesBtn) {
        clientesBtn.classList.remove('hidden');
        clientesBtn.style.display = '';
    }
    if (typeof updateMontagemProgramacaoNavVisibility === 'function') {
        updateMontagemProgramacaoNavVisibility();
    }
    if (typeof updateProjectSchedulingNavVisibility === 'function') {
        updateProjectSchedulingNavVisibility();
    }
    if (typeof updateGestaoCommercialFinanceNavVisibility === 'function') {
        updateGestaoCommercialFinanceNavVisibility();
    }
    document.getElementById('gestao-nav-woodwork-checklist-items')?.classList.toggle('hidden', !canAccessGestao());

    const agruparBtn = document.getElementById('gestao-nav-agrupar-projetos');
    if (agruparBtn) {
        const canAgrupar = typeof canManageOrderProjectAggregator === 'function'
            && canManageOrderProjectAggregator();
        agruparBtn.classList.toggle('hidden', !canAgrupar);
        agruparBtn.style.display = canAgrupar ? '' : 'none';
    }
}

function updateGestaoCalendarLayout(options = {}) {
    const fromGestao = Boolean(options.fromGestao);
    const sidebar = document.getElementById('gestao-sidebar');
    const layout = document.getElementById('gestao-view-layout');
    const showSidebar = fromGestao && canAccessGestao();

    sidebar?.classList.toggle('hidden', !showSidebar);
    layout?.classList.toggle('gestao-view-layout--full', !showSidebar);
}

let kanbanOpenedFromGestao = false;

async function showKanbanView(options = {}) {
    if (typeof canViewKanban === 'function' && !canViewKanban()) return;

    kanbanOpenedFromGestao = Boolean(options.fromGestao);

    if (typeof hideSubViews === 'function') hideSubViews();
    document.getElementById('gestao-view')?.classList.remove('hidden');
    updateGestaoCalendarLayout(options);
    if (typeof updateMainNavActive === 'function') {
        updateMainNavActive(options.fromGestao ? 'gestao' : 'kanban');
    }
    if (typeof updateAdminNav === 'function') updateAdminNav();
    if (options.fromGestao) {
        updateGestaoCadastrosNavVisibility();
    }

    showGestaoKanbanPanel();
    if (typeof saveAppNavState === 'function') {
        saveAppNavState({
            view: options.fromGestao ? 'gestao' : 'kanban',
            gestaoNav: 'kanban'
        });
    }
}

window.showKanbanView = showKanbanView;

async function showProjectSchedulingView(options = {}) {
    const canOpenOld = typeof canViewProjectSchedulingOld === 'function'
        ? canViewProjectSchedulingOld()
        : (typeof isAdmin === 'function' && isAdmin());
    if (!canOpenOld) return;

    if (typeof hideSubViews === 'function') hideSubViews();
    document.getElementById('gestao-view')?.classList.remove('hidden');
    updateGestaoCalendarLayout(options);
    if (typeof updateMainNavActive === 'function') {
        updateMainNavActive(options.fromGestao ? 'gestao' : 'project-scheduling');
    }
    if (typeof updateAdminNav === 'function') updateAdminNav();
    if (options.fromGestao) {
        updateGestaoCadastrosNavVisibility();
    }

    showGestaoProjectSchedulingPanel();
    if (typeof saveAppNavState === 'function') {
        saveAppNavState({
            view: options.fromGestao ? 'gestao' : 'project-scheduling',
            gestaoNav: 'project-scheduling'
        });
    }
}

async function showProgramacaoMontagemView(options = {}) {
    if (!canViewProgramacaoMontagem()) return;

    if (typeof setProgramacoesLinkedNav === 'function' && !options.fromGestao) {
        setProgramacoesLinkedNav('montagem');
    }
    if (typeof hideSubViews === 'function') hideSubViews();
    document.getElementById('gestao-view')?.classList.remove('hidden');
    updateGestaoCalendarLayout(options);
    if (typeof updateMainNavActive === 'function') {
        updateMainNavActive(options.fromGestao ? 'gestao' : 'programacao-montagem');
    }
    if (typeof updateAdminNav === 'function') updateAdminNav();
    if (options.fromGestao) {
        updateGestaoCadastrosNavVisibility();
    }

    if (typeof showGestaoMontagemProgramacaoPanel === 'function') {
        showGestaoMontagemProgramacaoPanel();
    }
    if (typeof saveAppNavState === 'function') {
        saveAppNavState({
            view: options.fromGestao ? 'gestao' : 'programacao-montagem',
            gestaoNav: 'montagem-programacao'
        });
    }
}

async function showProgramacaoProducaoView() {
    if (typeof canViewProgramacaoProducao === 'function' && !canViewProgramacaoProducao()) {
        alertAppDialog('Sem permissão para acessar a programação de produção.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (typeof setProgramacoesLinkedNav === 'function') setProgramacoesLinkedNav('producao');
    if (typeof hideSubViews === 'function') hideSubViews();
    document.getElementById('gestao-view')?.classList.remove('hidden');
    updateGestaoCalendarLayout({});
    if (typeof updateMainNavActive === 'function') updateMainNavActive('programacao-producao');
    if (typeof updateAdminNav === 'function') updateAdminNav();

    if (typeof showGestaoProgramacaoProducaoPanel === 'function') {
        showGestaoProgramacaoProducaoPanel();
    }
    if (typeof renderProgramacoesSidebar === 'function') renderProgramacoesSidebar();
    if (typeof saveAppNavState === 'function') {
        saveAppNavState({
            view: 'programacao-producao',
            gestaoNav: 'programacao-producao'
        });
    }
}

window.showProjectSchedulingView = showProjectSchedulingView;
window.showProgramacaoMontagemView = showProgramacaoMontagemView;
window.showProgramacaoProducaoView = showProgramacaoProducaoView;

function hideAllGestaoPanels() {
    document.getElementById('gestao-pedido-list-panel')?.classList.add('hidden');
    document.getElementById('gestao-pedido-form-panel')?.classList.add('hidden');
    document.getElementById('gestao-project-form-panel')?.classList.add('hidden');
    document.getElementById('gestao-project-status-panel')?.classList.add('hidden');
    document.getElementById('gestao-alterar-status-projeto-panel')?.classList.add('hidden');
    document.getElementById('gestao-alterar-status-terceiros-panel')?.classList.add('hidden');
    document.getElementById('gestao-alterar-status-part-request-panel')?.classList.add('hidden');
    document.getElementById('gestao-agrupar-projetos-panel')?.classList.add('hidden');
    document.getElementById('gestao-create-detailing-panel')?.classList.add('hidden');
    document.getElementById('gestao-cancel-detailing-panel')?.classList.add('hidden');
    document.getElementById('gestao-clientes-panel')?.classList.add('hidden');
    document.getElementById('gestao-architects-panel')?.classList.add('hidden');
    document.getElementById('gestao-addr-panel')?.classList.add('hidden');
    document.getElementById('gestao-calendar-event-types-panel')?.classList.add('hidden');
    document.getElementById('gestao-deal-stages-panel')?.classList.add('hidden');
    document.getElementById('gestao-lost-reasons-panel')?.classList.add('hidden');
    document.getElementById('gestao-marceneiros-panel')?.classList.add('hidden');
    document.getElementById('gestao-factory-roles-panel')?.classList.add('hidden');
    document.getElementById('gestao-factory-employees-panel')?.classList.add('hidden');
    document.getElementById('gestao-montadores-panel')?.classList.add('hidden');
    document.getElementById('gestao-characteristics-panel')?.classList.add('hidden');
    document.getElementById('gestao-third-party-subtypes-panel')?.classList.add('hidden');
    document.getElementById('gestao-purchase-reasons-panel')?.classList.add('hidden');
    document.getElementById('gestao-wps-item-types-panel')?.classList.add('hidden');
    document.getElementById('gestao-order-project-appliance-types-panel')?.classList.add('hidden');
    document.getElementById('gestao-woodwork-checklist-items-panel')?.classList.add('hidden');
    document.getElementById('gestao-compra-status-panel')?.classList.add('hidden');
    document.getElementById('gestao-montagem-programacao-panel')?.classList.add('hidden');
    document.getElementById('gestao-programacao-producao-panel')?.classList.add('hidden');
    document.getElementById('gestao-usuarios-panel')?.classList.add('hidden');
    document.getElementById('gestao-control-panel-panel')?.classList.add('hidden');
    document.getElementById('gestao-dashboard-panel')?.classList.add('hidden');
    document.getElementById('gestao-kanban-panel')?.classList.add('hidden');
    document.getElementById('gestao-cronograma-pedido-panel')?.classList.add('hidden');
    document.getElementById('gestao-project-scheduling-panel')?.classList.add('hidden');
    document.getElementById('gestao-relatorios-panel')?.classList.add('hidden');
    document.getElementById('gestao-performance-panel')?.classList.add('hidden');
    document.getElementById('gestao-comercial-financeiro-panel')?.classList.add('hidden');
    document.getElementById('gestao-import-panel')?.classList.add('hidden');
    document.getElementById('gestao-project-history-panel')?.classList.add('hidden');
    if (typeof setGestaoDashboardFullscreen === 'function') {
        setGestaoDashboardFullscreen(false);
    }
    if (typeof setGestaoKanbanFullscreen === 'function') {
        setGestaoKanbanFullscreen(false);
    }
}

function formatGestaoDateTime(dateStr) {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return formatGestaoDate(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function formatStatusDurationSeconds(seconds) {
    if (seconds == null || seconds === undefined) return null;
    const total = Number(seconds);
    if (!Number.isFinite(total) || total < 0) return null;

    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);

    if (days > 0) return `${days} dia${days === 1 ? '' : 's'} ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}min`;
    if (minutes > 0) return `${minutes}min`;
    return 'menos de 1 min';
}

function showGestaoProjectHistoryPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-project-history-panel')?.classList.remove('hidden');
    setGestaoNavActive('kanban');
}

async function loadGestaoProjectStatuses(activeOnly = false) {
    if (typeof loadOrderProjectStatusesCache === 'function') {
        const cache = await loadOrderProjectStatusesCache();
        gestaoProjectStatusesCache = activeOnly
            ? cache.filter(status => status.isActive !== false)
            : cache;
        return gestaoProjectStatusesCache;
    }

    let query = supabaseClient
        .from('OrderProjectStatus')
        .select('id, name, sortOrder, isActive')
        .order('sortOrder', { ascending: true })
        .order('name', { ascending: true });

    if (activeOnly) {
        query = query.eq('isActive', true);
    }

    const { data, error } = await query;

    if (error) {
        console.error('loadGestaoProjectStatuses:', error);
        gestaoProjectStatusesCache = [];
        return [];
    }

    gestaoProjectStatusesCache = data || [];
    return gestaoProjectStatusesCache;
}

function getDefaultProjectStatusId() {
    const vendido = gestaoProjectStatusesCache.find(
        status => status.isActive !== false && status.name === 'Vendido'
    );
    if (vendido) return vendido.id;

    const firstActive = gestaoProjectStatusesCache.find(status => status.isActive !== false);
    return firstActive?.id || gestaoProjectStatusesCache[0]?.id || null;
}

function isGestaoProjectVendido(project = {}) {
    const statusName = project.projectStatus?.name
        || gestaoProjectStatusesCache.find(
            status => String(status.id) === String(project.statusId)
        )?.name
        || '';
    return statusName === 'Vendido';
}

const GESTAO_ORDER_PROJECT_STATUS_CANCELED = 'Cancelado';

function isGestaoProjectCanceled(project = {}) {
    const statusName = getGestaoProjectStatusName(project);
    return String(statusName || '').trim().toLowerCase() === GESTAO_ORDER_PROJECT_STATUS_CANCELED.toLowerCase();
}

function resolveGestaoCanceledOrderProjectStatusId() {
    const match = gestaoProjectStatusesCache.find(
        status => String(status?.name || '').trim().toLowerCase() === GESTAO_ORDER_PROJECT_STATUS_CANCELED.toLowerCase()
    );
    return match?.id ? Number(match.id) : null;
}

function syncGestaoProjectAbortButtonVisibility(project = null) {
    const abortBtn = document.getElementById('btn-gestao-abort-order-project');
    if (!abortBtn) return;

    const canAbort = typeof isAdmin === 'function'
        && isAdmin()
        && project
        && Number(project.id)
        && !isGestaoProjectCanceled(project)
        && !(typeof isOrderProjectAggregator === 'function' && isOrderProjectAggregator(project))
        && !(typeof isReplacedOrderProject === 'function' && isReplacedOrderProject(project));

    if (canAbort) {
        abortBtn.classList.remove('hidden');
        return;
    }

    abortBtn.classList.add('hidden');
}

function syncGestaoProjectRemoveButtonVisibility(project = null) {
    const removeBtn = document.getElementById('btn-gestao-remove-project');
    if (!removeBtn) return;

    if (project && isGestaoProjectVendido(project)) {
        removeBtn.classList.remove('hidden');
        return;
    }

    removeBtn.classList.add('hidden');
}

function resolveGestaoProjectStatusId(project = {}) {
    if (project.statusId || project.projectStatus?.id) {
        return project.statusId || project.projectStatus?.id;
    }
    return getDefaultProjectStatusId();
}

function getOrderProjectStatusOptionsHtml(selectedId = null) {
    const activeStatuses = gestaoProjectStatusesCache.filter(status =>
        status.isActive !== false && !isReplacedStatusName(status.name)
    );
    const selectedStatus = gestaoProjectStatusesCache.find(status => String(status.id) === String(selectedId));
    const statuses = selectedStatus && isReplacedStatusName(selectedStatus.name)
        ? [...activeStatuses, selectedStatus]
        : activeStatuses;
    const defaultId = selectedId ?? getDefaultProjectStatusId();

    if (!statuses.length) {
        return '<option value="">Cadastre status em Configurações → Status de Projeto</option>';
    }

    return statuses.map(status => `
        <option value="${status.id}" ${String(status.id) === String(defaultId) ? 'selected' : ''}>${escapeHtml(status.name)}</option>
    `).join('');
}

function getEnvironmentOptionsHtml(selectedId = '') {
    const types = gestaoEnvironmentTypesCache.length
        ? gestaoEnvironmentTypesCache
        : (typeof environmentTypesCache !== 'undefined' ? environmentTypesCache : []);

    return types.map(type => `
        <option value="${type.id}" ${String(type.id) === String(selectedId) ? 'selected' : ''}>${escapeHtml(type.name)}</option>
    `).join('');
}

function isNumericProjectCode(value) {
    return /^\d+$/.test(String(value || '').trim());
}

function normalizeProjectCodeInput(value) {
    return String(value || '').replace(/\D/g, '');
}

function bindGestaoProjectCodeInput(input) {
    if (!input) return;

    input.addEventListener('input', async () => {
        const normalized = normalizeProjectCodeInput(input.value);
        if (input.value !== normalized) {
            input.value = normalized;
        }
    });
}

function getGestaoOrderClientDeliveryDate() {
    return document.getElementById('gestao-ord-client-delivery')?.value || '';
}

function getGestaoMaxProjectTechnicalDeliveryDate(orderDeliveryDate = getGestaoOrderClientDeliveryDate()) {
    if (!orderDeliveryDate) return '';
    const [year, month, day] = orderDeliveryDate.split('-').map(Number);
    if (!year || !month || !day) return '';

    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() - 1);

    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function syncGestaoProjectTechnicalDeliveryConstraints() {
    const projectDelivery = document.getElementById('gestao-project-delivery');
    if (!projectDelivery) return;

    const orderDelivery = getGestaoOrderClientDeliveryDate();
    const maxDate = getGestaoMaxProjectTechnicalDeliveryDate(orderDelivery);

    if (maxDate) {
        projectDelivery.max = maxDate;
    } else {
        projectDelivery.removeAttribute('max');
    }
}

function applyGestaoProjectStatusReadonly() {
    const statusSelect = document.getElementById('gestao-project-status');
    if (!statusSelect) return;
    statusSelect.disabled = true;
}

function bindGestaoComplementarToggle() {
    const checkbox = document.getElementById('gestao-project-complementar');
    const parentCodeInput = document.getElementById('gestao-project-parent-code');
    const parentDisplayInput = document.getElementById('gestao-project-parent-display');
    const parentPickerBtn = document.getElementById('gestao-project-parent-picker-btn');
    const statusSelect = document.getElementById('gestao-project-status');
    const substituidoCheckbox = document.getElementById('gestao-project-substituido');
    if (!checkbox || !statusSelect) return;

    const isComplementar = checkbox.checked;

    if (isComplementar && substituidoCheckbox?.checked) {
        substituidoCheckbox.checked = false;
        bindGestaoSubstituidoToggle();
    }

    if (parentCodeInput) parentCodeInput.disabled = !isComplementar;
    if (parentDisplayInput) parentDisplayInput.disabled = !isComplementar;
    if (parentPickerBtn) parentPickerBtn.disabled = !isComplementar;

    if (!isComplementar) {
        if (parentCodeInput) parentCodeInput.value = '';
        if (parentDisplayInput) parentDisplayInput.value = '';
    }
    applyGestaoProjectStatusReadonly();
}

function bindGestaoSubstituidoToggle() {
    const checkbox = document.getElementById('gestao-project-substituido');
    const replacementCodeInput = document.getElementById('gestao-project-substituido-por-code');
    const replacementDisplayInput = document.getElementById('gestao-project-substituido-por-display');
    const replacementPickerBtn = document.getElementById('gestao-project-substituido-por-picker-btn');
    const statusSelect = document.getElementById('gestao-project-status');
    const complementarCheckbox = document.getElementById('gestao-project-complementar');
    if (!checkbox || !statusSelect) return;

    const isReplaced = checkbox.checked;

    if (isReplaced && complementarCheckbox?.checked) {
        complementarCheckbox.checked = false;
        bindGestaoComplementarToggle();
    }

    if (replacementCodeInput) replacementCodeInput.disabled = !isReplaced;
    if (replacementDisplayInput) replacementDisplayInput.disabled = !isReplaced;
    if (replacementPickerBtn) replacementPickerBtn.disabled = !isReplaced;

    if (!isReplaced) {
        if (replacementCodeInput) replacementCodeInput.value = '';
        if (replacementDisplayInput) replacementDisplayInput.value = '';
    }

    if (isReplaced) {
        const substituidoStatusId = getReplacedStatusId(gestaoProjectStatusesCache);
        if (substituidoStatusId) {
            statusSelect.value = String(substituidoStatusId);
        }
    }
    applyGestaoProjectStatusReadonly();
}

function bindGestaoProjectRelationToggles(project = {}) {
    const locked = isReplacedOrderProject(project);
    const relationInputs = [
        'gestao-project-complementar',
        'gestao-project-parent-code',
        'gestao-project-substituido',
        'gestao-project-substituido-por-code',
        'gestao-project-status',
        'gestao-project-code',
        'gestao-project-name',
        'gestao-project-environment',
        'gestao-project-sale-value',
        'gestao-project-delivery',
        'gestao-project-phase',
        'gestao-project-caminho-rede-conferencia',
        'gestao-project-caminho-rede-aprovacao'
    ];

    if (locked) {
        relationInputs.forEach(id => {
            const element = document.getElementById(id);
            if (element) element.disabled = true;
        });
        document.getElementById('gestao-project-form-submit')?.setAttribute('disabled', 'disabled');
        return;
    }

    document.getElementById('gestao-project-form-submit')?.removeAttribute('disabled');
    const phaseSelect = document.getElementById('gestao-project-phase');
    if (phaseSelect && !isReplacedOrderProject(project)) {
        phaseSelect.disabled = false;
    }
    bindGestaoComplementarToggle();
    bindGestaoSubstituidoToggle();
}

function getGestaoProjectStatusName(project) {
    if (!project) return '—';
    if (project.projectStatus?.name) return project.projectStatus.name;
    const status = gestaoProjectStatusesCache.find(item => Number(item.id) === Number(project.statusId));
    return status?.name || '—';
}

function populateGestaoProjectFormSelects(project = {}) {
    const environmentSelect = document.getElementById('gestao-project-environment');
    if (environmentSelect) {
        environmentSelect.innerHTML = '<option value="">Selecione...</option>'
            + getEnvironmentOptionsHtml(project.environmentTypeId);
    }

    const statusSelect = document.getElementById('gestao-project-status');
    if (statusSelect) {
        statusSelect.innerHTML = getOrderProjectStatusOptionsHtml(resolveGestaoProjectStatusId(project));
    }
}

function resetGestaoProjectForm() {
    document.getElementById('gestao-project-form')?.reset();
    populateGestaoProjectFormSelects();
    const parentCodeInput = document.getElementById('gestao-project-parent-code');
    const parentDisplayInput = document.getElementById('gestao-project-parent-display');
    const parentPickerBtn = document.getElementById('gestao-project-parent-picker-btn');
    if (parentCodeInput) {
        parentCodeInput.value = '';
        parentCodeInput.disabled = true;
    }
    if (parentDisplayInput) {
        parentDisplayInput.value = '';
        parentDisplayInput.disabled = true;
    }
    if (parentPickerBtn) {
        parentPickerBtn.disabled = true;
    }

    const replacementCodeInput = document.getElementById('gestao-project-substituido-por-code');
    const replacementDisplayInput = document.getElementById('gestao-project-substituido-por-display');
    const replacementPickerBtn = document.getElementById('gestao-project-substituido-por-picker-btn');
    if (replacementCodeInput) {
        replacementCodeInput.value = '';
        replacementCodeInput.disabled = true;
    }
    if (replacementDisplayInput) {
        replacementDisplayInput.value = '';
        replacementDisplayInput.disabled = true;
    }
    if (replacementPickerBtn) {
        replacementPickerBtn.disabled = true;
    }

    document.getElementById('gestao-project-substituido').checked = false;
    document.getElementById('btn-gestao-abort-order-project')?.classList.add('hidden');
    document.getElementById('btn-gestao-remove-project')?.classList.add('hidden');
    if (typeof resetGestaoProjectCharacteristicsForm === 'function') {
        resetGestaoProjectCharacteristicsForm();
    }
    syncGestaoProjectTechnicalDeliveryConstraints();
    applyGestaoProjectStatusReadonly();
    syncGestaoProjectPhaseFieldVisibility();
}

async function lookupAndSetParentProjectDisplay(parentCode) {
    if (!parentCode) return;
    const { data: parentProj } = await supabaseClient
        .from('OrderProject')
        .select('id, projectCode, name, order:salesOrders(orderCode)')
        .eq('projectCode', parentCode)
        .maybeSingle();

    if (parentProj) {
        const orderCode = parentProj.order?.orderCode || '';
        const name = parentProj.name || '';
        const displayEl = document.getElementById('gestao-project-parent-display');
        if (displayEl && document.getElementById('gestao-project-parent-code')?.value === parentCode) {
            displayEl.value = (orderCode && name) ? `${orderCode} - ${name}` : (name || parentCode);
        }
    }
}

async function lookupAndSetSubstituidoPorProjectDisplay(code) {
    if (!code) return;
    const { data: proj } = await supabaseClient
        .from('OrderProject')
        .select('id, projectCode, name, order:salesOrders(orderCode)')
        .eq('projectCode', code)
        .maybeSingle();

    if (proj) {
        const orderCode = proj.order?.orderCode || '';
        const name = proj.name || '';
        const displayEl = document.getElementById('gestao-project-substituido-por-display');
        if (displayEl && document.getElementById('gestao-project-substituido-por-code')?.value === code) {
            displayEl.value = (orderCode && name) ? `${orderCode} - ${name}` : (name || code);
        }
    }
}

function fillGestaoProjectForm(project = {}) {
    document.getElementById('gestao-project-code').value = normalizeProjectCodeInput(project.projectCode || '');
    document.getElementById('gestao-project-name').value = project.name || '';
    document.getElementById('gestao-project-sale-value').value = formatSaleValueAsCurrencyInput(project.saleValue);
    document.getElementById('gestao-project-delivery').value = toGestaoInputDate(project.deliveryDate);
    document.getElementById('gestao-project-caminho-rede-conferencia').value = project.conferenceNetworkPath || '';
    document.getElementById('gestao-project-caminho-rede-aprovacao').value = project.approvalNetworkPath || '';
    document.getElementById('gestao-project-complementar').checked = Boolean(project.isComplementary);
    
    const parentCode = normalizeProjectCodeInput(
        project.parentProject?.projectCode || project.parentProjectCode || ''
    );
    const parentOrderCode = project.parentProject?.order?.orderCode || project.parentOrderCode || '';
    const parentName = project.parentProject?.name || project.parentName || '';

    if (document.getElementById('gestao-project-parent-code')) {
        document.getElementById('gestao-project-parent-code').value = parentCode;
    }

    const parentDisplayEl = document.getElementById('gestao-project-parent-display');
    if (parentDisplayEl) {
        if (!parentCode) {
            parentDisplayEl.value = '';
        } else if (parentOrderCode && parentName) {
            parentDisplayEl.value = `${parentOrderCode} - ${parentName}`;
        } else if (parentName) {
            parentDisplayEl.value = parentName;
        } else {
            parentDisplayEl.value = parentCode;
        }
    }

    if (parentCode && (!parentOrderCode || !parentName)) {
        lookupAndSetParentProjectDisplay(parentCode);
    }

    document.getElementById('gestao-project-substituido').checked = Boolean(project.isReplaced);
    const replacementCode = normalizeProjectCodeInput(
        project.replacedByProject?.projectCode || project.replacedByProjectCode || ''
    );
    const replacementOrderCode = project.replacedByProject?.order?.orderCode || project.replacedByOrderCode || '';
    const replacementName = project.replacedByProject?.name || project.replacedByName || '';

    if (document.getElementById('gestao-project-substituido-por-code')) {
        document.getElementById('gestao-project-substituido-por-code').value = replacementCode;
    }

    const replacementDisplayEl = document.getElementById('gestao-project-substituido-por-display');
    if (replacementDisplayEl) {
        if (!replacementCode) {
            replacementDisplayEl.value = '';
        } else if (replacementOrderCode && replacementName) {
            replacementDisplayEl.value = `${replacementOrderCode} - ${replacementName}`;
        } else if (replacementName) {
            replacementDisplayEl.value = replacementName;
        } else {
            replacementDisplayEl.value = replacementCode;
        }
    }

    if (replacementCode && (!replacementOrderCode || !replacementName)) {
        lookupAndSetSubstituidoPorProjectDisplay(replacementCode);
    }

    populateGestaoProjectFormSelects(project);
    populateGestaoProjectPhaseSelect(project.deliveryPhaseId || '');
    syncGestaoProjectTechnicalDeliveryConstraints();
    bindGestaoProjectRelationToggles(project);
    syncGestaoProjectPhaseFieldVisibility();
}

function collectGestaoProjectFormData() {
    const existing = editingGestaoProjectDraftIndex != null
        ? gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex]
        : null;

    return {
        id: editingGestaoProjectDraftIndex != null
            ? (gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex]?.id || null)
            : null,
        projectCode: normalizeProjectCodeInput(document.getElementById('gestao-project-code')?.value || ''),
        name: document.getElementById('gestao-project-name')?.value.trim() || '',
        environmentTypeId: Number(document.getElementById('gestao-project-environment')?.value) || null,
        saleValue: parseSaleValueInput(document.getElementById('gestao-project-sale-value')?.value),
        deliveryDate: document.getElementById('gestao-project-delivery')?.value || null,
        deliveryPhaseId: hasGestaoOrderMultiplePhases()
            ? (typeof resolveGestaoDeliveryPhaseIdFromForm === 'function'
                ? resolveGestaoDeliveryPhaseIdFromForm(document.getElementById('gestao-project-phase')?.value)
                : (document.getElementById('gestao-project-phase')?.value || null))
            : null,
        statusId: Number(document.getElementById('gestao-project-status')?.value) || getDefaultProjectStatusId(),
        designerId: existing?.designerId ?? null,
        technicalProjectForecastEndDate: existing?.technicalProjectForecastEndDate ?? null,
        technicalProjectForecastStartDate: existing?.technicalProjectForecastStartDate ?? null,
        approvalNetworkPath: document.getElementById('gestao-project-caminho-rede-aprovacao')?.value?.trim() || null,
        conferenceNetworkPath: document.getElementById('gestao-project-caminho-rede-conferencia')?.value?.trim() || null,
        isComplementary: Boolean(document.getElementById('gestao-project-complementar')?.checked),
        parentProjectCode: normalizeProjectCodeInput(document.getElementById('gestao-project-parent-code')?.value || ''),
        isReplaced: Boolean(document.getElementById('gestao-project-substituido')?.checked),
        replacedByProjectCode: normalizeProjectCodeInput(document.getElementById('gestao-project-substituido-por-code')?.value || ''),
        isReplacement: Boolean(existing?.isReplacement),
        replacesProjectId: existing?.replacesProjectId || null,
        replacesProjectCode: normalizeProjectCodeInput(
            existing?.replacesProject?.projectCode || existing?.replacesProjectCode || ''
        ),
        replacesProject: existing?.replacesProject || existing?.replaces || null,
        replacesOriginalSaleValue: existing?.replacesOriginalSaleValue,
        parentProject: editingGestaoProjectDraftIndex != null
            ? gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex]?.parentProject || null
            : null
    };
}

function syncGestaoOrderProjectsPhaseDeliveryColumn(visible) {
    document.getElementById('gestao-projects-col-phase-delivery')?.classList.toggle('hidden', !visible);
    document.querySelectorAll('.gestao-projects-phase-delivery-col').forEach(cell => {
        cell.classList.toggle('hidden', !visible);
    });
}

function renderGestaoProjectsSummaryList() {
    const tbody = document.getElementById('gestao-projects-rows');
    if (!tbody) return;

    const isPhasedOrder = typeof hasGestaoOrderMultiplePhases === 'function' && hasGestaoOrderMultiplePhases();
    syncGestaoOrderProjectsPhaseDeliveryColumn(isPhasedOrder);

    tbody.innerHTML = '';

    gestaoOrderProjectsDraft.forEach((project, index) => {
        const statusName = getGestaoProjectStatusName(project);
        const statusClass = getOrderProjectStatusBadgeClass(statusName);
        const saleValueDisplay = typeof formatGestaoDisplaySaleValue === 'function'
            ? formatGestaoDisplaySaleValue(project.saleValue)
            : formatSaleValue(project.saleValue);
        const phaseDeliveryLabel = isPhasedOrder && typeof getGestaoProjectPhaseDeliveryDisplay === 'function'
            ? getGestaoProjectPhaseDeliveryDisplay(project)
            : '—';
        const isAggregator = typeof isOrderProjectAggregator === 'function' && isOrderProjectAggregator(project);
        const aggregatorBadge = typeof renderAggregatorProjectNoticeHtml === 'function'
            ? renderAggregatorProjectNoticeHtml(project)
            : '';
        const complementarBadge = typeof renderComplementarProjectNoticeHtml === 'function'
            ? renderComplementarProjectNoticeHtml(project)
            : '';
        const replacedBadge = typeof renderReplacedProjectNoticeHtml === 'function'
            ? renderReplacedProjectNoticeHtml(project)
            : '';
        const replacementBadge = typeof renderReplacementProjectNoticeHtml === 'function'
            ? renderReplacementProjectNoticeHtml(project)
            : '';
        const tr = document.createElement('tr');
        tr.className = 'gestao-project-summary-row';
        tr.innerHTML = `
            <td class="p-3 font-medium text-slate-800">
                <span class="inline-flex flex-wrap items-center gap-1.5">
                    <span class="text-slate-800">${escapeHtml(project.name || '—')}</span>
                    ${aggregatorBadge}
                    ${complementarBadge}
                    ${replacedBadge}
                    ${replacementBadge}
                </span>
            </td>
            <td class="p-3">
                <span class="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${statusClass}">${escapeHtml(statusName)}</span>
            </td>
            <td class="p-3 text-slate-600 whitespace-nowrap gestao-projects-phase-delivery-col${isPhasedOrder ? '' : ' hidden'}">${escapeHtml(phaseDeliveryLabel)}</td>
            <td class="p-3 text-slate-600 whitespace-nowrap">${formatGestaoDate(project.deliveryDate)}</td>
            <td class="p-3 text-slate-600 whitespace-nowrap">${escapeHtml(saleValueDisplay)}</td>
            <td class="p-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" class="gestao-view-project-btn text-xs bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 px-2.5 py-1 rounded-lg font-medium">
                        Detalhes
                    </button>
                    ${isAggregator ? '' : `
                    <button type="button" class="gestao-edit-project-btn text-xs bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 px-2.5 py-1 rounded-lg font-medium">
                        Editar
                    </button>`}
                </div>
            </td>
        `;

        tr.querySelector('.gestao-view-project-btn')?.addEventListener('click', () => {
            openProjectViewModal(project);
        });

        tr.querySelector('.gestao-edit-project-btn')?.addEventListener('click', () => {
            openGestaoProjectForm(index);
        });

        tbody.appendChild(tr);
    });

    updateGestaoProjectsEmptyState();
}

function clearGestaoOrderProjectsDraft() {
    gestaoOrderProjectsDraft = [];
    editingGestaoProjectDraftIndex = null;
    renderGestaoProjectsSummaryList();
}

function setGestaoOrderProjectsDraft(projects = []) {
    gestaoOrderProjectsDraft = (projects || []).map(project => ({ ...project }));
    editingGestaoProjectDraftIndex = null;
    renderGestaoProjectsSummaryList();
}

async function openGestaoProjectForm(index = null) {
    if (!canAccessGestao()) return;

    if (index != null
        && gestaoOrderProjectsDraft[index]
        && typeof isOrderProjectAggregator === 'function'
        && isOrderProjectAggregator(gestaoOrderProjectsDraft[index])) {
        alertAppDialog('Projetos agrupadores não podem ser editados. Altere status e demais fluxos pelo agrupador nas pendências.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    editingGestaoProjectDraftIndex = index;
    await loadGestaoFormOptions();
    resetGestaoProjectForm();

    const title = document.getElementById('gestao-project-form-title');

    if (index != null && gestaoOrderProjectsDraft[index]) {
        if (title) title.textContent = 'Editar Projeto';
        fillGestaoProjectForm(gestaoOrderProjectsDraft[index]);
        syncGestaoProjectRemoveButtonVisibility(gestaoOrderProjectsDraft[index]);
        syncGestaoProjectAbortButtonVisibility(gestaoOrderProjectsDraft[index]);
        syncGestaoProjectPhaseFieldVisibility();
        if (typeof loadGestaoProjectCharacteristicsForm === 'function') {
            await loadGestaoProjectCharacteristicsForm(gestaoOrderProjectsDraft[index]);
        }
    } else {
        if (title) title.textContent = 'Novo Projeto';
        syncGestaoProjectRemoveButtonVisibility(null);
        syncGestaoProjectAbortButtonVisibility(null);
        const defaultStatusId = getDefaultProjectStatusId();
        if (defaultStatusId) {
            document.getElementById('gestao-project-status').value = String(defaultStatusId);
        }
        if (hasGestaoOrderMultiplePhases()) {
            populateGestaoProjectPhaseSelect(getGestaoFirstOrderPhaseId());
        }
        syncGestaoProjectTechnicalDeliveryConstraints();
        bindGestaoProjectRelationToggles();
        syncGestaoProjectPhaseFieldVisibility();
        if (typeof loadGestaoProjectCharacteristicsForm === 'function') {
            await loadGestaoProjectCharacteristicsForm({});
        }
    }

    showGestaoProjectFormPanel();
}

function showGestaoProjectFormPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-project-form-panel')?.classList.remove('hidden');
    setGestaoNavActive('pedido');
}

function saveGestaoProjectDraft(event) {
    event.preventDefault();
    if (!canAccessGestao()) return;

    saveGestaoProjectDraftAsync();
}

async function saveGestaoProjectDraftAsync() {
    const project = collectGestaoProjectFormData();
    const existingDraft = editingGestaoProjectDraftIndex != null
        ? gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex]
        : null;

    if (existingDraft
        && typeof isOrderProjectAggregator === 'function'
        && isOrderProjectAggregator(existingDraft)) {
        alertAppDialog('Projetos agrupadores não podem ser editados.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (typeof collectGestaoProjectCharacteristicsFormSelection === 'function'
        && typeof validateGestaoProjectCharacteristicsSelection === 'function') {
        const characteristicsSelection = collectGestaoProjectCharacteristicsFormSelection();
        if (!validateGestaoProjectCharacteristicsSelection(characteristicsSelection)) return;
        project.characteristicIds = characteristicsSelection.noneChecked
            ? []
            : characteristicsSelection.characteristicIds;
    }

    let thirdPartyCharacteristicChanges = null;
    if (typeof validateAndConfirmGestaoProjectCharacteristicsChanges === 'function') {
        thirdPartyCharacteristicChanges = await validateAndConfirmGestaoProjectCharacteristicsChanges({
            project,
            previousCharacteristicIds: typeof getGestaoProjectCharacteristicsInitialIds === 'function'
                ? getGestaoProjectCharacteristicsInitialIds()
                : [],
            newCharacteristicIds: project.characteristicIds || []
        });

        if (!thirdPartyCharacteristicChanges?.proceed) return;
    }

    if (!project.projectCode || !project.name || !project.environmentTypeId || !project.statusId) {
        alertAppDialog('Preencha código, nome, ambiente e status do projeto.');
        return;
    }

    if (!isNumericProjectCode(project.projectCode)) {
        alertAppDialog('O código do projeto deve conter somente números.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (project.isComplementary && !project.parentProjectCode) {
        alertAppDialog('Informe o código do projeto pai para projetos complementares.');
        return;
    }

    if (project.isReplaced && !project.replacedByProjectCode) {
        alertAppDialog('Informe o código do projeto substituto.');
        return;
    }

    if (project.isComplementary && project.isReplaced) {
        alertAppDialog('O projeto não pode ser complementar e substituído ao mesmo tempo.');
        return;
    }

    if (project.isReplaced && !canMarkProjectAsReplaced(
        editingGestaoProjectDraftIndex != null
            ? gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex]
            : project
    )) {
        alertAppDialog('Este projeto só pode ser marcado como substituído até "Aguardando Projeto Técnico".', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (Number.isNaN(project.saleValue)) {
        alertAppDialog('Informe um valor de venda válido.');
        return;
    }

    const orderDeliveryDate = getGestaoOrderClientDeliveryDate();
    if (project.deliveryDate && orderDeliveryDate
        && !isProjectTechnicalDeliveryBeforeOrderDelivery(project.deliveryDate, orderDeliveryDate)) {
        alertAppDialog('A data de entrega do projeto técnico deve ser anterior à data de entrega do pedido.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (hasGestaoOrderMultiplePhases() && !project.deliveryPhaseId) {
        alertAppDialog('Selecione a fase de entrega do projeto.');
        return;
    }

    const duplicateCodeIndex = gestaoOrderProjectsDraft.findIndex((item, itemIndex) =>
        item.projectCode === project.projectCode && itemIndex !== editingGestaoProjectDraftIndex
    );
    if (duplicateCodeIndex !== -1) {
        alertAppDialog('Já existe outro projeto neste pedido com o mesmo código.');
        return;
    }

    setGestaoProjectFormLoading(true, 'Salvando projeto...');
    if (typeof yieldForAppPaint === 'function') {
        await yieldForAppPaint();
    }

    try {
        if (project.isComplementary && project.parentProjectCode) {
            const parents = await fetchGestaoParentProjectsByCodes([project.parentProjectCode]);
            const parent = parents[project.parentProjectCode];
            if (parent) {
                project.parentProject = {
                    projectCode: parent.projectCode,
                    order: parent.order || null
                };
            }
        }

        if (project.isReplaced && project.replacedByProjectCode) {
            const replacements = await fetchGestaoParentProjectsByCodes([project.replacedByProjectCode]);
            const replacement = replacements[project.replacedByProjectCode];
            if (replacement) {
                project.replacedByProject = {
                    projectCode: replacement.projectCode,
                    order: replacement.order || null
                };
            }
        }

        if (project.isReplaced) {
            const substituidoStatusId = getReplacedStatusId();
            if (substituidoStatusId) {
                project.statusId = substituidoStatusId;
                project.projectStatus = gestaoProjectStatusesCache.find(status => status.id === substituidoStatusId) || {
                    id: substituidoStatusId,
                    name: SUBSTITUIDO_STATUS_NAME
                };
            }
        }

        const savedProjectCode = project.projectCode;

        if (editingGestaoProjectDraftIndex != null) {
            gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex] = {
                ...gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex],
                ...project
            };
        } else {
            gestaoOrderProjectsDraft.push(project);
        }

        if (editingGestaoOrderId && typeof persistGestaoProjects === 'function') {
            await persistGestaoProjects(editingGestaoOrderId, gestaoOrderProjectsDraft);
            if (typeof fetchGestaoOrderProjects === 'function') {
                const map = await fetchGestaoOrderProjects([editingGestaoOrderId]);
                const freshProjects = map[editingGestaoOrderId] || [];
                if (freshProjects.length && typeof setGestaoOrderProjectsDraft === 'function') {
                    setGestaoOrderProjectsDraft(freshProjects);
                }
            }
        } else if (project.id
            && Array.isArray(project.characteristicIds)
            && typeof replaceOrderProjectCharacteristics === 'function') {
            await replaceOrderProjectCharacteristics(project.id, project.characteristicIds);
        }

        const savedProject = gestaoOrderProjectsDraft.find(item => item.projectCode === savedProjectCode);
        const savedProjectId = Number(savedProject?.id || project.id);
        const orderIdForThirdParty = Number(editingGestaoOrderId || savedProject?.orderId);

        if (savedProjectId && thirdPartyCharacteristicChanges?.removedThirdPartyCharacteristicIds?.length
            && typeof cancelThirdPartyProjectsForRemovedCharacteristics === 'function') {
            await cancelThirdPartyProjectsForRemovedCharacteristics(
                savedProjectId,
                thirdPartyCharacteristicChanges.removedThirdPartyCharacteristicIds
            );
        }

        if (savedProjectId && orderIdForThirdParty
            && thirdPartyCharacteristicChanges?.addedThirdPartyCharacteristicIds?.length
            && typeof createThirdPartyProjectsForOrderProjectCharacteristics === 'function') {
            await createThirdPartyProjectsForOrderProjectCharacteristics({
                orderProjectId: savedProjectId,
                orderId: orderIdForThirdParty,
                characteristicIds: thirdPartyCharacteristicChanges.addedThirdPartyCharacteristicIds,
                designerId: savedProject?.designerId || project.designerId || null
            });
        }

        setGestaoProjectFormLoading(true, 'Projeto salvo com sucesso!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
    } catch (error) {
        setGestaoProjectFormLoading(true, `Erro ao salvar projeto: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        alertAppDialog(`Erro ao salvar projeto no banco: ${error.message}`);
        return;
    } finally {
        setGestaoProjectFormLoading(false);
    }

    editingGestaoProjectDraftIndex = null;
    renderGestaoProjectsSummaryList();
    showGestaoPedidoFormPanel();
}

async function attachGestaoOrderProjectStatusHistoryObservation(orderProjectId, observation) {
    const projectId = Number(orderProjectId);
    const text = String(observation || '').trim();
    if (!projectId || !text) return;

    const { data, error } = await supabaseClient
        .from('OrderProjectStatusHistory')
        .select('id')
        .eq('orderProjectId', projectId)
        .order('changedAt', { ascending: false })
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (error) {
        if (String(error.message || '').includes('observation')) {
            throw new Error('Execute supabase/feats/add-order-project-status-history-observation.sql no Supabase.');
        }
        throw error;
    }
    if (!data?.id) return;

    const { error: updateError } = await supabaseClient
        .from('OrderProjectStatusHistory')
        .update({ observation: text })
        .eq('id', data.id);

    if (updateError) {
        if (String(updateError.message || '').includes('observation')) {
            throw new Error('Execute supabase/feats/add-order-project-status-history-observation.sql no Supabase.');
        }
        throw updateError;
    }
}

async function applyGestaoOrderProjectCanceledStatus(orderProjectId, observationText = '') {
    const statusId = resolveGestaoCanceledOrderProjectStatusId();
    if (!statusId) {
        throw new Error(`Cadastre o status "${GESTAO_ORDER_PROJECT_STATUS_CANCELED}" em Configurações → Status de Projeto.`);
    }

    const normalizedProjectId = Number(orderProjectId);
    const observation = String(observationText || '').trim();

    let previousStatusId = null;
    const { data: previousRow } = await supabaseClient
        .from('OrderProject')
        .select('statusId')
        .eq('id', normalizedProjectId)
        .maybeSingle();
    previousStatusId = previousRow?.statusId ?? null;

    const { data: rpcUpdated, error: rpcError } = await supabaseClient.rpc(
        'set_order_project_status_with_observation',
        {
            p_order_project_id: normalizedProjectId,
            p_status_id: Number(statusId),
            p_observation: observation,
            p_updated_by_id: currentUser?.id || null
        }
    );

    if (!rpcError && rpcUpdated === true) {
        if (typeof applyOrderProjectSubstatusOnStatusIdChange === 'function') {
            await applyOrderProjectSubstatusOnStatusIdChange(normalizedProjectId, statusId, previousStatusId);
        }
        return statusId;
    }

    const now = new Date().toISOString();
    const { error } = await supabaseClient
        .from('OrderProject')
        .update({
            statusId,
            updatedById: currentUser.id,
            updatedAt: now
        })
        .eq('id', normalizedProjectId);

    if (error) throw error;

    await attachGestaoOrderProjectStatusHistoryObservation(normalizedProjectId, observation);

    if (typeof applyOrderProjectSubstatusOnStatusIdChange === 'function') {
        await applyOrderProjectSubstatusOnStatusIdChange(normalizedProjectId, statusId, previousStatusId);
    }

    if (rpcError && !String(rpcError.message || '').includes('Could not find the function')) {
        console.warn('set_order_project_status_with_observation:', rpcError);
    }

    return statusId;
}

async function abortGestaoOrderProjectFromForm() {
    if (typeof isAdmin !== 'function' || !isAdmin()) {
        alertAppDialog('Somente administradores podem cancelar projetos por esta tela.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (editingGestaoProjectDraftIndex == null) return;

    const project = gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex];
    const projectId = Number(project?.id);
    if (!projectId) {
        alertAppDialog('Salve o projeto no pedido antes de cancelá-lo.');
        return;
    }

    if (typeof isOrderProjectAggregator === 'function' && isOrderProjectAggregator(project)) {
        alertAppDialog('Projetos agrupadores não podem ser cancelados por esta tela.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (isGestaoProjectCanceled(project)) {
        alertAppDialog('Este projeto já está cancelado.');
        return;
    }

    if (typeof promptAppDialog !== 'function') {
        alertAppDialog('Não foi possível solicitar a observação.');
        return;
    }

    const observation = await promptAppDialog(
        'Informe o motivo do cancelamento. A observação fica no histórico de status do projeto.',
        {
            title: 'Cancelar projeto',
            confirmLabel: 'Continuar',
            placeholder: 'Descreva o motivo do cancelamento...'
        }
    );

    if (observation == null) return;

    const observationText = String(observation).trim();
    if (!observationText) {
        alertAppDialog('Informe a observação para cancelar o projeto.');
        return;
    }

    const projectLabel = project?.name || project?.projectCode || 'sem nome';
    const confirmed = await confirmAppDialog(
        `Cancelar o projeto "${projectLabel}"? O status passará para ${GESTAO_ORDER_PROJECT_STATUS_CANCELED}.`,
        {
            title: 'Cancelar projeto',
            confirmLabel: 'Cancelar projeto',
            variant: 'warning'
        }
    );
    if (!confirmed) return;

    setGestaoProjectFormLoading(true, 'Cancelando projeto...');

    try {
        await applyGestaoOrderProjectCanceledStatus(projectId, observationText);

        if (typeof notifyOrderProjectStatusChangeForProjects === 'function') {
            await notifyOrderProjectStatusChangeForProjects(
                [projectId],
                GESTAO_ORDER_PROJECT_STATUS_CANCELED
            );
        }

        if (editingGestaoOrderId && typeof fetchGestaoOrderProjects === 'function') {
            const map = await fetchGestaoOrderProjects([editingGestaoOrderId]);
            const freshProjects = map[editingGestaoOrderId] || [];
            if (typeof setGestaoOrderProjectsDraft === 'function') {
                setGestaoOrderProjectsDraft(freshProjects);
            } else {
                gestaoOrderProjectsDraft = freshProjects.map(item => ({ ...item }));
            }
        }

        setGestaoProjectFormLoading(true, 'Projeto cancelado.', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
    } catch (error) {
        setGestaoProjectFormLoading(true, `Erro ao cancelar projeto: ${error.message}`, 'error');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        alertAppDialog(`Erro ao cancelar projeto: ${error.message}`);
        return;
    } finally {
        setGestaoProjectFormLoading(false);
    }

    editingGestaoProjectDraftIndex = null;
    renderGestaoProjectsSummaryList();
    showGestaoPedidoFormPanel();
}

async function removeGestaoProjectDraft() {
    if (editingGestaoProjectDraftIndex == null) return;

    const project = gestaoOrderProjectsDraft[editingGestaoProjectDraftIndex];
    if (!isGestaoProjectVendido(project)) {
        alertAppDialog('Somente projetos com status "Vendido" podem ser removidos.');
        return;
    }

    const confirmed = await confirmAppDialog(
        `Remover o projeto "${project?.name || 'sem nome'}" deste pedido?`,
        { title: 'Remover projeto', confirmLabel: 'Remover' }
    );
    if (!confirmed) return;

    gestaoOrderProjectsDraft.splice(editingGestaoProjectDraftIndex, 1);

    if (editingGestaoOrderId && typeof persistGestaoProjects === 'function') {
        try {
            await persistGestaoProjects(editingGestaoOrderId, gestaoOrderProjectsDraft);
            if (typeof fetchGestaoOrderProjects === 'function') {
                const map = await fetchGestaoOrderProjects([editingGestaoOrderId]);
                const freshProjects = map[editingGestaoOrderId] || [];
                if (typeof setGestaoOrderProjectsDraft === 'function') {
                    setGestaoOrderProjectsDraft(freshProjects);
                }
            }
        } catch (error) {
            alertAppDialog(`Erro ao remover projeto no banco: ${error.message}`);
            return;
        }
    }

    editingGestaoProjectDraftIndex = null;
    renderGestaoProjectsSummaryList();
    showGestaoPedidoFormPanel();
}

window.openGestaoProjectForm = openGestaoProjectForm;

async function loadGestaoConsultants(options = {}) {
    const select = document.getElementById('gestao-ord-consultant');
    if (!select) return;

    const selectedUserId = Number(options.selectedUserId) || null;
    const selectedName = String(options.selectedName || '').trim();

    const { data: consultants, error } = await supabaseClient
        .from('appUsers')
        .select('id, name')
        .eq('role', 'Consultor')
        .eq('isActive', true)
        .order('name', { ascending: true });

    const consultantList = [...(consultants || [])];

    if (selectedUserId && !consultantList.some(consultant => Number(consultant.id) === selectedUserId)) {
        const currentConsultant = await fetchConsultantUserById(selectedUserId);
        if (currentConsultant?.name) {
            consultantList.push({ id: currentConsultant.id, name: currentConsultant.name });
            consultantList.sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR', { sensitivity: 'base' }));
        }
    }

    select.innerHTML = '';

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Selecione...';
    select.appendChild(placeholder);

    if (error || !consultantList.length) {
        const emptyOption = document.createElement('option');
        emptyOption.value = '';
        emptyOption.disabled = true;
        emptyOption.textContent = 'Nenhum consultor cadastrado';
        select.appendChild(emptyOption);
        return;
    }

    let resolvedSelectedId = selectedUserId;
    if (!resolvedSelectedId && selectedName) {
        const match = consultantList.find(
            consultant => normalizeConsultantNameKey(consultant.name) === normalizeConsultantNameKey(selectedName)
        );
        resolvedSelectedId = match?.id || null;
    }

    consultantList.forEach(consultant => {
        const option = document.createElement('option');
        option.value = String(consultant.id);
        option.textContent = consultant.name;
        if (resolvedSelectedId && Number(consultant.id) === Number(resolvedSelectedId)) {
            option.selected = true;
        }
        select.appendChild(option);
    });
}

async function loadGestaoFormOptions() {
    if (typeof loadEnvironmentTypes === 'function') {
        gestaoEnvironmentTypesCache = await loadEnvironmentTypes();
    } else {
        const { data } = await supabaseClient
            .from('EnvironmentType')
            .select('id, name')
            .order('name', { ascending: true });
        gestaoEnvironmentTypesCache = data || [];
    }

    const { data: projetistas } = await supabaseClient
        .from('appUsers')
        .select('id, name')
        .eq('role', 'Projetista')
        .eq('isActive', true)
        .order('name', { ascending: true });

    gestaoProjetistasCache = projetistas || [];
    await loadGestaoProjectStatuses(true);
}

function showGestaoPedidoListPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-pedido-list-panel')?.classList.remove('hidden');
    setGestaoNavActive('pedido');
}

function showGestaoPedidoFormPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-pedido-form-panel')?.classList.remove('hidden');
    setGestaoNavActive('pedido');
}

function showGestaoAlterarStatusProjetoPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-alterar-status-projeto-panel')?.classList.remove('hidden');
    setGestaoNavActive('alterar-status-projeto');
    if (typeof loadGestaoAlterarStatusProjectsList === 'function') {
        loadGestaoAlterarStatusProjectsList();
    }
}

function showGestaoAlterarStatusTerceirosPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-alterar-status-terceiros-panel')?.classList.remove('hidden');
    setGestaoNavActive('alterar-status-terceiros');
    if (typeof loadGestaoAlterarStatusTerceirosList === 'function') {
        loadGestaoAlterarStatusTerceirosList();
    }
}

function showGestaoAlterarStatusDetalhamentoPanel() {
    if (!isAdmin()) {
        alertAppDialog('Somente administradores podem acessar Alterar Status Detalhamento.', { variant: 'warning', title: 'Aviso' });
        return;
    }
    hideAllGestaoPanels();
    ensureGestaoCancelDetailingPanelInGestaoView();
    document.getElementById('gestao-cancel-detailing-panel')?.classList.remove('hidden');
    setGestaoNavActive('alterar-status-detalhamento');
    if (typeof loadGestaoCancelDetailingList === 'function') {
        loadGestaoCancelDetailingList();
    }
}

function showGestaoAlterarStatusPartRequestPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-alterar-status-part-request-panel')?.classList.remove('hidden');
    setGestaoNavActive('alterar-status-part-request');
    if (typeof loadGestaoAlterarStatusPartRequestList === 'function') {
        loadGestaoAlterarStatusPartRequestList();
    }
}

function showGestaoAgruparProjetosPanel() {
    if (typeof canManageOrderProjectAggregator === 'function' && !canManageOrderProjectAggregator()) {
        alertAppDialog('Sem permissão para agrupar projetos.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    hideAllGestaoPanels();
    document.getElementById('gestao-agrupar-projetos-panel')?.classList.remove('hidden');
    setGestaoNavActive('agrupar-projetos');
    if (typeof initGestaoAgruparProjetosPanel === 'function') {
        initGestaoAgruparProjetosPanel();
    }
}

function showGestaoClientesPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-clientes-panel')?.classList.remove('hidden');
    setGestaoNavActive('clientes');
}

function showGestaoArchitectsPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-architects-panel')?.classList.remove('hidden');
    setGestaoNavActive('architects');
}

function showGestaoAddrPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-addr-panel')?.classList.remove('hidden');
    setGestaoNavActive('addr');
}

function showGestaoMarceneirosPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-marceneiros-panel')?.classList.remove('hidden');
    setGestaoNavActive('marceneiros');
}

function showGestaoFactoryRolesPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-factory-roles-panel')?.classList.remove('hidden');
    setGestaoNavActive('factory-roles');
}

function showGestaoFactoryEmployeesPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-factory-employees-panel')?.classList.remove('hidden');
    setGestaoNavActive('factory-employees');
}

function showGestaoMontadoresPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-montadores-panel')?.classList.remove('hidden');
    setGestaoNavActive('montadores');
}

function showGestaoCharacteristicsPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-characteristics-panel')?.classList.remove('hidden');
    setGestaoNavActive('characteristics');
}

function showGestaoPurchaseReasonsPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-purchase-reasons-panel')?.classList.remove('hidden');
    setGestaoNavActive('purchase-reasons');
    if (typeof loadGestaoPurchaseReasonsList === 'function') loadGestaoPurchaseReasonsList();
}

function showGestaoWpsItemTypesPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-wps-item-types-panel')?.classList.remove('hidden');
    setGestaoNavActive('wps-item-types');
    if (typeof loadGestaoWpsItemTypesList === 'function') loadGestaoWpsItemTypesList();
}

function showGestaoOrderProjectApplianceTypesPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-order-project-appliance-types-panel')?.classList.remove('hidden');
    setGestaoNavActive('order-project-appliance-types');
    if (typeof loadGestaoOrderProjectApplianceTypesList === 'function') {
        loadGestaoOrderProjectApplianceTypesList();
    }
}

function showGestaoThirdPartySubtypesPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-third-party-subtypes-panel')?.classList.remove('hidden');
    setGestaoNavActive('third-party-subtypes');
}

function showGestaoWoodworkChecklistItemsPanel() {
    if (!canAccessGestao()) return;
    if (typeof ensureGestaoWoodworkChecklistItemsPanelHost === 'function') {
        ensureGestaoWoodworkChecklistItemsPanelHost();
    }
    hideAllGestaoPanels();
    document.getElementById('gestao-woodwork-checklist-items-panel')?.classList.remove('hidden');
    setGestaoNavActive('woodwork-checklist-items');
    if (typeof loadGestaoWoodworkChecklistItemsList === 'function') {
        void loadGestaoWoodworkChecklistItemsList();
    }
}

function showGestaoUsuariosPanel() {
    if (!isAdmin()) {
        alertAppDialog('Somente administradores podem gerenciar usuários.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (typeof showSystemSettings === 'function') {
        void showSystemSettings('usuarios');
    }
}

function showGestaoControlPanelPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-control-panel-panel')?.classList.remove('hidden');
    setGestaoNavActive('control-panel');
    if (typeof initGestaoControlPanelOrderCombobox === 'function') {
        initGestaoControlPanelOrderCombobox();
    }
    if (typeof loadGestaoControlPanelList === 'function') {
        void loadGestaoControlPanelList();
    }
}

function showGestaoDashboardPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-dashboard-panel')?.classList.remove('hidden');
    setGestaoNavActive('dashboard');
    if (typeof loadGestaoDashboard === 'function') {
        loadGestaoDashboard();
    }
}

function showGestaoKanbanPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-kanban-panel')?.classList.remove('hidden');
    setGestaoNavActive('kanban');
    loadGestaoKanban();
}

function showGestaoCronogramaPedidoPanelFromGestao() {
    if (typeof showGestaoCronogramaPedidoPanel === 'function') {
        showGestaoCronogramaPedidoPanel();
    }
}

function showGestaoProjectSchedulingPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-project-scheduling-panel')?.classList.remove('hidden');
    setGestaoNavActive('project-scheduling');
    if (typeof applyProjectSchedulingReadOnlyUi === 'function') {
        applyProjectSchedulingReadOnlyUi();
    }
    if (typeof bindGestaoProjectSchedulingEvents === 'function') {
        bindGestaoProjectSchedulingEvents();
    }
    if (typeof loadGestaoProjectScheduling === 'function') {
        loadGestaoProjectScheduling();
    }
}

function showGestaoRelatoriosPanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-relatorios-panel')?.classList.remove('hidden');
    setGestaoNavActive('relatorios');
    if (typeof loadGestaoRelatorios === 'function') {
        loadGestaoRelatorios();
    }
}

function showGestaoPerformancePanel() {
    hideAllGestaoPanels();
    document.getElementById('gestao-performance-panel')?.classList.remove('hidden');
    setGestaoNavActive('performance');
    if (typeof loadGestaoPerformance === 'function') {
        loadGestaoPerformance();
    }
}

function showGestao() {
    if (!canAccessGestao()) {
        alertAppDialog('Somente administradores e gestores podem acessar a Gestão.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    if (typeof hideSubViews === 'function') hideSubViews();
    document.getElementById('gestao-view')?.classList.remove('hidden');
    updateGestaoCalendarLayout({ fromGestao: true });
    if (typeof updateMainNavActive === 'function') updateMainNavActive('gestao');
    if (typeof updateAdminNav === 'function') updateAdminNav();
    updateGestaoCadastrosNavVisibility();
    collapseGestaoNavBranches();

    showGestaoPedidoListPanel();
    loadGestaoOrdersList();
}

function bindGestaoEvents() {
    if (typeof bindGestaoSaleValueVisibilityToggles === 'function') {
        bindGestaoSaleValueVisibilityToggles();
    }
    document.getElementById('btn-gestao')?.addEventListener('click', event => {
        const details = event.currentTarget;
        if (event.target.closest('#gestao-sidebar-nav')) return;
        if (details?.tagName === 'DETAILS' && details.open && event.target.closest('summary')) return;
        if (event.target.closest('summary')) event.preventDefault();
        showGestao();
    });
    document.getElementById('btn-gestao-create-order')?.addEventListener('click', openGestaoCreateOrderForm);
    document.getElementById('btn-gestao-back-list')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoPedidoListPanel();
    });
    document.getElementById('btn-gestao-cancel-order')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoPedidoListPanel();
    });
    document.getElementById('btn-gestao-add-project')?.addEventListener('click', () => openGestaoProjectForm());
    document.getElementById('gestao-order-form')?.addEventListener('submit', saveGestaoOrder);
    document.getElementById('gestao-project-form')?.addEventListener('submit', saveGestaoProjectDraft);
    document.getElementById('btn-gestao-back-order-form')?.addEventListener('click', () => {
        editingGestaoProjectDraftIndex = null;
        showGestaoPedidoFormPanel();
    });
    document.getElementById('btn-gestao-cancel-project')?.addEventListener('click', () => {
        editingGestaoProjectDraftIndex = null;
        showGestaoPedidoFormPanel();
    });
    document.getElementById('btn-gestao-abort-order-project')?.addEventListener('click', () => {
        void abortGestaoOrderProjectFromForm();
    });
    document.getElementById('btn-gestao-remove-project')?.addEventListener('click', removeGestaoProjectDraft);
    bindGestaoProjectCodeInput(document.getElementById('gestao-project-code'));
    bindGestaoProjectCodeInput(document.getElementById('gestao-project-parent-code'));
    bindGestaoProjectCodeInput(document.getElementById('gestao-project-substituido-por-code'));
    bindSaleValueCurrencyInput(document.getElementById('gestao-project-sale-value'));
    document.getElementById('gestao-ord-client-delivery')?.addEventListener('change', syncGestaoProjectTechnicalDeliveryConstraints);
    document.getElementById('gestao-project-complementar')?.addEventListener('change', () => {
        if (document.getElementById('gestao-project-complementar')?.checked) {
            document.getElementById('gestao-project-substituido').checked = false;
        }
        bindGestaoProjectRelationToggles();
    });
    document.getElementById('gestao-project-substituido')?.addEventListener('change', bindGestaoProjectRelationToggles);
    bindGestaoProjectViewEvents();
    document.getElementById('gestao-ord-code')?.addEventListener('input', async function () {
        this.value = this.value.replace(/\D/g, '');
    });

    const triggerOrdClientPicker = () => {
        openClientePickerModal(cliente => {
            const input = document.getElementById('ord-client');
            const idInput = document.getElementById('ord-client-id');
            if (input) input.value = cliente.name;
            if (idInput) idInput.value = cliente.id;
        });
    };
    document.getElementById('ord-client-picker-btn')?.addEventListener('click', triggerOrdClientPicker);
    document.getElementById('ord-client')?.addEventListener('click', triggerOrdClientPicker);

    const triggerGestaoOrdClientPicker = () => {
        openClientePickerModal(cliente => {
            const previousId = document.getElementById('gestao-ord-client-id')?.value;
            const input = document.getElementById('gestao-ord-client');
            const idInput = document.getElementById('gestao-ord-client-id');
            if (input) input.value = cliente.name;
            if (idInput) idInput.value = cliente.id;
            if (String(previousId) !== String(cliente.id) && typeof setGestaoOrderSelectedAddr === 'function') {
                setGestaoOrderSelectedAddr(null);
            }
            if (typeof loadWonDealsForOrderForm === 'function') {
                const orderId = Number(document.getElementById('gestao-ord-id')?.value) || null;
                loadWonDealsForOrderForm(cliente.id, orderId);
            }
        });
    };
    document.getElementById('gestao-ord-client-picker-btn')?.addEventListener('click', triggerGestaoOrdClientPicker);
    document.getElementById('gestao-ord-client')?.addEventListener('click', triggerGestaoOrdClientPicker);
    document.getElementById('gestao-ord-client-view-btn')?.addEventListener('click', () => {
        if (typeof openClientDetailsModal !== 'function') return;
        openClientDetailsModal(document.getElementById('gestao-ord-client-id')?.value);
    });
    document.getElementById('cliente-create-form')?.addEventListener('submit', saveClienteCreateFromPicker);
    document.getElementById('gestao-nav-cadastros-toggle')?.addEventListener('click', async () => {
        const items = document.getElementById('gestao-nav-cadastros-items');
        if (!items) return;
        setGestaoCadastrosNavExpanded(items.classList.contains('hidden'));
    });
    document.getElementById('gestao-nav-alteracao-status-toggle')?.addEventListener('click', () => {
        const items = document.getElementById('gestao-nav-alteracao-status-items');
        if (!items) return;
        setGestaoAlteracaoStatusNavExpanded(items.classList.contains('hidden'));
    });
    document.getElementById('gestao-nav-pedido')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoPedidoListPanel();
        loadGestaoOrdersList();
    });
    document.getElementById('gestao-nav-alterar-status-projeto')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoAlterarStatusProjetoPanel();
    });
    document.getElementById('gestao-nav-alterar-status-terceiros')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoAlterarStatusTerceirosPanel();
    });
    document.getElementById('gestao-nav-alterar-status-detalhamento')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoAlterarStatusDetalhamentoPanel();
    });
    document.getElementById('gestao-nav-alterar-status-part-request')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoAlterarStatusPartRequestPanel();
    });
    document.getElementById('gestao-nav-agrupar-projetos')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoAgruparProjetosPanel();
    });
    document.getElementById('gestao-nav-clientes')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoClientesPanel();
        if (typeof loadGestaoClientesList === 'function') {
            loadGestaoClientesList();
        }
    });
    document.getElementById('gestao-nav-architects')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoArchitectsPanel();
        if (typeof loadGestaoArchitectsList === 'function') {
            loadGestaoArchitectsList();
        }
    });
    document.getElementById('gestao-nav-addr')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        if (typeof clearGestaoAddrOrderReturn === 'function') clearGestaoAddrOrderReturn();
        showGestaoAddrPanel();
        if (typeof loadGestaoAddrPanelData === 'function') {
            loadGestaoAddrPanelData();
        }
    });
    document.getElementById('gestao-nav-marceneiros')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoMarceneirosPanel();
        loadGestaoMarceneirosList();
    });
    document.getElementById('gestao-nav-factory-roles')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoFactoryRolesPanel();
        if (typeof loadGestaoFactoryRolesList === 'function') loadGestaoFactoryRolesList();
    });
    document.getElementById('gestao-nav-factory-employees')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoFactoryEmployeesPanel();
        if (typeof loadGestaoFactoryEmployeesList === 'function') loadGestaoFactoryEmployeesList();
    });
    document.getElementById('gestao-nav-montadores')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoMontadoresPanel();
        loadGestaoMontadoresList();
    });
    document.getElementById('gestao-nav-characteristics')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoCharacteristicsPanel();
        loadGestaoProjectCharacteristicsList();
    });
    document.getElementById('gestao-nav-purchase-reasons')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoPurchaseReasonsPanel();
    });
    document.getElementById('gestao-nav-wps-item-types')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoWpsItemTypesPanel();
    });
    document.getElementById('gestao-nav-order-project-appliance-types')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoOrderProjectApplianceTypesPanel();
    });
    document.getElementById('gestao-nav-third-party-subtypes')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoThirdPartySubtypesPanel();
        if (typeof loadGestaoThirdPartySubtypesList === 'function') {
            loadGestaoThirdPartySubtypesList();
        }
    });
    document.getElementById('gestao-nav-woodwork-checklist-items')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoWoodworkChecklistItemsPanel();
    });
    document.getElementById('gestao-new-characteristic-form')?.addEventListener('submit', addGestaoProjectCharacteristic);
    document.getElementById('gestao-new-third-party-subtype-form')?.addEventListener('submit', addGestaoThirdPartySubtype);
    document.getElementById('gestao-new-compra-status-form')?.addEventListener('submit', addGestaoCompraStatus);
    document.getElementById('gestao-project-parent-picker-btn')?.addEventListener('click', () => openProjectRelationPickerModal('parent'));
    document.getElementById('gestao-project-parent-display')?.addEventListener('click', () => {
        if (!document.getElementById('gestao-project-parent-display')?.disabled) {
            openProjectRelationPickerModal('parent');
        }
    });
    document.getElementById('gestao-project-substituido-por-picker-btn')?.addEventListener('click', () => openProjectRelationPickerModal('substituido'));
    document.getElementById('gestao-project-substituido-por-display')?.addEventListener('click', () => {
        if (!document.getElementById('gestao-project-substituido-por-display')?.disabled) {
            openProjectRelationPickerModal('substituido');
        }
    });
    document.getElementById('gestao-clientes-add')?.addEventListener('click', () => {
        if (typeof openClienteCreateModal === 'function') {
            openClienteCreateModal({ source: 'cadastro' });
        }
    });
    document.getElementById('gestao-clientes-filter-name')?.addEventListener('input', () => {
        if (typeof renderGestaoClientesList === 'function') renderGestaoClientesList();
    });
    document.getElementById('gestao-new-calendar-event-type-form')?.addEventListener('submit', (e) => {
        if (typeof addGestaoCalendarEventType === 'function') addGestaoCalendarEventType(e);
    });
    document.getElementById('gestao-calendar-event-types-list')?.addEventListener('click', (event) => {
        const saveBtn = event.target.closest('.gestao-save-calendar-event-type');
        if (saveBtn && typeof saveGestaoCalendarEventTypeRow === 'function') {
            event.preventDefault();
            saveGestaoCalendarEventTypeRow(saveBtn.closest('tr'), saveBtn);
            return;
        }

        const deleteBtn = event.target.closest('.gestao-delete-calendar-event-type');
        if (deleteBtn && typeof deleteGestaoCalendarEventTypeRow === 'function') {
            event.preventDefault();
            deleteGestaoCalendarEventTypeRow(deleteBtn.closest('tr'));
        }
    });
    if (typeof bindGestaoDealStagesEvents === 'function') bindGestaoDealStagesEvents();
    if (typeof bindGestaoLostReasonsEvents === 'function') bindGestaoLostReasonsEvents();
    if (typeof bindGestaoFactoryEvents === 'function') bindGestaoFactoryEvents();
    if (typeof bindGestaoArchitectEvents === 'function') bindGestaoArchitectEvents();
    if (typeof bindGestaoContactEvents === 'function') bindGestaoContactEvents();
    document.getElementById('gestao-clientes-list')?.addEventListener('click', (event) => {
        const contactBtn = event.target.closest('.gestao-cliente-contacts');
        if (contactBtn && typeof openContactManagerModal === 'function') {
            event.preventDefault();
            const tr = contactBtn.closest('tr');
            openContactManagerModal({
                ownerType: typeof CONTACT_OWNER_TYPE_CLIENT === 'string' ? CONTACT_OWNER_TYPE_CLIENT : 'client',
                ownerId: Number(tr?.dataset.clienteId),
                ownerName: tr?.querySelector('.gestao-cliente-nome')?.value.trim() || ''
            });
            return;
        }

        const addrBtn = event.target.closest('.gestao-cliente-addrs');
        if (addrBtn && typeof openGestaoAddrCadastroFromClient === 'function') {
            event.preventDefault();
            const tr = addrBtn.closest('tr');
            openGestaoAddrCadastroFromClient({
                id: Number(tr?.dataset.clienteId),
                name: tr?.querySelector('.gestao-cliente-nome')?.value.trim() || ''
            });
            return;
        }

        const saveBtn = event.target.closest('.gestao-save-cliente');
        if (saveBtn && typeof saveGestaoClienteRow === 'function') {
            event.preventDefault();
            saveGestaoClienteRow(saveBtn.closest('tr'), saveBtn);
            return;
        }

        const deleteBtn = event.target.closest('.gestao-delete-cliente');
        if (deleteBtn && typeof deleteGestaoClienteRow === 'function') {
            event.preventDefault();
            deleteGestaoClienteRow(deleteBtn.closest('tr'));
        }
    });
    document.getElementById('gestao-nav-control-panel')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoControlPanelPanel();
    });
    document.getElementById('gestao-nav-dashboard')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoDashboardPanel();
    });
    document.getElementById('gestao-nav-kanban')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showKanbanView({ fromGestao: true });
    });
    document.getElementById('gestao-nav-cronograma-pedido')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoCronogramaPedidoPanelFromGestao();
    });
    document.getElementById('gestao-nav-project-scheduling')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showProjectSchedulingView({ fromGestao: true });
    });
    document.getElementById('gestao-nav-relatorios')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoRelatoriosPanel();
    });
    document.getElementById('gestao-nav-performance')?.addEventListener('click', async () => {
        editingGestaoOrderId = null;
        showGestaoPerformancePanel();
    });
    document.getElementById('btn-gestao-kanban-refresh')?.addEventListener('click', loadGestaoKanban);
    document.getElementById('btn-gestao-project-history-back')?.addEventListener('click', () => {
        showKanbanView({ fromGestao: kanbanOpenedFromGestao });
    });
    document.getElementById('gestao-kanban-board')?.addEventListener('click', async (event) => {
        const button = event.target.closest('.gestao-kanban-history-btn');
        if (!button) return;

        openGestaoProjectStatusHistory(getGestaoProjectHistoryContext(button.dataset.orderProjectId));
    });
    document.getElementById('gestao-new-status-form')?.addEventListener('submit', addGestaoProjectStatus);
    document.getElementById('gestao-new-marceneiro-form')?.addEventListener('submit', addGestaoMarceneiro);
    document.getElementById('gestao-new-montador-form')?.addEventListener('submit', addGestaoMontador);
    document.getElementById('gestao-montadores-list')?.addEventListener('click', (event) => {
        const saveButton = event.target.closest('.gestao-save-montador');
        if (saveButton) {
            event.preventDefault();
            saveGestaoMontadorRow(saveButton.closest('tr'), saveButton);
            return;
        }

        const deleteButton = event.target.closest('.gestao-delete-montador');
        if (deleteButton) {
            event.preventDefault();
            deleteGestaoMontadorRow(deleteButton.closest('tr'));
        }
    });
    if (typeof bindGestaoAddrEvents === 'function') {
        bindGestaoAddrEvents();
    }
    if (typeof bindGestaoRelatoriosEvents === 'function') {
        bindGestaoRelatoriosEvents();
    }
    if (typeof bindGestaoPerformanceEvents === 'function') {
        bindGestaoPerformanceEvents();
    }
    if (typeof bindGestaoCommercialFinanceEvents === 'function') {
        bindGestaoCommercialFinanceEvents();
    }
    if (typeof bindGestaoImportEvents === 'function') {
        bindGestaoImportEvents();
    }
    if (typeof bindGestaoDashboardEvents === 'function') {
        bindGestaoDashboardEvents();
    }
    if (typeof bindGestaoKanbanEvents === 'function') {
        bindGestaoKanbanEvents();
    }
    if (typeof bindGestaoOrderScheduleEvents === 'function') {
        bindGestaoOrderScheduleEvents();
    }
    if (typeof bindGestaoPhasesEvents === 'function') {
        bindGestaoPhasesEvents();
    }
    if (typeof bindGestaoOrderDescriptiveEvents === 'function') {
        bindGestaoOrderDescriptiveEvents();
    }
    if (typeof bindMontagemProgramacaoEvents === 'function') {
        bindMontagemProgramacaoEvents();
    }
    if (typeof bindProgramacaoProducaoEvents === 'function') {
        bindProgramacaoProducaoEvents();
    }
}

let parentProjectPickerCache = [];

function renderParentProjectPickerList(projects = parentProjectPickerCache) {
    const tbody = document.getElementById('parent-project-picker-list');
    const searchInput = document.getElementById('parent-project-picker-search');
    const filterText = (searchInput?.value || '').trim().toLowerCase();

    if (!tbody) return;

    const filtered = (projects || []).filter(proj => {
        if (!filterText) return true;
        const orderCode = String(proj.order?.orderCode || '').toLowerCase();
        const projectCode = String(proj.projectCode || '').toLowerCase();
        const name = String(proj.name || '').toLowerCase();
        return orderCode.includes(filterText) || projectCode.includes(filterText) || name.includes(filterText);
    });

    if (!filtered.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-4 text-center text-slate-400">Nenhum projeto encontrado.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = '';
    filtered.forEach(proj => {
        const tr = document.createElement('tr');
        const orderCode = proj.order?.orderCode || '—';
        const projectCode = proj.projectCode || '—';
        const name = proj.name || '—';
        const status = proj.projectStatus?.name || '—';

        tr.innerHTML = `
            <td class="p-2.5 font-mono font-medium text-slate-900">${escapeHtml(orderCode)}</td>
            <td class="p-2.5 font-mono font-semibold text-indigo-700">${escapeHtml(projectCode)}</td>
            <td class="p-2.5">${escapeHtml(name)}</td>
            <td class="p-2.5 text-slate-500">${escapeHtml(status)}</td>
            <td class="p-2.5 text-center">
                <button type="button" class="select-parent-project-btn px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-600 hover:text-white rounded-lg text-xs font-medium transition-colors"
                    data-project-code="${escapeHtml(projectCode)}"
                    data-order-code="${escapeHtml(orderCode)}"
                    data-project-name="${escapeHtml(name)}">
                    Selecionar
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.select-parent-project-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const code = e.currentTarget.dataset.projectCode;
            const orderCode = e.currentTarget.dataset.orderCode;
            const name = e.currentTarget.dataset.projectName;
            const displayVal = (orderCode && name) ? `${orderCode} - ${name}` : (name || code || '');

            if (currentProjectPickerTarget === 'substituido') {
                const codeInput = document.getElementById('gestao-project-substituido-por-code');
                const displayInput = document.getElementById('gestao-project-substituido-por-display');
                if (codeInput) codeInput.value = code || '';
                if (displayInput) displayInput.value = displayVal;
            } else {
                const parentCodeInput = document.getElementById('gestao-project-parent-code');
                const parentDisplayInput = document.getElementById('gestao-project-parent-display');
                if (parentCodeInput) parentCodeInput.value = code || '';
                if (parentDisplayInput) parentDisplayInput.value = displayVal;
            }
            toggleModal('parent-project-picker-modal', false);
        });
    });
}

let currentProjectPickerTarget = 'parent';

async function openProjectRelationPickerModal(target = 'parent') {
    currentProjectPickerTarget = target;
    const modalTitleHeader = document.querySelector('#parent-project-picker-modal h3');
    if (modalTitleHeader) {
        modalTitleHeader.textContent = target === 'substituido'
            ? 'Selecionar Projeto Substituto'
            : 'Selecionar Projeto Pai';
    }
    let clientId = null;
    let clientName = '';
    let currentOrderId = null;

    let activeOrder = null;
    if (typeof editingGestaoOrderId !== 'undefined' && editingGestaoOrderId) {
        activeOrder = gestaoOrdersCache.find(o => Number(o.id) === Number(editingGestaoOrderId));
    }

    if (activeOrder) {
        currentOrderId = Number(activeOrder.id);
        clientId = activeOrder.clientId;
        clientName = getOrderClientName(activeOrder) || '';
    } else {
        clientName = document.getElementById('gestao-order-client-name')?.value.trim()
            || document.getElementById('ord-client')?.value.trim()
            || '';
    }

    const titleEl = document.getElementById('parent-project-picker-client-title');
    const tbody = document.getElementById('parent-project-picker-list');
    const searchInput = document.getElementById('parent-project-picker-search');

    if (searchInput) {
        searchInput.value = '';
    }

    if (!tbody) return;

    if (titleEl) {
        titleEl.textContent = clientName ? `Cliente: ${clientName}` : 'Projetos do mesmo cliente';
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="5" class="p-4 text-center text-slate-400">Carregando projetos do cliente...</td>
        </tr>
    `;
    toggleModal('parent-project-picker-modal', true);

    let orderIds = [];

    if (clientId) {
        const { data: clientOrders } = await supabaseClient
            .from('salesOrders')
            .select('id')
            .eq('clientId', clientId);
        if (clientOrders?.length) {
            orderIds = clientOrders.map(o => o.id);
        }
    }

    if (!orderIds.length && clientName) {
        const { data: nameOrders } = await supabaseClient
            .from('salesOrders')
            .select('id, client:Client!inner(name)')
            .ilike('client.name', clientName.trim());
        if (nameOrders?.length) {
            orderIds = nameOrders.map(o => o.id);
        }
    }

    // Remover o ID do próprio pedido dos orderIds elegíveis para projeto pai
    if (currentOrderId) {
        orderIds = orderIds.filter(id => Number(id) !== currentOrderId);
    }

    if (!orderIds.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-4 text-center text-slate-400">Nenhum outro pedido encontrado para este cliente.</td>
            </tr>
        `;
        return;
    }

    let { data: projects, error } = await supabaseClient
        .from('OrderProject')
        .select('id, projectCode, name, orderId, isComplementary, isReplaced, projectStatus:OrderProjectStatus(name, sortOrder), order:salesOrders(orderCode, clientId, consultantUserId, client:Client(name), consultor:appUsers!consultantUserId(name))')
        .in('orderId', orderIds)
        .order('createdAt', { ascending: false });

    if (error?.message?.includes('projectStatus')) {
        ({ data: projects } = await supabaseClient
            .from('OrderProject')
            .select('id, projectCode, name, orderId, isComplementary, isReplaced, order:salesOrders(orderCode, clientId, consultantUserId, client:Client(name), consultor:appUsers!consultantUserId(name))')
            .in('orderId', orderIds)
            .order('createdAt', { ascending: false }));
    }

    const currentProjectDraftCode = document.getElementById('gestao-project-code')?.value.trim();
    const availableProjects = (projects || []).filter(p => {
        if (p.isComplementary) return false;
        if (p.isReplaced) return false;
        if (currentOrderId && Number(p.orderId) === currentOrderId) return false;
        if (currentProjectDraftCode && String(p.projectCode) === String(currentProjectDraftCode)) return false;
        return true;
    });

    parentProjectPickerCache = availableProjects;

    if (!availableProjects.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="p-4 text-center text-slate-400">Nenhum projeto elegível como pai em outros pedidos deste cliente.</td>
            </tr>
        `;
        return;
    }

    renderParentProjectPickerList(parentProjectPickerCache);

    if (searchInput) {
        searchInput.oninput = () => renderParentProjectPickerList(parentProjectPickerCache);
    }
}

let clientePickerCache = [];
let activeClientePickerCallback = null;
let clienteCreateSource = 'picker';

function selectClienteFromPicker(cliente) {
    if (typeof activeClientePickerCallback === 'function') {
        activeClientePickerCallback(cliente);
    }
    toggleModal('cliente-create-modal', false);
    toggleModal('cliente-picker-modal', false);
}

function configureClienteCreateModal(source = 'picker', name = '') {
    clienteCreateSource = source === 'cadastro' ? 'cadastro' : 'picker';
    const fromCadastro = clienteCreateSource === 'cadastro';
    const hint = document.getElementById('cliente-create-hint');
    const submit = document.getElementById('cliente-create-submit');
    if (hint) {
        hint.textContent = fromCadastro
            ? 'O cliente será criado como ativo.'
            : 'O cliente será criado como ativo e selecionado automaticamente';
    }
    if (submit) submit.textContent = fromCadastro ? 'Salvar' : 'Salvar e selecionar';
    const nameInput = document.getElementById('cliente-create-nome');
    if (nameInput) nameInput.value = name;
}

function openClienteCreateModal(options = {}) {
    const fromCadastro = options.source === 'cadastro';
    const searchInput = document.getElementById(fromCadastro ? 'gestao-clientes-filter-name' : 'cliente-picker-search');
    const nomeInput = document.getElementById('cliente-create-nome');
    const filterText = (options.name || searchInput?.value || '').trim();
    document.getElementById('cliente-create-form')?.reset();
    configureClienteCreateModal(fromCadastro ? 'cadastro' : 'picker', filterText);
    toggleModal('cliente-create-modal', true);
    nomeInput?.focus();
}

async function saveClienteCreateFromPicker(event) {
    event.preventDefault();

    const nome = document.getElementById('cliente-create-nome')?.value.trim();
    if (!nome) {
        alertAppDialog('Informe o nome do cliente.');
        return;
    }

    const contactName = document.getElementById('cliente-create-contact')?.value.trim() || '';
    const contactFields = typeof validateContactPhoneEmail === 'function'
        ? validateContactPhoneEmail(
            document.getElementById('cliente-create-phone')?.value,
            document.getElementById('cliente-create-email')?.value,
            document.getElementById('cliente-create-landline-phone')?.value
        )
        : {
            phone: document.getElementById('cliente-create-phone')?.value.trim() || null,
            landlinePhone: document.getElementById('cliente-create-landline-phone')?.value.trim() || null,
            email: document.getElementById('cliente-create-email')?.value.trim() || null
        };
    if (contactFields.error) {
        alertAppDialog(contactFields.error);
        return;
    }

    await withGestaoCadastroSaveOverlay(document.getElementById('cliente-create-modal'), async () => {
        const now = new Date().toISOString();
        const { data, error } = await supabaseClient
            .from('Client')
            .insert({
                name: nome,
                isActive: true,
                updatedAt: now
            })
            .select('id, name, isActive')
            .single();

        if (error) {
            const isDuplicate = error.code === '23505'
                || /unique/i.test(error.message || '')
                || /duplicate/i.test(error.message || '');
            alertAppDialog(
                isDuplicate
                    ? `Já existe um cliente com o nome "${nome}".`
                    : 'Erro ao cadastrar cliente: ' + error.message
            );
            return;
        }

        if (data?.id && typeof upsertOwnerContact === 'function') {
            const ownerType = typeof CONTACT_OWNER_TYPE_CLIENT === 'string' ? CONTACT_OWNER_TYPE_CLIENT : 'client';
            await upsertOwnerContact(ownerType, data.id, {
                name: contactName,
                phone: contactFields.phone,
                landlinePhone: contactFields.landlinePhone,
                email: contactFields.email
            });
        }

        clientePickerCache = [...(clientePickerCache || []), data]
            .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' }));

        document.getElementById('cliente-create-form')?.reset();
        if (clienteCreateSource === 'cadastro') {
            toggleModal('cliente-create-modal', false);
            const filterInput = document.getElementById('gestao-clientes-filter-name');
            if (filterInput) filterInput.value = '';
            if (typeof loadGestaoClientesList === 'function') await loadGestaoClientesList();
            return;
        }
        selectClienteFromPicker({ id: data.id, name: data.name });
    });
}

window.openClienteCreateModal = openClienteCreateModal;

async function openClientePickerModal(onSelectCallback) {
    activeClientePickerCallback = onSelectCallback;
    const searchInput = document.getElementById('cliente-picker-search');
    const tbody = document.getElementById('cliente-picker-list');

    if (searchInput) searchInput.value = '';
    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="3" class="p-4 text-center text-slate-400">Carregando clientes ativos...</td>
        </tr>
    `;
    toggleModal('cliente-picker-modal', true);

    const { data: clientes, error } = await supabaseClient
        .from('Client')
        .select('id, name, isActive')
        .eq('isActive', true)
        .order('name', { ascending: true });

    if (error || !clientes || !clientes.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="p-4 text-center text-slate-400">Nenhum cliente ativo cadastrado.</td>
            </tr>
        `;
        clientePickerCache = [];
        return;
    }

    clientePickerCache = clientes;
    renderClientePickerList();

    if (searchInput) {
        searchInput.oninput = () => renderClientePickerList();
    }
}

window.openClientePickerModal = openClientePickerModal;

function renderClientePickerList() {
    const tbody = document.getElementById('cliente-picker-list');
    const searchInput = document.getElementById('cliente-picker-search');
    const filterText = (searchInput?.value || '').trim().toLowerCase();

    if (!tbody) return;

    const filtered = (clientePickerCache || []).filter(c => {
        if (!filterText) return true;
        return (c.name || '').toLowerCase().includes(filterText);
    });

    if (!filtered.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="p-4 text-center text-slate-400">
                    Nenhum cliente ativo encontrado com o filtro informado.
                    <button type="button" class="cliente-picker-create-inline mt-2 block mx-auto text-indigo-700 hover:text-indigo-900 font-medium underline">
                        Cadastrar novo cliente
                    </button>
                </td>
            </tr>
        `;
        tbody.querySelector('.cliente-picker-create-inline')?.addEventListener('click', openClienteCreateModal);
        return;
    }

    tbody.innerHTML = '';
    filtered.forEach(cliente => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="p-2.5 font-mono text-slate-400">#${cliente.id}</td>
            <td class="p-2.5 font-medium text-slate-900">${escapeHtml(cliente.name)}</td>
            <td class="p-2.5 text-center">
                <button type="button" class="select-cliente-btn px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-600 hover:text-white rounded-lg text-xs font-medium transition-colors"
                    data-cliente-id="${cliente.id}" data-cliente-nome="${escapeHtml(cliente.name)}">
                    Selecionar
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.select-cliente-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = Number(e.currentTarget.dataset.clienteId);
            const nome = e.currentTarget.dataset.clienteNome;
            selectClienteFromPicker({ id, name: nome });
        });
    });
}
