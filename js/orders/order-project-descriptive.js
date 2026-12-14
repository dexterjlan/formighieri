const orderProjectDescriptiveState = {
    orderProjectId: null,
    orderId: null,
    projectName: '',
    designerId: null,
    initialHtml: '',
    canEdit: false
};

const ORDER_PROJECT_DESCRIPTIVE_QUILL_VERSION = '1.3.7';

let orderProjectDescriptiveQuillLoadPromise = null;
let orderProjectDescriptiveQuill = null;

const orderProjectDescriptiveOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('order-project-descriptive', {
        closeButtonSelector: '#btn-close-order-project-descriptive',
        disableElementIds: [
            'btn-close-order-project-descriptive',
            'btn-order-project-descriptive-save',
            'btn-order-project-descriptive-history'
        ]
    })
    : null;

function setOrderProjectDescriptiveLoading(active, message = 'Processando...', status = 'loading') {
    orderProjectDescriptiveOverlay?.setLoading(active, message, status);
    if (orderProjectDescriptiveQuill) {
        orderProjectDescriptiveQuill.enable(!active);
    }
}

function loadOrderProjectDescriptiveQuillAssets() {
    if (window.Quill) {
        return Promise.resolve(window.Quill);
    }
    if (orderProjectDescriptiveQuillLoadPromise) {
        return orderProjectDescriptiveQuillLoadPromise;
    }

    orderProjectDescriptiveQuillLoadPromise = new Promise((resolve, reject) => {
        const cacheBust = typeof APP_CACHE_VERSION !== 'undefined' ? APP_CACHE_VERSION : ORDER_PROJECT_DESCRIPTIVE_QUILL_VERSION;

        if (!document.getElementById('order-project-descriptive-quill-css')) {
            const link = document.createElement('link');
            link.id = 'order-project-descriptive-quill-css';
            link.rel = 'stylesheet';
            link.href = `https://cdn.jsdelivr.net/npm/quill@${ORDER_PROJECT_DESCRIPTIVE_QUILL_VERSION}/dist/quill.snow.css?v=${cacheBust}`;
            document.head.appendChild(link);
        }

        const script = document.createElement('script');
        script.src = `https://cdn.jsdelivr.net/npm/quill@${ORDER_PROJECT_DESCRIPTIVE_QUILL_VERSION}/dist/quill.min.js?v=${cacheBust}`;
        script.async = true;
        script.onload = () => resolve(window.Quill);
        script.onerror = () => reject(new Error('Não foi possível carregar o editor de texto.'));
        document.head.appendChild(script);
    });

    return orderProjectDescriptiveQuillLoadPromise;
}

async function ensureOrderProjectDescriptiveQuill() {
    const Quill = await loadOrderProjectDescriptiveQuillAssets();
    const host = document.getElementById('order-project-descriptive-editor');
    if (!host) return null;
    if (orderProjectDescriptiveQuill) return orderProjectDescriptiveQuill;

    orderProjectDescriptiveQuill = new Quill(host, {
        theme: 'snow',
        placeholder: 'Descreva o projeto para o projetista…',
        modules: {
            toolbar: [
                [{ header: [1, 2, 3, false] }],
                ['bold', 'italic', 'underline'],
                [{ color: [] }, { background: [] }],
                [{ list: 'ordered' }, { list: 'bullet' }],
                [{ align: [] }],
                ['clean']
            ]
        }
    });

    return orderProjectDescriptiveQuill;
}

function setOrderProjectDescriptiveEditorHtml(html) {
    const quill = orderProjectDescriptiveQuill;
    if (!quill) return;

    const normalized = String(html || '').trim();
    quill.setText('');
    if (!normalized) return;

    quill.clipboard.dangerouslyPasteHTML(normalized);
}

function getOrderProjectDescriptiveEditorHtml() {
    if (!orderProjectDescriptiveQuill) return '';
    const html = orderProjectDescriptiveQuill.root.innerHTML || '';
    if (html === '<p><br></p>') return '';
    return html;
}

function resolveOrderRecordForProjectCommercialAccess(orderId) {
    const normalizedId = Number(orderId || activeOrderId);
    if (!normalizedId) return null;
    if (typeof ordersCache !== 'undefined' && Array.isArray(ordersCache)) {
        return ordersCache.find(item => Number(item.id) === normalizedId) || null;
    }
    return null;
}

