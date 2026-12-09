let fabricaBeneficiamentoEligibleProjects = [];
let fabricaBeneficiamentoScanner = null;
let fabricaBeneficiamentoScannerRunning = false;
let fabricaBeneficiamentoSelectedOrderId = null;

const fabricaBeneficiamentoOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('fabrica-beneficiamento')
    : null;

function setFabricaBeneficiamentoLoading(active, message = 'Processando...', status = 'loading') {
    fabricaBeneficiamentoOverlay?.setLoading(active, message, status);
}

function normalizeFabricaBeneficiamentoProjectCode(value) {
    return String(value || '').replace(/\D/g, '');
}

function resolveFabricaBeneficiamentoVendorUrl(fileName) {
    const bootstrap = document.querySelector('script[src*="bootstrap.js"]');
    const base = bootstrap?.src
        ? bootstrap.src.replace(/\/js\/bootstrap\.js(\?.*)?$/, '')
        : `${window.location.origin}${window.location.pathname.replace(/\/[^/]*$/, '')}`;
    const version = typeof APP_CACHE_VERSION !== 'undefined' ? APP_CACHE_VERSION : Date.now();
    return `${base}/js/vendor/${fileName}?v=${encodeURIComponent(version)}`;
}

async function loadFabricaBeneficiamentoHtml5Qrcode() {
    if (typeof Html5Qrcode !== 'undefined') return Html5Qrcode;
    if (window.__fabricaBeneficiamentoHtml5QrcodePromise) {
        return window.__fabricaBeneficiamentoHtml5QrcodePromise;
    }

    window.__fabricaBeneficiamentoHtml5QrcodePromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-fabrica-beneficiamento-html5-qrcode]');
        if (existing) {
            existing.addEventListener('load', () => resolve(window.Html5Qrcode), { once: true });
            existing.addEventListener('error', () => reject(new Error('Html5Qrcode')), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.dataset.fabricaBeneficiamentoHtml5Qrcode = '1';
        script.src = resolveFabricaBeneficiamentoVendorUrl('html5-qrcode.min.js');
        script.onload = () => resolve(window.Html5Qrcode);
        script.onerror = () => reject(new Error('Html5Qrcode'));
        document.head.appendChild(script);
    });

    return window.__fabricaBeneficiamentoHtml5QrcodePromise;
}

function getFabricaBeneficiamentoClientName(project) {
    const order = project?.order;
    if (typeof getOrderClientName === 'function' && order) {
        return getOrderClientName(order) || '—';
    }
    return order?.client?.name || '—';
}

function groupFabricaBeneficiamentoProjectsByOrder(projects = []) {
    const byOrder = new Map();
    (projects || []).forEach(project => {
        const orderId = Number(project.orderId || project.order?.id || 0);
        if (!orderId) return;
        if (!byOrder.has(orderId)) {
            byOrder.set(orderId, {
                orderId,
                orderCode: project.order?.orderCode || '—',
                clientName: getFabricaBeneficiamentoClientName(project),
                projects: []
            });
        }
        byOrder.get(orderId).projects.push(project);
    });

    return [...byOrder.values()].sort((a, b) =>
        String(a.orderCode).localeCompare(String(b.orderCode), 'pt-BR', { numeric: true })
    );
}

async function fetchFabricaBeneficiamentoEligibleProjects() {
    if (typeof getOrderProjectStatusIdByName !== 'function') return [];
    const statusId = await getOrderProjectStatusIdByName(ORDER_PROJECT_SUBSTATUS_EM_PRODUCAO_STATUS);
    if (!statusId) return [];

    const orderEmbed = typeof getSalesOrderMinimalEmbedSelect === 'function'
        ? getSalesOrderMinimalEmbedSelect()
        : 'id, orderCode, clientId, client:Client(name)';

    let { data: projects, error } = await supabaseClient
        .from('OrderProject')
        .select(`
            id, orderId, projectCode, name, statusId,
            projectStatus:OrderProjectStatus(id, name),
            order:salesOrders(${orderEmbed})
        `)
        .eq('statusId', statusId)
        .order('name', { ascending: true });

    if (error?.message?.includes('projectStatus')) {
        ({ data: projects, error } = await supabaseClient
            .from('OrderProject')
            .select(`
                id, orderId, projectCode, name, statusId,
                order:salesOrders(${orderEmbed})
            `)
            .eq('statusId', statusId)
            .order('name', { ascending: true }));
    }

    if (error) throw new Error(error.message);

    if (projects?.length && typeof attachOpenOrderProjectSubstatuses === 'function') {
        await attachOpenOrderProjectSubstatuses(projects);
    }

    return (projects || []).filter(project =>
        typeof isOrderProjectBeneficiamentoEligible === 'function'
        && isOrderProjectBeneficiamentoEligible(project)
    );
}

