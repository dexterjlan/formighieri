const APP_NAV_STATE_KEY = 'formighieri-app-nav';
let appShellReady = false;
let suppressAppNavPersist = false;

function readAppNavState() {
    try {
        const raw = sessionStorage.getItem(APP_NAV_STATE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        console.warn('readAppNavState:', error);
        return null;
    }
}

function saveAppNavState(patch = {}) {
    if (suppressAppNavPersist) return;

    const next = {
        ...readAppNavState(),
        ...patch
    };

    try {
        sessionStorage.setItem(APP_NAV_STATE_KEY, JSON.stringify(next));
    } catch (error) {
        console.warn('saveAppNavState:', error);
    }
}

function clearAppNavState() {
    try {
        sessionStorage.removeItem(APP_NAV_STATE_KEY);
    } catch (error) {
        console.warn('clearAppNavState:', error);
    }
}

function hideAuthScreens() {
    const login = document.getElementById('login-screen');
    const register = document.getElementById('register-screen');
    const forgot = document.getElementById('forgot-password-screen');
    const reset = document.getElementById('reset-password-screen');

    login?.classList.add('hidden');
    register?.classList.add('hidden');
    register?.classList.remove('flex');
    forgot?.classList.add('hidden');
    forgot?.classList.remove('flex');
    reset?.classList.add('hidden');
    reset?.classList.remove('flex');
}

function setAppSessionLoading(active, message = 'Carregando...', detail = 'Aguarde um instante') {
    const overlay = document.getElementById('app-session-loading');
    if (!overlay) return;

    overlay.classList.toggle('hidden', !active);
    overlay.setAttribute('aria-hidden', active ? 'false' : 'true');
    overlay.setAttribute('aria-busy', active ? 'true' : 'false');

    if (active) {
        const msgEl = document.getElementById('app-session-loading-msg');
        const detailEl = document.getElementById('app-session-loading-detail');
        if (msgEl && message) msgEl.textContent = message;
        if (detailEl && detail) detailEl.textContent = detail;
        // Força reflow para o overlay entrar no layout antes do próximo await.
        void overlay.offsetWidth;
    }

    document.body.classList.toggle('overflow-hidden', Boolean(active));
}

function yieldForAppPaint() {
    return new Promise((resolve) => {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                setTimeout(resolve, 0);
            });
        });
    });
}

async function showAppSessionLoading(message, detail) {
    setAppSessionLoading(true, message, detail);
    await yieldForAppPaint();
}

function hideAppSessionLoading() {
    setAppSessionLoading(false);
}

function revealAuthenticatedShell() {
    if (!currentUser) return;

    hideAuthScreens();
    document.getElementById('main-panel').classList.remove('hidden');

    const roleLabel = typeof formatUserRoleLabel === 'function'
        ? formatUserRoleLabel(currentUser.role)
        : (currentUser.role || 'Sem perfil');
    document.getElementById('user-display').innerText = typeof getLoggedInUserDisplayText === 'function'
        ? getLoggedInUserDisplayText()
        : `Logado como: ${currentUser.name} (${roleLabel})`;

    updateAdminNav();
    if (typeof updateCommercialApprovalButtonVisibility === 'function') {
        updateCommercialApprovalButtonVisibility();
    }
}

