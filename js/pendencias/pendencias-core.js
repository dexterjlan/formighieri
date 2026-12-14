/* eslint-disable no-unused-vars -- API global (bootstrap); símbolos consumidos em outros scripts. */
const PENDENCIAS_STATUS_AGUARDANDO_PT = 'Aguardando Projeto Técnico';
const PENDENCIAS_STATUS_PROJETO_TECNICO = 'Projeto Técnico';
const PENDENCIAS_STATUS_EM_REVISAO_COMERCIAL = ORDER_PROJECT_STATUS_EM_REVISAO_COMERCIAL_CONS;
const PENDENCIAS_STATUS_EM_REVISAO_TECNICA = ORDER_PROJECT_STATUS_EM_REVISAO_COMERCIAL_PROJ;
const PENDENCIAS_STATUS_EM_REVISAO = 'Em Revisão';
const PENDENCIAS_STATUS_VENDIDO = 'Vendido';
const PENDENCIAS_STATUS_AGUARDANDO_OBRA = 'Aguardando Obra';
const PENDENCIAS_STATUS_AGUARDANDO_MEDICAO = 'Aguardando Medição';
const PENDENCIAS_STATUS_PLANTA_LEVANTADA = 'Planta Levantada';
const PENDENCIAS_STATUS_CONFERENCIA_REALIZADA = 'Conferência Realizada';
const PENDENCIAS_STATUS_CONFERENCIA_ENVIADA = 'Conferência Enviada';
const PENDENCIAS_STATUS_AGUARDANDO_APROVACAO = 'Aguardando Aprovação';
const PENDENCIAS_STATUS_NOMEAR = 'Nomear';
const PENDENCIAS_STATUS_AGUARDANDO_PPCP = 'Aguardando PPCP';
const PENDENCIAS_STATUS_IMPLANTACAO = 'Implantação';
const PENDENCIAS_STATUS_EM_PRODUCAO = 'Em Produção';
const PENDENCIAS_STATUS_MONTAGEM_INTERNA = 'Montagem Interna';
const PENDENCIAS_STATUS_MONTAGEM_EXTERNA = 'Montagem Externa';
const PENDENCIAS_STATUS_AGUARDANDO_ENTREGA_TECNICA = 'Aguardando Entrega Técnica';
const PENDENCIAS_STATUS_EXPEDICAO = 'Expedição';

const PENDENCIAS_FABRICA_PROJECT_SELECT = `
    ${getPendenciasFabricaProjectSelect()}
`;

const PENDENCIAS_FABRICA_PROJECT_SELECT_FALLBACK = `
    ${getPendenciasFabricaProjectSelect({ includeStatus: false, includeCabinetMaker: false })}
`;
const PENDENCIAS_AGUARDANDO_MEDICAO_LIST_STATUSES = [
    PENDENCIAS_STATUS_VENDIDO,
    PENDENCIAS_STATUS_AGUARDANDO_OBRA
];

const PENDENCIAS_GESTOR_FABRICA_OVERVIEW_STATUS_NAMES = [
    PENDENCIAS_STATUS_EM_PRODUCAO,
    PENDENCIAS_STATUS_MONTAGEM_INTERNA,
    PENDENCIAS_STATUS_EXPEDICAO,
    PENDENCIAS_STATUS_MONTAGEM_EXTERNA
];

const PENDENCIAS_ORDER_PROJECT_COUNT_CACHE_TTL_MS = 45000;
/** @type {Map<string, { at: number, result: { error: unknown, count: number } }>} */
const pendenciasOrderProjectCountCache = new Map();
let pendenciasGestorFabricaOverviewCountsPromise = null;
let pendenciasGestorFabricaOverviewCountsCache = {
    at: 0,
    byName: {}
};

const PENDENCIAS_PROJECT_SELECT = `
    ${getPendenciasProjectSelect()}
`;

const PENDENCIAS_PROJECT_SELECT_FALLBACK = `
    ${getPendenciasProjectSelect({ includeStatus: false, includeDesigner: false, includeAwaitingConstructionNote: false })}
`;

const PENDENCIAS_GESTOR_PROJETISTA_WORKLOAD_STATUSES = [
    PENDENCIAS_STATUS_AGUARDANDO_PT,
    PENDENCIAS_STATUS_PROJETO_TECNICO,
    PENDENCIAS_STATUS_EM_REVISAO_COMERCIAL,
    PENDENCIAS_STATUS_EM_REVISAO_TECNICA,
    ORDER_PROJECT_STATUS_EM_REVISAO_TECNICA_REVISOR,
    ORDER_PROJECT_STATUS_EM_REVISAO_TECNICA_PROJ,
    'Aguardando Aprovação',
    PENDENCIAS_STATUS_NOMEAR,
    'Aguardando PPCP',
    PENDENCIAS_STATUS_IMPLANTACAO
];

const PENDENCIAS_GESTOR_WORKLOAD_COLUMNS = [
    PENDENCIAS_STATUS_AGUARDANDO_PT,
    PENDENCIAS_STATUS_PROJETO_TECNICO,
    PENDENCIAS_STATUS_EM_REVISAO_COMERCIAL,
    PENDENCIAS_STATUS_EM_REVISAO_TECNICA,
    ORDER_PROJECT_STATUS_EM_REVISAO_TECNICA_REVISOR,
    ORDER_PROJECT_STATUS_EM_REVISAO_TECNICA_PROJ,
    'Aguardando Aprovação',
    PENDENCIAS_STATUS_NOMEAR,
    'Aguardando PPCP',
    PENDENCIAS_STATUS_IMPLANTACAO
];

function isPendenciasAguardandoProjetoTecnicoView() {
    return pendenciasActiveSection === 'projetista'
        && pendenciasActiveItem === 'aguardando-projeto-tecnico';
}

function shouldHidePendenciasGestorAndConferenteNav() {
    return isPendenciasAguardandoProjetoTecnicoView();
}
let pendenciasRequisicaoCache = [];
let pendenciasAguardandoAprovacaoCache = [];
let pendenciasConsultorRequisicaoCache = [];
let pendenciasActiveSection = null;
let pendenciasActiveItem = null;
let pendenciasCollapsedSections = new Set();

function isPendenciasSectionExpanded(sectionId) {
    return pendenciasActiveSection === sectionId && !pendenciasCollapsedSections.has(sectionId);
}

function togglePendenciasSectionCollapsed(sectionId) {
    if (pendenciasCollapsedSections.has(sectionId)) {
        pendenciasCollapsedSections.delete(sectionId);
    } else {
        pendenciasCollapsedSections.add(sectionId);
    }
}

function selectPendenciasSection(sectionId, options = {}) {
    const { expand = true, resetItem = true } = options;
    const isSameSection = pendenciasActiveSection === sectionId;

    pendenciasActiveSection = sectionId;

    if (resetItem) {
        pendenciasActiveItem = null;
    }

    if (expand) {
        pendenciasCollapsedSections.delete(sectionId);
    }

    persistPendenciasNavState();

    return isSameSection;
}

