let montagemExternaSubstatusModalProjectId = null;
let montagemExternaSubstatusModalOrderId = null;
let orderProjectMontagemExternaSubstatusEventsBound = false;

const orderProjectMontagemExternaSubstatusOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('order-project-montagem-externa-substatus-modal', {
        closeButtonSelector: '#order-project-montagem-externa-substatus-close',
        disableFormSelector: '#order-project-montagem-externa-substatus-panel button, #order-project-montagem-externa-substatus-panel select, #order-project-montagem-externa-substatus-panel textarea'
    })
    : null;

function canManageOrderProjectExternalAssemblySubstatus(project) {
    if (!project?.id) return false;
    if (typeof canActIniciarMontagemExterna === 'function' && !canActIniciarMontagemExterna()) {
        return false;
    }

    const statusName = typeof getOrderProjectStatusName === 'function'
        ? getOrderProjectStatusName(project)
        : (project.projectStatus?.name || project.statusName || '');
    const normalizedStatus = String(statusName || '').trim();
    if (!normalizedStatus || normalizedStatus === '—') {
        return true;
    }
    return normalizedStatus === ORDER_PROJECT_SUBSTATUS_MONTAGEM_EXTERNA_STATUS;
}

function formatMontagemExternaSubstatusDateTime(value) {
    if (!value) return '—';
    return typeof formatDateTime === 'function' ? formatDateTime(value) : String(value);
}

function getMontagemExternaSubstatusKindOptionsHtml() {
    const definitions = window.ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS || [];
    return definitions.map(item => `
        <option value="${escapeHtml(item.kind)}">${escapeHtml(item.label)}</option>
    `).join('');
}

function renderMontagemExternaSubstatusNoteBlockHtml(note, options = {}) {
    const { substatusId, editable = false, readOnlyBox = false } = options;
    const value = String(note || '');
    if (!editable) {
        if (!value.trim()) return '';
        if (readOnlyBox) {
            return `
                <div class="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                    <p class="text-[10px] font-medium text-slate-500 mb-1">Observação</p>
                    <p class="text-[10px] text-slate-600 whitespace-pre-wrap">${escapeHtml(value)}</p>
                </div>
            `;
        }
        return `<p class="text-[10px] text-slate-600 mt-1 whitespace-pre-wrap">${escapeHtml(value)}</p>`;
    }

    return `
        <div class="mt-2 space-y-1">
            <label class="text-[10px] font-medium text-slate-500">Observação</label>
            <textarea
                class="montagem-ext-substatus-note-input w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-amber-600 resize-y min-h-[2.5rem]"
                rows="2"
                maxlength="2000"
                data-substatus-id="${Number(substatusId)}">${escapeHtml(value)}</textarea>
            <button type="button"
                class="montagem-ext-substatus-save-note-btn text-[10px] text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 px-2 py-1 rounded-lg font-medium"
                data-substatus-id="${Number(substatusId)}">
                Salvar observação
            </button>
        </div>
    `;
}

async function fetchExternalAssemblySubstatusForProject(projectId) {
    const id = Number(projectId);
    if (!id) return { open: [], closed: [] };

    const kinds = typeof getOrderProjectExternalAssemblySubstatusKindList === 'function'
        ? getOrderProjectExternalAssemblySubstatusKindList()
        : (window.ORDER_PROJECT_EXTERNAL_ASSEMBLY_SUBSTATUS_DEFINITIONS || []).map(item => item.kind);

    const { data, error } = await supabaseClient
        .from('OrderProjectSubstatus')
        .select('id, orderProjectId, kind, startedAt, endedAt, startedById, endedById, note')
        .eq('orderProjectId', id)
        .in('kind', kinds)
        .order('startedAt', { ascending: false })
        .order('id', { ascending: false });

    if (error) {
        throw new Error(formatOrderProjectSubstatusError(error));
    }

    const rows = data || [];
    return {
        open: rows.filter(row => !row.endedAt),
        closed: rows.filter(row => row.endedAt).slice(0, 30)
    };
}