async function restoreGestaoView(state) {
    const legacyGestaoNav = {
        gantt: 'project-scheduling',
        'programacao-projetos': 'project-scheduling',
        'cancel-detailing': 'alterar-status-detalhamento'
    };
    const gestaoNav = legacyGestaoNav[state.gestaoNav] || state.gestaoNav || 'pedido';

    if (typeof SETTINGS_CADASTRO_PANELS === 'object' && SETTINGS_CADASTRO_PANELS[gestaoNav]) {
        if (typeof showSystemSettings === 'function' && isAdmin() && !(typeof isThirdParty === 'function' && isThirdParty())) {
            await showSystemSettings(gestaoNav);
            return;
        }
    }

    if (!canAccessGestao()) {
        showWelcome();
        return;
    }

    hideSubViews();
    document.getElementById('gestao-view')?.classList.remove('hidden');
    updateMainNavActive('gestao');
    updateAdminNav();
    if (typeof updateGestaoCadastrosNavVisibility === 'function') {
        updateGestaoCadastrosNavVisibility();
    }

    const openGestaoPanel = {
        pedido: () => {
            if (typeof showGestaoPedidoListPanel === 'function') showGestaoPedidoListPanel();
            if (typeof loadGestaoOrdersList === 'function') loadGestaoOrdersList();
        },
        'alterar-status-projeto': () => {
            if (typeof showGestaoAlterarStatusProjetoPanel === 'function') showGestaoAlterarStatusProjetoPanel();
        },
        'alterar-status-terceiros': () => {
            if (typeof showGestaoAlterarStatusTerceirosPanel === 'function') showGestaoAlterarStatusTerceirosPanel();
        },
        'alterar-status-detalhamento': () => {
            if (typeof showGestaoAlterarStatusDetalhamentoPanel === 'function') showGestaoAlterarStatusDetalhamentoPanel();
        },
        'alterar-status-part-request': () => {
            if (typeof showGestaoAlterarStatusPartRequestPanel === 'function') showGestaoAlterarStatusPartRequestPanel();
        },
        'agrupar-projetos': () => {
            if (typeof showGestaoAgruparProjetosPanel === 'function') showGestaoAgruparProjetosPanel();
        },
        clientes: () => {
            if (typeof showGestaoClientesPanel === 'function') showGestaoClientesPanel();
            if (typeof loadGestaoClientesList === 'function') loadGestaoClientesList();
        },
        architects: () => {
            if (typeof showGestaoArchitectsPanel === 'function') showGestaoArchitectsPanel();
            if (typeof loadGestaoArchitectsList === 'function') loadGestaoArchitectsList();
        },
        addr: () => {
            if (typeof showGestaoAddrPanel === 'function') showGestaoAddrPanel();
            if (typeof loadGestaoAddrPanelData === 'function') loadGestaoAddrPanelData();
        },
        marceneiros: () => {
            if (typeof showGestaoMarceneirosPanel === 'function') showGestaoMarceneirosPanel();
        },
        montadores: () => {
            if (typeof showGestaoMontadoresPanel === 'function') showGestaoMontadoresPanel();
            if (typeof loadGestaoMontadoresList === 'function') loadGestaoMontadoresList();
        },
        'control-panel': () => {
            if (typeof showGestaoControlPanelPanel === 'function') showGestaoControlPanelPanel();
        },
        dashboard: () => {
            if (typeof showGestaoDashboardPanel === 'function') showGestaoDashboardPanel();
        },
        kanban: () => {
            if (typeof showKanbanView === 'function') showKanbanView({ fromGestao: true });
            else if (typeof showGestaoKanbanPanel === 'function') showGestaoKanbanPanel();
        },
        'cronograma-pedido': () => {
            if (typeof showGestaoCronogramaPedidoPanel === 'function') showGestaoCronogramaPedidoPanel();
        },
        'project-scheduling': () => {
            const canOpenOld = typeof canViewProjectSchedulingOld === 'function'
                ? canViewProjectSchedulingOld()
                : (typeof isAdmin === 'function' && isAdmin());
            if (!canOpenOld) {
                if (typeof showGestaoPedidoListPanel === 'function') showGestaoPedidoListPanel();
                return;
            }
            if (typeof showProjectSchedulingView === 'function') showProjectSchedulingView({ fromGestao: true });
            else if (typeof showGestaoProjectSchedulingPanel === 'function') showGestaoProjectSchedulingPanel();
        },
        relatorios: () => {
            if (typeof showGestaoRelatoriosPanel === 'function') showGestaoRelatoriosPanel();
        },
        performance: () => {
            if (typeof showGestaoPerformancePanel === 'function') showGestaoPerformancePanel();
        },
        'comercial-meta-venda': () => {
            if (typeof showGestaoCommercialFinanceiroPanel === 'function') showGestaoCommercialFinanceiroPanel('meta-venda');
        },
        'comercial-vendas': () => {
            if (typeof showGestaoCommercialFinanceiroPanel === 'function') showGestaoCommercialFinanceiroPanel('vendas');
        },
        'comercial-comissao-venda': () => {
            if (typeof showGestaoCommercialFinanceiroPanel === 'function') showGestaoCommercialFinanceiroPanel('comissao-venda');
        },
        'montagem-programacao': () => {
            if (typeof showProgramacaoMontagemView === 'function') showProgramacaoMontagemView({ fromGestao: true });
            else if (typeof showGestaoMontagemProgramacaoPanel === 'function') showGestaoMontagemProgramacaoPanel();
        },
        'programacao-producao': () => {
            if (typeof showProgramacaoProducaoView === 'function') showProgramacaoProducaoView();
            else if (typeof showGestaoProgramacaoProducaoPanel === 'function') showGestaoProgramacaoProducaoPanel();
        },
        characteristics: () => {
            if (typeof showGestaoCharacteristicsPanel === 'function') showGestaoCharacteristicsPanel();
            if (typeof loadGestaoCharacteristicsList === 'function') loadGestaoCharacteristicsList();
        },
        'third-party-subtypes': () => {
            if (typeof showGestaoThirdPartySubtypesPanel === 'function') showGestaoThirdPartySubtypesPanel();
            if (typeof loadGestaoThirdPartySubtypesList === 'function') loadGestaoThirdPartySubtypesList();
        },
        'purchase-reasons': () => {
            if (typeof showGestaoPurchaseReasonsPanel === 'function') showGestaoPurchaseReasonsPanel();
            if (typeof loadGestaoPurchaseReasonsList === 'function') loadGestaoPurchaseReasonsList();
        },
        'wps-item-types': () => {
            if (typeof showGestaoWpsItemTypesPanel === 'function') showGestaoWpsItemTypesPanel();
        },
        'order-project-appliance-types': () => {
            if (typeof showGestaoOrderProjectApplianceTypesPanel === 'function') {
                showGestaoOrderProjectApplianceTypesPanel();
            }
        },
        'woodwork-checklist-items': () => {
            if (typeof showGestaoWoodworkChecklistItemsPanel === 'function') showGestaoWoodworkChecklistItemsPanel();
        }
    };

    (openGestaoPanel[gestaoNav] || openGestaoPanel.pedido)();
}