function renderFabricaBeneficiamentoPrimaryAction(project, { fullWidthClass = 'w-full' } = {}) {
    const projectId = Number(project.id);
    const canStartMontagem = typeof canStartMontagemInternaFromBeneficiamento === 'function'
        && canStartMontagemInternaFromBeneficiamento(project);
    const canAdvance = typeof canAdvanceOrderProjectProductionSubstatus === 'function'
        && canAdvanceOrderProjectProductionSubstatus(project);

    if (canStartMontagem) {
        return `
            <button type="button"
                class="fabrica-beneficiamento-start-montagem-btn mt-3 ${fullWidthClass} text-sm bg-orange-600 text-white px-4 py-3 rounded-xl font-bold min-h-[44px] touch-manipulation"
                data-project-id="${projectId}"
                data-project-name="${escapeHtml(project.name || '')}">
                Iniciar Mont. Int.
            </button>
        `;
    }
    if (canAdvance) {
        return `
            <button type="button"
                class="fabrica-beneficiamento-advance-btn mt-3 ${fullWidthClass} text-sm bg-slate-900 text-white px-4 py-3 rounded-xl font-bold min-h-[44px] touch-manipulation"
                data-project-id="${projectId}">
                Avançar SubStatus
            </button>
        `;
    }
    return '';
}

function bindFabricaBeneficiamentoProjectActions(container) {
    if (!container) return;
    container.querySelectorAll('.fabrica-beneficiamento-advance-btn').forEach(button => {
        button.addEventListener('click', () => {
            void handleFabricaBeneficiamentoAdvance(button.dataset.projectId);
        });
    });
    container.querySelectorAll('.fabrica-beneficiamento-start-montagem-btn').forEach(button => {
        button.addEventListener('click', () => {
            void handleFabricaBeneficiamentoStartMontagemInt(
                button.dataset.projectId,
                button.dataset.projectName || ''
            );
        });
    });
}

function renderFabricaBeneficiamentoProjectRow(project) {
    const substatusLabel = typeof getOrderProjectProductionSubstatusLabel === 'function'
        ? getOrderProjectProductionSubstatusLabel(project.productionSubstatusKind || project.productionSubstatusOpen?.kind)
        : '—';
    const actionHtml = renderFabricaBeneficiamentoPrimaryAction(project);

    return `
        <article class="fabrica-beneficiamento-project rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            data-project-id="${Number(project.id)}">
            <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0">
                    <p class="text-sm font-bold text-slate-900">${escapeHtml(project.name || 'Projeto')}</p>
                    <p class="text-[11px] text-slate-500 mt-0.5">
                        Pedido <span class="font-semibold text-slate-700">${escapeHtml(project.order?.orderCode || '—')}</span>
                        · ${escapeHtml(getFabricaBeneficiamentoClientName(project))}
                    </p>
                </div>
                <span class="inline-block text-[10px] px-2 py-0.5 rounded-lg font-semibold border border-amber-300/80 bg-amber-50 text-amber-900">
                    ${escapeHtml(substatusLabel)}
                </span>
            </div>
            ${actionHtml}
        </article>
    `;
}

