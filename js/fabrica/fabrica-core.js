let fabricaActiveSection = 'beneficiamento';
let fabricaExpedicaoBranchExpanded = true;

function canSeeFabricaMenu(user = currentUser) {
    const beneficiamento = typeof canAccessFabricaBeneficiamento === 'function'
        && canAccessFabricaBeneficiamento(user);
    const expedicao = typeof canAccessExpedicao === 'function' && canAccessExpedicao(user);
    return beneficiamento || expedicao;
}

function openFabricaNavGroup() {
    const details = document.getElementById('btn-fabrica');
    if (details?.tagName === 'DETAILS') {
        details.open = true;
    }
}

function normalizeFabricaSectionId(sectionId) {
    const value = String(sectionId || '').trim();
    return value === 'beneficiamento' ? value : 'beneficiamento';
}

function isFabricaExpedicaoSectionActive() {
    const view = document.getElementById('expedicao-view');
    return Boolean(view && !view.classList.contains('hidden'));
}

function isFabricaBeneficiamentoSectionActive() {
    const view = document.getElementById('fabrica-view');
    return Boolean(view && !view.classList.contains('hidden'));
}

function setFabricaExpedicaoBranchExpanded(expanded) {
    fabricaExpedicaoBranchExpanded = Boolean(expanded);
    const items = document.getElementById('fabrica-nav-expedicao-items');
    const toggle = document.getElementById('fabrica-nav-expedicao-toggle');
    if (items) {
        items.classList.toggle('hidden', !fabricaExpedicaoBranchExpanded);
    }
    if (toggle) {
        toggle.setAttribute('aria-expanded', fabricaExpedicaoBranchExpanded ? 'true' : 'false');
    }
}

function renderFabricaExpedicaoNavHtml(markSelection, activeSection) {
    if (typeof canAccessExpedicao !== 'function' || !canAccessExpedicao()) return '';
    if (typeof getExpedicaoNavSections !== 'function') return '';

    const sections = getExpedicaoNavSections();
    if (!sections.length) return '';

    const sectionButtons = sections.map(section => `
        <button type="button"
            class="app-nav-item app-nav-item--nested ${markSelection && activeSection === section.id ? 'is-active' : ''}"
            data-expedicao-section="${escapeHtml(section.id)}">
            ${typeof renderExpeditionIcon === 'function'
        ? renderExpeditionIcon(section.icon, 'app-nav-icon')
        : ''}
            <span>${escapeHtml(section.label)}</span>
        </button>
    `).join('');

    if (sections.length === 1) {
        return sectionButtons;
    }

    return `
        <div class="app-nav-branch">
            <button type="button"
                id="fabrica-nav-expedicao-toggle"
                class="app-nav-item app-nav-item--branch app-nav-item--nested"
                aria-expanded="${fabricaExpedicaoBranchExpanded ? 'true' : 'false'}">
                <span>Expedição</span>
            </button>
            <div id="fabrica-nav-expedicao-items"
                class="app-nav-branch__items${fabricaExpedicaoBranchExpanded ? '' : ' hidden'}">
                ${sectionButtons}
            </div>
        </div>
    `;
}

function renderFabricaSidebar() {
    const nav = document.getElementById('fabrica-sidebar-nav');
    if (!nav) return;

    const beneficiamentoActive = isFabricaBeneficiamentoSectionActive()
        && normalizeFabricaSectionId(fabricaActiveSection) === 'beneficiamento';
    const activeExpedicaoSection = typeof normalizeExpedicaoSectionId === 'function'
        ? normalizeExpedicaoSectionId(
            typeof getExpedicaoActiveSection === 'function' ? getExpedicaoActiveSection() : 'route'
        )
        : 'route';
    const markExpedicaoSelection = isFabricaExpedicaoSectionActive();

    if (markExpedicaoSelection) {
        fabricaExpedicaoBranchExpanded = true;
    }

    const parts = [];

    if (typeof canAccessFabricaBeneficiamento === 'function' && canAccessFabricaBeneficiamento()) {
        parts.push(`
            <button type="button"
                id="fabrica-section-beneficiamento"
                class="app-nav-item app-nav-item--nested${beneficiamentoActive ? ' is-active' : ''}">
                Beneficiamento
            </button>
        `);
    }

    const expedicaoHtml = renderFabricaExpedicaoNavHtml(markExpedicaoSelection, activeExpedicaoSection);
    if (expedicaoHtml) {
        parts.push(expedicaoHtml);
    }

    nav.innerHTML = parts.join('');

    if (typeof renderExpedicaoMobileSectionBar === 'function') {
        renderExpedicaoMobileSectionBar();
    }
    if (typeof refreshMobileMenuIfOpen === 'function') {
        refreshMobileMenuIfOpen();
    }
}