async function restorePesquisasView(state) {
    if (!canAccessPesquisas()) {
        showWelcome();
        return;
    }

    hideSubViews();
    document.getElementById('pesquisas-view')?.classList.remove('hidden');
    updateMainNavActive('pesquisas');
    updateAdminNav();

    const savedSection = state.pesquisasSection || 'revisions';
    pesquisasActiveSection = ['revisions', 'requests', 'purchases'].includes(savedSection)
        ? savedSection
        : 'revisions';

    if (typeof renderPesquisasSidebar === 'function') renderPesquisasSidebar();
    if (typeof loadPesquisasContent === 'function') await loadPesquisasContent();
}

async function restorePendenciasView(state) {
    if (!canAccessPendencias()) {
        showWelcome();
        return;
    }

    hideSubViews();
    document.getElementById('pendencias-view')?.classList.remove('hidden');
    updateMainNavActive('pendencias');
    updateAdminNav();
    if (typeof updatePendenciasNav === 'function') updatePendenciasNav();
    if (typeof updatePesquisasNav === 'function') updatePesquisasNav();

    const gestorSection = typeof getPrimaryGestorPendenciasSection === 'function'
        ? getPrimaryGestorPendenciasSection()
        : null;
    const savedSection = state.pendenciasSection || null;
    const gestorSections = ['gestor-projetos', 'gestor-comercial', 'gestor-fabrica'];

    if (gestorSection && (!savedSection || !gestorSections.includes(savedSection))) {
        pendenciasActiveSection = gestorSection;
        pendenciasActiveItem = null;
    } else if (typeof getDefaultPendenciasSection === 'function') {
        pendenciasActiveSection = savedSection || getDefaultPendenciasSection();
        pendenciasActiveItem = state.pendenciasItem || null;
    } else {
        pendenciasActiveSection = savedSection || null;
        pendenciasActiveItem = state.pendenciasItem || null;
    }

    if (typeof renderPendenciasSidebar === 'function') renderPendenciasSidebar();
    if (typeof loadPendenciasContent === 'function') await loadPendenciasContent();
}