function renderFabricaBeneficiamentoScanResult(project) {
    if (!project) return '';
    const substatusLabel = typeof getOrderProjectProductionSubstatusLabel === 'function'
        ? getOrderProjectProductionSubstatusLabel(project.productionSubstatusKind || project.productionSubstatusOpen?.kind)
        : '—';
    const actionHtml = renderFabricaBeneficiamentoPrimaryAction(project, { fullWidthClass: 'w-full min-h-[48px]' });

    return `
        <div class="fabrica-beneficiamento-scan-result rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
            <p class="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">Projeto identificado</p>
            <p class="text-sm font-bold text-slate-900">${escapeHtml(project.name || 'Projeto')}</p>
            <p class="text-xs text-slate-600">
                Pedido <strong>${escapeHtml(project.order?.orderCode || '—')}</strong>
                · ${escapeHtml(getFabricaBeneficiamentoClientName(project))}
            </p>
            <p class="text-xs text-slate-600">
                Substatus: <strong>${escapeHtml(substatusLabel)}</strong>
            </p>
            ${actionHtml || '<p class="text-xs text-amber-800">Projeto fora da etapa desta tela.</p>'}
        </div>
    `;
}

function renderFabricaBeneficiamentoDesktopPanel(ordersGrouped) {
    const options = ordersGrouped.map(order => `
        <option value="${Number(order.orderId)}"${Number(fabricaBeneficiamentoSelectedOrderId) === Number(order.orderId) ? ' selected' : ''}>
            ${escapeHtml(order.orderCode)} — ${escapeHtml(order.clientName)}
        </option>
    `).join('');

    const selectedOrder = ordersGrouped.find(item => Number(item.orderId) === Number(fabricaBeneficiamentoSelectedOrderId));
    const projectsHtml = selectedOrder
        ? selectedOrder.projects.map(renderFabricaBeneficiamentoProjectRow).join('')
        : '<p class="text-xs text-slate-400 text-center py-6">Selecione um pedido.</p>';

    return `
        <div class="fabrica-beneficiamento-desktop hidden lg:block space-y-4">
            <div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm max-w-xl">
                <label for="fabrica-beneficiamento-order-select" class="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Pedido</label>
                <select id="fabrica-beneficiamento-order-select"
                    class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-orange-600">
                    <option value="">Selecione...</option>
                    ${options}
                </select>
                <div class="mt-4 pt-4 border-t border-slate-100">
                    <label for="fabrica-beneficiamento-manual-code" class="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Código do projeto (QR)</label>
                    <div class="flex gap-2">
                        <input type="text" id="fabrica-beneficiamento-manual-code" inputmode="numeric" pattern="[0-9]*"
                            class="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                            placeholder="Código numérico">
                        <button type="button" id="fabrica-beneficiamento-manual-submit"
                            class="text-sm bg-white border border-slate-200 px-3 py-2 rounded-lg font-semibold">Buscar</button>
                    </div>
                </div>
            </div>
            <div id="fabrica-beneficiamento-desktop-result" class="hidden max-w-xl"></div>
            <div id="fabrica-beneficiamento-projects-list" class="grid gap-3 max-w-xl">
                ${projectsHtml}
            </div>
        </div>
    `;
}

function renderFabricaBeneficiamentoMobilePanel() {
    return `
        <div class="fabrica-beneficiamento-mobile lg:hidden space-y-4">
            <div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <p class="text-sm font-bold text-slate-900">Leitura de QR Code</p>
                <p class="text-[11px] text-slate-500 mt-1">O valor da etiqueta é o código numérico do projeto.</p>
                <button type="button" id="fabrica-beneficiamento-scan-btn"
                    class="mt-3 w-full text-sm bg-slate-900 text-white px-4 py-3.5 rounded-xl font-bold min-h-[48px] touch-manipulation">
                    Ler QR Code
                </button>
            </div>
            <div id="fabrica-beneficiamento-scan-result-wrap"></div>
        </div>
    `;
}

function renderFabricaBeneficiamentoPanel(mount, ordersGrouped) {
    const count = fabricaBeneficiamentoEligibleProjects.length;
    mount.innerHTML = `
        <header class="mb-4">
            <h1 class="text-lg font-bold text-slate-900">Beneficiamento</h1>
            <p class="text-xs text-slate-500 mt-1">
                Projetos em Em Produção com substatus Ag. Material, Beneficiamento ou Ag. Mont. Int.
                <span class="text-slate-700 font-medium">${count} projeto(s)</span>
            </p>
        </header>
        ${count
        ? `${renderFabricaBeneficiamentoMobilePanel()}${renderFabricaBeneficiamentoDesktopPanel(ordersGrouped)}`
        : '<p class="text-xs text-slate-400 text-center py-10">Nenhum projeto elegível no momento.</p>'}
    `;

    bindFabricaBeneficiamentoEvents(mount);
}

