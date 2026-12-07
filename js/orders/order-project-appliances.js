const orderProjectAppliancesState = {
    orderProjectId: null,
    orderId: null,
    orderCode: '',
    projectName: '',
    items: [],
    editingId: null,
    selectedManualFile: null,
    canEdit: false
};

const orderProjectAppliancesOverlay = typeof createAppOverlayHelper === 'function'
    ? createAppOverlayHelper('order-project-appliances', {
        closeButtonSelector: '#btn-close-order-project-appliances',
        disableElementIds: [
            'btn-close-order-project-appliances',
            'btn-order-project-appliance-save',
            'btn-order-project-appliance-delete',
            'btn-order-project-appliance-select-manual',
            'btn-order-project-appliance-upload-manual',
            'order-project-appliance-type-new-name',
            'btn-order-project-appliance-type-create'
        ]
    })
    : null;

function setOrderProjectAppliancesLoading(active, message = 'Processando...', status = 'loading') {
    orderProjectAppliancesOverlay?.setLoading(active, message, status);
}

function isOrderProjectApplianceTableMissingError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('orderprojectappliance');
}

function readOrderProjectApplianceFormValues() {
    const typeSelect = document.getElementById('order-project-appliance-type');
    const applianceTypeId = Number(typeSelect?.value) || null;
    const applianceType = typeSelect?.selectedOptions?.[0]?.text?.trim() || '';

    return {
        applianceTypeId,
        applianceType,
        brand: document.getElementById('order-project-appliance-brand')?.value.trim() || '',
        model: document.getElementById('order-project-appliance-model')?.value.trim() || '',
        linkUrl: document.getElementById('order-project-appliance-link')?.value.trim() || '',
        observation: document.getElementById('order-project-appliance-observation')?.value.trim() || ''
    };
}

function resetOrderProjectApplianceForm() {
    orderProjectAppliancesState.editingId = null;
    orderProjectAppliancesState.selectedManualFile = null;
    ['order-project-appliance-type', 'order-project-appliance-type-new-name', 'order-project-appliance-brand',
        'order-project-appliance-model', 'order-project-appliance-link', 'order-project-appliance-observation',
        'order-project-appliance-manual-display']
        .forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
    const input = document.getElementById('order-project-appliance-manual-input');
    if (input) input.value = '';
    const saveBtn = document.getElementById('btn-order-project-appliance-save');
    if (saveBtn) saveBtn.textContent = 'Adicionar eletro';
    const deleteBtn = document.getElementById('btn-order-project-appliance-delete');
    deleteBtn?.classList.add('hidden');
}

async function fetchOrderProjectAppliances(orderProjectId) {
    const projectId = Number(orderProjectId);
    if (!projectId) return [];

    const buildQuery = (includeTypeId) => {
        const fields = includeTypeId
            ? 'id, orderProjectId, applianceTypeId, applianceType, brand, model, linkUrl, observation, sortOrder, updatedAt'
            : 'id, orderProjectId, applianceType, brand, model, linkUrl, observation, sortOrder, updatedAt';
        return supabaseClient
            .from('OrderProjectAppliance')
            .select(fields)
            .eq('orderProjectId', projectId)
            .order('sortOrder', { ascending: true })
            .order('id', { ascending: true });
    };

    let result = await buildQuery(true);
    if (result.error?.message?.includes('applianceTypeId')) {
        result = await buildQuery(false);
    }

    if (result.error) {
        if (isOrderProjectApplianceTableMissingError(result.error)) return [];
        throw result.error;
    }
    return result.data || [];
}

async function fetchOrderProjectApplianceContext(projectId) {
    const { data, error } = await supabaseClient
        .from('OrderProject')
        .select(`
            id,
            orderId,
            name,
            projectCode,
            order:salesOrders(orderCode, consultantUserId, consultor:appUsers!consultantUserId(id, name))
        `)
        .eq('id', projectId)
        .maybeSingle();

    if (error) throw error;
    return data;
}