async function restoreAppNavState() {
    const state = readAppNavState();
    if (!state?.view) return false;

    suppressAppNavPersist = true;

    try {
        if (typeof isThirdParty === 'function' && isThirdParty()) {
            await restorePendenciasView({
                view: 'pendencias',
                pendenciasSection: state.pendenciasSection,
                pendenciasItem: state.pendenciasItem
            });
            return true;
        }

        if (typeof hasInstallerOnlyAccess === 'function' && hasInstallerOnlyAccess()) {
            if (typeof showView3d === 'function') {
                showView3d();
                return true;
            }
            return false;
        }

        if (typeof hasPickerOnlyExpeditionAccess === 'function' && hasPickerOnlyExpeditionAccess()) {
            if (state.view === 'expedicao' && typeof restoreExpedicaoView === 'function') {
                await restoreExpedicaoView(state);
                return true;
            }
            if (typeof showExpedicao === 'function') {
                const section = state.expedicaoSection === 'unloading' ? 'unloading' : 'boarding';
                showExpedicao(section);
                return true;
            }
            return false;
        }

        const legacyViewMap = {
            'programacao-projetos': 'project-scheduling'
        };
        const view = legacyViewMap[state.view] || state.view;

        switch (view) {
            case 'home':
                showWelcome();
                return true;
            case 'dashboard':
                showDashboard();
                if (state.activeOrderId && typeof selectOrder === 'function') {
                    await selectOrder(state.activeOrderId);
                    if (state.orderDetailTab
                        && typeof switchOrderDetailTab === 'function'
                        && state.orderDetailTab !== getFirstVisibleOrderDetailTab?.()) {
                        await switchOrderDetailTab(state.orderDetailTab, { awaitTabLoad: true });
                    }
                }
                return true;
            case 'gestao':
                await restoreGestaoView(state);
                return true;
            case 'performance':
                if (state.performanceSection === 'montagem-externa'
                    && typeof showPerformanceMontagemExterna === 'function') {
                    showPerformanceMontagemExterna();
                    return true;
                }
                if (typeof showPerformanceProjeto === 'function') {
                    showPerformanceProjeto();
                    return true;
                }
                return false;
            case 'pendencias':
                await restorePendenciasView(state);
                return true;
            case 'pesquisas':
                await restorePesquisasView(state);
                return true;
            case 'acompanhamento':
                if (typeof showAcompanhamento === 'function') {
                    showAcompanhamento();
                    return true;
                }
                return false;
            case 'view3d':
                if (typeof restoreView3dView === 'function') {
                    await restoreView3dView(state);
                    return true;
                }
                return false;
            case 'calendar':
                if (typeof showCalendar === 'function') {
                    await showCalendar();
                    return true;
                }
                return false;
            case 'comercial':
                if (typeof showComercial === 'function') {
                    const section = state.comercialSection || 'funnel';
                    await showComercial(section, state.comercialTab || 'board');
                    return true;
                }
                return false;
            case 'requisicoes':
                if (typeof restoreRequisicoesView === 'function') {
                    await restoreRequisicoesView(state);
                    return true;
                }
                return false;
            case 'expedicao':
                if (typeof restoreExpedicaoView === 'function') {
                    await restoreExpedicaoView(state);
                    return true;
                }
                return false;
            case 'programacoes':
                if (typeof restoreProgramacoesView === 'function') {
                    await restoreProgramacoesView(state);
                    return true;
                }
                return false;
            case 'project-scheduling':
                if (typeof canViewProjectSchedulingOld === 'function' && canViewProjectSchedulingOld()
                    && typeof showProjectSchedulingView === 'function') {
                    await showProjectSchedulingView();
                    return true;
                }
                if (typeof restoreProgramacoesView === 'function') {
                    await restoreProgramacoesView({ view: 'programacoes', programacoesSection: 'projects' });
                    return true;
                }
                return false;
            case 'kanban':
                if (typeof showKanbanView === 'function') {
                    await showKanbanView();
                    return true;
                }
                return false;
            case 'programacao-montagem':
                if (typeof showProgramacaoMontagemView === 'function') {
                    await showProgramacaoMontagemView();
                    return true;
                }
                return false;
            case 'programacao-producao':
                if (typeof showProgramacaoProducaoView === 'function') {
                    await showProgramacaoProducaoView();
                    return true;
                }
                return false;
            case 'requests':
                showConversationsQuery();
                return true;
            case 'approvals':
                showApprovalsQuery();
                return true;
            case 'settings':
                if (state.settingsNav === 'woodwork-checklist-items') {
                    await restoreGestaoView({ gestaoNav: 'woodwork-checklist-items' });
                    return true;
                }
                if (typeof showSystemSettings === 'function') await showSystemSettings(state.settingsNav || 'geral');
                return true;
            default:
                return false;
        }
    } finally {
        suppressAppNavPersist = false;
    }
}