async function loadFabricaBeneficiamento(mount = document.getElementById('fabrica-content')) {
    if (!mount) return;
    mount.innerHTML = '<p class="text-xs text-slate-400 text-center py-10">Carregando...</p>';

    try {
        fabricaBeneficiamentoEligibleProjects = await fetchFabricaBeneficiamentoEligibleProjects();
        const ordersGrouped = groupFabricaBeneficiamentoProjectsByOrder(fabricaBeneficiamentoEligibleProjects);
        if (!fabricaBeneficiamentoSelectedOrderId && ordersGrouped.length) {
            fabricaBeneficiamentoSelectedOrderId = ordersGrouped[0].orderId;
        }
        renderFabricaBeneficiamentoPanel(mount, ordersGrouped);
    } catch (error) {
        mount.innerHTML = `<p class="text-xs text-red-600 text-center py-10">${escapeHtml(error.message || 'Erro ao carregar.')}</p>`;
    }
}

async function resolveFabricaBeneficiamentoProjectByCode(rawCode) {
    const projectCode = normalizeFabricaBeneficiamentoProjectCode(rawCode);
    if (!projectCode) {
        throw new Error('Informe o código do projeto.');
    }

    const fromCache = fabricaBeneficiamentoEligibleProjects.find(
        item => normalizeFabricaBeneficiamentoProjectCode(item.projectCode) === projectCode
    );
    if (fromCache) return fromCache;

    const orderEmbed = typeof getSalesOrderMinimalEmbedSelect === 'function'
        ? getSalesOrderMinimalEmbedSelect()
        : 'id, orderCode, clientId, client:Client(name)';

    const { data: project, error } = await supabaseClient
        .from('OrderProject')
        .select(`
            id, orderId, projectCode, name, statusId,
            projectStatus:OrderProjectStatus(id, name),
            order:salesOrders(${orderEmbed})
        `)
        .eq('projectCode', projectCode)
        .maybeSingle();

    if (error) throw new Error(error.message);
    if (!project) throw new Error('Projeto não encontrado para este código.');

    if (typeof attachOpenOrderProjectSubstatuses === 'function') {
        await attachOpenOrderProjectSubstatuses([project]);
    }

    if (!isOrderProjectBeneficiamentoEligible(project)) {
        throw new Error('Projeto fora de Em Produção (Ag. Material, Beneficiamento ou Ag. Mont. Int.).');
    }

    return project;
}

function showFabricaBeneficiamentoDesktopResult(project) {
    const wrap = document.getElementById('fabrica-beneficiamento-desktop-result');
    if (!wrap) return;
    wrap.classList.remove('hidden');
    wrap.innerHTML = renderFabricaBeneficiamentoScanResult(project);
    bindFabricaBeneficiamentoProjectActions(wrap);
}

async function handleFabricaBeneficiamentoStartMontagemInt(projectId, projectName = '') {
    const id = Number(projectId);
    if (!id) return;
    const fromList = fabricaBeneficiamentoEligibleProjects.find(item => Number(item.id) === id);
    const name = projectName?.trim() || fromList?.name || '';
    if (typeof openOrderProjectMontagemInicioModal !== 'function') {
        alertAppDialog('Módulo de montagem interna indisponível.');
        return;
    }
    await openOrderProjectMontagemInicioModal(id, name);
}

async function handleFabricaBeneficiamentoAdvance(projectId) {
    const id = Number(projectId);
    if (!id) return;

    try {
        setFabricaBeneficiamentoLoading(true, 'Avançando substatus...');
        if (typeof advanceOrderProjectProductionSubstatus !== 'function') {
            throw new Error('Módulo de substatus indisponível.');
        }
        await advanceOrderProjectProductionSubstatus(id);
        setFabricaBeneficiamentoLoading(true, 'Substatus atualizado.', 'success');
        await new Promise(resolve => setTimeout(resolve, 700));
        setFabricaBeneficiamentoLoading(false);
        await loadFabricaBeneficiamento();
    } catch (error) {
        setFabricaBeneficiamentoLoading(true, error.message || 'Não foi possível avançar.', 'error');
        await new Promise(resolve => setTimeout(resolve, 2200));
        setFabricaBeneficiamentoLoading(false);
    }
}