function renderMontagemExternaSubstatusModalLists(openRows, closedRows) {
    const openEl = document.getElementById('order-project-montagem-externa-substatus-open-list');
    const closedEl = document.getElementById('order-project-montagem-externa-substatus-closed-list');
    const emptyOpen = document.getElementById('order-project-montagem-externa-substatus-open-empty');
    const emptyClosed = document.getElementById('order-project-montagem-externa-substatus-closed-empty');

    if (openEl) {
        openEl.innerHTML = openRows.length
            ? openRows.map(row => {
                const label = typeof getOrderProjectExternalAssemblySubstatusLabel === 'function'
                    ? getOrderProjectExternalAssemblySubstatusLabel(row.kind)
                    : row.kind;
                return `
                <li class="py-2 border-b border-slate-100 last:border-0">
                    <p class="text-xs font-medium text-amber-800">${escapeHtml(label)}</p>
                    <p class="text-[10px] text-slate-500 mb-2">Início: ${escapeHtml(formatMontagemExternaSubstatusDateTime(row.startedAt))}</p>
                    ${renderMontagemExternaSubstatusNoteBlockHtml(row.note, {
                        substatusId: row.id,
                        editable: true
                    })}
                    <div class="flex flex-wrap justify-end gap-2 mt-2">
                        <button type="button"
                            class="montagem-ext-substatus-end-btn text-xs bg-emerald-700 text-white hover:bg-emerald-800 px-2.5 py-1 rounded-lg font-medium"
                            data-substatus-id="${Number(row.id)}">
                            Encerrar
                        </button>
                    </div>
                </li>
            `;
            }).join('')
            : '';
    }
    emptyOpen?.classList.toggle('hidden', openRows.length > 0);

    if (closedEl) {
        closedEl.innerHTML = closedRows.length
            ? closedRows.map(row => {
                const label = typeof getOrderProjectExternalAssemblySubstatusLabel === 'function'
                    ? getOrderProjectExternalAssemblySubstatusLabel(row.kind)
                    : row.kind;
                return `
                <li class="py-2 border-b border-slate-100 last:border-0">
                    <p class="text-xs text-slate-700">${escapeHtml(label)} — encerrado</p>
                    <p class="text-[10px] text-slate-500">
                        ${escapeHtml(formatMontagemExternaSubstatusDateTime(row.startedAt))}
                        → ${escapeHtml(formatMontagemExternaSubstatusDateTime(row.endedAt))}
                    </p>
                    ${renderMontagemExternaSubstatusNoteBlockHtml(row.note, {
                        substatusId: row.id,
                        editable: false,
                        readOnlyBox: true
                    })}
                </li>
            `;
            }).join('')
            : '';
    }
    emptyClosed?.classList.toggle('hidden', closedRows.length > 0);
}

function clearMontagemExternaSubstatusStartNoteField() {
    const field = document.getElementById('order-project-montagem-externa-substatus-start-note');
    if (field) field.value = '';
}

async function refreshMontagemExternaSubstatusModalContent() {
    if (!montagemExternaSubstatusModalProjectId) return;
    const { open, closed } = await fetchExternalAssemblySubstatusForProject(montagemExternaSubstatusModalProjectId);
    renderMontagemExternaSubstatusModalLists(open, closed);
}

async function refreshMontagemExternaSubstatusRelatedSurfaces() {
    if (montagemExternaSubstatusModalOrderId && typeof loadOrderProjects === 'function') {
        await loadOrderProjects(montagemExternaSubstatusModalOrderId);
        return;
    }
    if (typeof refreshSurfacesAfterOrderProjectSubstatusChange === 'function') {
        await refreshSurfacesAfterOrderProjectSubstatusChange();
    }
}

async function runMontagemExternaSubstatusOverlayAction(options) {
    if (orderProjectMontagemExternaSubstatusOverlay) {
        return orderProjectMontagemExternaSubstatusOverlay.runAction(options);
    }

    try {
        const result = await options.task();
        if (typeof options.onSuccess === 'function') {
            await options.onSuccess(result);
        }
        return result;
    } catch (error) {
        alertAppDialog(
            typeof options.formatError === 'function'
                ? options.formatError(error)
                : (error?.message || 'Não foi possível concluir a ação.')
        );
        return null;
    }
}

