const APP_CACHE_VERSION = '1.0.187';

const AUTH_PARTIALS = [
    'partials/login.html',
    'partials/register.html',
    'partials/forgot-password.html'
];

const DEFERRED_PARTIALS = [
    'partials/main-panel.html'
];

const MODALS_PARTIAL = 'partials/modals.html';

/** Scripts mínimos para exibir login e autenticar. */
const BOOTSTRAP_CORE_SCRIPTS = [
    'js/core/config.dev.js',
    'js/core/config.prod.js',
    'js/core/config.js',
    'js/core/utils.js',
    'js/core/utils-permissions.js',
    'js/core/dialog.js',
    'js/core/app-session-policy.js',
    'js/core/navigation.js',
    'js/core/auth.js',
    'js/core/main.js'
];

const SCRIPTS = [
    'js/core/config.dev.js',
    'js/core/config.prod.js',
    'js/core/config.js',
    'js/core/postgrest-embeds.js',
    'js/core/date-format.js',
    'js/core/status-badges.js',
    'js/core/query-filters.js',
    'js/core/utils-ui.js',
    'js/core/interactive-table.js',
    'js/core/utils-order-consultant.js',
    'js/core/utils-conversation-permissions.js',
    'js/core/utils-commercial-approval.js',
    'js/core/utils-sales-order.js',
    'js/core/utils-permissions.js',
    'js/core/utils-order-project.js',
    'js/core/order-project-aggregator.js',
    'js/core/order-project-substatus.js',
    'js/core/order-project-status-cache.js',
    'js/core/order-project-status-forecast.js',
    'js/core/revision-core.js',
    'js/core/utils.js',
    'js/core/cabinet-maker.js',
    'js/core/factory-employee.js',
    'js/core/attachment-lightbox.js',
    'js/core/dialog.js',
    'js/core/order-code-picker.js',
    'js/core/order-search-combobox.js',
    'js/core/navigation.js',
    'js/core/responsive.js',
    'js/core/mobile-menu.js',
    'js/core/calendar-colors.js',
    'js/core/calendar.js',
    'js/core/calendar-google-sync.js',
    'js/core/drive-files.js',
    'js/core/matrix-rooms-config.js',
    'js/core/matrix-messaging.js',
    'js/core/matrix-mention-targets.js',
    'js/core/matrix-room-notifier.js',
    'js/core/matrix-revision-notifications.js',
    'js/core/matrix-project-notifications.js',
    'js/core/matrix-compras-notifications.js',
    'js/core/matrix-coordination-notifications.js',
    'js/core/matrix-wps-item-notifications.js',
    'js/core/matrix-detailing-notifications.js',
    'js/core/matrix-expedition-notifications.js',
    'js/core/welcome.js',
    'js/comercial/comercial.js',
    'js/comercial/comercial-commissions.js',
    'js/comercial/comercial-funnel.js',
    'js/comercial/comercial-deal-panel.js',
    'js/comercial/comercial-deal-celebration.js',
    'js/comercial/comercial-activities.js',
    'js/comercial/comercial-today.js',
    'js/comercial/comercial-panel.js',
    'js/conversations/conversations-query.js',
    'js/admin/users-admin.js',
    'js/admin/user-impersonation.js',
    'js/gestao/gestao.js',
    'js/gestao/gestao-project-view.js',
    'js/gestao/gestao-phases.js',
    'js/gestao/gestao-orders.js',
    'js/gestao/gestao-sale-value-visibility.js',
    'js/gestao/gestao-order-descriptive.js',
    'js/gestao/gestao-import.js',
    'js/gestao/gestao-kanban.js',
    'js/gestao/gestao-order-schedule.js',
    'js/gestao/gestao-project-scheduling.js',
    'js/gestao/gestao-cadastros-catalog.js',
    'js/gestao/gestao-cadastros-status-people.js',
    'js/gestao/gestao-cadastros-factory.js',
    'js/gestao/gestao-cadastros-woodwork-checklist.js',
    'js/gestao/gestao-cadastros-purchase-types.js',
    'js/gestao/gestao-cadastros-appliance-types.js',
    'js/gestao/gestao-purchase-reasons.js',
    'js/gestao/gestao-wps-item-types.js',
    'js/gestao/gestao-cadastros-calendar-types.js',
    'js/gestao/gestao-cadastros-addr.js',
    'js/gestao/gestao-cadastros-deal-stages.js',
    'js/gestao/gestao-cadastros-lost-reasons.js',
    'js/gestao/gestao-cadastros-architects.js',
    'js/gestao/gestao-cadastros-contacts.js',
    'js/gestao/gestao-alterar-status-projeto.js',
    'js/gestao/gestao-alterar-status-terceiros.js',
    'js/gestao/gestao-alterar-status-part-request.js',
    'js/gestao/gestao-agrupar-projetos.js',
    'js/gestao/gestao-create-detailing.js',
    'js/gestao/gestao-cancel-detailing.js',
    'js/gestao/gestao-control-panel.js',
    'js/gestao/gestao-dashboard.js',
    'js/gestao/gestao-relatorios.js',
    'js/gestao/gestao-programacao-producao.js',
    'js/gestao/gestao-performance.js',
    'js/performance/performance-nav.js',
    'js/performance/performance-projeto.js',
    'js/gestao/gestao-commercial-finance-model.js',
    'js/gestao/gestao-commercial-finance.js',
    'js/gestao/gestao-commercial-finance-delivery-bonus.js',
    'js/gestao/gestao-montagem-programacao-shared.js',
    'js/gestao/gestao-montagem-programacao-data.js',
    'js/performance/performance-montagem-externa.js',
    'js/gestao/gestao-montagem-programacao-calendar.js',
    'js/gestao/gestao-montagem-programacao-form.js',
    'js/gestao/gestao-montagem-programacao-shell.js',
    'js/orders/nomear.js',
    'js/orders/projeto-tecnico.js',
    'js/core/scannable-tracking-code.js',
    'js/orders/purchase.js',
    'js/orders/implementation.js',
    'js/orders/implementation-project-label.js',
    'js/orders/implementation-list-upload.js',
    'js/orders/detailing.js',
    'js/orders/detailing-drive.js',
    'js/orders/implementation-detailing-upload.js',
    'js/pendencias/pendencias-core.js',
    'js/pendencias/pendencias-designer-technical-project.js',
    'js/pendencias/pendencias-third-party.js',
    'js/pendencias/pendencias-projetista-flows.js',
    'js/pendencias/pendencias-revisor.js',
    'js/pendencias/pendencias-designer-measurement.js',
    'js/pendencias/pendencias-operacional.js',
    'js/pendencias/pendencias-detailing.js',
    'js/pendencias/pendencias-gestor-expedicao.js',
    'js/pendencias/pendencias-gestor-montagem-externa.js',
    'js/pendencias/pendencias-comercial.js',
    'js/pendencias/pendencias-gestor-comercial-consultor.js',
    'js/pendencias/pendencias-gestor-entrega-tecnica.js',
    'js/pendencias/pendencias-purchases.js',
    'js/pendencias/pendencias-assistance.js',
    'js/pendencias/pendencias-wps-item-registration.js',
    'js/pendencias/pendencias-overview.js',
    'js/core/browser-pendencias-notifications.js',
    'js/programacoes/programacoes-core.js',
    'js/requisicoes/requisicoes-core.js',
    'js/requisicoes/requisicoes-projects.js',
    'js/requisicoes/requisicoes-purchases.js',
    'js/requisicoes/requisicoes-wps-item-registration.js',
    'js/requisicoes/requisicoes-construction.js',
    'js/requisicoes/requisicoes-parts.js',
    'js/programacoes/programacoes-mobile-ui.js',
    'js/requisicoes/requisicoes-assistance.js',
    'js/expedicao/expedicao-core.js',
    'js/fabrica/fabrica-core.js',
    'js/fabrica/fabrica-beneficiamento.js',
    'js/expedicao/expedicao-fueling.js',
    'js/expedicao/expedicao-entities.js',
    'js/pendencias/pendencias-fabrica-rota.js',
    'js/pendencias/pendencias-fabrica-ag-lib-medicao.js',
    'js/expedicao/expedicao-pickup.js',
    'js/expedicao/expedicao-pickers.js',
    'js/expedicao/expedicao-directions.js',
    'js/expedicao/expedicao-labels.js',
    'js/requisicoes/requisicoes-parts-drawio.js',
    'js/expedicao/expedicao-route.js',
    'js/expedicao/expedicao-route-wizard.js',
    'js/expedicao/expedicao-boarding.js',
    'js/expedicao/expedicao-unloading.js',
    'js/programacoes/programacoes-projects.js',
    'js/programacoes/programacoes-deliveries.js',
    'js/pesquisas/pesquisas-core.js',
    'js/pesquisas/pesquisas-revisions-query.js',
    'js/pesquisas/pesquisas-requests-query.js',
    'js/pesquisas/pesquisas-purchases-query.js',
    'js/pesquisas/pesquisas-detailing-query.js',
    'js/acompanhamento/acompanhamento-constants.js',
    'js/acompanhamento/acompanhamento-store.js',
    'js/acompanhamento/acompanhamento-entities.js',
    'js/acompanhamento/acompanhamento-core.js',
    'js/view3d/view3d.js',
    'js/core/activity-log.js',
    'js/admin/system-settings.js',
    'js/admin/activity-log-admin.js',
    'js/admin/matrix-test-admin.js',
    'js/admin/barcode-test-settings.js',
    'js/admin/import-pedido-settings.js',
    'js/admin/addr-label-settings.js',
    'js/core/auth.js',
    'js/orders/orders.js',
    'js/orders/order-projects.js',
    'js/orders/project-characteristics.js',
    'js/orders/third-party-project.js',
    'js/orders/third-party-project-revision-attachments.js',
    'js/orders/third-party-project-revision.js',
    'js/orders/third-party-project-tab.js',
    'js/orders/third-party-project-drive-detail.js',
    'js/orders/third-party-procurement-approval-modal.js',
    'js/orders/third-party-project-observation.js',
    'js/orders/preliminary-design.js',
    'js/orders/preliminary-design-structure.js',
    'js/orders/preliminary-design-modal-core.js',
    'js/orders/preliminary-design-modal-return.js',
    'js/orders/preliminary-design-modal-persist.js',
    'js/orders/preliminary-design-modal-approve.js',
    'js/orders/preliminary-design-conference-requests.js',
    'js/orders/preliminary-design-tab.js',
    'js/orders/preliminary-design-exports.js',
    'js/orders/measurement.js',
    'js/orders/order-project-montagem.js',
    'js/orders/order-project-montagem-substatus.js',
    'js/orders/order-project-montagem-externa-substatus.js',
    'js/orders/woodwork-quality-checklist.js',
    'js/orders/external-assembly-inspection.js',
    'js/orders/order-project-entrega.js',
    'js/orders/ppcp.js',
    'js/orders/project-reviewer.js',
    'js/orders/technical-reviewer-revision.js',
    'js/orders/order-project-actions.js',
    'js/orders/order-project-descriptive.js',
    'js/orders/order-project-appliances.js',
    'js/core/app-error-log.js',
    'js/core/notifications-templates.js',
    'js/core/notifications-recipients.js',
    'js/core/notifications-project-status-rules.js',
    'js/core/notifications-dispatch.js',
    'js/conversations/request-activities.js',
    'js/conversations/request-attachments.js',
    'js/conversations/conversations.js',
    'js/commercial/commercial-approval.js',
    'js/commercial/project-workflow.js',
    'js/commercial/commercial-revision.js',
    'js/commercial/revision-activity-attachments.js',
    'js/commercial/commercial-approval-query.js',
    'js/orders/order-export.js',
    'js/core/main.js'
];

