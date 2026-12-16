function showAuthScreen(screenId) {
    if (typeof hideAuthScreens === 'function') {
        hideAuthScreens();
    }
    const screen = document.getElementById(screenId);
    if (!screen) return;
    screen.classList.remove('hidden');
    if (screenId !== 'login-screen') {
        screen.classList.add('flex');
    }
}

function showRegisterScreen() {
    showAuthScreen('register-screen');
    const statusEl = document.getElementById('register-status');
    if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
    }
}

function showForgotPasswordScreen() {
    showAuthScreen('forgot-password-screen');
    const loginEmail = document.getElementById('login-email')?.value?.trim();
    const forgotEmail = document.getElementById('forgot-password-email');
    if (forgotEmail && loginEmail && !forgotEmail.value) {
        forgotEmail.value = loginEmail;
    }
    const statusEl = document.getElementById('forgot-password-status');
    if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
    }
}

function showResetPasswordScreen() {
    showAuthScreen('reset-password-screen');
    const form = document.getElementById('reset-password-form');
    form?.reset();
    const statusEl = document.getElementById('reset-password-status');
    if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
    }
}

function showLoginScreen() {
    showAuthScreen('login-screen');
    const statusEl = document.getElementById('register-status');
    if (statusEl) {
        statusEl.textContent = '';
        statusEl.classList.add('hidden');
    }
    const registerBtn = document.getElementById('btn-register-submit');
    if (registerBtn) {
        registerBtn.disabled = false;
        registerBtn.textContent = 'Criar Usuário';
    }
}

let authShellEventsInitialized = false;
let appEventsInitialized = false;

function initAuthShellEvents() {
    if (authShellEventsInitialized) return;
    authShellEventsInitialized = true;

    document.getElementById("btn-show-register")?.addEventListener("click", showRegisterScreen);
    document.getElementById("btn-show-login")?.addEventListener("click", showLoginScreen);
    document.getElementById("btn-show-forgot-password")?.addEventListener("click", showForgotPasswordScreen);
    document.getElementById("btn-forgot-back-login")?.addEventListener("click", showLoginScreen);
    bindAppDialogEvents();
    bindAuthEvents();
}

function initAppEvents() {
    if (appEventsInitialized) return;
    appEventsInitialized = true;

    bindLogoutEvent();
    bindOrderCodePickerEvents();
    bindNavigationEvents();
    bindResponsiveLayout();
    bindCalendarEvents();
    bindWelcomeEvents();
    if (typeof bindComercialEvents === 'function') bindComercialEvents();
    bindGestaoEvents();
    if (typeof bindSystemSettingsEvents === 'function') bindSystemSettingsEvents();
    bindConversationsQueryEvents();
    bindCommercialApprovalQueryEvents();
    bindOrderEvents();
    bindOrderExportEvents();
    bindOrderProjectEvents();
    if (typeof bindOrderProjectDescriptiveModalEvents === 'function') {
        bindOrderProjectDescriptiveModalEvents();
    }
    if (typeof bindOrderProjectAppliancesModalEvents === 'function') {
        bindOrderProjectAppliancesModalEvents();
    }
    if (typeof bindExternalAssemblyInspectionEvents === 'function') bindExternalAssemblyInspectionEvents();
    bindProjectCharacteristicsEvents();
    if (typeof bindThirdPartyProjectTabEvents === 'function') {
        bindThirdPartyProjectTabEvents();
    }
    if (typeof bindThirdPartyProjectRevisionEvents === 'function') {
        bindThirdPartyProjectRevisionEvents();
    }
    if (typeof bindThirdPartyProjectObservationEvents === 'function') {
        bindThirdPartyProjectObservationEvents();
    }
    bindPreliminaryDesignEvents();
    bindMeasurementEvents();
    bindOrderProjectMontagemEvents();
    bindOrderProjectEntregaEvents();
    bindNomearEvents();
    bindImplementationEvents();
    if (typeof bindImplantacaoProjectLabelEvents === 'function') {
        bindImplantacaoProjectLabelEvents();
    }
    bindDetailingEvents();
    bindPurchaseEvents();
    bindPpcpEvents();
    bindConversationEvents();
    bindRequestActivityEvents();
    bindCommercialApprovalEvents();
    bindCommercialRevisionEvents();
    if (typeof bindTechnicalReviewerRevisionEvents === 'function') {
        bindTechnicalReviewerRevisionEvents();
    }
    bindPendenciasEvents();
    if (typeof bindProgramacoesEvents === 'function') bindProgramacoesEvents();
    if (typeof bindRequisicoesEvents === 'function') bindRequisicoesEvents();
    if (typeof bindExpedicaoEvents === 'function') bindExpedicaoEvents();
    if (typeof bindFabricaEvents === 'function') bindFabricaEvents();
    if (typeof bindExpedicaoRouteWizardEvents === 'function') bindExpedicaoRouteWizardEvents();
    if (typeof bindExpedicaoBoardingEvents === 'function') bindExpedicaoBoardingEvents();
    if (typeof bindExpedicaoUnloadingEvents === 'function') bindExpedicaoUnloadingEvents();
    if (typeof bindGestaoPurchaseReasonEvents === 'function') bindGestaoPurchaseReasonEvents();
    if (typeof bindGestaoWpsItemTypeEvents === 'function') bindGestaoWpsItemTypeEvents();
    if (typeof bindGestaoOrderProjectApplianceTypeEvents === 'function') {
        bindGestaoOrderProjectApplianceTypeEvents();
    }
    bindPesquisasEvents();
    if (typeof bindAcompanhamentoEvents === 'function') bindAcompanhamentoEvents();
    if (typeof bindView3dEvents === 'function') bindView3dEvents();
    bindUsersAdminEvents();
    if (typeof bindUserImpersonationEvents === 'function') {
        bindUserImpersonationEvents();
    }
}
