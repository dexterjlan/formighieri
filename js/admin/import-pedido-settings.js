let importConsultorFgpUsersCache = [];

function setSettingsNavActive(panelKey) {
    const buttons = {
        geral: document.getElementById('settings-nav-geral'),
        'activity-log': document.getElementById('settings-nav-activity-log'),
        'matrix-test': document.getElementById('settings-nav-matrix-test'),
        'barcode-test': document.getElementById('settings-nav-barcode-test'),
        'import-pedido': document.getElementById('settings-nav-import-pedido'),
        'addr-label': document.getElementById('settings-nav-addr-label'),
        'calendar-event-types': document.getElementById('settings-nav-calendar-event-types'),
        'deal-stages': document.getElementById('settings-nav-deal-stages'),
        'lost-reasons': document.getElementById('settings-nav-lost-reasons'),
        'project-status': document.getElementById('settings-nav-project-status'),
        'create-detailing': document.getElementById('settings-nav-create-detailing'),
        'cancel-detailing': document.getElementById('settings-nav-cancel-detailing'),
        'compra-status': document.getElementById('settings-nav-compra-status'),
        usuarios: document.getElementById('settings-nav-usuarios')
    };

    Object.entries(buttons).forEach(([key, button]) => {
        if (!button) return;
        button.classList.add('app-nav-item', 'app-nav-item--nested');
        button.classList.toggle('is-active', key === panelKey);
    });

    document.getElementById('settings-general-panel')?.classList.toggle('hidden', panelKey !== 'geral');
    document.getElementById('settings-activity-log-panel')?.classList.toggle('hidden', panelKey !== 'activity-log');
    document.getElementById('settings-matrix-test-panel')?.classList.toggle('hidden', panelKey !== 'matrix-test');
    document.getElementById('settings-barcode-test-panel')?.classList.toggle('hidden', panelKey !== 'barcode-test');
    document.getElementById('settings-import-pedido-panel')?.classList.toggle('hidden', panelKey !== 'import-pedido');
    document.getElementById('settings-addr-label-panel')?.classList.toggle('hidden', panelKey !== 'addr-label');

    const cadastroPanels = typeof SETTINGS_CADASTRO_PANELS === 'object' ? SETTINGS_CADASTRO_PANELS : {};
    Object.entries(cadastroPanels).forEach(([key, panelId]) => {
        document.getElementById(panelId)?.classList.toggle('hidden', panelKey !== key);
    });

    const settingsLayout = document.getElementById('system-settings-layout');
    if (settingsLayout) {
        const wide = panelKey === 'activity-log';
        settingsLayout.classList.toggle('max-w-6xl', !wide);
        settingsLayout.classList.toggle('max-w-none', wide);
        settingsLayout.classList.toggle('w-full', wide);
    }

    if (typeof saveAppNavState === 'function') {
        saveAppNavState({ view: 'settings', settingsNav: panelKey });
    }
}