function renderOrderProjectDescriptiveApplianceButtonsHtml(project, orderId = null, hideActions = false) {
    if (hideActions || !project?.id || !currentUser) {
        return '';
    }

    const projectId = Number(project?.id);
    if (!projectId) return '';

    const projectName = escapeHtml(project.name || '');
    const buttonClass = 'order-project-action-btn text-[10px] px-2 py-0.5 rounded-md font-medium whitespace-nowrap bg-slate-600 text-white hover:bg-slate-700';

    return `
        <button type="button" class="${buttonClass}"
            data-action="project-descriptive" data-project-id="${projectId}" data-project-name="${projectName}">
            Descritivo
        </button>
        <button type="button" class="${buttonClass}"
            data-action="project-appliances" data-project-id="${projectId}" data-project-name="${projectName}">
            Eletros
        </button>
    `;
}

function canEditOrderProjectDescriptiveAndAppliances(project, orderId = null) {
    if (!project?.id || !currentUser) return false;
    if (typeof isAdmin === 'function' && isAdmin()) return true;
    if (typeof isGestorComercial === 'function' && isGestorComercial()) return true;
    if (currentUser.role !== 'Consultor') return false;

    const order = resolveOrderRecordForProjectCommercialAccess(orderId || project.orderId);
    return typeof isCurrentUserOrderConsultor === 'function'
        && isCurrentUserOrderConsultor(
            typeof getOrderConsultantNameFromRecord === 'function'
                ? getOrderConsultantNameFromRecord(order)
                : '',
            order?.consultantUserId || order?.consultor?.id
        );
}

function canAccessOrderProjectDescriptiveAndAppliances(project, orderId = null) {
    return canEditOrderProjectDescriptiveAndAppliances(project, orderId);
}

function setOrderProjectDescriptiveModalEditMode(canEdit) {
    orderProjectDescriptiveState.canEdit = Boolean(canEdit);

    document.getElementById('btn-order-project-descriptive-save')?.classList.toggle('hidden', !canEdit);
    document.getElementById('order-project-descriptive-edit-hint')?.classList.toggle('hidden', !canEdit);

    const editorWrap = document.getElementById('order-project-descriptive-editor-wrap');
    editorWrap?.classList.toggle('order-project-descriptive-quill--readonly', !canEdit);

    if (orderProjectDescriptiveQuill) {
        orderProjectDescriptiveQuill.enable(canEdit);
    }

    const cancelBtn = document.getElementById('btn-order-project-descriptive-cancel');
    if (cancelBtn) cancelBtn.textContent = canEdit ? 'Cancelar' : 'Fechar';
}

function isOrderProjectDescriptiveTableMissingError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('orderprojectdescriptive');
}

function sanitizeOrderProjectDescriptiveHtml(html) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = String(html || '');
    wrapper.querySelectorAll('script, iframe, object, embed, link, style').forEach(node => node.remove());
    wrapper.querySelectorAll('*').forEach(node => {
        [...node.attributes].forEach(attr => {
            if (attr.name.toLowerCase().startsWith('on')) {
                node.removeAttribute(attr.name);
            }
        });
    });
    return wrapper.innerHTML.trim();
}

async function fetchOrderProjectDescriptiveRecord(orderProjectId) {
    const projectId = Number(orderProjectId);
    if (!projectId) return null;

    const { data, error } = await supabaseClient
        .from('OrderProjectDescriptive')
        .select('orderProjectId, htmlContent, updatedAt, updatedById')
        .eq('orderProjectId', projectId)
        .maybeSingle();

    if (error) {
        if (isOrderProjectDescriptiveTableMissingError(error)) return null;
        throw error;
    }
    return data;
}

async function fetchOrderProjectDescriptiveHistory(orderProjectId, limit = 30) {
    const projectId = Number(orderProjectId);
    if (!projectId) return [];

    const { data, error } = await supabaseClient
        .from('OrderProjectDescriptiveHistory')
        .select(`
            id,
            orderProjectId,
            htmlContent,
            changedAt,
            changedBy:appUsers!OrderProjectDescriptiveHistory_changedById_fkey(id, name)
        `)
        .eq('orderProjectId', projectId)
        .order('changedAt', { ascending: false })
        .limit(limit);

    if (error) {
        if (String(error.message || '').includes('OrderProjectDescriptiveHistory')) return [];
        throw error;
    }
    return data || [];
}

async function fetchOrderProjectDescriptiveContext(projectId) {
    const { data, error } = await supabaseClient
        .from('OrderProject')
        .select(`
            id,
            orderId,
            name,
            projectCode,
            designerId,
            order:salesOrders(orderCode, consultantUserId, consultor:appUsers!consultantUserId(id, name))
        `)
        .eq('id', projectId)
        .maybeSingle();

    if (error) throw error;
    return data;
}