const BOOTSTRAP_CORE_SCRIPT_SET = new Set(BOOTSTRAP_CORE_SCRIPTS);
const APP_SCRIPTS = SCRIPTS.filter(src => !BOOTSTRAP_CORE_SCRIPT_SET.has(src));

let appShellLoadPromise = null;
let appShellLoaded = false;
let deferredPartialsLoaded = false;
let modalsPartialLoaded = false;

function appendScriptSource(src, source) {
    const script = document.createElement('script');
    const sourceUrl = `${src}?v=${APP_CACHE_VERSION}`;
    script.textContent = `${source}\n//# sourceURL=${sourceUrl}\n`;
    script.dataset.appScript = src;
    document.body.appendChild(script);
}

async function fetchScriptSource(src) {
    const url = `${src}?v=${APP_CACHE_VERSION}`;
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Falha ao carregar ${src}`);
    }
    return response.text();
}

async function fetchPartial(url) {
    const response = await fetch(`${url}?v=${APP_CACHE_VERSION}`);
    if (!response.ok) throw new Error(`Falha ao carregar ${url}`);
    return response.text();
}

/**
 * Baixa todos os scripts em paralelo e executa na ordem (globals dependem da sequência).
 * Na primeira visita evita centenas de round-trips HTTP em série.
 */
async function loadScriptsSequential(scripts, onProgress) {
    if (!scripts?.length) return;

    const sources = await Promise.all(scripts.map(src => fetchScriptSource(src)));

    for (let index = 0; index < scripts.length; index++) {
        appendScriptSource(scripts[index], sources[index]);
        if (typeof onProgress === 'function') {
            onProgress(index + 1, scripts.length, scripts[index]);
        }
    }
}

async function loadAppVersion() {
    const els = document.querySelectorAll('#app-version, #login-app-version, #app-mobile-menu-version');
    if (!els.length) return;

    let version = APP_CACHE_VERSION;
    try {
        const response = await fetch(`VERSION?${Date.now()}`);
        if (response.ok) {
            const text = (await response.text()).trim();
            if (text) version = text;
        }
    } catch (error) {
        console.warn('loadAppVersion:', error);
    }

    if (!version) return;

    els.forEach(el => {
        el.textContent = el.id === 'app-version' ? ` v${version}` : `v${version}`;
        if (el.id === 'app-mobile-menu-version') {
            el.classList.remove('hidden');
        }
    });
}

async function appendPartials(mount, urls) {
    const htmlParts = await Promise.all(urls.map(fetchPartial));
    mount.insertAdjacentHTML('beforeend', htmlParts.join('\n'));
}

async function ensureModalsPartial(mount) {
    if (modalsPartialLoaded) return;
    const html = await fetchPartial(MODALS_PARTIAL);
    mount.insertAdjacentHTML('beforeend', html);
    modalsPartialLoaded = true;
}

async function ensureDeferredPartials(mount) {
    if (deferredPartialsLoaded) return;
    await appendPartials(mount, DEFERRED_PARTIALS);
    deferredPartialsLoaded = true;
    await loadAppVersion();
}

function updateAppShellLoadProgress(done, total) {
    const detailEl = document.getElementById('app-session-loading-detail');
    if (!detailEl || !total) return;
    detailEl.textContent = `Módulos ${done}/${total}`;
}

async function loadAppShell(mount) {
    await ensureDeferredPartials(mount);
    await loadScriptsSequential(APP_SCRIPTS, updateAppShellLoadProgress);
    if (typeof initAppEvents === 'function') {
        initAppEvents();
    }
    appShellLoaded = true;
}

function ensureAppScriptsLoaded() {
    if (appShellLoaded) return Promise.resolve();
    if (!appShellLoadPromise) {
        const mount = document.getElementById('app-root');
        appShellLoadPromise = loadAppShell(mount).catch(error => {
            appShellLoadPromise = null;
            throw error;
        });
    }
    return appShellLoadPromise;
}

window.ensureAppScriptsLoaded = ensureAppScriptsLoaded;

function shouldShowLoginScreen() {
    if (typeof enterAppInProgress !== 'undefined' && enterAppInProgress) {
        return false;
    }
    return true;
}

async function bootstrap() {
    const mount = document.getElementById('app-root');

    try {
        const authHtmlParts = await Promise.all(AUTH_PARTIALS.map(fetchPartial));
        mount.innerHTML = authHtmlParts.join('\n');
        await loadAppVersion();

        const modalsPromise = ensureModalsPartial(mount);

        await loadScriptsSequential(BOOTSTRAP_CORE_SCRIPTS);
        await modalsPromise;

        initAuthShellEvents();

        if (typeof scrubFgpRefreshFromBrowserUrl === 'function') {
            scrubFgpRefreshFromBrowserUrl();
        }

        if (typeof handleAuthCallbackFromUrl === 'function') {
            await handleAuthCallbackFromUrl();
        }

        const recoveryFlow = (typeof passwordRecoveryPending !== 'undefined' && passwordRecoveryPending)
            || (typeof isPasswordRecoveryRedirect === 'function' && isPasswordRecoveryRedirect());

        let { data: { session } } = await supabaseClient.auth.getSession();
        if (recoveryFlow && !session?.user) {
            await new Promise(resolve => setTimeout(resolve, 150));
            ({ data: { session } } = await supabaseClient.auth.getSession());
        }

        if (recoveryFlow) {
            passwordRecoveryPending = true;
            if (session?.user && typeof beginPasswordRecovery === 'function') {
                beginPasswordRecovery();
            } else if (shouldShowLoginScreen()) {
                showLoginScreen();
                if (typeof alertAppDialog === 'function') {
                    alertAppDialog(
                        'Não foi possível validar o link de recuperação. Solicite um novo e-mail de redefinição de senha.',
                        { variant: 'warning', title: 'Link inválido ou expirado' }
                    );
                }
            }
            return;
        }

        if (!session?.user && shouldShowLoginScreen()) {
            showLoginScreen();
        } else if (session?.user) {
            const mayContinue = typeof enforceAppSessionPolicyOnBootstrap === 'function'
                ? await enforceAppSessionPolicyOnBootstrap(session)
                : true;
            if (!mayContinue) {
                if (typeof showLoginScreen === 'function') showLoginScreen();
                return;
            }

            // Sessão ativa: pré-carrega o app em paralelo com o fluxo de auth (enterApp reutiliza a mesma promise).
            ensureAppScriptsLoaded().catch(error => {
                console.error('loadAppShell:', error);
            });
        }
    } catch (error) {
        console.error('bootstrap:', error);
        mount.innerHTML = `
            <div class="min-h-screen flex items-center justify-center p-6">
                <div class="bg-white border border-red-200 rounded-xl p-6 max-w-md text-center space-y-2">
                    <p class="text-sm font-semibold text-red-700">Erro ao carregar a aplicação</p>
                    <p class="text-xs text-slate-500">${error.message}</p>
                    <p class="text-xs text-slate-400">Execute com um servidor local, por exemplo: <code>npx serve .</code></p>
                </div>
            </div>
        `;
    }
}

bootstrap();