async function showMainPanel() {
    revealAuthenticatedShell();
    if (typeof updateUserImpersonationBanner === 'function') {
        updateUserImpersonationBanner();
    }

    if (appShellReady) return;

    const skipRestore = typeof isImpersonating === 'function' && isImpersonating();
    const restored = skipRestore ? false : await restoreAppNavState();
    if (!restored) {
        if (typeof hasInstallerOnlyAccess === 'function' && hasInstallerOnlyAccess()
            && typeof showView3d === 'function') {
            showView3d();
        } else if (typeof hasPickerOnlyExpeditionAccess === 'function' && hasPickerOnlyExpeditionAccess()
            && typeof showExpedicao === 'function') {
            showExpedicao('boarding');
        } else if (typeof isThirdParty === 'function' && isThirdParty()
            && typeof canAccessPendencias === 'function' && canAccessPendencias()
            && typeof showPendencias === 'function') {
            showPendencias();
        } else {
            showWelcome();
        }
    }

    if (typeof initApp === 'function') initApp();
    appShellReady = true;
}

const INSTALLER_HIDDEN_MAIN_NAV_IDS = [
    'btn-inicio',
    'btn-back-dashboard',
    'btn-conversations-query',
    'btn-approvals-query',
    'btn-calendario',
    'btn-comercial',
    'btn-kanban',
    'btn-programacoes',
    'btn-requisicoes',
    'btn-fabrica',
    'btn-project-scheduling',
    'btn-programacao-montagem',
    'btn-pendencias',
    'btn-pesquisas',
    'btn-acompanhamento',
    'btn-gestao',
    'btn-performance',
    'btn-system-settings'
];

const PICKER_ONLY_HIDDEN_MAIN_NAV_IDS = INSTALLER_HIDDEN_MAIN_NAV_IDS.filter(id => id !== 'btn-fabrica');

function applyInstallerOnlyMainNav() {
    const installerOnly = typeof hasInstallerOnlyAccess === 'function' && hasInstallerOnlyAccess();
    document.body.classList.toggle('installer-only-nav', installerOnly);
    if (!installerOnly) return false;

    INSTALLER_HIDDEN_MAIN_NAV_IDS.forEach(id => {
        document.getElementById(id)?.classList.add('hidden');
    });
    document.getElementById('btn-view3d')?.classList.remove('hidden');
    document.getElementById('btn-logout')?.classList.remove('hidden');
    if (typeof updateView3dNav === 'function') updateView3dNav();
    return true;
}

function applyPickerOnlyExpeditionMainNav() {
    const pickerOnly = typeof hasPickerOnlyExpeditionAccess === 'function' && hasPickerOnlyExpeditionAccess();
    document.body.classList.toggle('picker-only-expedition-nav', pickerOnly);
    if (!pickerOnly) return false;

    PICKER_ONLY_HIDDEN_MAIN_NAV_IDS.forEach(id => {
        document.getElementById(id)?.classList.add('hidden');
    });
    const fabricaNav = document.getElementById('btn-fabrica');
    fabricaNav?.classList.remove('hidden');
    if (fabricaNav?.tagName === 'DETAILS') {
        fabricaNav.open = true;
    }
    document.getElementById('btn-view3d')?.classList.add('hidden');
    document.getElementById('btn-logout')?.classList.remove('hidden');
    if (typeof renderExpedicaoSidebar === 'function') renderExpedicaoSidebar();
    if (typeof updateExpedicaoNav === 'function') updateExpedicaoNav();
    if (typeof updateFabricaNav === 'function') updateFabricaNav();
    return true;
}