async function notifyOrderProjectDescriptiveUpdatedToDesigner(options = {}) {
    const designerId = Number(options.designerId);
    const orderId = Number(options.orderId);
    const orderProjectId = Number(options.orderProjectId);
    if (!designerId || !orderId || !orderProjectId) return;

    if (typeof notifyMatrixOrderProjectDescriptiveUpdated === 'function') {
        try {
            await notifyMatrixOrderProjectDescriptiveUpdated(options);
        } catch (error) {
            console.warn('notifyMatrixOrderProjectDescriptiveUpdated:', error);
        }
    }

    if (typeof notifyOrderProjectDescriptiveUpdatedEmail === 'function') {
        try {
            await notifyOrderProjectDescriptiveUpdatedEmail(options);
        } catch (error) {
            console.warn('notifyOrderProjectDescriptiveUpdatedEmail:', error);
        }
    }
}

async function saveOrderProjectDescriptive() {
    const projectId = Number(orderProjectDescriptiveState.orderProjectId);
    if (!projectId) return;
    if (!orderProjectDescriptiveState.canEdit) return;

    const htmlContent = sanitizeOrderProjectDescriptiveHtml(getOrderProjectDescriptiveEditorHtml());
    const previousHtml = orderProjectDescriptiveState.initialHtml || '';
    const changed = htmlContent !== previousHtml;

    if (!changed) {
        toggleModal('order-project-descriptive-modal', false);
        return;
    }

    const now = new Date().toISOString();
    const userId = currentUser?.id || null;

    try {
        setOrderProjectDescriptiveLoading(true, 'Salvando descritivo...');

        const { error: upsertError } = await supabaseClient
            .from('OrderProjectDescriptive')
            .upsert({
                orderProjectId: projectId,
                htmlContent,
                updatedAt: now,
                updatedById: userId
            }, { onConflict: 'orderProjectId' });

        if (upsertError) {
            if (isOrderProjectDescriptiveTableMissingError(upsertError)) {
                throw new Error('Execute supabase/feats/order-project-descriptive-and-appliances.sql no Supabase.');
            }
            throw upsertError;
        }

        const { error: historyError } = await supabaseClient
            .from('OrderProjectDescriptiveHistory')
            .insert({
                orderProjectId: projectId,
                htmlContent,
                changedAt: now,
                changedById: userId
            });

        if (historyError && !String(historyError.message || '').includes('OrderProjectDescriptiveHistory')) {
            throw historyError;
        }

        if (orderProjectDescriptiveState.designerId) {
            await notifyOrderProjectDescriptiveUpdatedToDesigner({
                orderId: orderProjectDescriptiveState.orderId,
                orderProjectId: projectId,
                designerId: orderProjectDescriptiveState.designerId,
                projectName: orderProjectDescriptiveState.projectName
            });
        }

        orderProjectDescriptiveState.initialHtml = htmlContent;
        setOrderProjectDescriptiveLoading(true, 'Descritivo salvo!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
        toggleModal('order-project-descriptive-modal', false);
    } catch (error) {
        setOrderProjectDescriptiveLoading(true, error.message || 'Erro ao salvar.', 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        alertAppDialog(error.message || 'Erro ao salvar descritivo.', { variant: 'warning', title: 'Aviso' });
    } finally {
        setOrderProjectDescriptiveLoading(false);
    }
}

function renderOrderProjectDescriptiveHistoryList(entries = []) {
    const listEl = document.getElementById('order-project-descriptive-history-list');
    if (!listEl) return;

    if (!entries.length) {
        listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Nenhuma alteração registrada.</p>';
        return;
    }

    listEl.innerHTML = entries.map(entry => {
        const when = entry.changedAt && typeof formatGestaoDateTime === 'function'
            ? formatGestaoDateTime(entry.changedAt)
            : (entry.changedAt || '—');
        const who = entry.changedBy?.name || '—';
        const preview = String(entry.htmlContent || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const short = preview.length > 140 ? `${preview.slice(0, 140)}…` : preview;
        return `
            <div class="border border-slate-100 rounded-lg p-3 bg-slate-50/50 space-y-1">
                <div class="text-[10px] text-slate-500">${escapeHtml(when)} · ${escapeHtml(who)}</div>
                <div class="text-xs text-slate-700">${escapeHtml(short || '—')}</div>
            </div>
        `;
    }).join('');
}

async function openOrderProjectDescriptiveHistoryModal() {
    const projectId = Number(orderProjectDescriptiveState.orderProjectId);
    if (!projectId) return;

    const listEl = document.getElementById('order-project-descriptive-history-list');
    if (listEl) listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Carregando...</p>';
    toggleModal('order-project-descriptive-history-modal', true);

    try {
        const entries = await fetchOrderProjectDescriptiveHistory(projectId);
        renderOrderProjectDescriptiveHistoryList(entries);
    } catch (error) {
        if (listEl) {
            listEl.innerHTML = `<p class="text-xs text-red-500 text-center py-6">${escapeHtml(error.message)}</p>`;
        }
    }
}

async function openOrderProjectDescriptiveModal(projectId, projectName = '', options = {}) {
    const normalizedId = Number(projectId);
    if (!normalizedId) return;
    const forceReadOnly = options.forceReadOnly === true;

    let project = (typeof orderProjectsCache !== 'undefined' ? orderProjectsCache : [])
        .find(item => Number(item.id) === normalizedId);

    if (!project?.orderId) {
        project = await fetchOrderProjectDescriptiveContext(normalizedId);
    }

    if (!project) {
        alertAppDialog('Projeto não encontrado.');
        return;
    }

    if (!currentUser) {
        alertAppDialog('Faça login para visualizar o descritivo.');
        return;
    }

    const canEdit = forceReadOnly
        ? false
        : canEditOrderProjectDescriptiveAndAppliances(project, project.orderId);

    orderProjectDescriptiveState.orderProjectId = normalizedId;
    orderProjectDescriptiveState.canEdit = canEdit;
    orderProjectDescriptiveState.orderId = Number(project.orderId);
    orderProjectDescriptiveState.projectName = projectName || project.name || 'Projeto';
    orderProjectDescriptiveState.designerId = Number(project.designerId) || null;

    const titleEl = document.getElementById('order-project-descriptive-modal-title');
    const subtitleEl = document.getElementById('order-project-descriptive-modal-subtitle');
    if (titleEl) {
        titleEl.textContent = canEdit ? 'Descritivo do projeto' : 'Descritivo do projeto (leitura)';
    }
    if (subtitleEl) {
        subtitleEl.textContent = orderProjectDescriptiveState.projectName;
    }

    setOrderProjectDescriptiveLoading(true, 'Carregando...');
    try {
        await ensureOrderProjectDescriptiveQuill();
        setOrderProjectDescriptiveEditorHtml('');

        const record = await fetchOrderProjectDescriptiveRecord(normalizedId);
        const html = record?.htmlContent || '';
        orderProjectDescriptiveState.initialHtml = sanitizeOrderProjectDescriptiveHtml(html);
        setOrderProjectDescriptiveEditorHtml(orderProjectDescriptiveState.initialHtml);
        setOrderProjectDescriptiveModalEditMode(canEdit);
        toggleModal('order-project-descriptive-modal', true);
    } catch (error) {
        alertAppDialog(error.message || 'Não foi possível carregar o descritivo.');
    } finally {
        setOrderProjectDescriptiveLoading(false);
    }
}

function bindOrderProjectDescriptiveModalEvents() {
    document.getElementById('btn-close-order-project-descriptive')?.addEventListener('click', () => {
        toggleModal('order-project-descriptive-modal', false);
    });
    document.getElementById('btn-order-project-descriptive-cancel')?.addEventListener('click', () => {
        toggleModal('order-project-descriptive-modal', false);
    });
    document.getElementById('btn-order-project-descriptive-save')?.addEventListener('click', () => {
        saveOrderProjectDescriptive();
    });
    document.getElementById('btn-order-project-descriptive-history')?.addEventListener('click', () => {
        openOrderProjectDescriptiveHistoryModal();
    });
    document.getElementById('btn-close-order-project-descriptive-history')?.addEventListener('click', () => {
        toggleModal('order-project-descriptive-history-modal', false);
    });
}

window.canEditOrderProjectDescriptiveAndAppliances = canEditOrderProjectDescriptiveAndAppliances;
window.canAccessOrderProjectDescriptiveAndAppliances = canAccessOrderProjectDescriptiveAndAppliances;
window.renderOrderProjectDescriptiveApplianceButtonsHtml = renderOrderProjectDescriptiveApplianceButtonsHtml;
window.openOrderProjectDescriptiveModal = openOrderProjectDescriptiveModal;
window.bindOrderProjectDescriptiveModalEvents = bindOrderProjectDescriptiveModalEvents;
window.fetchOrderProjectDescriptiveRecord = fetchOrderProjectDescriptiveRecord;