function buildOrderProjectApplianceManualDriveContext(applianceRow, orderCode, projectName) {
    const applianceId = Number(applianceRow?.id);
    if (!applianceId || !orderProjectAppliancesState.orderId) return null;

    const label = [
        orderProjectAppliancesState.items.find(i => Number(i.id) === applianceId)?.applianceType,
        orderProjectAppliancesState.items.find(i => Number(i.id) === applianceId)?.brand,
        orderProjectAppliancesState.items.find(i => Number(i.id) === applianceId)?.model
    ].filter(Boolean).join('-') || `eletro-${applianceId}`;

    return {
        entityType: DRIVE_FILE_ENTITY_TYPE.ORDER_PROJECT_APPLIANCE,
        entityId: applianceId,
        orderId: orderProjectAppliancesState.orderId,
        orderProjectId: orderProjectAppliancesState.orderProjectId,
        orderCode: orderCode || orderProjectAppliancesState.orderCode,
        projectName: projectName || orderProjectAppliancesState.projectName,
        folderKind: DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE,
        folderPath: buildDriveFolderPath(
            orderCode || orderProjectAppliancesState.orderCode,
            projectName || orderProjectAppliancesState.projectName,
            DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE
        ),
        replaceByEntity: true,
        fileName: sanitizeDriveUploadFileName(`${label}-manual.pdf`, DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE)
    };
}

async function uploadOrderProjectApplianceManualIfNeeded(applianceId) {
    const file = orderProjectAppliancesState.selectedManualFile;
    if (!file || !applianceId || typeof saveDriveFileUpload !== 'function') return;

    const context = buildOrderProjectApplianceManualDriveContext({ id: applianceId });
    if (!context) return;

    const ext = typeof getDriveFileExtension === 'function' ? getDriveFileExtension(file.name) : 'pdf';
    context.fileName = sanitizeDriveUploadFileName(
        `Eletro-${applianceId}-manual.${ext || 'pdf'}`,
        DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE
    );

    const validationError = validateDriveUploadFiles([file], DRIVE_FILE_FOLDER_KIND.PROJECT_APPLIANCE);
    if (validationError) {
        throw new Error(validationError);
    }

    await saveDriveFileUpload(file, context);
}

function renderOrderProjectApplianceLinkCell(linkUrl) {
    const rawLink = String(linkUrl || '').trim();
    const safeHref = /^https?:\/\//i.test(rawLink) ? rawLink : '';
    if (!safeHref) return '<span class="text-slate-300">—</span>';
    return `<a href="${encodeURI(safeHref)}" target="_blank" rel="noopener noreferrer" class="text-teal-700 hover:underline">Abrir</a>`;
}

function renderOrderProjectAppliancesList() {
    const listEl = document.getElementById('order-project-appliances-list');
    if (!listEl) return;

    const items = orderProjectAppliancesState.items || [];
    const canEdit = Boolean(orderProjectAppliancesState.canEdit);
    const actionHeader = canEdit
        ? '<th class="text-left p-2.5 font-semibold w-20">Ações</th>'
        : '';

    if (!items.length) {
        const colspan = canEdit ? 6 : 5;
        listEl.innerHTML = `
            <table class="w-full text-sm">
                <tbody>
                    <tr>
                        <td colspan="${colspan}" class="p-6 text-center text-xs text-slate-400">Nenhum eletro cadastrado.</td>
                    </tr>
                </tbody>
            </table>
        `;
        return;
    }

    const rows = items.map(item => {
        const actionCell = canEdit
            ? `<td class="p-2.5 align-top">
                    <button type="button"
                        class="order-project-appliance-edit-btn text-[10px] px-2 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50"
                        data-appliance-id="${item.id}">
                        Editar
                    </button>
               </td>`
            : '';

        return `
            <tr class="border-t border-slate-100 first:border-t-0">
                <td class="p-2.5 align-top text-xs text-slate-800 font-medium whitespace-nowrap">${escapeHtml(item.applianceType || '—')}</td>
                <td class="p-2.5 align-top text-xs text-slate-700">${escapeHtml(item.brand || '—')}</td>
                <td class="p-2.5 align-top text-xs text-slate-700">${escapeHtml(item.model || '—')}</td>
                <td class="p-2.5 align-top text-xs">${renderOrderProjectApplianceLinkCell(item.linkUrl)}</td>
                <td class="p-2.5 align-top text-xs text-slate-600 min-w-[8rem]">${escapeHtml(item.observation || '—')}</td>
                ${actionCell}
            </tr>
        `;
    }).join('');

    listEl.innerHTML = `
        <table class="w-full text-sm min-w-[40rem]">
            <thead class="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                    <th class="text-left p-2.5 font-semibold">Tipo</th>
                    <th class="text-left p-2.5 font-semibold">Marca</th>
                    <th class="text-left p-2.5 font-semibold">Modelo</th>
                    <th class="text-left p-2.5 font-semibold w-20">Link</th>
                    <th class="text-left p-2.5 font-semibold">Observação</th>
                    ${actionHeader}
                </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">${rows}</tbody>
        </table>
    `;
}