function updateAdminNav() {
    if (applyInstallerOnlyMainNav()) return;
    if (applyPickerOnlyExpeditionMainNav()) return;

    document.body.classList.remove('installer-only-nav', 'picker-only-expedition-nav');

    const thirdParty = typeof isThirdParty === 'function' && isThirdParty();
    document.getElementById("btn-inicio")?.classList.toggle("hidden", thirdParty);
    document.getElementById("btn-back-dashboard")?.classList.toggle("hidden", thirdParty);
    document.getElementById("btn-system-settings").classList.toggle("hidden", !isAdmin() || thirdParty);
    document.getElementById("btn-gestao").classList.toggle("hidden", !canAccessGestao());
    document.getElementById("btn-performance")?.classList.toggle(
        "hidden",
        !(typeof canAccessPerformance === 'function' && canAccessPerformance())
    );
    document.getElementById("btn-conversations-query").classList.toggle("hidden", !canSeeQueryNav());
    document.getElementById("btn-approvals-query").classList.toggle("hidden", !canSeeQueryNav());
    document.getElementById("btn-calendario").classList.toggle("hidden", !canAccessCalendar());
    document.getElementById("btn-comercial")?.classList.toggle("hidden", typeof canAccessComercial === 'function' ? !canAccessComercial() : true);
    document.getElementById("btn-kanban")?.classList.toggle("hidden", typeof canViewKanban === 'function' ? !canViewKanban() : true);
    document.getElementById("btn-programacoes")?.classList.toggle("hidden", typeof canAccessProgramacoes === 'function' ? !canAccessProgramacoes() : true);
    document.getElementById("btn-requisicoes")?.classList.toggle("hidden", typeof canAccessRequisicoes === 'function' ? !canAccessRequisicoes() : true);
    document.getElementById("btn-fabrica")?.classList.toggle(
        "hidden",
        typeof canSeeFabricaMenu === 'function' ? !canSeeFabricaMenu() : true
    );
    document.getElementById("btn-project-scheduling")?.classList.add("hidden");
    document.getElementById("btn-programacao-montagem")?.classList.toggle("hidden", !canViewProgramacaoMontagem());
    if (typeof updateGestaoCadastrosNavVisibility === 'function') updateGestaoCadastrosNavVisibility();
    if (typeof updatePendenciasNav === 'function') updatePendenciasNav();
    if (typeof updatePesquisasNav === 'function') updatePesquisasNav();
    if (typeof updateAcompanhamentoNav === 'function') updateAcompanhamentoNav();
    if (typeof updateView3dNav === 'function') updateView3dNav();
    if (typeof updateProgramacoesNav === 'function') updateProgramacoesNav();
    if (typeof updateRequisicoesNav === 'function') updateRequisicoesNav();
    if (typeof updateExpedicaoNav === 'function') updateExpedicaoNav();
    if (typeof updateFabricaNav === 'function') updateFabricaNav();
    if (typeof updateOrderDetailTabsVisibility === 'function') updateOrderDetailTabsVisibility();
    if (typeof updateCalendarGoogleSyncControls === 'function') updateCalendarGoogleSyncControls();
    if (typeof refreshMobileMenuIfOpen === 'function') refreshMobileMenuIfOpen();
}

const APP_MOBILE_TOPBAR_TITLES = {
    home: 'Início',
    dashboard: 'Pedidos',
    requests: 'Requisições',
    approvals: 'Aprovações',
    calendar: 'Calendário',
    comercial: 'Comercial',
    kanban: 'Kanban',
    programacoes: 'Programações',
    requisicoes: 'Requisições',
    expedicao: 'Expedição',
    fabrica: 'Fábrica',
    'project-scheduling': 'Programações',
    'programacao-montagem': 'Programação montagem',
    gestao: 'Gestão',
    performance: 'Performance',
    pendencias: 'Pendências',
    pesquisas: 'Pesquisas',
    acompanhamento: 'Acompanhamento',
    view3d: '3D',
    settings: 'Configurações'
};