async function openOrderProjectMontagemExternaSubstatusModal(projectId, projectLabel = '', projectHint = null) {
    const id = Number(projectId);
    if (!id) return;

    const fromOrderCache = (typeof orderProjectsCache !== 'undefined' ? orderProjectsCache : [])
        .find(item => Number(item.id) === id);
    const project = fromOrderCache || projectHint || { id, name: projectLabel };

    if (!canManageOrderProjectExternalAssemblySubstatus(project)) {
        alertAppDialog('Sem permissão para gerenciar substatus de montagem externa.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    montagemExternaSubstatusModalProjectId = id;
    montagemExternaSubstatusModalOrderId = Number(project.orderId || project.order?.id)
        || (typeof activeOrderId !== 'undefined' ? Number(activeOrderId) : null)
        || null;
    const context = document.getElementById('order-project-montagem-externa-substatus-context');
    if (context) {
        context.textContent = projectLabel || project.name || `Projeto #${id}`;
    }

    const kindSelect = document.getElementById('order-project-montagem-externa-substatus-kind');
    if (kindSelect) {
        kindSelect.innerHTML = getMontagemExternaSubstatusKindOptionsHtml();
    }
    clearMontagemExternaSubstatusStartNoteField();
    orderProjectMontagemExternaSubstatusOverlay?.setLoading(false);

    await refreshMontagemExternaSubstatusModalContent();
    toggleModal('order-project-montagem-externa-substatus-modal', true);
}

function closeOrderProjectMontagemExternaSubstatusModal() {
    montagemExternaSubstatusModalProjectId = null;
    montagemExternaSubstatusModalOrderId = null;
    clearMontagemExternaSubstatusStartNoteField();
    orderProjectMontagemExternaSubstatusOverlay?.setLoading(false);
    toggleModal('order-project-montagem-externa-substatus-modal', false);
}

async function startMontagemExternaSubstatusFromModal() {
    if (!montagemExternaSubstatusModalProjectId) return;
    const kindSelect = document.getElementById('order-project-montagem-externa-substatus-kind');
    const kind = kindSelect?.value;
    if (!kind) {
        alertAppDialog('Selecione o tipo de substatus.');
        return;
    }

    const noteField = document.getElementById('order-project-montagem-externa-substatus-start-note');
    const note = noteField?.value ?? '';

    await runMontagemExternaSubstatusOverlayAction({
        loadingMessage: 'Iniciando substatus...',
        successMessage: 'Substatus iniciado!',
        formatError: (error) => error.message || 'Não foi possível iniciar o substatus.',
        task: async () => {
            await startOrderProjectExternalAssemblySubstatus(montagemExternaSubstatusModalProjectId, kind, note);
            clearMontagemExternaSubstatusStartNoteField();
            await refreshMontagemExternaSubstatusModalContent();
            await refreshMontagemExternaSubstatusRelatedSurfaces();
        }
    });
}

async function saveMontagemExternaSubstatusNoteFromModal(substatusId) {
    if (!montagemExternaSubstatusModalProjectId || !substatusId) return;
    const input = document.querySelector(
        `.montagem-ext-substatus-note-input[data-substatus-id="${Number(substatusId)}"]`
    );
    const note = input?.value ?? '';

    await runMontagemExternaSubstatusOverlayAction({
        loadingMessage: 'Salvando observação...',
        successMessage: 'Observação salva!',
        formatError: (error) => error.message || 'Não foi possível salvar a observação.',
        task: async () => {
            await updateOrderProjectExternalAssemblySubstatusNote(
                substatusId,
                note,
                montagemExternaSubstatusModalProjectId
            );
            await refreshMontagemExternaSubstatusModalContent();
            await refreshMontagemExternaSubstatusRelatedSurfaces();
        }
    });
}

async function endMontagemExternaSubstatusFromModal(substatusId) {
    if (!montagemExternaSubstatusModalProjectId || !substatusId) return;
    const confirmed = await confirmAppDialog(
        'Encerrar este substatus? O status do projeto não muda.',
        { title: 'Encerrar substatus', confirmLabel: 'Encerrar' }
    );
    if (!confirmed) return;

    await runMontagemExternaSubstatusOverlayAction({
        loadingMessage: 'Encerrando substatus...',
        successMessage: 'Substatus encerrado!',
        formatError: (error) => error.message || 'Não foi possível encerrar o substatus.',
        task: async () => {
            await endOrderProjectExternalAssemblySubstatusById(substatusId, montagemExternaSubstatusModalProjectId);
            await syncOrderProjectExternalAssemblySubstatusForProject(montagemExternaSubstatusModalProjectId);
            await refreshMontagemExternaSubstatusModalContent();
            await refreshMontagemExternaSubstatusRelatedSurfaces();
        }
    });
}

function bindOrderProjectMontagemExternaSubstatusEvents() {
    if (orderProjectMontagemExternaSubstatusEventsBound) return;
    orderProjectMontagemExternaSubstatusEventsBound = true;

    document.getElementById('order-project-montagem-externa-substatus-close')
        ?.addEventListener('click', closeOrderProjectMontagemExternaSubstatusModal);
    document.getElementById('order-project-montagem-externa-substatus-start')
        ?.addEventListener('click', startMontagemExternaSubstatusFromModal);

    const handleMontagemExternaSubstatusModalActionClick = (event) => {
        const endBtn = event.target.closest('.montagem-ext-substatus-end-btn');
        if (endBtn) {
            event.preventDefault();
            endMontagemExternaSubstatusFromModal(Number(endBtn.dataset.substatusId));
            return;
        }
        const saveBtn = event.target.closest('.montagem-ext-substatus-save-note-btn');
        if (!saveBtn) return;
        event.preventDefault();
        saveMontagemExternaSubstatusNoteFromModal(Number(saveBtn.dataset.substatusId));
    };

    const modalMount = document.getElementById('order-project-montagem-externa-substatus-panel')
        || document.getElementById('order-project-montagem-externa-substatus-modal');
    modalMount?.addEventListener('click', handleMontagemExternaSubstatusModalActionClick);
}

window.openOrderProjectMontagemExternaSubstatusModal = openOrderProjectMontagemExternaSubstatusModal;
window.canManageOrderProjectExternalAssemblySubstatus = canManageOrderProjectExternalAssemblySubstatus;
window.bindOrderProjectMontagemExternaSubstatusEvents = bindOrderProjectMontagemExternaSubstatusEvents;