function setOrderProjectAppliancesModalEditMode(canEdit) {
    orderProjectAppliancesState.canEdit = Boolean(canEdit);

    document.getElementById('order-project-appliances-edit-panel')?.classList.toggle('hidden', !canEdit);
    document.getElementById('btn-order-project-appliance-save')?.classList.toggle('hidden', !canEdit);
    document.getElementById('btn-order-project-appliance-delete')?.classList.add('hidden');

    const titleEl = document.getElementById('order-project-appliances-modal-title');
    if (titleEl) {
        titleEl.textContent = canEdit ? 'Lista de eletros' : 'Lista de eletros (leitura)';
    }

    renderOrderProjectAppliancesList();
}

async function loadOrderProjectAppliancesModalData() {
    const projectId = Number(orderProjectAppliancesState.orderProjectId);
    orderProjectAppliancesState.items = await fetchOrderProjectAppliances(projectId);
    renderOrderProjectAppliancesList();
}

async function saveOrderProjectApplianceTypeFromModal() {
    if (!orderProjectAppliancesState.canEdit) return;

    const nameInput = document.getElementById('order-project-appliance-type-new-name');
    const name = nameInput?.value?.trim();
    if (!name) {
        alertAppDialog('Informe o nome do novo tipo de eletro.');
        nameInput?.focus();
        return;
    }

    if (typeof createOrderProjectApplianceType !== 'function') {
        alertAppDialog('Cadastro de tipos indisponível. Atualize a página.');
        return;
    }

    try {
        setOrderProjectAppliancesLoading(true, 'Cadastrando tipo...');
        const result = await createOrderProjectApplianceType(name);
        if (result.error) {
            alertAppDialog(result.error, { variant: 'warning', title: 'Aviso' });
            return;
        }

        if (nameInput) nameInput.value = '';
        if (typeof populateOrderProjectApplianceTypeSelect === 'function') {
            await populateOrderProjectApplianceTypeSelect(
                'order-project-appliance-type',
                result.data?.id,
                true
            );
        }

        setOrderProjectAppliancesLoading(true, 'Tipo cadastrado!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
    } catch (error) {
        alertAppDialog(error.message || 'Erro ao cadastrar tipo.');
    } finally {
        setOrderProjectAppliancesLoading(false);
    }
}

async function populateOrderProjectApplianceTypeField(item = null) {
    const resolved = typeof resolveOrderProjectApplianceTypeSelectionByName === 'function'
        ? resolveOrderProjectApplianceTypeSelectionByName(item?.applianceType, item?.applianceTypeId)
        : { id: item?.applianceTypeId || null, name: item?.applianceType || '' };

    if (typeof populateOrderProjectApplianceTypeSelect === 'function') {
        await populateOrderProjectApplianceTypeSelect(
            'order-project-appliance-type',
            resolved.id,
            true
        );
        if (!resolved.id && resolved.name) {
            const select = document.getElementById('order-project-appliance-type');
            const legacyOption = document.createElement('option');
            legacyOption.value = '';
            legacyOption.textContent = `${resolved.name} — escolha um tipo cadastrado`;
            legacyOption.selected = true;
            select?.insertBefore(legacyOption, select.options[1] || null);
        }
        return;
    }

    const select = document.getElementById('order-project-appliance-type');
    if (!select) return;
    select.innerHTML = resolved.name
        ? `<option value="${resolved.id || ''}" selected>${escapeHtml(resolved.name)}</option>`
        : '<option value="">Selecione o tipo</option>';
}

async function fillOrderProjectApplianceForm(item) {
    if (!item) return;
    orderProjectAppliancesState.editingId = Number(item.id);
    await populateOrderProjectApplianceTypeField(item);
    document.getElementById('order-project-appliance-brand').value = item.brand || '';
    document.getElementById('order-project-appliance-model').value = item.model || '';
    document.getElementById('order-project-appliance-link').value = item.linkUrl || '';
    document.getElementById('order-project-appliance-observation').value = item.observation || '';
    orderProjectAppliancesState.selectedManualFile = null;
    const saveBtn = document.getElementById('btn-order-project-appliance-save');
    if (saveBtn) saveBtn.textContent = 'Salvar alterações';
    document.getElementById('btn-order-project-appliance-delete')?.classList.remove('hidden');
}

async function saveOrderProjectAppliance() {
    const projectId = Number(orderProjectAppliancesState.orderProjectId);
    if (!projectId || !orderProjectAppliancesState.canEdit) return;

    const values = readOrderProjectApplianceFormValues();
    if (!values.applianceTypeId || !values.applianceType) {
        alertAppDialog('Selecione o tipo do eletro.');
        return;
    }

    const now = new Date().toISOString();
    const userId = currentUser?.id || null;
    const editingId = Number(orderProjectAppliancesState.editingId);

    try {
        setOrderProjectAppliancesLoading(true, 'Salvando eletro...');

        let applianceId = editingId;
        const persistPayload = {
            applianceType: values.applianceType,
            applianceTypeId: values.applianceTypeId,
            brand: values.brand,
            model: values.model,
            linkUrl: values.linkUrl,
            observation: values.observation
        };

        const runUpdate = async (payload) => supabaseClient
            .from('OrderProjectAppliance')
            .update({ ...payload, updatedAt: now, updatedById: userId })
            .eq('id', editingId);

        const runInsert = async (payload) => {
            const sortOrder = (orderProjectAppliancesState.items?.length || 0) + 1;
            return supabaseClient
                .from('OrderProjectAppliance')
                .insert({
                    orderProjectId: projectId,
                    ...payload,
                    sortOrder,
                    createdAt: now,
                    updatedAt: now,
                    createdById: userId,
                    updatedById: userId
                })
                .select('id')
                .single();
        };

        const withoutTypeId = ({ applianceTypeId, ...rest }) => rest;

        if (editingId) {
            let { error } = await runUpdate(persistPayload);
            if (error?.message?.includes('applianceTypeId')) {
                ({ error } = await runUpdate(withoutTypeId(persistPayload)));
            }
            if (error) throw error;
        } else {
            let { data, error } = await runInsert(persistPayload);
            if (error?.message?.includes('applianceTypeId')) {
                ({ data, error } = await runInsert(withoutTypeId(persistPayload)));
            }
            if (error) {
                if (isOrderProjectApplianceTableMissingError(error)) {
                    throw new Error('Execute supabase/feats/order-project-descriptive-and-appliances.sql no Supabase.');
                }
                throw error;
            }
            applianceId = Number(data?.id);
        }

        if (applianceId && orderProjectAppliancesState.selectedManualFile) {
            setOrderProjectAppliancesLoading(true, 'Enviando manual...');
            await uploadOrderProjectApplianceManualIfNeeded(applianceId);
        }

        resetOrderProjectApplianceForm();
        await loadOrderProjectAppliancesModalData();
        setOrderProjectAppliancesLoading(true, 'Eletro salvo!', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
    } catch (error) {
        setOrderProjectAppliancesLoading(true, error.message || 'Erro ao salvar.', 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
        alertAppDialog(error.message || 'Erro ao salvar eletro.', { variant: 'warning', title: 'Aviso' });
    } finally {
        setOrderProjectAppliancesLoading(false);
    }
}

async function deleteOrderProjectAppliance() {
    if (!orderProjectAppliancesState.canEdit) return;

    const editingId = Number(orderProjectAppliancesState.editingId);
    if (!editingId) return;

    const confirmed = await confirmAppDialog('Excluir este eletro da lista?');
    if (!confirmed) return;

    try {
        setOrderProjectAppliancesLoading(true, 'Excluindo...');
        const { error } = await supabaseClient
            .from('OrderProjectAppliance')
            .delete()
            .eq('id', editingId);
        if (error) throw error;
        resetOrderProjectApplianceForm();
        await loadOrderProjectAppliancesModalData();
        setOrderProjectAppliancesLoading(true, 'Eletro excluído.', 'success');
        await waitAppOverlay(APP_OVERLAY_SUCCESS_MS);
    } catch (error) {
        setOrderProjectAppliancesLoading(true, error.message || 'Erro ao excluir.', 'error');
        await waitAppOverlay(APP_OVERLAY_ERROR_MS);
    } finally {
        setOrderProjectAppliancesLoading(false);
    }
}

async function openOrderProjectAppliancesModal(projectId, projectName = '') {
    const normalizedId = Number(projectId);
    if (!normalizedId) return;

    let project = (typeof orderProjectsCache !== 'undefined' ? orderProjectsCache : [])
        .find(item => Number(item.id) === normalizedId);

    if (!project?.orderId) {
        project = await fetchOrderProjectApplianceContext(normalizedId);
    }

    if (!project) {
        alertAppDialog('Projeto não encontrado.');
        return;
    }

    if (!currentUser) {
        alertAppDialog('Faça login para visualizar a lista de eletros.');
        return;
    }

    const canEdit = typeof canEditOrderProjectDescriptiveAndAppliances === 'function'
        ? canEditOrderProjectDescriptiveAndAppliances(project, project.orderId)
        : canAccessOrderProjectDescriptiveAndAppliances(project, project.orderId);

    orderProjectAppliancesState.orderProjectId = normalizedId;
    orderProjectAppliancesState.canEdit = canEdit;
    orderProjectAppliancesState.orderId = Number(project.orderId);
    orderProjectAppliancesState.orderCode = project.order?.orderCode || '';
    orderProjectAppliancesState.projectName = projectName || project.name || 'Projeto';

    const subtitle = document.getElementById('order-project-appliances-modal-subtitle');
    if (subtitle) subtitle.textContent = orderProjectAppliancesState.projectName;

    resetOrderProjectApplianceForm();

    setOrderProjectAppliancesLoading(true, 'Carregando...');
    try {
        if (canEdit && typeof populateOrderProjectApplianceTypeSelect === 'function') {
            await populateOrderProjectApplianceTypeSelect('order-project-appliance-type', null, true);
        }
        await loadOrderProjectAppliancesModalData();
        setOrderProjectAppliancesModalEditMode(canEdit);
        toggleModal('order-project-appliances-modal', true);
    } catch (error) {
        alertAppDialog(error.message || 'Não foi possível carregar a lista.');
    } finally {
        setOrderProjectAppliancesLoading(false);
    }
}

function bindOrderProjectAppliancesModalEvents() {
    document.getElementById('btn-close-order-project-appliances')?.addEventListener('click', () => {
        toggleModal('order-project-appliances-modal', false);
    });
    document.getElementById('btn-order-project-appliance-save')?.addEventListener('click', saveOrderProjectAppliance);
    document.getElementById('btn-order-project-appliance-delete')?.addEventListener('click', deleteOrderProjectAppliance);
    document.getElementById('btn-order-project-appliance-type-create')
        ?.addEventListener('click', saveOrderProjectApplianceTypeFromModal);
    document.getElementById('order-project-appliance-type-new-name')?.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        saveOrderProjectApplianceTypeFromModal();
    });
    document.getElementById('btn-order-project-appliance-select-manual')?.addEventListener('click', () => {
        document.getElementById('order-project-appliance-manual-input')?.click();
    });
    document.getElementById('order-project-appliance-manual-input')?.addEventListener('change', event => {
        const file = event.target.files?.[0] || null;
        orderProjectAppliancesState.selectedManualFile = file;
        const display = document.getElementById('order-project-appliance-manual-display');
        if (display) display.value = file?.name || '';
    });
    document.getElementById('order-project-appliances-list')?.addEventListener('click', async event => {
        const btn = event.target.closest('.order-project-appliance-edit-btn');
        if (!btn) return;
        const id = Number(btn.dataset.applianceId);
        const item = orderProjectAppliancesState.items.find(row => Number(row.id) === id);
        if (item && orderProjectAppliancesState.canEdit) {
            await fillOrderProjectApplianceForm(item);
        }
    });
}

window.openOrderProjectAppliancesModal = openOrderProjectAppliancesModal;
window.bindOrderProjectAppliancesModalEvents = bindOrderProjectAppliancesModalEvents;