function updateMainNavActive(activeView) {
    const buttons = {
        home: document.getElementById('btn-inicio'),
        dashboard: document.getElementById('btn-back-dashboard'),
        requests: document.getElementById('btn-conversations-query'),
        approvals: document.getElementById('btn-approvals-query'),
        calendar: document.getElementById('btn-calendario'),
        comercial: document.getElementById('btn-comercial'),
        kanban: document.getElementById('btn-kanban'),
        programacoes: document.getElementById('btn-programacoes'),
        requisicoes: document.getElementById('btn-requisicoes'),
        fabrica: document.getElementById('btn-fabrica'),
        'project-scheduling': document.getElementById('btn-project-scheduling'),
        'programacao-montagem': document.getElementById('btn-programacao-montagem'),
        gestao: document.getElementById('btn-gestao'),
        performance: document.getElementById('btn-performance'),
        pendencias: document.getElementById('btn-pendencias'),
        pesquisas: document.getElementById('btn-pesquisas'),
        acompanhamento: document.getElementById('btn-acompanhamento'),
        view3d: document.getElementById('btn-view3d'),
        settings: document.getElementById('btn-system-settings')
    };

    Object.entries(buttons).forEach(([key, btn]) => {
        if (!btn) return;
        const isGroup = btn.tagName === 'DETAILS';
        const item = isGroup ? (btn.querySelector(':scope > summary') || btn) : btn;
        item.classList.add('app-nav-item');
        const active = key === activeView;
        const groupActive = active || (key === 'programacoes' && (
            activeView === 'programacao-montagem' || activeView === 'programacao-producao'
        )) || (key === 'fabrica' && (activeView === 'fabrica' || activeView === 'expedicao'));
        item.classList.toggle('is-active', isGroup ? groupActive : active);
        if (isGroup) {
            const openSubnav = groupActive
                && !(typeof isMobileViewport === 'function' && isMobileViewport());
            btn.open = openSubnav;
        }
    });
    clearInactiveSubnavSelection(activeView);
    if (typeof setAppMobileTopbarTitle === 'function') {
        setAppMobileTopbarTitle(APP_MOBILE_TOPBAR_TITLES[activeView] || 'FGP');
    }
}

function clearInactiveSubnavSelection(activeView) {
    if (activeView !== 'comercial') {
        document.querySelectorAll('#comercial-sidebar-nav .is-active').forEach(el => el.classList.remove('is-active'));
    }
    if (activeView !== 'gestao') {
        document.querySelectorAll('#gestao-sidebar-nav .is-active').forEach(el => el.classList.remove('is-active'));
    }
    if (activeView !== 'performance') {
        document.querySelectorAll('#performance-sidebar-nav .is-active').forEach(el => el.classList.remove('is-active'));
    }
    if (activeView !== 'pendencias') {
        document.querySelectorAll('#pendencias-sidebar-nav .is-active, #pendencias-sidebar-nav .is-selected').forEach(el => {
            el.classList.remove('is-active', 'is-selected');
        });
    }
    if (activeView !== 'pesquisas') {
        document.querySelectorAll('#pesquisas-sidebar-nav .is-active').forEach(el => el.classList.remove('is-active'));
    }
    if (activeView !== 'programacoes') {
        document.querySelectorAll('#programacoes-sidebar-nav .is-active').forEach(el => {
            if (activeView === 'programacao-montagem' && el.id === 'btn-programacao-montagem') return;
            if (activeView === 'programacao-producao' && el.id === 'btn-programacao-producao') return;
            el.classList.remove('is-active');
        });
    }
    if (activeView !== 'settings') {
        document.querySelectorAll('#settings-sidebar-nav .is-active').forEach(el => el.classList.remove('is-active'));
    }
    if (activeView !== 'fabrica' && activeView !== 'expedicao') {
        document.querySelectorAll('#fabrica-sidebar-nav .is-active').forEach(el => el.classList.remove('is-active'));
    }
}