async function stopFabricaBeneficiamentoScanner() {
    if (!fabricaBeneficiamentoScanner || !fabricaBeneficiamentoScannerRunning) return;
    try {
        await fabricaBeneficiamentoScanner.stop();
    } catch (error) {
        console.warn('stopFabricaBeneficiamentoScanner:', error);
    }
    fabricaBeneficiamentoScannerRunning = false;
}

function closeFabricaBeneficiamentoScanModal() {
    void stopFabricaBeneficiamentoScanner();
    document.getElementById('fabrica-beneficiamento-scan-modal')?.classList.add('hidden');
    document.getElementById('fabrica-beneficiamento-scan-feedback')?.classList.add('hidden');
}

async function openFabricaBeneficiamentoScanner() {
    const modal = document.getElementById('fabrica-beneficiamento-scan-modal');
    const readerId = 'fabrica-beneficiamento-qr-reader';
    if (!modal) return;

    try {
        const Html5QrcodeCtor = await loadFabricaBeneficiamentoHtml5Qrcode();
        modal.classList.remove('hidden');

        if (!fabricaBeneficiamentoScanner) {
            fabricaBeneficiamentoScanner = new Html5QrcodeCtor(readerId);
        }

        if (fabricaBeneficiamentoScannerRunning) return;

        await fabricaBeneficiamentoScanner.start(
            { facingMode: 'environment' },
            {
                fps: 12,
                qrbox: { width: 260, height: 260 },
                formatsToSupport: typeof Html5QrcodeSupportedFormats !== 'undefined'
                    ? [Html5QrcodeSupportedFormats.QR_CODE]
                    : undefined
            },
            async decodedText => {
                await stopFabricaBeneficiamentoScanner();
                modal.classList.add('hidden');
                try {
                    const project = await resolveFabricaBeneficiamentoProjectByCode(decodedText);
                    const wrap = document.getElementById('fabrica-beneficiamento-scan-result-wrap');
                    if (wrap) {
                        wrap.innerHTML = renderFabricaBeneficiamentoScanResult(project);
                        bindFabricaBeneficiamentoProjectActions(wrap);
                    }
                } catch (error) {
                    const feedback = document.getElementById('fabrica-beneficiamento-scan-feedback');
                    if (feedback) {
                        feedback.textContent = error.message || 'Código inválido.';
                        feedback.className = 'mt-3 text-sm font-bold rounded-xl px-3 py-3 max-w-md w-full text-center bg-red-100 text-red-900';
                        feedback.classList.remove('hidden');
                        modal.classList.remove('hidden');
                    } else {
                        alertAppDialog(error.message || 'Código inválido.');
                    }
                }
            },
            () => {}
        );
        fabricaBeneficiamentoScannerRunning = true;
    } catch (error) {
        closeFabricaBeneficiamentoScanModal();
        alertAppDialog(error.message || 'Não foi possível abrir a câmera.');
    }
}

function bindFabricaBeneficiamentoEvents(mount) {
    mount.querySelector('#fabrica-beneficiamento-order-select')?.addEventListener('change', event => {
        fabricaBeneficiamentoSelectedOrderId = Number(event.target.value) || null;
        void loadFabricaBeneficiamento(mount);
    });

    mount.querySelector('#fabrica-beneficiamento-manual-submit')?.addEventListener('click', async () => {
        const input = mount.querySelector('#fabrica-beneficiamento-manual-code');
        try {
            const project = await resolveFabricaBeneficiamentoProjectByCode(input?.value);
            showFabricaBeneficiamentoDesktopResult(project);
            if (input) input.value = '';
        } catch (error) {
            alertAppDialog(error.message || 'Projeto não encontrado.');
        }
    });

    mount.querySelector('#fabrica-beneficiamento-scan-btn')?.addEventListener('click', () => {
        void openFabricaBeneficiamentoScanner();
    });

    bindFabricaBeneficiamentoProjectActions(mount);
}

window.loadFabricaBeneficiamento = loadFabricaBeneficiamento;
window.closeFabricaBeneficiamentoScanModal = closeFabricaBeneficiamentoScanModal;