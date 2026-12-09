const COMPANY_EMAIL_DOMAINS = ['formighierimoveis.com.br', 'formighierimadeiras.com.br'];
const USER_ROLE_FABRICA = 'Fábrica';
const USER_ROLE_FABRICA_LEGACY = 'Marceneiro';

function isFabricaRole(user = currentUser) {
    const role = user?.role;
    return role === USER_ROLE_FABRICA || role === USER_ROLE_FABRICA_LEGACY;
}

function formatUserRoleLabel(role) {
    if (!role) return 'Sem perfil';
    return role === USER_ROLE_FABRICA_LEGACY ? USER_ROLE_FABRICA : role;
}

function isAdmin() {
    return currentUser?.role === 'Admin';
}

function getEmailDomain(email) {
    const value = String(email || '').trim().toLowerCase();
    const at = value.lastIndexOf('@');
    if (at <= 0 || at === value.length - 1) return '';
    return value.slice(at + 1);
}

function isCompanyEmail(email) {
    return COMPANY_EMAIL_DOMAINS.includes(getEmailDomain(email));
}

function isProdAppEnvironment() {
    return typeof FORMIGHIERI_APP_ENV !== 'undefined' && FORMIGHIERI_APP_ENV === 'prod';
}

function shouldAutoMarkThirdParty(email, role) {
    if (!isProdAppEnvironment()) return false;
    if (role === 'Admin') return false;
    if (!getEmailDomain(email)) return false;
    return !isCompanyEmail(email);
}

function withProdThirdPartyFlag(payload, email, role) {
    if (!shouldAutoMarkThirdParty(email, role)) return payload;
    return { ...payload, isThirdParty: true };
}

function isThirdParty(user = currentUser) {
    return Boolean(user?.isThirdParty);
}

function normalizeAppUserProfile(profile) {
    if (!profile) return profile;
    return {
        ...profile,
        isActive: profile.isActive !== false,
        isConferenceReviewer: Boolean(profile.isConferenceReviewer),
        isCommercialManager: Boolean(profile.isCommercialManager),
        isProjectsManager: Boolean(profile.isProjectsManager),
        isPpcp: Boolean(profile.isPpcp),
        isFactoryManager: Boolean(profile.isFactoryManager),
        isFactoryAdministrative: Boolean(profile.isFactoryAdministrative),
        isDetailing: Boolean(profile.isDetailing),
        isBudgetEstimator: Boolean(profile.isBudgetEstimator),
        isReviewer: Boolean(profile.isReviewer ?? profile.isProjectLeader),
        isThirdParty: Boolean(profile.isThirdParty),
        isInstaller: Boolean(profile.isInstaller),
        isPicker: Boolean(profile.isPicker),
        isCoordination: Boolean(profile.isCoordination),
        isBuyer: Boolean(profile.isBuyer),
        receiveEmailCopy: Boolean(profile.receiveEmailCopy),
        matrixUserId: profile.matrixUserId ? String(profile.matrixUserId).trim() : null
    };
}

function isConferente(user = currentUser) {
    if (!user) return false;
    if (user.role === 'Admin') return true;
    return Boolean(user.isConferenceReviewer);
}

function isGestorComercial(user = currentUser) {
    return (user?.role === 'Admin' || user?.role === 'Consultor') && Boolean(user?.isCommercialManager);
}

function isFactoryCoordination(user = currentUser) {
    return isFabricaRole(user) && Boolean(user?.isCoordination);
}

function isGestorProjetos(user = currentUser) {
    if ((user?.role === 'Admin' || user?.role === 'Projetista') && Boolean(user?.isProjectsManager)) {
        return true;
    }
    return isFactoryCoordination(user);
}

function isPpcp(user = currentUser) {
    return user?.role === 'Projetista' && Boolean(user?.isPpcp);
}

function isReviewer(user = currentUser) {
    return user?.role === 'Projetista' && Boolean(user?.isReviewer ?? user?.isProjectLeader);
}

function isDetalhamento(user = currentUser) {
    if (!user) return false;
    if (user.role === 'Admin') return true;
    return user.role === 'Projetista' && Boolean(user.isDetailing);
}

function isBudgetEstimator(user = currentUser) {
    return user?.role === 'Projetista' && Boolean(user?.isBudgetEstimator);
}

function isGestorFabrica(user = currentUser) {
    return isFabricaRole(user) && Boolean(user?.isFactoryManager);
}

function isFactoryAdministrative(user = currentUser) {
    return isFabricaRole(user) && Boolean(user?.isFactoryAdministrative);
}

function canSeePendenciasFabricaMenu(user = currentUser) {
    return canSeeAllPendenciasMenus()
        || isGestorFabrica(user)
        || isFactoryAdministrative(user)
        || isFactoryCoordination(user);
}