function canSeeAllPendenciasMenus() {
    return isAdmin();
}

function isPendenciasProjetistaOverviewMode() {
    return isAdmin();
}

function canSeePendenciasConsultorMenu() {
    return canSeeAllPendenciasMenus()
        || currentUser?.role === 'Consultor'
        || isGestorComercial();
}

function canSeePendenciasProjetistaMedicaoConferenciaMenus() {
    return canSeeAllPendenciasMenus() || isConferente() || isGestorComercial();
}

function canSeePendenciasProjetistaMenu() {
    return canSeeAllPendenciasMenus()
        || currentUser?.role === 'Projetista'
        || canSeePendenciasProjetistaMedicaoConferenciaMenus();
}

function canSeePendenciasGestorComercialMenu() {
    return canSeeAllPendenciasMenus() || isGestorComercial();
}

function canSeePendenciasGestorProjetosMenu() {
    return canSeeAllPendenciasMenus() || isGestorProjetos();
}

function canSeePendenciasDetalhamentoProjetistaItems() {
    return canSeeAllPendenciasMenus() || isDetalhamento();
}

function canSeePendenciasPpcpItems() {
    return canSeeAllPendenciasMenus()
        || isGestorProjetos()
        || isPpcp();
}

function canActPendenciasPpcpStatus() {
    return canSeeAllPendenciasMenus() || isPpcp();
}

function isImplantacaoPendenciasOverviewMode() {
    return isAdmin() || isGestorProjetos();
}

function shouldApplyPendenciasProjetistaProfileMenuFilter() {
    return !canSeeAllPendenciasMenus() && currentUser?.role === 'Projetista';
}

/** Submenus Projetista conforme flags do usuário (Detalhamento, Orçamentista, Conferente, Revisor, PPCP). */
function getPendenciasProjetistaMenuItemsForProfile() {
    if (typeof isDetalhamento === 'function' && isDetalhamento()) {
        return [{ id: 'detalhamento', label: 'Detalhamento' }];
    }

    if (typeof isBudgetEstimator === 'function' && isBudgetEstimator()) {
        return [];
    }

    if (typeof isConferente === 'function' && isConferente()) {
        return [
            { id: 'aguardando-medicao', label: 'Aguardando Medição' },
            { id: 'aguardando-planta', label: 'Aguardando Planta' },
            { id: 'conferencias', label: 'Conferências' }
        ];
    }

    const items = [
        { id: 'aguardando-projeto-tecnico', label: 'Aguardando Projeto Técnico' },
        { id: 'projeto-tecnico', label: 'Projeto Técnico' },
        { id: 'projetos-terceiros', label: 'Projetos de Terceiros' },
        { id: 'em-revisao', label: 'Em Revisão Comercial Proj.' },
        { id: 'em-revisao-tecnica-proj', label: 'Em Revisão Técnica Proj.' },
        { id: 'requisicao', label: 'Requisição' },
        { id: 'nomear', label: 'Nomear' }
    ];

    if (typeof isReviewer === 'function' && isReviewer()) {
        items.splice(4, 0, { id: 'em-revisao-tecnica-revisor', label: 'Em Revisão Técnica Revisor' });
    }

    if (typeof isPpcp === 'function' && isPpcp()) {
        items.push(
            { id: 'aguardando-ppcp', label: 'Aguardando PPCP' },
            { id: 'implantacao', label: 'Implantação' }
        );
    }

    return items;
}

function getPendenciasProjetistaMenuItems() {
    if (shouldApplyPendenciasProjetistaProfileMenuFilter()) {
        return getPendenciasProjetistaMenuItemsForProfile();
    }

    const items = [];
    const showProjetistaWork = canSeeAllPendenciasMenus() || currentUser?.role === 'Projetista';

    if (showProjetistaWork) {
        items.push(
            { id: 'aguardando-projeto-tecnico', label: 'Aguardando Projeto Técnico' },
            { id: 'projeto-tecnico', label: 'Projeto Técnico' },
            { id: 'projetos-terceiros', label: 'Projetos de Terceiros' },
            { id: 'em-revisao', label: 'Em Revisão Comercial Proj.' },
            { id: 'em-revisao-tecnica-proj', label: 'Em Revisão Técnica Proj.' },
            { id: 'requisicao', label: 'Requisição' },
            { id: 'nomear', label: 'Nomear' }
        );

        if (canSeePendenciasReviewerItems()) {
            items.splice(4, 0, { id: 'em-revisao-tecnica-revisor', label: 'Em Revisão Técnica Revisor' });
        }

        if (canSeePendenciasPpcpItems()) {
            items.push(
                { id: 'aguardando-ppcp', label: 'Aguardando PPCP' },
                { id: 'implantacao', label: 'Implantação' }
            );
        }

        if (canSeePendenciasDetalhamentoProjetistaItems()) {
            items.push({ id: 'detalhamento', label: 'Detalhamento' });
        }
    }

    if (canSeePendenciasProjetistaMedicaoConferenciaMenus()
        && !shouldHidePendenciasGestorAndConferenteNav()) {
        items.push(
            { id: 'aguardando-medicao', label: 'Aguardando Medição' },
            { id: 'aguardando-planta', label: 'Aguardando Planta' },
            { id: 'conferencias', label: 'Conferências' }
        );
    }

    return items;
}

function canSeePendenciasGestorFabricaMenu() {
    return typeof canSeePendenciasFabricaMenu === 'function'
        ? canSeePendenciasFabricaMenu()
        : (canSeeAllPendenciasMenus() || isGestorFabrica() || isFactoryAdministrative());
}

function canActPendenciasGestorFabrica() {
    return typeof canActPendenciasFabrica === 'function'
        ? canActPendenciasFabrica()
        : (canSeeAllPendenciasMenus() || isGestorFabrica() || isFactoryAdministrative());
}

function canAccessPendencias() {
    if (typeof hasInstallerOrPickerOnlyAccess === 'function' && hasInstallerOrPickerOnlyAccess()) return false;
    return canSeeAllPendenciasMenus()
        || canSeePendenciasConsultorMenu()
        || canSeePendenciasProjetistaMenu()
        || canSeePendenciasGestorComercialMenu()
        || canSeePendenciasGestorProjetosMenu()
        || canSeePendenciasGestorFabricaMenu()
        || canSeePendenciasComprasMenu();
}

async function getPendenciasStatusIdByName(name) {
    if (typeof getOrderProjectStatusIdByName === 'function') {
        return getOrderProjectStatusIdByName(name);
    }

    const { data, error } = await supabaseClient
        .from('OrderProjectStatus')
        .select('id')
        .eq('name', name)
        .eq('isActive', true)
        .maybeSingle();

    if (!error && data?.id) return data.id;

    const { data: fallback } = await supabaseClient
        .from('OrderProjectStatus')
        .select('id')
        .eq('name', name)
        .maybeSingle();

    return fallback?.id || null;
}