async function loadFabricaContent() {
    const mount = document.getElementById('fabrica-content');
    if (!mount) return;

    const section = normalizeFabricaSectionId(fabricaActiveSection);
    if (section === 'beneficiamento' && typeof loadFabricaBeneficiamento === 'function') {
        await loadFabricaBeneficiamento(mount);
        return;
    }

    mount.innerHTML = '<p class="text-xs text-slate-400 text-center py-10">Selecione um item no menu.</p>';
}

function runFabricaMenuDefaultAction() {
    if (typeof canAccessFabricaBeneficiamento === 'function' && canAccessFabricaBeneficiamento()) {
        showFabrica('beneficiamento');
        return;
    }
    if (typeof canAccessExpedicao === 'function' && canAccessExpedicao() && typeof showExpedicao === 'function') {
        const defaultSection = typeof getDefaultExpedicaoSection === 'function'
            ? getDefaultExpedicaoSection()
            : 'boarding';
        showExpedicao(defaultSection);
    }
}

function showFabrica(sectionId) {
    const section = normalizeFabricaSectionId(sectionId);
    if (section === 'beneficiamento') {
        if (typeof canAccessFabricaBeneficiamento !== 'function' || !canAccessFabricaBeneficiamento()) {
            if (typeof canAccessExpedicao === 'function' && canAccessExpedicao() && typeof showExpedicao === 'function') {
                showExpedicao();
                return;
            }
            alertAppDialog('Você não tem acesso a Beneficiamento.');
            return;
        }
    } else if (!canSeeFabricaMenu()) {
        alertAppDialog('Você não tem acesso à Fábrica.');
        return;
    }

    const view = document.getElementById('fabrica-view');
    if (!view) {
        alertAppDialog('Tela da Fábrica não carregada. Atualize a página (hard refresh).');
        return;
    }

    fabricaActiveSection = section;
    openFabricaNavGroup();

    hideSubViews();
    view.classList.remove('hidden');
    updateMainNavActive('fabrica');
    updateAdminNav();
    updateFabricaNav();
    renderFabricaSidebar();
    void loadFabricaContent();
    if (typeof closeMobileMenu === 'function') {
        closeMobileMenu();
    }
}

function updateFabricaNav() {
    const btn = document.getElementById('btn-fabrica');
    if (!btn) return;

    if (typeof hasInstallerOnlyAccess === 'function' && hasInstallerOnlyAccess()) {
        btn.classList.add('hidden');
        return;
    }

    const canSee = canSeeFabricaMenu();
    btn.classList.toggle('hidden', !canSee);
    if (canSee) renderFabricaSidebar();
}

function bindFabricaEvents() {
    document.getElementById('btn-fabrica')?.addEventListener('click', event => {
        if (event.target.closest('#fabrica-sidebar-nav')) return;
        if (!event.target.closest('summary')) return;
        event.preventDefault();
        const details = event.currentTarget;
        details.open = true;

        if (isFabricaBeneficiamentoSectionActive() || isFabricaExpedicaoSectionActive()) {
            renderFabricaSidebar();
            return;
        }

        runFabricaMenuDefaultAction();
    });

    document.getElementById('fabrica-sidebar-nav')?.addEventListener('click', event => {
        const expedicaoToggle = event.target.closest('#fabrica-nav-expedicao-toggle');
        if (expedicaoToggle) {
            event.preventDefault();
            setFabricaExpedicaoBranchExpanded(!fabricaExpedicaoBranchExpanded);
            return;
        }

        if (event.target.closest('[data-expedicao-section]')) return;

        const beneficiamentoBtn = event.target.closest('#fabrica-section-beneficiamento');
        if (beneficiamentoBtn) {
            showFabrica('beneficiamento');
        }
    });

    document.getElementById('fabrica-beneficiamento-scan-close')?.addEventListener('click', () => {
        if (typeof closeFabricaBeneficiamentoScanModal === 'function') {
            closeFabricaBeneficiamentoScanModal();
        }
    });
}

window.showFabrica = showFabrica;
window.updateFabricaNav = updateFabricaNav;
window.bindFabricaEvents = bindFabricaEvents;
window.renderFabricaSidebar = renderFabricaSidebar;
window.canSeeFabricaMenu = canSeeFabricaMenu;
window.openFabricaNavGroup = openFabricaNavGroup;