function hideSubViews() {
    if (typeof closeMobileMenu === 'function') {
        closeMobileMenu();
    }
    if (typeof hideCalendarFloatingTooltip === 'function') {
        hideCalendarFloatingTooltip();
    }
    if (typeof setProgramacoesFullscreen === 'function') {
        setProgramacoesFullscreen(false);
    }
    if (typeof hideAllGestaoPanels === 'function') {
        hideAllGestaoPanels();
    }

    document.getElementById("welcome-view").classList.add("hidden");
    document.getElementById("dashboard-view").classList.add("hidden");
    document.getElementById("system-settings-view").classList.add("hidden");
    document.getElementById("conversations-query-view").classList.add("hidden");
    document.getElementById("approvals-query-view").classList.add("hidden");
    document.getElementById("calendar-view").classList.add("hidden");
    document.getElementById("comercial-view")?.classList.add("hidden");
    document.getElementById("gestao-view").classList.add("hidden");
    document.getElementById("performance-view")?.classList.add("hidden");
    document.getElementById("programacoes-view")?.classList.add("hidden");
    document.getElementById("requisicoes-view")?.classList.add("hidden");
    document.getElementById("expedicao-view")?.classList.add("hidden");
    document.getElementById("fabrica-view")?.classList.add("hidden");
    document.getElementById("pendencias-view").classList.add("hidden");
    document.getElementById("pesquisas-view")?.classList.add("hidden");
    document.getElementById("acompanhamento-view")?.classList.add("hidden");
    document.getElementById("view3d-view")?.classList.add("hidden");
}

function showDashboard() {
    if (typeof canAccessOrdersDashboard === 'function' && !canAccessOrdersDashboard()) {
        if (typeof canAccessPendencias === 'function' && canAccessPendencias() && typeof showPendencias === 'function') {
            showPendencias();
        } else {
            showWelcome();
        }
        return;
    }

    hideSubViews();
    document.getElementById("dashboard-view").classList.remove("hidden");
    if (typeof syncDashboardMobileDetailState === 'function') {
        syncDashboardMobileDetailState(false);
    }
    updateMainNavActive('dashboard');
    updateAdminNav();
    saveAppNavState({
        view: 'dashboard',
        activeOrderId: null,
        orderDetailTab: null
    });
}

function showUsersAdmin() {
    if (!isAdmin()) return;
    if (typeof showSystemSettings === 'function') {
        void showSystemSettings('usuarios');
        return;
    }
    if (typeof showGestaoUsuariosPanel === 'function') {
        showGestaoUsuariosPanel();
    }
}

function showConversationsQuery() {
    if (!canSeeQueryNav()) return;
    hideSubViews();
    document.getElementById("conversations-query-view").classList.remove("hidden");
    updateMainNavActive('requests');
    updateAdminNav();
    saveAppNavState({ view: 'requests' });
    loadQueryFilterOptions();
    searchConversations();
}

function showApprovalsQuery() {
    if (!canSeeQueryNav()) return;
    hideSubViews();
    document.getElementById("approvals-query-view").classList.remove("hidden");
    updateMainNavActive('approvals');
    updateAdminNav();
    saveAppNavState({ view: 'approvals' });
    loadApprovalQueryFilterOptions();
    searchCommercialApprovalsQuery();
}

function bindNavigationEvents() {
    document.getElementById("btn-inicio").addEventListener("click", showWelcome);
    document.getElementById("btn-back-dashboard").addEventListener("click", showDashboard);
    document.getElementById("btn-conversations-query").addEventListener("click", showConversationsQuery);
    document.getElementById("btn-approvals-query").addEventListener("click", showApprovalsQuery);
    document.getElementById("btn-project-scheduling")?.addEventListener("click", () => {
        if (typeof showProjectSchedulingView === 'function') showProjectSchedulingView();
    });
    document.getElementById("btn-kanban")?.addEventListener("click", () => {
        if (typeof showKanbanView === 'function') showKanbanView();
    });
    document.getElementById("btn-programacao-montagem")?.addEventListener("click", () => {
        if (typeof showProgramacaoMontagemView === 'function') showProgramacaoMontagemView();
    });
}