function getPrimaryGestorPendenciasSection() {
    if (isGestorProjetos()) return 'gestor-projetos';
    if (isGestorComercial()) return 'gestor-comercial';
    if (isFactoryAdministrative()) return 'gestor-fabrica';
    if (isGestorFabrica()) return 'gestor-fabrica';
    return null;
}

function getDefaultPendenciasSection() {
    if (canSeeAllPendenciasMenus()) return 'gestor-projetos';
    const gestorSection = getPrimaryGestorPendenciasSection();
    if (gestorSection) return gestorSection;
    if (canSeePendenciasConsultorMenu()) return 'consultor';
    if (canSeePendenciasProjetistaMenu()) return 'projetista';
    if (canSeePendenciasComprasMenu()) return 'compras';
    return null;
}

function getPendenciasSidebarSections() {
    const hideGestorAndConferente = shouldHidePendenciasGestorAndConferenteNav();

    return [
        {
            id: 'consultor',
            label: 'Consultor',
            visible: canSeePendenciasConsultorMenu(),
            items: [
                { id: 'conferencia', label: 'Conferência' },
                { id: 'em-revisao-comercial', label: 'Em Revisão Comercial Cons.' },
                { id: 'aguardando-aprovacao', label: 'Aguardando Aprovação' },
                { id: 'aguardando-entrega-tecnica', label: 'Aguardando Entrega Técnica' },
                { id: 'projetos-terceiros', label: 'Projetos de Terceiros' },
                { id: 'requisicoes', label: 'Requisições' }
            ]
        },
        {
            id: 'projetista',
            label: 'Projetista',
            visible: canSeePendenciasProjetistaMenu(),
            items: getPendenciasProjetistaMenuItems()
        },
        {
            id: 'gestor-comercial',
            label: 'Gestor Comercial',
            visible: canSeePendenciasGestorComercialMenu(),
            items: [
                { id: 'pendencia-por-consultor', label: 'Pendência por Consultor' },
                { id: 'aguardando-medicao', label: 'Aguardando Medição' },
                { id: 'aprovar-conferencia', label: 'Aprovar Conferência' },
                { id: 'aguardando-entrega-tecnica', label: 'Aguardando Entrega Técnica' }
            ]
        },
        {
            id: 'gestor-projetos',
            label: 'Gestor de Projetos',
            visible: canSeePendenciasGestorProjetosMenu() && !hideGestorAndConferente,
            items: [
                { id: 'carga-por-projetista', label: 'Carga por projetista' },
                { id: 'projetos-sem-projetistas', label: 'Projetos Sem Projetistas' },
                { id: 'terceiros-sem-projetistas', label: 'Terceiros Sem Projetistas' },
                { id: 'revisao-tecnica-revisor-gestor', label: 'Revisão Técnica sem Revisor' },
                { id: 'aguardando-detalhamento', label: 'Detalhamento sem projetista' }
            ]
        },
        {
            id: 'gestor-fabrica',
            label: 'Fábrica',
            visible: canSeePendenciasGestorFabricaMenu(),
            items: [
                { id: 'aguardando-montagem-interna', label: 'Aguar. Mont. Int.' },
                { id: 'em-montagem', label: 'Em Montagem' },
                { id: 'expedicao', label: 'Expedição' },
                { id: 'montagem-externa', label: 'Montagem Externa' },
                ...(typeof canSeePendenciasFabricaRotaMenu === 'function' && canSeePendenciasFabricaRotaMenu()
                    ? [{ id: 'rota', label: 'Rota' }]
                    : []),
                ...(typeof canSeePendenciasFabricaAgLibMedicaoMenu === 'function'
                    && canSeePendenciasFabricaAgLibMedicaoMenu()
                    ? [{ id: 'ag-lib-medicao', label: 'Ag. Lib. Medição' }]
                    : [])
            ]
        },
        {
            id: 'compras',
            label: 'Compras',
            visible: canSeePendenciasComprasMenu(),
            items: [
                { id: 'enviados-compras', label: 'Enviados para Compras' },
                { id: 'wps-item-registration', label: 'Cadastro Item WPS' },
                { id: 'assistencias', label: 'Assistências' }
            ]
        }
    ].filter(section => section.visible);
}

function renderPendenciasSidebar() {
    const nav = document.getElementById('pendencias-sidebar-nav');
    if (!nav) return;

    const sections = getPendenciasSidebarSections();

    if (!sections.length) {
        nav.innerHTML = '<p class="text-xs text-slate-400 px-2">Nenhum menu disponível.</p>';
        return;
    }

    if (!pendenciasActiveSection || !sections.some(section => section.id === pendenciasActiveSection)) {
        pendenciasActiveSection = getDefaultPendenciasSection();
    }

    const activeSection = sections.find(section => section.id === pendenciasActiveSection) || sections[0];
    const activeItems = activeSection.items || [];

    if (pendenciasActiveItem && !activeItems.some(item => item.id === pendenciasActiveItem)) {
        pendenciasActiveItem = null;
    }

    const markSelection = !document.getElementById('pendencias-view')?.classList.contains('hidden');

    nav.innerHTML = sections.map(section => {
        const isActive = section.id === pendenciasActiveSection;
        const isExpanded = isPendenciasSectionExpanded(section.id);

        const itemsHtml = section.items.length
            ? `<div class="app-nav-branch__items ${isExpanded ? '' : 'hidden'}">
                    <button type="button"
                        class="app-nav-item app-nav-item--nested pendencias-overview-btn ${markSelection && !pendenciasActiveItem && isActive ? 'is-active' : ''}">
                        Resumo
                    </button>
                    ${section.items.map(item => `
                    <button type="button"
                        class="app-nav-item app-nav-item--nested pendencias-item-btn ${markSelection && item.id === pendenciasActiveItem ? 'is-active' : ''}"
                        data-pendencias-item="${item.id}">
                        ${escapeHtml(item.label)}
                    </button>
                `).join('')}
                </div>`
            : '';

        return `
        <div class="app-nav-branch" data-pendencias-section="${section.id}">
            <button type="button"
                class="app-nav-item app-nav-item--branch pendencias-section-btn"
                data-pendencias-section="${section.id}"
                aria-expanded="${isExpanded ? 'true' : 'false'}">
                <span>${escapeHtml(section.label)}</span>
            </button>
            ${itemsHtml}
        </div>
    `;
    }).join('');

    nav.querySelectorAll('.pendencias-section-btn').forEach(button => {
        button.addEventListener('click', async () => {
            ensurePendenciasViewVisible();
            const sectionId = button.dataset.pendenciasSection;
            const isSameSection = pendenciasActiveSection === sectionId;

            if (isSameSection) {
                const wasExpanded = isPendenciasSectionExpanded(sectionId);
                if (wasExpanded) {
                    togglePendenciasSectionCollapsed(sectionId);
                } else {
                    pendenciasCollapsedSections.delete(sectionId);
                }
                renderPendenciasSidebar();
                if (!wasExpanded) loadPendenciasContent();
                return;
            }

            selectPendenciasSection(sectionId);
            renderPendenciasSidebar();
            loadPendenciasContent();
        });
    });

    nav.querySelectorAll('.pendencias-overview-btn').forEach(button => {
        button.addEventListener('click', async () => {
            ensurePendenciasViewVisible();
            pendenciasActiveItem = null;
            renderPendenciasSidebar();
            persistPendenciasNavState();
            loadPendenciasContent();
        });
    });

    nav.querySelectorAll('.pendencias-item-btn').forEach(button => {
        button.addEventListener('click', async () => {
            ensurePendenciasViewVisible();
            pendenciasActiveItem = button.dataset.pendenciasItem;
            renderPendenciasSidebar();
            persistPendenciasNavState();
            loadPendenciasContent();
        });
    });
}

