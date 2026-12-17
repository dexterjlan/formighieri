const orderProjectDescriptiveState = {
    orderProjectId: null,
    orderId: null,
    projectName: '',
    designerId: null,
    initialHtml: '',
    savedUpdatedAt: null,
    canEdit: false
};

const ORDER_PROJECT_DESCRIPTIVE_QUILL_VERSION = '1.3.7';

let orderProjectDescriptiveQuillLoadPromise = null;
let orderProjectDescriptiveQuill = null;
let orderProjectDescriptiveHistoryCache = [];
let orderProjectDescriptiveHistorySelectedId = null;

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
    if (cancelBtn) cancelBtn.textContent = 'Fechar';
}

function normalizeOrderProjectDescriptiveHtmlForHistoryCompare(html) {
    const sanitized = sanitizeOrderProjectDescriptiveHtml(html || '');
    if (!sanitized || sanitized === '<p><br></p>' || sanitized === '<p></p>') {
        return '';
    }
    return sanitized;
}

function getOrderProjectDescriptiveEditorHtmlNormalized() {
    const raw = orderProjectDescriptiveQuill
        ? (orderProjectDescriptiveQuill.root.innerHTML || '')
        : getOrderProjectDescriptiveEditorHtml();
    return normalizeOrderProjectDescriptiveHtmlForHistoryCompare(raw);
}

function hasOrderProjectDescriptiveUnsavedChanges() {
    const editorHtml = getOrderProjectDescriptiveEditorHtmlNormalized();
    const savedHtml = normalizeOrderProjectDescriptiveHtmlForHistoryCompare(orderProjectDescriptiveState.initialHtml);
    return editorHtml !== savedHtml;
}

function getOrderProjectDescriptiveHistorySelectableEntries(entries = []) {
    const rows = entries || [];
    if (!rows.length) return [];

    if (hasOrderProjectDescriptiveUnsavedChanges()) {
        return rows;
    }

    const savedHtml = normalizeOrderProjectDescriptiveHtmlForHistoryCompare(orderProjectDescriptiveState.initialHtml);
    const newest = rows[0];
    const newestHtml = normalizeOrderProjectDescriptiveHtmlForHistoryCompare(newest?.htmlContent);
    if (newest && newestHtml === savedHtml) {
        return rows.slice(1);
    }

    return rows;
}

function buildOrderProjectDescriptiveHistoryPreviewText(html) {
    const preview = htmlToPlainTextForDescriptiveDiff(html).replace(/\s+/g, ' ').trim();
    if (!preview) return '(sem texto visível)';
    return preview.length > 120 ? `${preview.slice(0, 120)}…` : preview;
}

function formatOrderProjectDescriptiveSavedAtLabel(savedAt) {
    if (!savedAt) return 'Ainda não salva';
    return typeof formatGestaoDateTime === 'function'
        ? formatGestaoDateTime(savedAt)
        : savedAt;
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

    const historySelectWithUser = `
        id,
        orderProjectId,
        htmlContent,
        changedAt,
        changedById,
        changedBy:appUsers!OrderProjectDescriptiveHistory_changedById_fkey(id, name)
    `;

    let result = await supabaseClient
        .from('OrderProjectDescriptiveHistory')
        .select(historySelectWithUser)
        .eq('orderProjectId', projectId)
        .order('changedAt', { ascending: false })
        .limit(limit);

    if (result.error?.message?.includes('changedBy')
        || result.error?.message?.includes('OrderProjectDescriptiveHistory_changedById_fkey')) {
        result = await supabaseClient
            .from('OrderProjectDescriptiveHistory')
            .select('id, orderProjectId, htmlContent, changedAt, changedById')
            .eq('orderProjectId', projectId)
            .order('changedAt', { ascending: false })
            .limit(limit);
    }

    if (result.error) {
        if (String(result.error.message || '').includes('OrderProjectDescriptiveHistory')) return [];
        throw result.error;
    }

    const rows = result.data || [];
    const missingNames = rows.filter(row => !row.changedBy?.name && row.changedById);
    if (!missingNames.length) return rows;

    const userIds = [...new Set(missingNames.map(row => row.changedById))];
    const { data: users } = await supabaseClient
        .from('appUsers')
        .select('id, name')
        .in('id', userIds);

    const userById = Object.fromEntries((users || []).map(user => [user.id, user]));
    return rows.map(row => ({
        ...row,
        changedBy: row.changedBy || userById[row.changedById] || null
    }));
}

