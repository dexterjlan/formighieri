let orderProjectApplianceTypesCache = [];

function compareOrderProjectApplianceTypeNames(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'pt-BR', { sensitivity: 'base' });
}

function sortOrderProjectApplianceTypesByName(rows = []) {
    return [...rows].sort((left, right) =>
        compareOrderProjectApplianceTypeNames(left?.name, right?.name)
    );
}

function isOrderProjectApplianceTypeTableMissingError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('orderprojectappliancetype');
}

function isOrderProjectApplianceUsageTableMissingError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('orderprojectappliance');
}

async function loadOrderProjectApplianceTypes(activeOnly = false) {
    let query = supabaseClient
        .from('OrderProjectApplianceType')
        .select('id, name, isActive')
        .order('name', { ascending: true });

    if (activeOnly) {
        query = query.eq('isActive', true);
    }

    const { data, error } = await query;

    if (error) {
        if (isOrderProjectApplianceTypeTableMissingError(error)) {
            orderProjectApplianceTypesCache = [];
            return [];
        }
        console.error('loadOrderProjectApplianceTypes:', error);
        orderProjectApplianceTypesCache = [];
        return [];
    }

    orderProjectApplianceTypesCache = sortOrderProjectApplianceTypesByName(data || []);
    return orderProjectApplianceTypesCache;
}

function getOrderProjectApplianceTypeOptionsHtml(selectedId = null, activeOnly = true) {
    const rows = (orderProjectApplianceTypesCache || []).filter(row =>
        !activeOnly || row.isActive !== false
    );
    const normalizedSelected = selectedId != null && selectedId !== '' ? Number(selectedId) : null;

    const options = ['<option value="">Selecione o tipo</option>'];
    rows.forEach(row => {
        const id = Number(row.id);
        const selected = normalizedSelected === id ? ' selected' : '';
        options.push(`<option value="${id}"${selected}>${escapeHtml(row.name)}</option>`);
    });
    return options.join('');
}

async function populateOrderProjectApplianceTypeSelect(selectId, selectedId = null, activeOnly = true) {
    const select = document.getElementById(selectId);
    if (!select) return;

    await loadOrderProjectApplianceTypes(activeOnly);
    const hadValue = select.value;
    select.innerHTML = getOrderProjectApplianceTypeOptionsHtml(selectedId, activeOnly);

    if (selectedId == null && hadValue) {
        const stillExists = [...select.options].some(option => option.value === hadValue);
        if (stillExists) select.value = hadValue;
    }
}

function resolveOrderProjectApplianceTypeSelectionByName(applianceTypeName, applianceTypeId = null) {
    const rows = orderProjectApplianceTypesCache || [];
    const byId = Number(applianceTypeId);
    if (byId) {
        const match = rows.find(row => Number(row.id) === byId);
        if (match) return { id: match.id, name: match.name };
    }

    const normalized = String(applianceTypeName || '').trim().toLowerCase();
    if (!normalized) return { id: null, name: '' };

    const match = rows.find(row => String(row.name || '').trim().toLowerCase() === normalized);
    return match
        ? { id: Number(match.id), name: match.name }
        : { id: null, name: String(applianceTypeName || '').trim() };
}