function getPendenciasInteractiveIdentityColumns(options = {}) {
    const columns = [
        {
            key: 'orderCode',
            label: options.orderLabel || 'Pedido',
            cellClass: 'p-3 text-xs font-mono text-slate-600'
        },
        {
            key: 'clientName',
            label: options.clientLabel || 'Cliente',
            cellClass: 'p-3 text-xs text-slate-600'
        }
    ];
    if (options.includeDesigner) {
        columns.push({
            key: 'designerName',
            label: options.designerLabel || 'Projetista',
            cellClass: 'p-3 text-xs text-slate-700'
        });
    }
    columns.push({
        key: 'projectName',
        label: options.projectLabel || 'Projeto',
        cellClass: options.projectCellClass || 'p-3 text-xs font-medium text-slate-800',
        render: row => (typeof renderPendenciasProjectNameHtml === 'function'
            ? renderPendenciasProjectNameHtml(row.project, row.projectName)
            : escapeHtml(row.projectName || '—'))
    });
    return columns;
}

function mapPendenciasInteractiveIdentity(record, extras = {}) {
    const order = extras.order || record?.order || record?.project?.order || record?.orderProject?.order;
    const project = extras.project
        || (record?.orderProject ? record.orderProject : record);
    const projectName = extras.projectName
        || (typeof getPendenciasProjectLabel === 'function' && project
            ? getPendenciasProjectLabel(project)
            : null)
        || record?.orderProject?.name
        || record?.project?.name
        || record?.name
        || '—';

    return {
        id: extras.id || record?.id,
        orderCode: extras.orderCode || order?.orderCode || record?.orderCode || '—',
        clientName: extras.clientName
            || (typeof getOrderClientName === 'function' ? getOrderClientName(order) : null)
            || record?.clientName
            || '—',
        projectName,
        project,
        designerName: extras.designerName || record?.designer?.name || '—',
        ...extras
    };
}

function getPendenciasInteractiveStatusColumn(options = {}) {
    return {
        key: options.key || 'statusName',
        label: options.label || 'Status',
        thClass: options.thClass || '',
        cellClass: options.cellClass || 'p-3',
        render: options.render || (row => {
            const statusName = row.statusName || '—';
            const statusClass = row.statusClass
                || (typeof getPendenciasProjectStatusBadgeClass === 'function'
                    ? getPendenciasProjectStatusBadgeClass(statusName)
                    : 'bg-slate-100 text-slate-600');
            return `<span class="inline-flex text-[10px] px-2 py-1 rounded-full font-bold uppercase ${statusClass}">${escapeHtml(statusName)}</span>`;
        })
    };
}

function getPendenciasInteractiveDateColumn(options = {}) {
    return {
        key: options.key,
        label: options.label,
        type: 'date',
        sortKey: options.sortKey || options.key,
        cellClass: options.cellClass || 'p-3 text-xs text-slate-600 whitespace-nowrap'
    };
}

function getPendenciasInteractiveActionColumn(options = {}) {
    return {
        key: 'action',
        label: options.label || 'Ação',
        type: 'action',
        align: 'right',
        thClass: options.thClass || 'w-36',
        cellClass: options.cellClass || 'p-3 text-right whitespace-nowrap',
        render: options.render
    };
}

function renderPendenciasInteractiveTableScreen(content, config = {}) {
    if (!content) return;

    const {
        title,
        subtitle = '',
        refreshButtonId,
        refreshButtonClass = 'order-tab-action-btn text-xs bg-white border border-violet-200 text-violet-800 px-3 py-1.5 rounded-lg font-medium hover:bg-violet-50',
        headerActionsHtml = '',
        onRefresh,
        tableId,
        rows = [],
        columns = [],
        emptyMessage = 'Nenhum registro.',
        filteredEmptyMessage = 'Nenhum registro encontrado com os filtros aplicados.',
        minWidth = '760px',
        disableSort = false,
        defaultSort = null,
        onBind
    } = config;

    const mountId = `${tableId}-mount`;
    content.innerHTML = `
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div class="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap justify-between items-center gap-2">
                <div>
                    <h3 class="font-bold text-sm text-slate-900">${escapeHtml(title)}</h3>
                    ${subtitle ? `<p class="text-xs text-slate-400 mt-0.5">${escapeHtml(subtitle)}</p>` : ''}
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    ${headerActionsHtml}
                    ${refreshButtonId
                        ? `<button type="button" id="${escapeHtml(refreshButtonId)}"
                            class="${escapeHtml(refreshButtonClass)}">
                            ${typeof renderRefreshButtonInnerHtml === 'function' ? renderRefreshButtonInnerHtml() : 'Atualizar'}
                        </button>`
                        : ''}
                </div>
            </div>
            <div id="${escapeHtml(mountId)}"></div>
        </div>
    `;

    if (refreshButtonId && onRefresh) {
        content.querySelector(`#${refreshButtonId}`)?.addEventListener('click', onRefresh);
    }

    const mountEl = document.getElementById(mountId);
    if (typeof mountInteractiveTable !== 'function') {
        if (mountEl) {
            mountEl.innerHTML = '<p class="text-xs text-red-500 text-center py-8 px-4">Componente de tabela interativa indisponível.</p>';
        }
        return;
    }

    mountInteractiveTable(mountEl, {
        tableId,
        rows,
        columns,
        emptyMessage,
        filteredEmptyMessage,
        minWidth,
        disableSort,
        defaultSort,
        onBind,
        getRowClass: config.getRowClass,
        getRowAttrs: config.getRowAttrs
    });

    if (typeof scheduleAppDocumentTitlePendenciasCountRefresh === 'function') {
        scheduleAppDocumentTitlePendenciasCountRefresh(800);
    }
}