function canActPendenciasFabrica(user = currentUser) {
    return canSeeAllPendenciasMenus()
        || isGestorFabrica(user)
        || isFactoryAdministrative(user)
        || isFactoryCoordination(user);
}

function canAccessFabricaBeneficiamento(user = currentUser) {
    if (!user?.id || isThirdParty(user)) return false;
    return isAdmin(user)
        || isGestorFabrica(user)
        || isFactoryAdministrative(user)
        || isFactoryCoordination(user);
}

function canSeePendenciasFabricaRotaMenu(user = currentUser) {
    return canSeeAllPendenciasMenus() || isFactoryCoordination(user);
}

function canSeePendenciasFabricaAgLibMedicaoMenu(user = currentUser) {
    return canSeeAllPendenciasMenus() || isFactoryCoordination(user);
}

function canActPendenciasFabricaAgLibMedicao(user = currentUser) {
    return canSeePendenciasFabricaAgLibMedicaoMenu(user);
}

function canSeeRequestProfileField(user = currentUser) {
    return user?.role === 'Admin'
        || isGestorComercial(user)
        || isGestorProjetos(user);
}

function syncRequestProfileColumnVisibility() {
    const show = canSeeRequestProfileField();
    document.querySelectorAll('.conv-query-profile-col').forEach(el => {
        el.classList.toggle('hidden', !show);
    });
}

function isMarceneiro(user = currentUser) {
    return isFabricaRole(user);
}

function isInstallerProfile(user = currentUser) {
    return isFabricaRole(user) && Boolean(user?.isInstaller);
}

/** Montador Fábrica: único menu permitido é 3D. */
function hasInstallerOnlyAccess(user = currentUser) {
    return isInstallerProfile(user);
}

function isPickerProfile(user = currentUser) {
    return Boolean(user?.isPicker);
}

/** Expedição completa (rotas, embarque, desembarque). */
function hasFullExpedicaoAccess(user = currentUser) {
    if (!user?.id || isThirdParty(user)) return false;
    return isAdmin(user)
        || isGestorProjetos(user)
        || isGestorFabrica(user)
        || isFactoryAdministrative(user)
        || isPpcp(user);
}

/**
 * Separador fábrica (isPicker) sem perfil de gestão/expedição completa:
 * só menu Expedição → Embarque e Desembarque.
 * Comprador (isBuyer) no mesmo usuário mantém menus de compras/requisições além da expedição.
 */
function hasPickerOnlyExpeditionAccess(user = currentUser) {
    if (!user?.id || isThirdParty(user)) return false;
    if (hasInstallerOnlyAccess(user)) return false;
    if (!isPickerProfile(user)) return false;
    if (isBuyer(user)) return false;
    return !hasFullExpedicaoAccess(user);
}

function hasInstallerOrPickerOnlyAccess(user = currentUser) {
    return hasInstallerOnlyAccess(user) || hasPickerOnlyExpeditionAccess(user);
}

function canAccessExpedicaoRouteSection(user = currentUser) {
    return hasFullExpedicaoAccess(user);
}

function isBuyer(user = currentUser) {
    if (!user) return false;
    if (user.role === 'Compras') return true;
    return isFabricaRole(user) && Boolean(user.isBuyer);
}

function isCompras(user = currentUser) {
    return isBuyer(user);
}

function canSeePendenciasComprasMenu(user = currentUser) {
    return isAdmin() || isCompras(user) || isFactoryCoordination(user);
}

function canActPendenciasCompras(user = currentUser) {
    return isAdmin(user) || isCompras(user);
}

function canSeeOrderComprasTab(user = currentUser) {
    if (!user) return false;
    return isAdmin()
        || isCompras(user)
        || isGestorComercial(user)
        || isGestorFabrica(user);
}

function canSeeCompraModal(user = currentUser) {
    return canSeeOrderComprasTab(user);
}

function canActCompraModal(user = currentUser) {
    return isAdmin(user) || isCompras(user);
}

function canSeeQueryNav(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    if (isThirdParty(user)) return false;
    if (typeof QUERY_NAV_ENABLED !== 'undefined' && !QUERY_NAV_ENABLED) return false;
    if (typeof isBuyer === 'function' && isBuyer(user)) return true;
    if (isFabricaRole(user)) return false;
    return Boolean(user);
}

function canAccessGestao(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    if (!user || isThirdParty(user)) return false;
    return user.role === 'Admin'
        || isGestorComercial(user)
        || isGestorProjetos(user)
        || isGestorFabrica(user);
}

function canAccessMontagemProgramacao(user = currentUser) {
    if (isThirdParty(user)) return false;
    return isAdmin(user)
        || isGestorProjetos(user)
        || isGestorFabrica(user)
        || isFactoryAdministrative(user);
}