async function loadGestaoOrderProjectApplianceTypesList() {
    const tbody = document.getElementById('gestao-order-project-appliance-types-list');
    const hint = document.getElementById('gestao-order-project-appliance-types-sql-hint');
    if (!tbody) return;

    const types = await loadOrderProjectApplianceTypes(false);

    if (!types.length && !orderProjectApplianceTypesCache.length) {
        const probe = await supabaseClient.from('OrderProjectApplianceType').select('id').limit(1);
        if (probe.error && isOrderProjectApplianceTypeTableMissingError(probe.error)) {
            hint?.classList.remove('hidden');
            tbody.innerHTML = '';
            return;
        }
    }

    hint?.classList.add('hidden');

    if (!types.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="p-6 text-center text-xs text-slate-400">Nenhum tipo cadastrado.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = types.map(row => `
        <tr data-appliance-type-id="${row.id}">
            <td class="p-3">
                <input type="text" required
                    class="gestao-order-project-appliance-type-name w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg"
                    value="${escapeHtml(row.name)}">
            </td>
            <td class="p-3 text-center">
                <input type="checkbox"
                    class="gestao-order-project-appliance-type-active h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    ${row.isActive !== false ? 'checked' : ''}>
            </td>
            <td class="p-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button"
                        class="gestao-save-order-project-appliance-type text-xs bg-indigo-700 text-white hover:bg-indigo-800 px-2.5 py-1 rounded-lg font-medium">
                        Salvar
                    </button>
                    <button type="button"
                        class="gestao-delete-order-project-appliance-type text-xs bg-white border border-red-200 text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg font-medium">
                        Excluir
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

async function createOrderProjectApplianceType(name) {
    const trimmed = String(name || '').trim();
    if (!trimmed) {
        return { error: 'Informe o nome do tipo de eletro.' };
    }

    const { data: existingRows, error: lookupError } = await supabaseClient
        .from('OrderProjectApplianceType')
        .select('id, name, isActive')
        .ilike('name', trimmed)
        .limit(1);

    if (lookupError) {
        if (isOrderProjectApplianceTypeTableMissingError(lookupError)) {
            return {
                error: 'Execute supabase/feats/order-project-appliance-type.sql no Supabase SQL Editor.'
            };
        }
        return { error: lookupError.message || 'Erro ao verificar tipos.' };
    }

    const existing = existingRows?.[0];
    const now = new Date().toISOString();
    const userId = currentUser?.id || null;

    if (existing?.id) {
        if (existing.isActive === false) {
            const { error: reactivateError } = await supabaseClient
                .from('OrderProjectApplianceType')
                .update({
                    isActive: true,
                    updatedAt: now,
                    updatedById: userId
                })
                .eq('id', existing.id);

            if (reactivateError) {
                return { error: reactivateError.message || 'Erro ao reativar tipo.' };
            }
            existing.isActive = true;
        }
        await loadOrderProjectApplianceTypes(false);
        return { data: existing };
    }

    const { data, error } = await supabaseClient
        .from('OrderProjectApplianceType')
        .insert({
            name: trimmed,
            isActive: true,
            createdAt: now,
            updatedAt: now,
            createdById: userId,
            updatedById: userId
        })
        .select('id, name, isActive')
        .single();

    if (error) {
        const duplicate = error.code === '23505' || /unique/i.test(error.message || '');
        if (duplicate) {
            await loadOrderProjectApplianceTypes(false);
            const raced = (orderProjectApplianceTypesCache || []).find(row =>
                String(row.name || '').trim().toLowerCase() === trimmed.toLowerCase()
            );
            if (raced?.id) return { data: raced };
        }
        return {
            error: duplicate
                ? `Já existe o tipo "${trimmed}".`
                : `${error.message} Execute supabase/feats/order-project-appliance-type.sql no Supabase SQL Editor.`
        };
    }

    await loadOrderProjectApplianceTypes(false);
    return { data };
}

async function addGestaoOrderProjectApplianceType(event) {
    event.preventDefault();
    if (!canAccessGestao()) return;

    const nameInput = document.getElementById('gestao-new-order-project-appliance-type-name');
    const name = nameInput?.value?.trim();
    if (!name) {
        alertAppDialog('Informe o nome do tipo de eletro.');
        return;
    }

    await withGestaoCadastroSaveOverlay(document.getElementById('gestao-order-project-appliance-types-panel'), async () => {
        const result = await createOrderProjectApplianceType(name);
        if (result.error) {
            alertAppDialog(result.error);
            return;
        }

        if (nameInput) nameInput.value = '';
        await loadGestaoOrderProjectApplianceTypesList();
    });
}

async function saveGestaoOrderProjectApplianceTypeRow(row) {
    if (!row || !canAccessGestao()) return;

    const typeId = Number(row.dataset.applianceTypeId);
    const name = row.querySelector('.gestao-order-project-appliance-type-name')?.value?.trim();
    const isActive = Boolean(row.querySelector('.gestao-order-project-appliance-type-active')?.checked);
    const previous = (orderProjectApplianceTypesCache || []).find(item => Number(item.id) === typeId);
    const previousName = previous?.name || name;

    if (!name) {
        alertAppDialog('Informe o nome do tipo de eletro.');
        return;
    }

    await withGestaoCadastroSaveOverlay(document.getElementById('gestao-order-project-appliance-types-panel'), async () => {
        const now = new Date().toISOString();
        const userId = currentUser?.id || null;

        const { error } = await supabaseClient
            .from('OrderProjectApplianceType')
            .update({
                name,
                isActive,
                updatedAt: now,
                updatedById: userId
            })
            .eq('id', typeId);

        if (error) {
            const duplicate = error.code === '23505' || /unique/i.test(error.message || '');
            alertAppDialog(duplicate ? `Já existe o tipo "${name}".` : error.message);
            return;
        }

        if (previousName !== name) {
            await supabaseClient
                .from('OrderProjectAppliance')
                .update({ applianceType: name, updatedAt: now, updatedById: userId })
                .eq('applianceTypeId', typeId);
        }

        await loadGestaoOrderProjectApplianceTypesList();
    });
}

async function deleteGestaoOrderProjectApplianceTypeRow(row) {
    if (!row || !canAccessGestao()) return;

    const typeId = Number(row.dataset.applianceTypeId);
    const name = row.querySelector('.gestao-order-project-appliance-type-name')?.value?.trim() || 'este tipo';

    const { count: countByFk, error: fkError } = await supabaseClient
        .from('OrderProjectAppliance')
        .select('id', { count: 'exact', head: true })
        .eq('applianceTypeId', typeId);

    if (fkError && !isOrderProjectApplianceUsageTableMissingError(fkError)) {
        alertAppDialog('Erro ao verificar uso do tipo: ' + fkError.message);
        return;
    }

    let usageCount = Number(countByFk) || 0;
    if (!usageCount) {
        const { count: countByName, error: nameError } = await supabaseClient
            .from('OrderProjectAppliance')
            .select('id', { count: 'exact', head: true })
            .ilike('applianceType', name);

        if (nameError && !isOrderProjectApplianceUsageTableMissingError(nameError)) {
            alertAppDialog('Erro ao verificar uso do tipo: ' + nameError.message);
            return;
        }
        usageCount = Number(countByName) || 0;
    }

    if (usageCount > 0) {
        alertAppDialog(`O tipo "${name}" está em uso em ${usageCount} eletro(s) de projeto. Desative-o em vez de excluir.`);
        return;
    }

    if (!(await confirmAppDialog(`Excluir o tipo "${name}"?`))) return;

    const { error } = await supabaseClient
        .from('OrderProjectApplianceType')
        .delete()
        .eq('id', typeId);

    if (error) {
        alertAppDialog('Erro ao excluir tipo: ' + error.message);
        return;
    }

    await loadGestaoOrderProjectApplianceTypesList();
}

function bindGestaoOrderProjectApplianceTypeEvents() {
    document.getElementById('gestao-new-order-project-appliance-type-form')
        ?.addEventListener('submit', addGestaoOrderProjectApplianceType);

    document.getElementById('gestao-order-project-appliance-types-list')?.addEventListener('click', event => {
        const saveButton = event.target.closest('.gestao-save-order-project-appliance-type');
        if (saveButton) {
            event.preventDefault();
            saveGestaoOrderProjectApplianceTypeRow(saveButton.closest('tr'));
            return;
        }

        const deleteButton = event.target.closest('.gestao-delete-order-project-appliance-type');
        if (deleteButton) {
            event.preventDefault();
            deleteGestaoOrderProjectApplianceTypeRow(deleteButton.closest('tr'));
        }
    });
}

window.loadOrderProjectApplianceTypes = loadOrderProjectApplianceTypes;
window.createOrderProjectApplianceType = createOrderProjectApplianceType;
window.populateOrderProjectApplianceTypeSelect = populateOrderProjectApplianceTypeSelect;
window.resolveOrderProjectApplianceTypeSelectionByName = resolveOrderProjectApplianceTypeSelectionByName;
window.loadGestaoOrderProjectApplianceTypesList = loadGestaoOrderProjectApplianceTypesList;
window.bindGestaoOrderProjectApplianceTypeEvents = bindGestaoOrderProjectApplianceTypeEvents;