function renderPendenciasPlaceholder(title, message) {
    const content = document.getElementById('pendencias-content');
    if (!content) return;

    content.innerHTML = `
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div class="p-4 border-b border-slate-100 bg-slate-50/50">
                <h3 class="font-bold text-sm text-slate-900">${escapeHtml(title)}</h3>
            </div>
            <p class="text-xs text-slate-400 text-center py-10 px-4">${escapeHtml(message)}</p>
        </div>
    `;
}

const pendenciasActionOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('pendencias-action')
    : null;

function setPendenciasActionLoading(active, message = 'Processando...', status = 'loading') {
    pendenciasActionOverlay?.setLoading(active, message, status);
}

function waitPendenciasStatus(ms) {
    return waitAppOverlay(ms);
}

async function getPendenciasStatusIdsByNames(names) {
    if (typeof getOrderProjectStatusIdsByNames === 'function') {
        return getOrderProjectStatusIdsByNames(names);
    }

    const uniqueNames = [...new Set(names.filter(Boolean))];
    const ids = [];

    for (const name of uniqueNames) {
        const id = await getPendenciasStatusIdByName(name);
        if (id && !ids.includes(id)) ids.push(id);
    }

    return ids;
}

function canSeePendenciasExpedicaoMontagemExternaItems() {
    return canSeePendenciasGestorFabricaMenu();
}

function canActPendenciasGestorProjetosMontagemExterna() {
    return isAdmin() || isGestorProjetos() || canActPendenciasGestorFabrica();
}

async function fetchPhasesByOrderIdForPendenciasProjects(projects = []) {
    const orderIds = [...new Set((projects || []).map(project => Number(project.orderId)).filter(Boolean))];
    if (!orderIds.length || typeof fetchGestaoOrderPhasesByOrderIds !== 'function') {
        return {};
    }

    return fetchGestaoOrderPhasesByOrderIds(orderIds);
}

function getPendenciasOrderRecordFromProject(project) {
    return project?.order || null;
}

function getPendenciasProjectDeliveryPhase(project, phasesByOrderId = {}) {
    const phases = phasesByOrderId[Number(project?.orderId)] || [];
    if (phases.length < 2) return null;

    const phaseId = Number(project?.deliveryPhaseId);
    if (phaseId) {
        return phases.find(item => Number(item.id) === phaseId) || null;
    }

    return phases[0] || null;
}

function getPendenciasOrderClientDeliveryDate(project) {
    const order = getPendenciasOrderRecordFromProject(project);
    return order?.clientDeliveryDate || null;
}

function getPendenciasProjectEffectiveDeliveryDate(project, phasesByOrderId = {}) {
    const phase = getPendenciasProjectDeliveryPhase(project, phasesByOrderId);
    if (phase?.deliveryDate) {
        return phase.deliveryDate;
    }

    return getPendenciasOrderClientDeliveryDate(project);
}

function formatPendenciasProjectDeliveryDate(project, phasesByOrderId = {}) {
    const formatDate = dateValue => (
        typeof formatPendenciasDeliveryDate === 'function'
            ? formatPendenciasDeliveryDate(dateValue)
            : (dateValue || '—')
    );

    const phase = getPendenciasProjectDeliveryPhase(project, phasesByOrderId);
    if (phase) {
        const dateLabel = formatDate(
            phase.deliveryDate || getPendenciasOrderClientDeliveryDate(project)
        );
        const phaseName = phase.name || 'Fase';
        return `${phaseName}: ${dateLabel}`;
    }

    return formatDate(getPendenciasOrderClientDeliveryDate(project));
}