function canViewKanban(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    if (!user || isThirdParty(user)) return false;
    return isAdmin(user)
        || isGestorComercial(user)
        || isGestorProjetos(user)
        || isGestorFabrica(user)
        || isFactoryAdministrative(user);
}

function canViewProjectScheduling(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    return Boolean(user) && !isThirdParty(user);
}

function canViewProjectSchedulingOld(user = currentUser) {
    return isAdmin(user);
}

function canAccessProgramacoes(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    return Boolean(user) && !isThirdParty(user);
}

function canReorderProgramacoesProjects(user = currentUser) {
    if (!user || isThirdParty(user)) return false;
    return isAdmin(user)
        || isGestorProjetos(user)
        || isGestorComercial(user)
        || isGestorFabrica(user);
}

function canEditProjectScheduling(user = currentUser) {
    return canAccessGestao(user);
}

function canViewProgramacaoMontagem(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    return Boolean(user) && !isThirdParty(user);
}

function canViewProgramacaoProducao(user = currentUser) {
    return canAccessGestao(user);
}

function canEditProgramacaoMontagem(user = currentUser) {
    return canAccessMontagemProgramacao(user);
}

function canAccessCalendar(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    if (!user || isThirdParty(user)) return false;
    return isAdmin(user)
        || user.role === 'Consultor'
        || isConferente(user)
        || isGestorComercial(user)
        || isGestorProjetos(user)
        || isGestorFabrica(user);
}

function canAccessComercial(user = currentUser) {
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    if (!user || isThirdParty(user)) return false;
    return isAdmin(user)
        || user.role === 'Consultor'
        || isGestorComercial(user);
}

function canSeeAllDeals(user = currentUser) {
    if (!canAccessComercial(user)) return false;
    return isAdmin(user) || isGestorComercial(user);
}

function canAccessOrdersDashboard(user = currentUser) {
    if (!user || isThirdParty(user)) return false;
    if (hasInstallerOrPickerOnlyAccess(user)) return false;
    return true;
}

function canAccessGoogleCalendar(user = currentUser) {
    return canAccessCalendar(user);
}

function canSeeOrderMedicaoTab(user = currentUser) {
    if (!user) return false;
    return user.role === 'Admin' || isConferente(user) || isGestorComercial(user);
}

function canSeeOrderPpcpTab(user = currentUser) {
    if (!user) return false;
    return user.role === 'Admin' || isPpcp(user);
}

function canSeeOrderNomearTab(user = currentUser) {
    if (!user) return false;
    return user.role === 'Admin' || user.role === 'Projetista';
}

const ORDER_DETAIL_TAB_RESPONSIBLE_LABELS = {
    requests: 'Consultor, Projetista ou Admin',
    anteprojeto: 'Conferente ou Admin',
    medicao: 'Conferente ou Admin',
    fabrica: 'Fábrica (Administrativo/Gestor) ou Admin',
    compras: 'Comprador (Fábrica) ou Admin'
};

function getOrderDetailTabResponsibleLabel(tabKey) {
    return ORDER_DETAIL_TAB_RESPONSIBLE_LABELS[tabKey] || 'o responsável';
}

function canActOrderDetailTab(tabKey, user = currentUser) {
    if (!user) return false;
    if (isAdmin(user)) return true;

    switch (tabKey) {
        case 'requests':
            return user.role === 'Consultor' || user.role === 'Projetista';
        case 'anteprojeto':
        case 'medicao':
            return isConferente(user) || isGestorComercial(user);
        case 'fabrica':
            return isGestorFabrica(user) || isFactoryAdministrative(user);
        case 'compras':
            return isCompras(user);
        default:
            return false;
    }
}

function canActOrderProjectNomear(project, user = currentUser) {
    if (!user || !project) return false;
    if (isAdmin(user)) return true;
    return user.role === 'Projetista'
        && Number(project.designerId) === Number(user.id);
}

function canCreateAsAdminOrConferente() {
    return isAdmin() || isConferente();
}

/** Expedição: gestão completa de rotas ou separador (embarque/desembarque), inclusive comprador+separador. */
function canAccessExpedicao(user = currentUser) {
    if (hasInstallerOnlyAccess(user)) return false;
    if (!user?.id || isThirdParty(user)) return false;
    return hasFullExpedicaoAccess(user) || isPickerProfile(user);
}

/** Requisições → Peça: Admin, gestor de projetos ou perfil Fábrica (incl. Marceneiro). */
function canAccessRequisicoesPartRequest(user = currentUser) {
    if (!user?.id || isThirdParty(user)) return false;
    if (hasPickerOnlyExpeditionAccess(user)) return false;
    if (isAdmin(user)) return true;
    if (isGestorProjetos(user)) return true;
    return isFabricaRole(user);
}