function getOrderProjectDescriptiveCurrentHtmlForCompare() {
    if (orderProjectDescriptiveQuill) {
        const editorHtml = getOrderProjectDescriptiveEditorHtmlNormalized();
        return editorHtml || '';
    }
    return normalizeOrderProjectDescriptiveHtmlForHistoryCompare(orderProjectDescriptiveState.initialHtml || '');
}

function renderOrderProjectDescriptiveHistoryHtmlPanel(element, html) {
    if (!element) return;
    const safeHtml = sanitizeOrderProjectDescriptiveHtml(html);
    element.innerHTML = safeHtml || '';
}

function htmlToPlainTextForDescriptiveDiff(html) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = sanitizeOrderProjectDescriptiveHtml(html);
    wrapper.querySelectorAll('br').forEach(node => node.replaceWith('\n'));
    const blockTags = ['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'tr'];
    wrapper.querySelectorAll(blockTags.join(',')).forEach(node => {
        node.append('\n');
    });
    return (wrapper.textContent || '')
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function tokenizeTextForDescriptiveDiff(text) {
    const normalized = String(text || '').replace(/\r\n/g, '\n');
    if (!normalized) return [];
    return normalized.split(/(\s+)/).filter(token => token.length > 0);
}

function computeDescriptiveLineDiffOperations(oldText, newText) {
    const a = String(oldText || '').replace(/\r\n/g, '\n').split('\n');
    const b = String(newText || '').replace(/\r\n/g, '\n').split('\n');
    const n = a.length;
    const m = b.length;

    if (!n && !m) return [];

    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
            if (a[i] === b[j]) {
                dp[i][j] = dp[i + 1][j + 1] + 1;
            } else {
                dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    const pushLineOp = (type, line, withTrailingNewline) => {
        const value = withTrailingNewline ? `${line}\n` : line;
        const last = ops[ops.length - 1];
        if (last && last.type === type) {
            last.value += value;
        } else {
            ops.push({ type, value });
        }
    };

    while (i < n && j < m) {
        if (a[i] === b[j]) {
            pushLineOp('equal', a[i], i < n - 1 || j < m - 1);
            i += 1;
            j += 1;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            pushLineOp('delete', a[i], i < n - 1);
            i += 1;
        } else {
            pushLineOp('insert', b[j], j < m - 1);
            j += 1;
        }
    }
    while (i < n) {
        pushLineOp('delete', a[i], i < n - 1);
        i += 1;
    }
    while (j < m) {
        pushLineOp('insert', b[j], j < m - 1);
        j += 1;
    }

    return ops;
}

function mergeAdjacentDescriptiveDiffOps(ops) {
    const merged = [];
    ops.forEach(op => {
        const last = merged[merged.length - 1];
        if (last && last.type === op.type) {
            last.value += op.value;
        } else {
            merged.push({ type: op.type, value: op.value });
        }
    });
    return merged;
}

function computeDescriptiveWordDiffOperations(oldText, newText) {
    const a = tokenizeTextForDescriptiveDiff(oldText);
    const b = tokenizeTextForDescriptiveDiff(newText);
    const n = a.length;
    const m = b.length;

    if (!n && !m) return [];
    if (!n) return [{ type: 'insert', value: newText }];
    if (!m) return [{ type: 'delete', value: oldText }];

    if (n * m > 600_000) {
        return computeDescriptiveLineDiffOperations(oldText, newText);
    }

    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
            if (a[i] === b[j]) {
                dp[i][j] = dp[i + 1][j + 1] + 1;
            } else {
                dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
    }

    const ops = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
        if (a[i] === b[j]) {
            ops.push({ type: 'equal', value: a[i] });
            i += 1;
            j += 1;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            ops.push({ type: 'delete', value: a[i] });
            i += 1;
        } else {
            ops.push({ type: 'insert', value: b[j] });
            j += 1;
        }
    }
    while (i < n) {
        ops.push({ type: 'delete', value: a[i] });
        i += 1;
    }
    while (j < m) {
        ops.push({ type: 'insert', value: b[j] });
        j += 1;
    }

    return mergeAdjacentDescriptiveDiffOps(ops);
}

function renderOrderProjectDescriptiveDiffPanel(element, oldHtml, newHtml) {
    if (!element) return;

    const oldText = htmlToPlainTextForDescriptiveDiff(oldHtml);
    const newText = htmlToPlainTextForDescriptiveDiff(newHtml);

    if (oldText === newText) {
        element.innerHTML = '<p class="text-xs text-slate-500 m-0">Nenhuma diferença de texto em relação à versão atual.</p>';
        return;
    }

    const ops = computeDescriptiveWordDiffOperations(oldText, newText);
    const hasChange = ops.some(op => op.type !== 'equal');
    if (!hasChange) {
        element.innerHTML = '<p class="text-xs text-slate-500 m-0">Nenhuma diferença de texto em relação à versão atual.</p>';
        return;
    }

    element.innerHTML = ops.map(op => {
        const escaped = escapeHtml(op.value);
        if (op.type === 'equal') return escaped;
        if (op.type === 'delete') {
            return `<del class="order-project-descriptive-diff-del">${escaped}</del>`;
        }
        return `<ins class="order-project-descriptive-diff-ins">${escaped}</ins>`;
    }).join('');
}

function hideOrderProjectDescriptiveHistoryCompare() {
    orderProjectDescriptiveHistorySelectedId = null;
    document.getElementById('order-project-descriptive-history-compare')?.classList.add('hidden');
    document.querySelectorAll('.order-project-descriptive-history-item').forEach(item => {
        item.classList.remove('order-project-descriptive-history-item--selected');
    });
}

function showOrderProjectDescriptiveHistoryCompare(entry) {
    if (!entry) {
        hideOrderProjectDescriptiveHistoryCompare();
        return;
    }

    orderProjectDescriptiveHistorySelectedId = Number(entry.id);
    const compareEl = document.getElementById('order-project-descriptive-history-compare');
    const prevLabelEl = document.getElementById('order-project-descriptive-history-compare-prev-label');
    const prevEl = document.getElementById('order-project-descriptive-history-compare-prev');
    const currentEl = document.getElementById('order-project-descriptive-history-compare-current');
    const diffEl = document.getElementById('order-project-descriptive-history-diff');
    const currentHtml = getOrderProjectDescriptiveCurrentHtmlForCompare();
    const savedHtml = entry.htmlContent || '';

    const when = entry.changedAt && typeof formatGestaoDateTime === 'function'
        ? formatGestaoDateTime(entry.changedAt)
        : (entry.changedAt || '—');
    const who = entry.changedBy?.name || '—';
    if (prevLabelEl) {
        prevLabelEl.textContent = `Versão salva · ${when} · ${who}`;
    }

    renderOrderProjectDescriptiveDiffPanel(diffEl, savedHtml, currentHtml);
    renderOrderProjectDescriptiveHistoryHtmlPanel(prevEl, savedHtml);
    renderOrderProjectDescriptiveHistoryHtmlPanel(currentEl, currentHtml);
    compareEl?.classList.remove('hidden');

    document.querySelectorAll('.order-project-descriptive-history-item').forEach(item => {
        item.classList.toggle(
            'order-project-descriptive-history-item--selected',
            Number(item.dataset.historyId) === Number(entry.id)
        );
    });

    compareEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
        orderProjectDescriptiveState.savedUpdatedAt = now;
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

    orderProjectDescriptiveHistoryCache = entries || [];
    hideOrderProjectDescriptiveHistoryCompare();

    const currentHtml = getOrderProjectDescriptiveCurrentHtmlForCompare();
    const currentPreview = buildOrderProjectDescriptiveHistoryPreviewText(currentHtml);
    const hasUnsavedChanges = hasOrderProjectDescriptiveUnsavedChanges();
    const selectableEntries = getOrderProjectDescriptiveHistorySelectableEntries(entries);
    const currentMetaLabel = hasUnsavedChanges
        ? 'Versão do editor'
        : formatOrderProjectDescriptiveSavedAtLabel(orderProjectDescriptiveState.savedUpdatedAt);

    const currentBlock = `
        <div class="border border-teal-100 rounded-lg p-3 bg-teal-50/40 space-y-1.5 mb-3">
            <p class="text-[10px] font-semibold uppercase tracking-wide text-teal-800">Versão atual</p>
            <p class="text-[10px] text-slate-500">${escapeHtml(currentMetaLabel)}</p>
            <p class="text-xs text-slate-700">${escapeHtml(currentPreview)}</p>
            <p class="text-[10px] text-slate-400 m-0">${hasUnsavedChanges
        ? 'Há alterações não salvas no editor. Selecione a última versão salva abaixo para comparar.'
        : 'Igual ao conteúdo salvo no editor.'}</p>
        </div>
    `;

    if (!entries.length) {
        listEl.innerHTML = `${currentBlock}<p class="text-xs text-slate-400 text-center py-4">Nenhuma alteração registrada.</p>`;
        return;
    }

    const savedVersionsHtml = !selectableEntries.length
        ? '<p class="text-xs text-slate-400 text-center py-4">Nenhuma versão salva anterior para comparar.</p>'
        : selectableEntries.map(entry => {
            const when = entry.changedAt && typeof formatGestaoDateTime === 'function'
                ? formatGestaoDateTime(entry.changedAt)
                : (entry.changedAt || '—');
            const who = entry.changedBy?.name || '—';
            const short = buildOrderProjectDescriptiveHistoryPreviewText(entry.htmlContent);
            return `
            <button type="button"
                class="order-project-descriptive-history-item w-full text-left border border-slate-100 rounded-lg p-3 bg-slate-50/50 space-y-2 hover:bg-slate-50 hover:border-slate-200 transition"
                data-history-id="${Number(entry.id)}">
                <div class="text-[10px] text-slate-500">${escapeHtml(when)} · ${escapeHtml(who)}</div>
                <div class="text-xs text-slate-700">${escapeHtml(short)}</div>
                <span class="inline-block text-[10px] font-medium text-teal-800">Ver conteúdo e comparar com atual</span>
            </button>
        `;
        }).join('');

    listEl.innerHTML = `${currentBlock}${savedVersionsHtml}`;
}

async function openOrderProjectDescriptiveHistoryModal() {
    const projectId = Number(orderProjectDescriptiveState.orderProjectId);
    if (!projectId) return;

    const listEl = document.getElementById('order-project-descriptive-history-list');
    hideOrderProjectDescriptiveHistoryCompare();
    if (listEl) listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Carregando...</p>';
    toggleModal('order-project-descriptive-history-modal', true);

    try {
        const entries = await fetchOrderProjectDescriptiveHistory(projectId);
        renderOrderProjectDescriptiveHistoryList(entries);
        const selectableEntries = getOrderProjectDescriptiveHistorySelectableEntries(entries);
        if (selectableEntries.length === 1) {
            showOrderProjectDescriptiveHistoryCompare(selectableEntries[0]);
        }
    } catch (error) {
        if (listEl) {
            listEl.innerHTML = `<p class="text-xs text-red-500 text-center py-6">${escapeHtml(error.message)}</p>`;
        }
    }
}

function handleOrderProjectDescriptiveHistoryListClick(event) {
    const item = event.target.closest('.order-project-descriptive-history-item');
    if (!item) return;
    const historyId = Number(item.dataset.historyId);
    const entry = orderProjectDescriptiveHistoryCache.find(row => Number(row.id) === historyId);
    if (!entry) return;
    showOrderProjectDescriptiveHistoryCompare(entry);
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
        orderProjectDescriptiveState.savedUpdatedAt = record?.updatedAt || null;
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
        hideOrderProjectDescriptiveHistoryCompare();
    });
    document.getElementById('order-project-descriptive-history-list')
        ?.addEventListener('click', handleOrderProjectDescriptiveHistoryListClick);
}

window.canEditOrderProjectDescriptiveAndAppliances = canEditOrderProjectDescriptiveAndAppliances;
window.canAccessOrderProjectDescriptiveAndAppliances = canAccessOrderProjectDescriptiveAndAppliances;
window.renderOrderProjectDescriptiveApplianceButtonsHtml = renderOrderProjectDescriptiveApplianceButtonsHtml;
window.openOrderProjectDescriptiveModal = openOrderProjectDescriptiveModal;
window.bindOrderProjectDescriptiveModalEvents = bindOrderProjectDescriptiveModalEvents;
window.fetchOrderProjectDescriptiveRecord = fetchOrderProjectDescriptiveRecord;