function sortPendenciasByEffectiveDeliveryDate(projects, phasesByOrderId = {}) {
    return [...projects].sort((a, b) => {
        const aDate = getPendenciasProjectEffectiveDeliveryDate(a, phasesByOrderId);
        const bDate = getPendenciasProjectEffectiveDeliveryDate(b, phasesByOrderId);
        const aTime = aDate ? new Date(aDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = bDate ? new Date(bDate).getTime() : Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
        return (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' });
    });
}

function buildPendenciasOrderProjectCountCacheKey(filters = {}) {
  const statusId = filters.statusId ? Number(filters.statusId) : null;
  const statusIds = [...new Set((filters.statusIds || []).map(id => Number(id)).filter(Boolean))].sort((a, b) => a - b);
  return JSON.stringify({
    statusId,
    statusIds,
    designerId: filters.designerId ? Number(filters.designerId) : null,
    unassignedOnly: Boolean(filters.unassignedOnly),
    assignedOnly: Boolean(filters.assignedOnly)
  });
}

function peekPendenciasOrderProjectCountCache(cacheKey) {
  const hit = pendenciasOrderProjectCountCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() - hit.at > PENDENCIAS_ORDER_PROJECT_COUNT_CACHE_TTL_MS) {
    pendenciasOrderProjectCountCache.delete(cacheKey);
    return null;
  }
  return hit.result;
}

function storePendenciasOrderProjectCountCache(cacheKey, result) {
  pendenciasOrderProjectCountCache.set(cacheKey, { at: Date.now(), result });
}

function invalidatePendenciasOrderProjectCountCache() {
  pendenciasOrderProjectCountCache.clear();
  pendenciasGestorFabricaOverviewCountsPromise = null;
  pendenciasGestorFabricaOverviewCountsCache = { at: 0, byName: {} };
}

function applyPendenciasOrderProjectCountFilters(query, filters = {}, filterMode = 'full') {
  const { statusId, statusIds, designerId, unassignedOnly = false, assignedOnly = false } = filters;

  if (statusId) query = query.eq('statusId', statusId);
  if (statusIds?.length) query = query.in('statusId', statusIds);
  if (designerId) query = query.eq('designerId', designerId);
  if (unassignedOnly) query = query.is('designerId', null);
  if (assignedOnly) query = query.not('designerId', 'is', null);
  if (filterMode === 'full' && typeof applyPendenciasExcludedOrderProjectQueryFilters === 'function') {
    query = applyPendenciasExcludedOrderProjectQueryFilters(query);
  } else if (filterMode === 'legacy') {
    query = query.eq('isComplementary', false).eq('isReplaced', false);
  }
  return query;
}

async function countPendenciasProjects(filters = {}, options = {}) {
  const { useCache = true } = options;
  const cacheKey = buildPendenciasOrderProjectCountCacheKey(filters);

  if (useCache) {
    const cached = peekPendenciasOrderProjectCountCache(cacheKey);
    if (cached) return cached;
  }

  const buildQuery = (filterMode = 'full') => {
    let query = supabaseClient
      .from('OrderProject')
      .select('id', { count: 'exact', head: true });
    return applyPendenciasOrderProjectCountFilters(query, filters, filterMode);
  };

  let result = await buildQuery('full');

  if (result.error?.message && typeof isPendenciasAggregatorColumnQueryError === 'function'
    && isPendenciasAggregatorColumnQueryError(result.error.message)) {
    result = await buildQuery('legacy');
  }

  if (result.error?.message?.includes('isComplementary') || result.error?.message?.includes('isReplaced')) {
    result = await buildQuery('none');
  }

  const payload = result.error
    ? (() => {
      console.error('countPendenciasProjects:', result.error);
      return { error: result.error, count: 0 };
    })()
    : { error: null, count: result.count ?? 0 };

  if (useCache) {
    storePendenciasOrderProjectCountCache(cacheKey, payload);
  }

  return payload;
}

async function fetchPendenciasOrderProjectStatusIdRows(filters = {}) {
  const pageSize = 1000;
  const buildPageQuery = (filterMode, rangeFrom, rangeTo) => {
    let query = supabaseClient
      .from('OrderProject')
      .select('statusId')
      .order('id', { ascending: true });
    query = applyPendenciasOrderProjectCountFilters(query, filters, filterMode);
    return query.range(rangeFrom, rangeTo);
  };

  const runPaged = async filterMode => {
    const rows = [];
    let offset = 0;

    while (true) {
      const { data, error } = await buildPageQuery(filterMode, offset, offset + pageSize - 1);
      if (error) {
        return { error, rows };
      }
      const page = data || [];
      rows.push(...page);
      if (page.length < pageSize) break;
      offset += pageSize;
    }

    return { error: null, rows };
  };

  let result = await runPaged('full');

  if (result.error?.message && typeof isPendenciasAggregatorColumnQueryError === 'function'
    && isPendenciasAggregatorColumnQueryError(result.error.message)) {
    result = await runPaged('legacy');
  }

  if (result.error?.message?.includes('isComplementary') || result.error?.message?.includes('isReplaced')) {
    result = await runPaged('none');
  }

  return result;
}

async function countPendenciasProjectsByStatusNames(statusNames = [], extraFilters = {}) {
  const names = [...new Set(
    (statusNames || []).map(name => String(name || '').trim()).filter(Boolean)
  )];
  if (!names.length) {
    return { error: null, byName: {} };
  }

  if (typeof loadOrderProjectStatusesCache === 'function') {
    await loadOrderProjectStatusesCache();
  }

  const statusIds = await getPendenciasStatusIdsByNames(names);
  if (!statusIds.length) {
    return {
      error: new Error('Nenhum status encontrado para contagem.'),
      byName: Object.fromEntries(names.map(name => [name, 0]))
    };
  }

  const idToName = {};
  names.forEach(name => {
    const id = typeof findOrderProjectStatusIdByName === 'function'
      ? findOrderProjectStatusIdByName(name)
      : null;
    if (id) idToName[Number(id)] = name;
  });

  const { error, rows } = await fetchPendenciasOrderProjectStatusIdRows({
    statusIds,
    ...extraFilters
  });

  const byName = Object.fromEntries(names.map(name => [name, 0]));
  if (error) {
    console.error('countPendenciasProjectsByStatusNames:', error);
    return { error, byName };
  }

  (rows || []).forEach(row => {
    const name = idToName[Number(row.statusId)];
    if (name) {
      byName[name] = (byName[name] || 0) + 1;
    }
  });

  names.forEach(name => {
    const statusId = typeof findOrderProjectStatusIdByName === 'function'
      ? findOrderProjectStatusIdByName(name)
      : null;
    if (!statusId) return;
    storePendenciasOrderProjectCountCache(
      buildPendenciasOrderProjectCountCacheKey({ statusId, ...extraFilters }),
      { error: null, count: byName[name] ?? 0 }
    );
  });

  return { error: null, byName };
}

async function getPendenciasGestorFabricaOverviewCountsByStatusName() {
  const isFresh = pendenciasGestorFabricaOverviewCountsCache.at
    && (Date.now() - pendenciasGestorFabricaOverviewCountsCache.at) < PENDENCIAS_ORDER_PROJECT_COUNT_CACHE_TTL_MS
    && Object.keys(pendenciasGestorFabricaOverviewCountsCache.byName || {}).length;

  if (isFresh) {
    return {
      error: null,
      byName: { ...pendenciasGestorFabricaOverviewCountsCache.byName }
    };
  }

  if (!pendenciasGestorFabricaOverviewCountsPromise) {
    pendenciasGestorFabricaOverviewCountsPromise = countPendenciasProjectsByStatusNames(
      PENDENCIAS_GESTOR_FABRICA_OVERVIEW_STATUS_NAMES
    ).finally(() => {
      pendenciasGestorFabricaOverviewCountsPromise = null;
    });
  }

  const { error, byName } = await pendenciasGestorFabricaOverviewCountsPromise;
  pendenciasGestorFabricaOverviewCountsCache = {
    at: Date.now(),
    byName: { ...(byName || {}) }
  };

  return { error, byName: { ...(byName || {}) } };
}

window.invalidatePendenciasOrderProjectCountCache = invalidatePendenciasOrderProjectCountCache;

async function queryPendenciasProjects(filters = {}) {
    const {
        statusId,
        statusIds,
        designerId,
        reviewerId,
        unassignedOnly = false,
        assignedOnly = false,
        unassignedReviewerOnly = false
    } = filters;

    const buildQuery = (selectColumns, filterMode = 'full') => {
        let query = supabaseClient.from('OrderProject').select(selectColumns);
        if (statusId) query = query.eq('statusId', statusId);
        if (statusIds?.length) query = query.in('statusId', statusIds);
        if (designerId) query = query.eq('designerId', designerId);
        if (reviewerId) query = query.eq('reviewerId', reviewerId);
        if (unassignedOnly) query = query.is('designerId', null);
        if (unassignedReviewerOnly) query = query.is('reviewerId', null);
        if (assignedOnly) query = query.not('designerId', 'is', null);
        if (filterMode === 'full' && typeof applyPendenciasExcludedOrderProjectQueryFilters === 'function') {
            query = applyPendenciasExcludedOrderProjectQueryFilters(query);
        } else if (filterMode === 'legacy') {
            query = query.eq('isComplementary', false).eq('isReplaced', false);
        }
        return query;
    };

    let result = await buildQuery(PENDENCIAS_PROJECT_SELECT, 'full');

    if (result.error?.message && typeof isPendenciasAggregatorColumnQueryError === 'function'
        && isPendenciasAggregatorColumnQueryError(result.error.message)) {
        result = await buildQuery(PENDENCIAS_PROJECT_SELECT, 'legacy');
    }

    if (result.error?.message && isOrderProjectTechnicalForecastColumnError(result.error.message)) {
        result = await buildQuery(`
            id, orderId, projectCode, name, designerId, statusId, deliveryDate, awaitingConstructionNote,
            order:salesOrders(${getSalesOrderMinimalEmbedSelect('clientDeliveryDate')}),
            designer:appUsers!OrderProject_designerId_fkey(id, name),
            projectStatus:OrderProjectStatus(id, name)
        `, 'full');
        if (result.error?.message && typeof isPendenciasAggregatorColumnQueryError === 'function'
            && isPendenciasAggregatorColumnQueryError(result.error.message)) {
            result = await buildQuery(`
                id, orderId, projectCode, name, designerId, statusId, deliveryDate, awaitingConstructionNote,
                order:salesOrders(${getSalesOrderMinimalEmbedSelect('clientDeliveryDate')}),
                designer:appUsers!OrderProject_designerId_fkey(id, name),
                projectStatus:OrderProjectStatus(id, name)
            `, 'legacy');
        }
        if (result.error?.message?.includes('isComplementary') || result.error?.message?.includes('isReplaced')) {
            result = await buildQuery(`
                id, orderId, projectCode, name, designerId, statusId, deliveryDate, awaitingConstructionNote,
                order:salesOrders(${getSalesOrderMinimalEmbedSelect('clientDeliveryDate')}),
                designer:appUsers!OrderProject_designerId_fkey(id, name),
                projectStatus:OrderProjectStatus(id, name)
            `, 'none');
        }
    }

    if (result.error?.message?.includes('isComplementary') || result.error?.message?.includes('isReplaced')) {
        result = await buildQuery(PENDENCIAS_PROJECT_SELECT, 'none');
    }

    if (result.error?.message?.includes('projectStatus') || result.error?.message?.includes('designer')
        || result.error?.message?.includes('reviewerId') || result.error?.message?.includes('reviewer')) {
        result = await buildQuery(
            getPendenciasProjectSelect({
                includeStatus: true,
                includeDesigner: true,
                includeReviewer: false
            }),
            'none'
        );
    }

    if (result.error?.message?.includes('technicalReviewerReviewStartedAt')) {
        result = await buildQuery(PENDENCIAS_PROJECT_SELECT_FALLBACK, 'none');
    }

    if (result.error?.message?.includes('projectStatus') || result.error?.message?.includes('designer')) {
        result = await buildQuery(PENDENCIAS_PROJECT_SELECT_FALLBACK, 'none');
    }

    if (result.error?.message?.includes('awaitingConstructionNote')
        || isOrderProjectTechnicalForecastColumnError(result.error?.message)) {
        result = await buildQuery(`
            ${getPendenciasProjectSelect({ includeStatus: false, includeDesigner: false, includeAwaitingConstructionNote: false })}
        `, 'none');
    }

    if (result.error) return result;

    let projects = await enrichPendenciasProjectsWithStatus(result.data || []);
    projects = await enrichPendenciasProjectsWithConsultantUserId(projects);
    projects = excludeInactivePendenciasProjects(projects);
    return { ...result, data: projects };
}

async function enrichPendenciasProjectsWithStatus(projects) {
    if (!projects.length) return projects;

    const needsEnrich = projects.some(project => project.statusId && !project.projectStatus);
    if (!needsEnrich) return projects;

    const statusIds = [...new Set(projects.map(project => project.statusId).filter(Boolean))];
    if (!statusIds.length) return projects;

    let statuses = [];
    if (typeof ensureOrderProjectStatusesForIds === 'function') {
        statuses = await ensureOrderProjectStatusesForIds(statusIds);
    } else {
        const { data, error } = await supabaseClient
            .from('OrderProjectStatus')
            .select('id, name')
            .in('id', statusIds);

        if (error) {
            console.error('enrichPendenciasProjectsWithStatus:', error);
            return projects;
        }

        statuses = data || [];
    }

    const statusById = Object.fromEntries(statuses.map(status => [status.id, status]));
    return projects.map(project => ({
        ...project,
        projectStatus: project.projectStatus || statusById[project.statusId] || null
    }));
}

async function enrichPendenciasProjectsWithConsultantUserId(projects) {
    return enrichItemsWithOrderConsultantUserId(projects, project => project?.order);
}

function getPendenciasProjectStatusName(project) {
    return project?.projectStatus?.name || '';
}

function ensurePendenciasViewVisible() {
    const view = document.getElementById('pendencias-view');
    if (!view?.classList.contains('hidden')) return;
    if (typeof hideSubViews === 'function') hideSubViews();
    view.classList.remove('hidden');
    if (typeof updateMainNavActive === 'function') updateMainNavActive('pendencias');
}

function loadPendenciasContent() {
    ensurePendenciasViewVisible();
    setPendenciasActionLoading(false);

    if (!pendenciasActiveItem) {
        loadPendenciasSectionOverview();
        return;
    }

    if (pendenciasActiveSection === 'consultor' && pendenciasActiveItem === 'conferencia') {
        loadPendenciasConsultorConferencia();
        return;
    }

    if (pendenciasActiveSection === 'consultor' && (pendenciasActiveItem === 'em-revisao-comercial' || pendenciasActiveItem === 'aguardando-aprovacao')) {
        loadPendenciasConsultorAguardandoAprovacao();
        return;
    }

    if (pendenciasActiveSection === 'consultor' && pendenciasActiveItem === 'requisicoes') {
        loadPendenciasConsultorRequisicoes();
        return;
    }

    if (pendenciasActiveSection === 'consultor' && pendenciasActiveItem === 'aguardando-entrega-tecnica') {
        if (typeof loadPendenciasConsultorAguardandoEntregaTecnica === 'function') {
            loadPendenciasConsultorAguardandoEntregaTecnica();
        }
        return;
    }

    if (pendenciasActiveSection === 'consultor' && pendenciasActiveItem === 'projetos-terceiros') {
        if (typeof loadPendenciasThirdPartyConsultor === 'function') {
            loadPendenciasThirdPartyConsultor();
        }
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'aguardando-projeto-tecnico') {
        loadPendenciasAguardandoProjetoTecnico();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'projeto-tecnico') {
        loadPendenciasProjetoTecnico();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'projetos-terceiros') {
        if (typeof loadPendenciasThirdPartyProjetista === 'function') {
            loadPendenciasThirdPartyProjetista();
        }
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'em-revisao') {
        loadPendenciasEmRevisao();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'em-revisao-tecnica-revisor') {
        loadPendenciasEmRevisaoTecnicaRevisor();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'em-revisao-tecnica-proj') {
        loadPendenciasEmRevisaoTecnicaProj();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'requisicao') {
        loadPendenciasRequisicao();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'nomear') {
        loadPendenciasNomear();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'aguardando-ppcp') {
        loadPendenciasAguardandoPpcp();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'implantacao') {
        loadPendenciasImplantacao();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'detalhamento') {
        loadPendenciasProjetistaDetalhamento();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'aguardando-medicao') {
        loadPendenciasProjetistaAguardandoMedicao();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'aguardando-planta') {
        loadPendenciasProjetistaAguardandoPlanta();
        return;
    }

    if (pendenciasActiveSection === 'projetista' && pendenciasActiveItem === 'conferencias') {
        loadPendenciasProjetistaConferencias();
        return;
    }

    if (pendenciasActiveSection === 'gestor-projetos' && pendenciasActiveItem === 'carga-por-projetista') {
        loadPendenciasCargaPorProjetista();
        return;
    }

    if (pendenciasActiveSection === 'gestor-projetos' && pendenciasActiveItem === 'projetos-sem-projetistas') {
        loadPendenciasProjetosSemProjetistas();
        return;
    }

    if (pendenciasActiveSection === 'gestor-projetos' && pendenciasActiveItem === 'terceiros-sem-projetistas') {
        if (typeof loadPendenciasThirdPartySemProjetista === 'function') {
            loadPendenciasThirdPartySemProjetista();
        }
        return;
    }

    if (pendenciasActiveSection === 'gestor-projetos' && pendenciasActiveItem === 'revisao-tecnica-revisor-gestor') {
        if (typeof loadPendenciasGestorRevisaoTecnicaRevisor === 'function') {
            loadPendenciasGestorRevisaoTecnicaRevisor();
        }
        return;
    }

    if (pendenciasActiveSection === 'gestor-projetos' && pendenciasActiveItem === 'aguardando-detalhamento') {
        loadPendenciasGestorDetalhamento();
        return;
    }

    if (pendenciasActiveSection === 'gestor-comercial' && pendenciasActiveItem === 'pendencia-por-consultor') {
        loadPendenciasConsultantPending();
        return;
    }

    if (pendenciasActiveSection === 'gestor-comercial' && pendenciasActiveItem === 'aguardando-medicao') {
        loadPendenciasAguardandoMedicao();
        return;
    }

    if (pendenciasActiveSection === 'gestor-comercial' && pendenciasActiveItem === 'aprovar-conferencia') {
        loadPendenciasAprovarConferencia();
        return;
    }

    if (pendenciasActiveSection === 'gestor-comercial' && pendenciasActiveItem === 'aguardando-entrega-tecnica') {
        loadPendenciasAguardandoEntregaTecnica();
        return;
    }

    if (pendenciasActiveSection === 'gestor-fabrica' && pendenciasActiveItem === 'aguardando-montagem-interna') {
        loadPendenciasAguardandoMontagemInterna();
        return;
    }

    if (pendenciasActiveSection === 'gestor-fabrica' && pendenciasActiveItem === 'em-montagem') {
        loadPendenciasEmMontagem();
        return;
    }

    if (pendenciasActiveSection === 'gestor-fabrica' && pendenciasActiveItem === 'expedicao') {
        loadPendenciasExpedicao();
        return;
    }

    if (pendenciasActiveSection === 'gestor-fabrica' && pendenciasActiveItem === 'montagem-externa') {
        loadPendenciasMontagemExterna();
        return;
    }

    if (pendenciasActiveSection === 'gestor-fabrica' && pendenciasActiveItem === 'rota') {
        if (typeof loadPendenciasFabricaRota === 'function') {
            loadPendenciasFabricaRota();
        }
        return;
    }

    if (pendenciasActiveSection === 'gestor-fabrica' && pendenciasActiveItem === 'ag-lib-medicao') {
        if (typeof loadPendenciasFabricaAgLibMedicao === 'function') {
            loadPendenciasFabricaAgLibMedicao();
        }
        return;
    }

    if (pendenciasActiveSection === 'compras' && pendenciasActiveItem === 'enviados-compras') {
        loadPendenciasEnviadosCompras();
        return;
    }

    if (pendenciasActiveSection === 'compras' && pendenciasActiveItem === 'wps-item-registration') {
        if (typeof loadPendenciasWpsItemRegistration === 'function') loadPendenciasWpsItemRegistration();
        return;
    }

    if (pendenciasActiveSection === 'compras' && pendenciasActiveItem === 'assistencias') {
        if (typeof loadPendenciasAssistencias === 'function') loadPendenciasAssistencias();
        return;
    }

    const titles = {
        consultor: 'Consultor',
        'gestor-comercial': 'Gestor Comercial',
        'gestor-projetos': 'Gestor de Projetos',
        'gestor-fabrica': 'Fábrica',
        compras: 'Compras',
        projetista: 'Projetista'
    };

    renderPendenciasPlaceholder(
        titles[pendenciasActiveSection] || 'Pendências',
        'Nenhuma pendência configurada neste menu.'
    );
}

function showPendencias() {
    if (!canAccessPendencias()) {
        alertAppDialog('Você não tem acesso à tela de pendências.');
        return;
    }

    if (typeof loadOrderProjectStatusesCache === 'function') {
        void loadOrderProjectStatusesCache();
    }

    const gestorSection = getPrimaryGestorPendenciasSection();
    if (gestorSection) {
        pendenciasActiveSection = gestorSection;
        pendenciasActiveItem = null;
    } else if (!pendenciasActiveSection) {
        pendenciasActiveSection = getDefaultPendenciasSection();
    }

    hideSubViews();
    document.getElementById('pendencias-view')?.classList.remove('hidden');
    updateMainNavActive('pendencias');
    updateAdminNav();
    updatePendenciasNav();
    renderPendenciasSidebar();
    loadPendenciasContent();
    persistPendenciasNavState();
    if (typeof scheduleAppDocumentTitlePendenciasCountRefresh === 'function') {
        scheduleAppDocumentTitlePendenciasCountRefresh(0);
    }
}

function persistPendenciasNavState() {
    if (typeof saveAppNavState !== 'function') return;
    saveAppNavState({
        view: 'pendencias',
        pendenciasSection: pendenciasActiveSection,
        pendenciasItem: pendenciasActiveItem
    });
}

function updatePendenciasNav() {
    const btn = document.getElementById('btn-pendencias');
    if (!btn) return;
    if (typeof hasInstallerOrPickerOnlyAccess === 'function' && hasInstallerOrPickerOnlyAccess()) {
        btn.classList.add('hidden');
        return;
    }
    const canAccess = canAccessPendencias();
    btn.classList.toggle('hidden', !canAccess);
    if (canAccess) renderPendenciasSidebar();
}

function bindPendenciasEvents() {
    document.getElementById('btn-pendencias')?.addEventListener('click', event => {
        const details = event.currentTarget;
        if (!event.target.closest('summary')) return;
        if (details?.open) return;
        event.preventDefault();
        showPendencias();
    });
    if (typeof bindPendenciasAguardandoMedicaoModalEvents === 'function') {
        bindPendenciasAguardandoMedicaoModalEvents();
    }
}