function renderImportStatusWpsList(rows) {
    const tbody = document.getElementById('import-status-wps-list');
    if (!tbody) return;

    if (!rows.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="p-6 text-center text-xs text-amber-700">
                    Nenhum mapeamento cadastrado. Execute <code>supabase/create-import-wps-mappings.sql</code> no Supabase ou adicione abaixo.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = rows.map(row => `
        <tr data-row-id="${row.id}">
            <td class="p-3">
                <input type="text" class="import-status-wps-field w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg"
                    data-field="statusWps" value="${escapeHtml(row.statusWps || '')}" required>
            </td>
            <td class="p-3">
                <input type="text" class="import-status-wps-field w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg"
                    data-field="statusFgp" value="${escapeHtml(row.statusFgp || '')}" required>
            </td>
            <td class="p-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" class="import-status-wps-save text-xs bg-slate-900 text-white hover:bg-slate-800 px-2.5 py-1 rounded-lg font-medium">
                        Salvar
                    </button>
                    <button type="button" class="import-status-wps-delete text-xs bg-white border border-red-200 text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg font-medium">
                        Excluir
                    </button>
                </div>
            </td>
        </tr>
    `).join('');

    tbody.querySelectorAll('.import-status-wps-save').forEach(button => {
        button.addEventListener('click', () => saveImportStatusWpsRow(button.closest('tr')));
    });
    tbody.querySelectorAll('.import-status-wps-delete').forEach(button => {
        button.addEventListener('click', () => deleteImportStatusWpsRow(button.closest('tr')));
    });
}

function renderImportConsultorWpsList(rows) {
    const tbody = document.getElementById('import-consultor-wps-list');
    if (!tbody) return;

    if (!rows.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="p-6 text-center text-xs text-amber-700">
                    Nenhum mapeamento cadastrado. Execute <code>supabase/create-import-wps-mappings.sql</code> no Supabase ou adicione abaixo.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = rows.map(row => `
        <tr data-row-id="${row.id}">
            <td class="p-3">
                <input type="text" class="import-consultor-wps-field w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg"
                    data-field="consultantWps" value="${escapeHtml(row.consultantWps || '')}" required>
            </td>
            <td class="p-3">
                ${getImportConsultorFgpSelectHtml(row.consultantFgp || '')}
            </td>
            <td class="p-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" class="import-consultor-wps-save text-xs bg-slate-900 text-white hover:bg-slate-800 px-2.5 py-1 rounded-lg font-medium">
                        Salvar
                    </button>
                    <button type="button" class="import-consultor-wps-delete text-xs bg-white border border-red-200 text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg font-medium">
                        Excluir
                    </button>
                </div>
            </td>
        </tr>
    `).join('');

    tbody.querySelectorAll('.import-consultor-wps-save').forEach(button => {
        button.addEventListener('click', () => saveImportConsultorWpsRow(button.closest('tr')));
    });
    tbody.querySelectorAll('.import-consultor-wps-delete').forEach(button => {
        button.addEventListener('click', () => deleteImportConsultorWpsRow(button.closest('tr')));
    });
}

async function loadImportConsultorFgpUsers() {
    const { data, error } = await supabaseClient
        .from('appUsers')
        .select('id, name')
        .eq('isActive', true)
        .eq('role', 'Consultor')
        .order('name', { ascending: true });

    if (error) {
        console.error('loadImportConsultorFgpUsers:', error);
        importConsultorFgpUsersCache = [];
        return [];
    }

    importConsultorFgpUsersCache = data || [];
    return importConsultorFgpUsersCache;
}

function getImportConsultorFgpSelectHtml(selectedName = '') {
    const normalizedSelected = String(selectedName || '').trim();
    const users = importConsultorFgpUsersCache;
    const selectClass = 'import-consultor-wps-field w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-amber-600';

    if (!users.length) {
        return `<select class="${selectClass}" data-field="consultantFgp" required disabled>
            <option value="">Cadastre consultores ativos</option>
        </select>`;
    }

    const hasSelected = users.some(user => user.name === normalizedSelected);
    let optionsHtml = '';

    if (!normalizedSelected || hasSelected) {
        optionsHtml += '<option value="">Selecione...</option>';
    }

    if (normalizedSelected && !hasSelected) {
        optionsHtml += `<option value="${escapeHtml(normalizedSelected)}" selected>${escapeHtml(normalizedSelected)} (não encontrado)</option>`;
    }

    optionsHtml += users.map(user => {
        const selected = user.name === normalizedSelected ? ' selected' : '';
        return `<option value="${escapeHtml(user.name)}"${selected}>${escapeHtml(user.name)}</option>`;
    }).join('');

    return `<select class="${selectClass}" data-field="consultantFgp" required>${optionsHtml}</select>`;
}

function populateImportConsultorFgpNewSelect(selectedName = '') {
    const select = document.getElementById('import-consultor-wps-new-fgp');
    if (!select) return;

    const normalizedSelected = String(selectedName || '').trim();
    const users = importConsultorFgpUsersCache;

    select.innerHTML = '';
    select.disabled = false;

    if (!users.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'Cadastre consultores ativos';
        select.appendChild(option);
        select.disabled = true;
        return;
    }

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Selecione...';
    select.appendChild(placeholder);

    users.forEach(user => {
        const option = document.createElement('option');
        option.value = user.name;
        option.textContent = user.name;
        if (user.name === normalizedSelected) {
            option.selected = true;
            placeholder.selected = false;
        }
        select.appendChild(option);
    });
}

function renderImportMarceneiroWpsList(rows) {
    const tbody = document.getElementById('import-marceneiro-wps-list');
    if (!tbody) return;

    if (!rows.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="p-6 text-center text-xs text-amber-700">
                    Nenhum mapeamento cadastrado. Execute <code>supabase/create-import-wps-mappings.sql</code> no Supabase ou adicione abaixo.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = rows.map(row => `
        <tr data-row-id="${row.id}">
            <td class="p-3">
                <input type="text" class="import-marceneiro-wps-field w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg"
                    data-field="cabinetMakerWps" value="${escapeHtml(row.cabinetMakerWps || '')}" required>
            </td>
            <td class="p-3">
                <input type="text" class="import-marceneiro-wps-field w-full px-2 py-1.5 text-sm border border-slate-200 rounded-lg"
                    data-field="cabinetMakerFgp" value="${escapeHtml(row.cabinetMakerFgp || '')}" required>
            </td>
            <td class="p-3">
                <div class="flex flex-wrap gap-1.5">
                    <button type="button" class="import-marceneiro-wps-save text-xs bg-slate-900 text-white hover:bg-slate-800 px-2.5 py-1 rounded-lg font-medium">
                        Salvar
                    </button>
                    <button type="button" class="import-marceneiro-wps-delete text-xs bg-white border border-red-200 text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg font-medium">
                        Excluir
                    </button>
                </div>
            </td>
        </tr>
    `).join('');

    tbody.querySelectorAll('.import-marceneiro-wps-save').forEach(button => {
        button.addEventListener('click', () => saveImportMarceneiroWpsRow(button.closest('tr')));
    });
    tbody.querySelectorAll('.import-marceneiro-wps-delete').forEach(button => {
        button.addEventListener('click', () => deleteImportMarceneiroWpsRow(button.closest('tr')));
    });
}

function readImportWpsRowValues(row, fieldClass) {
    const values = {};
    row.querySelectorAll(`.${fieldClass}`).forEach(input => {
        values[input.dataset.field] = input.value.trim();
    });
    return values;
}

async function loadImportPedidoSettings() {
    await loadImportConsultorFgpUsers();
    populateImportConsultorFgpNewSelect();

    const [statusResult, consultorResult, marceneiroResult] = await Promise.all([
        supabaseClient.from('importStatusWPS').select('id, statusWps, statusFgp').order('statusWps', { ascending: true }),
        supabaseClient.from('importConsultorWPS').select('id, consultantWps, consultantFgp').order('consultantWps', { ascending: true }),
        supabaseClient.from('importMarceneiroWPS').select('id, cabinetMakerWps, cabinetMakerFgp').order('cabinetMakerWps', { ascending: true })
    ]);

    if (statusResult.error) {
        renderImportStatusWpsList([]);
        if (!statusResult.error.message?.includes('importStatusWPS')) {
            alertAppDialog('Erro ao carregar status WPS: ' + statusResult.error.message);
        }
    } else {
        renderImportStatusWpsList(statusResult.data || []);
    }

    if (consultorResult.error) {
        renderImportConsultorWpsList([]);
        if (!consultorResult.error.message?.includes('importConsultorWPS')) {
            alertAppDialog('Erro ao carregar consultor WPS: ' + consultorResult.error.message);
        }
    } else {
        renderImportConsultorWpsList(consultorResult.data || []);
    }

    if (marceneiroResult.error) {
        renderImportMarceneiroWpsList([]);
        if (!marceneiroResult.error.message?.includes('importMarceneiroWPS')) {
            alertAppDialog('Erro ao carregar marceneiro WPS: ' + marceneiroResult.error.message);
        }
    } else {
        renderImportMarceneiroWpsList(marceneiroResult.data || []);
    }
}

async function saveImportStatusWpsRow(row) {
    if (!row || !isAdmin()) return;

    const rowId = Number(row.dataset.rowId);
    const values = readImportWpsRowValues(row, 'import-status-wps-field');

    if (!values.statusWps || !values.statusFgp) {
        alertAppDialog('Informe StatusWPS e StatusFGP.');
        return;
    }

    const { error } = await supabaseClient
        .from('importStatusWPS')
        .update(values)
        .eq('id', rowId);

    if (error) {
        alertAppDialog('Erro ao salvar status WPS: ' + error.message);
        return;
    }

    await loadImportPedidoSettings();
}

async function deleteImportStatusWpsRow(row) {
    if (!row || !isAdmin()) return;

    const rowId = Number(row.dataset.rowId);
    const values = readImportWpsRowValues(row, 'import-status-wps-field');
    if (!(await confirmAppDialog(`Excluir mapeamento "${values.statusWps}" → "${values.statusFgp}"?`))) return;

    const { error } = await supabaseClient
        .from('importStatusWPS')
        .delete()
        .eq('id', rowId);

    if (error) {
        alertAppDialog('Erro ao excluir status WPS: ' + error.message);
        return;
    }

    await loadImportPedidoSettings();
}

async function addImportStatusWps(event) {
    event.preventDefault();
    if (!isAdmin()) return;

    const statusWps = document.getElementById('import-status-wps-new-wps')?.value.trim();
    const statusFgp = document.getElementById('import-status-wps-new-fgp')?.value.trim();

    if (!statusWps || !statusFgp) {
        alertAppDialog('Informe StatusWPS e StatusFGP.');
        return;
    }

    const { error } = await supabaseClient
        .from('importStatusWPS')
        .insert({ statusWps, statusFgp });

    if (error) {
        alertAppDialog('Erro ao adicionar status WPS: ' + error.message);
        return;
    }

    event.target.reset();
    await loadImportPedidoSettings();
}

async function saveImportConsultorWpsRow(row) {
    if (!row || !isAdmin()) return;

    const rowId = Number(row.dataset.rowId);
    const values = readImportWpsRowValues(row, 'import-consultor-wps-field');

    if (!values.consultantWps || !values.consultantFgp) {
        alertAppDialog('Informe ConsultorWPS e ConsultorFGP.');
        return;
    }

    const { error } = await supabaseClient
        .from('importConsultorWPS')
        .update(values)
        .eq('id', rowId);

    if (error) {
        alertAppDialog('Erro ao salvar consultor WPS: ' + error.message);
        return;
    }

    await loadImportPedidoSettings();
}

async function deleteImportConsultorWpsRow(row) {
    if (!row || !isAdmin()) return;

    const rowId = Number(row.dataset.rowId);
    const values = readImportWpsRowValues(row, 'import-consultor-wps-field');
    if (!(await confirmAppDialog(`Excluir mapeamento "${values.consultantWps}" → "${values.consultantFgp}"?`))) return;

    const { error } = await supabaseClient
        .from('importConsultorWPS')
        .delete()
        .eq('id', rowId);

    if (error) {
        alertAppDialog('Erro ao excluir consultor WPS: ' + error.message);
        return;
    }

    await loadImportPedidoSettings();
}

async function addImportConsultorWps(event) {
    event.preventDefault();
    if (!isAdmin()) return;

    const consultorWps = document.getElementById('import-consultor-wps-new-wps')?.value.trim();
    const consultorFgp = document.getElementById('import-consultor-wps-new-fgp')?.value.trim();

    if (!consultorWps || !consultorFgp) {
        alertAppDialog('Informe ConsultorWPS e ConsultorFGP.');
        return;
    }

    const { error } = await supabaseClient
        .from('importConsultorWPS')
        .insert({ consultantWps, consultantFgp });

    if (error) {
        alertAppDialog('Erro ao adicionar consultor WPS: ' + error.message);
        return;
    }

    event.target.reset();
    await loadImportPedidoSettings();
}

async function saveImportMarceneiroWpsRow(row) {
    if (!row || !isAdmin()) return;

    const rowId = Number(row.dataset.rowId);
    const values = readImportWpsRowValues(row, 'import-marceneiro-wps-field');

    if (!values.cabinetMakerWps || !values.cabinetMakerFgp) {
        alertAppDialog('Informe MarceneiroWPS e MarceneiroFGP.');
        return;
    }

    const { error } = await supabaseClient
        .from('importMarceneiroWPS')
        .update(values)
        .eq('id', rowId);

    if (error) {
        alertAppDialog('Erro ao salvar marceneiro WPS: ' + error.message);
        return;
    }

    await loadImportPedidoSettings();
}

async function deleteImportMarceneiroWpsRow(row) {
    if (!row || !isAdmin()) return;

    const rowId = Number(row.dataset.rowId);
    const values = readImportWpsRowValues(row, 'import-marceneiro-wps-field');
    if (!(await confirmAppDialog(`Excluir mapeamento "${values.cabinetMakerWps}" → "${values.cabinetMakerFgp}"?`))) return;

    const { error } = await supabaseClient
        .from('importMarceneiroWPS')
        .delete()
        .eq('id', rowId);

    if (error) {
        alertAppDialog('Erro ao excluir marceneiro WPS: ' + error.message);
        return;
    }

    await loadImportPedidoSettings();
}

async function addImportMarceneiroWps(event) {
    event.preventDefault();
    if (!isAdmin()) return;

    const marceneiroWps = document.getElementById('import-marceneiro-wps-new-wps')?.value.trim();
    const marceneiroFgp = document.getElementById('import-marceneiro-wps-new-fgp')?.value.trim();

    if (!marceneiroWps || !marceneiroFgp) {
        alertAppDialog('Informe MarceneiroWPS e MarceneiroFGP.');
        return;
    }

    const { error } = await supabaseClient
        .from('importMarceneiroWPS')
        .insert({ cabinetMakerWps: marceneiroWps, cabinetMakerFgp: marceneiroFgp });

    if (error) {
        alertAppDialog('Erro ao adicionar marceneiro WPS: ' + error.message);
        return;
    }

    event.target.reset();
    await loadImportPedidoSettings();
}

async function showImportPedidoSettingsPanel() {
    if (!isAdmin()) return;
    setSettingsNavActive('import-pedido');
    await loadImportPedidoSettings();
}

function bindImportPedidoSettingsEvents() {
    document.getElementById('settings-nav-geral')?.addEventListener('click', () => {
        setSettingsNavActive('geral');
    });
    document.getElementById('settings-nav-import-pedido')?.addEventListener('click', showImportPedidoSettingsPanel);
    document.getElementById('import-status-wps-form')?.addEventListener('submit', addImportStatusWps);
    document.getElementById('import-consultor-wps-form')?.addEventListener('submit', addImportConsultorWps);
    document.getElementById('import-marceneiro-wps-form')?.addEventListener('submit', addImportMarceneiroWps);
}
