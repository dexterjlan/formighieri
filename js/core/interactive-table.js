const INTERACTIVE_TABLE_DEFAULT_SORT_VERSION = 3;
const INTERACTIVE_TABLE_DEFAULT_SORT_SPECS = [
    { keys: ['clientName', 'client'], labels: ['cliente', 'nome do cliente'] },
    { keys: ['orderCode', 'order'], labels: ['pedido', 'codigo do pedido'] },
    { keys: ['projectName', 'project'], labels: ['projeto', 'projetos', 'nome do projeto'] }
];
const interactiveTableStates = {};

function normalizeInteractiveTableSearch(value) {
    return typeof normalizeSearchText === 'function'
        ? normalizeSearchText(value)
        : String(value || '').toLowerCase().trim();
}

function normalizeInteractiveTableSorts(defaultSort = null) {
    if (!defaultSort) return [];
    const items = Array.isArray(defaultSort) ? defaultSort : [defaultSort];
    return items
        .map(item => {
            const key = item?.key;
            if (!key) return null;
            return {
                key,
                direction: item.direction === 'desc' ? 'desc' : 'asc'
            };
        })
        .filter(Boolean);
}

function getInteractiveTableState(tableId, defaultSort = null, columns = [], options = {}) {
    const resolvedDefault = options.disableSort
        ? []
        : resolveInteractiveTableDefaultSort(defaultSort, columns);

    if (!interactiveTableStates[tableId]) {
        interactiveTableStates[tableId] = {
            sorts: resolvedDefault,
            filters: {},
            defaultSortVersion: INTERACTIVE_TABLE_DEFAULT_SORT_VERSION
        };
    }

    const state = interactiveTableStates[tableId];
    if (!Array.isArray(state.sorts)) {
        state.sorts = state.sortKey
            ? [{ key: state.sortKey, direction: state.sortDirection === 'desc' ? 'desc' : 'asc' }]
            : resolvedDefault;
        delete state.sortKey;
        delete state.sortDirection;
    }

    if (state.defaultSortVersion !== INTERACTIVE_TABLE_DEFAULT_SORT_VERSION) {
        state.sorts = resolvedDefault;
        state.defaultSortVersion = INTERACTIVE_TABLE_DEFAULT_SORT_VERSION;
    }

    if (options.disableSort) {
        state.sorts = [];
    }

    return state;
}

function getInteractiveTableSortEntry(state, columnKey) {
    const index = (state.sorts || []).findIndex(item => item.key === columnKey);
    if (index < 0) return null;
    return { ...state.sorts[index], index };
}

function cycleInteractiveTableSort(state, column) {
    const sorts = state.sorts || [];
    const index = sorts.findIndex(item => item.key === column.key);

    if (index < 0) {
        sorts.push({
            key: column.key,
            direction: column.defaultDirection || 'asc'
        });
        state.sorts = sorts;
        return;
    }

    if (sorts[index].direction === 'asc') {
        sorts[index].direction = 'desc';
        return;
    }

    sorts.splice(index, 1);
    state.sorts = sorts;
}

function isInteractiveTableColumnFilterable(column) {
    if (column.filterable === false) return false;
    if (column.filterable === true) return true;
    return column.type !== 'action';
}

function isInteractiveTableColumnFilterLocked(column) {
    return Boolean(column?.filterLocked);
}

function getInteractiveTableLockedFilterValue(column) {
    if (column?.lockedFilterValue == null) return '';
    return String(column.lockedFilterValue);
}

function applyInteractiveTableLockedFilters(state, columns = []) {
    if (!state.filters || typeof state.filters !== 'object') {
        state.filters = {};
    }
    (columns || []).forEach(column => {
        if (!column?.key || !isInteractiveTableColumnFilterLocked(column)) return;
        state.filters[column.key] = getInteractiveTableLockedFilterValue(column);
    });
    return state;
}

function isInteractiveTableColumnSortable(column) {
    if (column.sortable === false) return false;
    if (column.sortable === true) return true;
    return column.type !== 'action';
}

function columnMatchesInteractiveTableSortSpec(column, spec) {
    const key = String(column?.key || '');
    const label = normalizeInteractiveTableSearch(column?.label);
    return spec.keys.includes(key) || spec.labels.includes(label);
}

function resolveInteractiveTableDefaultSort(defaultSort = null, columns = []) {
    if (Array.isArray(defaultSort) && defaultSort.length === 0) return [];
    const explicit = normalizeInteractiveTableSorts(defaultSort);
    if (explicit.length) return explicit;

    return INTERACTIVE_TABLE_DEFAULT_SORT_SPECS
        .map(spec => (columns || []).find(column => (
            isInteractiveTableColumnSortable(column)
            && columnMatchesInteractiveTableSortSpec(column, spec)
        )))
        .filter(Boolean)
        .map(column => ({ key: column.key, direction: 'asc' }));
}

function getInteractiveTableCellValue(row, column) {
    if (typeof column.getValue === 'function') return column.getValue(row);
    return row?.[column.key];
}

function getInteractiveTableSortValue(row, column) {
    if (typeof column.getSortValue === 'function') return column.getSortValue(row);
    if (column.sortKey) return row?.[column.sortKey];
    return getInteractiveTableCellValue(row, column);
}

function getInteractiveTableFilterValues(row, column) {
    const values = [getInteractiveTableCellValue(row, column)];
    if (column.sortKey) values.push(row?.[column.sortKey]);
    if (typeof column.getFilterValue === 'function') values.push(column.getFilterValue(row));
    if (typeof column.getSortValue === 'function') values.push(column.getSortValue(row));
    return values;
}

function toInteractiveTableTime(value) {
    if (value == null || value === '') return null;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const raw = String(value);
    const dayMonthYear = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (dayMonthYear) {
        return new Date(Number(dayMonthYear[3]), Number(dayMonthYear[2]) - 1, Number(dayMonthYear[1])).getTime();
    }
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? null : time;
}

function compareInteractiveTableValues(left, right, column, direction) {
    const type = column.type || 'text';
    const dir = direction === 'desc' ? -1 : 1;
    const leftEmpty = left == null || left === '';
    const rightEmpty = right == null || right === '';

    if (leftEmpty && rightEmpty) return 0;
    if (leftEmpty) return 1;
    if (rightEmpty) return -1;

    if (type === 'date' || type === 'number') {
        const leftNum = type === 'date' ? toInteractiveTableTime(left) : Number(left);
        const rightNum = type === 'date' ? toInteractiveTableTime(right) : Number(right);
        const leftInvalid = leftNum == null || Number.isNaN(leftNum);
        const rightInvalid = rightNum == null || Number.isNaN(rightNum);
        if (leftInvalid && rightInvalid) return 0;
        if (leftInvalid) return 1;
        if (rightInvalid) return -1;
        if (leftNum === rightNum) return 0;
        return leftNum < rightNum ? -dir : dir;
    }

    return dir * String(left).localeCompare(String(right), 'pt-BR', {
        sensitivity: 'base',
        numeric: true
    });
}

function isInteractiveTableColumnMultiSelectFilter(column) {
    return column?.filterType === 'multiSelect';
}

function parseInteractiveTableMultiSelectFilter(raw) {
    if (raw == null || raw === '') return [];
    if (Array.isArray(raw)) return raw.map(value => String(value)).filter(Boolean);
    try {
        const parsed = JSON.parse(String(raw));
        if (Array.isArray(parsed)) return parsed.map(value => String(value)).filter(Boolean);
    } catch (_) {
        /* legado: valores separados por | */
    }
    return String(raw).split('|').map(value => value.trim()).filter(Boolean);
}

function serializeInteractiveTableMultiSelectFilter(values = []) {
    const list = (values || []).map(value => String(value)).filter(Boolean);
    return list.length ? JSON.stringify(list) : '';
}

function rowMatchesInteractiveTableMultiSelectFilter(row, column, selectedValues = []) {
    if (!selectedValues.length) return true;

    const selected = new Set(selectedValues.map(value => normalizeInteractiveTableSearch(value)));
    const matchValues = typeof column.filterMatchValue === 'function'
        ? [column.filterMatchValue(row)]
        : [getInteractiveTableCellValue(row, column)];

    return matchValues.some(value => {
        if (value == null || value === '') return false;
        return selected.has(normalizeInteractiveTableSearch(value));
    });
}

function getInteractiveTableMultiSelectFilterSummary(selectedValues = [], placeholder = 'Status') {
    if (!selectedValues.length) return `Filtrar ${placeholder}`;
    if (selectedValues.length === 1) return selectedValues[0];
    return `${selectedValues.length} selecionados`;
}

function filterInteractiveTableRows(rows, columns, filters = {}) {
    return (rows || []).filter(row => columns.every(column => {
        if (!isInteractiveTableColumnFilterable(column)) return true;
        if (isInteractiveTableColumnFilterLocked(column)) return true;

        if (isInteractiveTableColumnMultiSelectFilter(column)) {
            const selected = parseInteractiveTableMultiSelectFilter(filters[column.key]);
            if (!selected.length) return true;
            return rowMatchesInteractiveTableMultiSelectFilter(row, column, selected);
        }

        const query = normalizeInteractiveTableSearch(filters[column.key]);
        if (!query) return true;
        return getInteractiveTableFilterValues(row, column).some(value => (
            normalizeInteractiveTableSearch(value).includes(query)
        ));
    }));
}

function sortInteractiveTableRows(rows, columns, sorts = []) {
    const activeSorts = (sorts || [])
        .map(sort => {
            const column = columns.find(item => item.key === sort.key);
            if (!column || !isInteractiveTableColumnSortable(column)) return null;
            return { column, direction: sort.direction };
        })
        .filter(Boolean);

    if (!activeSorts.length) return [...rows];

    return [...rows].sort((left, right) => {
        for (const { column, direction } of activeSorts) {
            const result = compareInteractiveTableValues(
                getInteractiveTableSortValue(left, column),
                getInteractiveTableSortValue(right, column),
                column,
                direction
            );
            if (result) return result;
        }
        return 0;
    });
}

function getInteractiveTableVisibleRows(rows, columns, state) {
    const filtered = filterInteractiveTableRows(rows, columns, state.filters);
    return sortInteractiveTableRows(filtered, columns, state.sorts);
}

function hasInteractiveTableClearableFilters(filters = {}, columns = []) {
    const lockedKeys = new Set(
        (columns || [])
            .filter(column => isInteractiveTableColumnFilterLocked(column))
            .map(column => column.key)
    );
  return Object.entries(filters).some(([key, value]) => {
        if (lockedKeys.has(key)) return false;
        const column = (columns || []).find(item => item.key === key);
        if (isInteractiveTableColumnMultiSelectFilter(column)) {
            return parseInteractiveTableMultiSelectFilter(value).length > 0;
        }
        return String(value || '').trim();
    });
}

function formatInteractiveTableCount(visibleCount, totalCount) {
    if (visibleCount === totalCount) {
        return `${totalCount} ${totalCount === 1 ? 'registro' : 'registros'}`;
    }
    return `${visibleCount} de ${totalCount} ${totalCount === 1 ? 'registro' : 'registros'}`;
}

function getInteractiveTableSortTitle(column, state) {
    const label = column.label || 'coluna';
    const entry = getInteractiveTableSortEntry(state, column.key);
    if (!entry) return `Adicionar ordenação por ${label}`;
    if (entry.direction === 'asc') {
        return `${label}: crescente (${entry.index + 1}ª). Clique para decrescente`;
    }
    return `${label}: decrescente (${entry.index + 1}ª). Clique para remover a ordenação`;
}

function getInteractiveTableSortMeta(column, state) {
    if (!isInteractiveTableColumnSortable(column)) return '';
    const entry = getInteractiveTableSortEntry(state, column.key);
    const icon = entry ? (entry.direction === 'desc' ? '↓' : '↑') : '↕';
    const iconClass = entry
        ? 'interactive-table-sort-icon is-active'
        : 'interactive-table-sort-icon';
    const indexHtml = entry
        ? `<span class="interactive-table-sort-index">${entry.index + 1}</span>`
        : '';
    return `<span class="interactive-table-sort-meta" aria-hidden="true">
        <span class="${iconClass}">${icon}</span>
        ${indexHtml}
    </span>`;
}

function getInteractiveTableAriaSort(column, state) {
    const entry = getInteractiveTableSortEntry(state, column.key);
    if (!entry) return 'none';
    return entry.direction === 'desc' ? 'descending' : 'ascending';
}

function renderInteractiveTableCell(row, column) {
    const alignClass = column.align === 'right' ? 'text-right' : 'text-left';
    const className = column.cellClass || `p-3 text-xs text-slate-600 ${alignClass}`;
    const html = typeof column.render === 'function'
        ? column.render(row)
        : escapeHtml(getInteractiveTableCellValue(row, column) || '—');
    return `<td class="${className}">${html}</td>`;
}

function renderInteractiveTableBody(rows, columns, options = {}) {
    if (!rows.length) {
        return `<tr>
            <td colspan="${columns.length}" class="p-8 text-center text-xs text-slate-400">
                ${escapeHtml(options.filteredEmptyMessage || 'Nenhum registro encontrado com os filtros aplicados.')}
            </td>
        </tr>`;
    }

    return rows.map(row => {
        const rowClass = typeof options.getRowClass === 'function'
            ? options.getRowClass(row)
            : 'border-b border-slate-100 last:border-0';
        const rowAttrs = typeof options.getRowAttrs === 'function'
            ? ` ${options.getRowAttrs(row)}`
            : '';
        return `<tr class="${rowClass}"${rowAttrs}>${columns.map(column => renderInteractiveTableCell(row, column)).join('')}</tr>`;
    }).join('');
}

function renderInteractiveTableHead(columns, state, options = {}) {
    const disableSort = Boolean(options.disableSort);
    const sortRow = columns.map(column => {
        const alignClass = column.align === 'right' ? 'text-right' : 'text-left';
        const thClass = column.thClass || '';
        const label = escapeHtml(column.label || '');

        if (disableSort || !isInteractiveTableColumnSortable(column)) {
            const title = escapeHtml(column.title || column.label || '');
            return `<th class="${alignClass} p-3 font-semibold ${thClass}" scope="col"${title ? ` title="${title}"` : ''}>${label}</th>`;
        }

        return `<th class="${alignClass} p-3 font-semibold ${thClass}" scope="col" aria-sort="${getInteractiveTableAriaSort(column, state)}">
            <button type="button"
                class="interactive-table-sort-btn"
                data-sort-key="${escapeHtml(column.key)}"
                title="${escapeHtml(getInteractiveTableSortTitle(column, state))}">
                <span>${label}</span>
                ${getInteractiveTableSortMeta(column, state)}
            </button>
        </th>`;
    }).join('');

    const filterRow = columns.map(column => {
        const alignClass = column.align === 'right' ? 'text-right' : 'text-left';
        const thClass = column.thClass || '';
        if (!isInteractiveTableColumnFilterable(column)) {
            return `<th class="${alignClass} ${thClass}"></th>`;
        }

        const label = column.label || '';
        const locked = isInteractiveTableColumnFilterLocked(column);

        if (isInteractiveTableColumnMultiSelectFilter(column)) {
            const selected = parseInteractiveTableMultiSelectFilter(state.filters[column.key]);
            const options = Array.isArray(column.filterOptions) ? column.filterOptions : [];
            const summary = getInteractiveTableMultiSelectFilterSummary(selected, label);
            const optionsHtml = options.map(option => {
                const value = String(option.value ?? option.label ?? '');
                if (!value) return '';
                const checked = selected.some(item => (
                    normalizeInteractiveTableSearch(item) === normalizeInteractiveTableSearch(value)
                ));
                return `
                    <label class="interactive-table-multi-filter__option">
                        <input type="checkbox"
                            class="interactive-table-multi-filter__checkbox"
                            value="${escapeHtml(value)}"
                            ${checked ? 'checked' : ''}
                            ${locked ? 'disabled' : ''}>
                        <span class="interactive-table-multi-filter__option-label">${escapeHtml(option.label || value)}</span>
                    </label>
                `;
            }).join('');

            return `<th class="${alignClass} ${thClass}">
                <div class="interactive-table-multi-filter"
                    data-filter-key="${escapeHtml(column.key)}"
                    data-filter-mode="multiSelect">
                    <button type="button"
                        class="interactive-table-multi-filter__trigger"
                        aria-expanded="false"
                        aria-haspopup="listbox"
                        ${locked ? 'disabled' : ''}
                        title="${escapeHtml(label)}">
                        <span class="interactive-table-multi-filter__trigger-text">${escapeHtml(summary)}</span>
                        <span class="interactive-table-multi-filter__trigger-icon" aria-hidden="true">▾</span>
                    </button>
                    <div class="interactive-table-multi-filter__panel hidden" role="group" aria-label="${escapeHtml(`Filtrar ${label}`)}">
                        <div class="interactive-table-multi-filter__options">${optionsHtml || '<p class="interactive-table-multi-filter__empty">Sem opções</p>'}</div>
                        <div class="interactive-table-multi-filter__actions">
                            <button type="button" class="interactive-table-multi-filter__clear" data-action="clear-multi-filter">Limpar</button>
                        </div>
                    </div>
                </div>
            </th>`;
        }

        const value = escapeHtml(state.filters[column.key] || '');
        const inputClass = [
            'interactive-table-filter-input',
            column.filterInputClass || '',
            locked ? 'interactive-table-filter-input--locked' : ''
        ].filter(Boolean).join(' ');
        const lockedAttrs = locked
            ? ' readonly disabled aria-readonly="true" title="Filtro fixo no usuário logado"'
            : '';
        const ariaLabel = locked
            ? `Filtro fixo: ${label}`
            : `Filtrar ${label}`;
        return `<th class="${alignClass} ${thClass}">
            <input type="search"
                class="${escapeHtml(inputClass)}"
                data-filter-key="${escapeHtml(column.key)}"
                value="${value}"
                placeholder="Filtrar"
                aria-label="${escapeHtml(ariaLabel)}"
                autocomplete="off"${lockedAttrs}>
        </th>`;
    }).join('');

    return `
        <tr class="interactive-table-sort-row">${sortRow}</tr>
        <tr class="interactive-table-filter-row">${filterRow}</tr>
    `;
}

function mountInteractiveTable(container, config = {}) {
    if (!container) return null;

    const tableId = config.tableId || 'interactive-table';
    const columns = config.columns || [];
    const rows = config.rows || [];
    const disableSort = Boolean(config.disableSort);
    const state = applyInteractiveTableLockedFilters(
        getInteractiveTableState(tableId, config.defaultSort, columns, { disableSort }),
        columns
    );
    const minWidth = config.minWidth || '760px';

    if (!rows.length) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-8 px-4">${escapeHtml(config.emptyMessage || 'Nenhum registro.')}</p>`;
        return state;
    }

    const tableClass = config.tableClass || 'interactive-table w-full text-sm';
    const theadClass = config.theadClass || 'bg-slate-50 text-xs uppercase text-slate-500';

    container.innerHTML = `
        <div class="interactive-table-toolbar">
            <span class="interactive-table-count" data-role="count"></span>
            <div class="interactive-table-toolbar-actions">
                ${disableSort ? '' : '<button type="button" class="interactive-table-clear hidden" data-role="clear-sorts">Limpar ordenação</button>'}
                <button type="button" class="interactive-table-clear hidden" data-role="clear-filters">Limpar filtros</button>
            </div>
        </div>
        <div class="overflow-x-auto">
            <table class="${escapeHtml(tableClass)}" style="min-width: ${escapeHtml(minWidth)};" data-table-id="${escapeHtml(tableId)}">
                <thead class="${escapeHtml(theadClass)}">${renderInteractiveTableHead(columns, state, { disableSort })}</thead>
                <tbody data-role="body"></tbody>
            </table>
        </div>
    `;

    const countEl = container.querySelector('[data-role="count"]');
    const clearFiltersBtn = container.querySelector('[data-role="clear-filters"]');
    const clearSortsBtn = container.querySelector('[data-role="clear-sorts"]');
    const tbody = container.querySelector('[data-role="body"]');
    const thead = container.querySelector('thead');

    function refreshBody() {
        const visibleRows = getInteractiveTableVisibleRows(rows, columns, state);
        if (tbody) {
            tbody.innerHTML = renderInteractiveTableBody(visibleRows, columns, config);
        }
        if (countEl) {
            countEl.textContent = formatInteractiveTableCount(visibleRows.length, rows.length);
        }
        clearFiltersBtn?.classList.toggle('hidden', !hasInteractiveTableClearableFilters(state.filters, columns));
        clearSortsBtn?.classList.toggle('hidden', !(state.sorts || []).length);
        if (typeof config.onBind === 'function') {
            config.onBind(tbody, visibleRows);
        }
    }

    function refreshSortIndicators() {
        thead?.querySelectorAll('.interactive-table-sort-row th').forEach((th, index) => {
            const column = columns[index];
            if (!column || !isInteractiveTableColumnSortable(column)) return;
            th.setAttribute('aria-sort', getInteractiveTableAriaSort(column, state));
            const button = th.querySelector('[data-sort-key]');
            if (button) {
                button.title = getInteractiveTableSortTitle(column, state);
            }
            const meta = th.querySelector('.interactive-table-sort-meta');
            if (meta) {
                meta.outerHTML = getInteractiveTableSortMeta(column, state);
            }
        });
    }

    thead?.addEventListener('click', event => {
        const button = event.target.closest('[data-sort-key]');
        if (!button) return;
        const column = columns.find(item => item.key === button.dataset.sortKey);
        if (!column || !isInteractiveTableColumnSortable(column)) return;
        cycleInteractiveTableSort(state, column);
        refreshSortIndicators();
        refreshBody();
    });

    function closeInteractiveTableMultiSelectPanels(exceptRoot = null) {
        thead?.querySelectorAll('.interactive-table-multi-filter').forEach(root => {
            if (exceptRoot && root === exceptRoot) return;
            root.querySelector('.interactive-table-multi-filter__panel')?.classList.add('hidden');
            root.querySelector('.interactive-table-multi-filter__trigger')?.setAttribute('aria-expanded', 'false');
        });
    }

    function readInteractiveTableMultiSelectFilter(root) {
        const checkboxes = root?.querySelectorAll('.interactive-table-multi-filter__checkbox:checked') || [];
        return [...checkboxes].map(input => String(input.value || '')).filter(Boolean);
    }

    function syncInteractiveTableMultiSelectFilterUi(root, column) {
        if (!root || !column) return;
        const selected = parseInteractiveTableMultiSelectFilter(state.filters[column.key]);
        root.querySelectorAll('.interactive-table-multi-filter__checkbox').forEach(input => {
            const value = String(input.value || '');
            input.checked = selected.some(item => (
                normalizeInteractiveTableSearch(item) === normalizeInteractiveTableSearch(value)
            ));
        });
        const summaryEl = root.querySelector('.interactive-table-multi-filter__trigger-text');
        if (summaryEl) {
            summaryEl.textContent = getInteractiveTableMultiSelectFilterSummary(selected, column.label || '');
        }
        const hasSelection = selected.length > 0;
        root.classList.toggle('is-active', hasSelection);
    }

    function applyInteractiveTableMultiSelectFilter(root, column) {
        if (!root || !column || isInteractiveTableColumnFilterLocked(column)) return;
        const selected = readInteractiveTableMultiSelectFilter(root);
        state.filters[column.key] = serializeInteractiveTableMultiSelectFilter(selected);
        syncInteractiveTableMultiSelectFilterUi(root, column);
        refreshBody();
    }

    thead?.addEventListener('input', event => {
        const input = event.target.closest('[data-filter-key]');
        if (!input || input.dataset.filterMode === 'multiSelect') return;
        const column = columns.find(item => item.key === input.dataset.filterKey);
        if (isInteractiveTableColumnFilterLocked(column)) return;
        state.filters[input.dataset.filterKey] = input.value;
        refreshBody();
    });

    thead?.addEventListener('change', event => {
        const checkbox = event.target.closest('.interactive-table-multi-filter__checkbox');
        if (!checkbox) return;
        const root = checkbox.closest('.interactive-table-multi-filter');
        const column = columns.find(item => item.key === root?.dataset.filterKey);
        applyInteractiveTableMultiSelectFilter(root, column);
    });

    thead?.addEventListener('click', event => {
        const clearBtn = event.target.closest('[data-action="clear-multi-filter"]');
        if (clearBtn) {
            event.preventDefault();
            event.stopPropagation();
            const root = clearBtn.closest('.interactive-table-multi-filter');
            const column = columns.find(item => item.key === root?.dataset.filterKey);
            if (!root || !column || isInteractiveTableColumnFilterLocked(column)) return;
            root.querySelectorAll('.interactive-table-multi-filter__checkbox').forEach(input => {
                input.checked = false;
            });
            applyInteractiveTableMultiSelectFilter(root, column);
            return;
        }

        const trigger = event.target.closest('.interactive-table-multi-filter__trigger');
        if (trigger) {
            event.preventDefault();
            event.stopPropagation();
            const root = trigger.closest('.interactive-table-multi-filter');
            const panel = root?.querySelector('.interactive-table-multi-filter__panel');
            if (!panel) return;
            const willOpen = panel.classList.contains('hidden');
            closeInteractiveTableMultiSelectPanels(willOpen ? root : null);
            panel.classList.toggle('hidden', !willOpen);
            trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        }
    });

    container.addEventListener('click', event => {
        if (event.target.closest('.interactive-table-multi-filter')) return;
        closeInteractiveTableMultiSelectPanels();
    });

    clearFiltersBtn?.addEventListener('click', () => {
        const nextFilters = {};
        columns.forEach(column => {
            if (!isInteractiveTableColumnFilterLocked(column)) return;
            nextFilters[column.key] = getInteractiveTableLockedFilterValue(column);
        });
        state.filters = nextFilters;
        thead?.querySelectorAll('[data-filter-key]').forEach(input => {
            const column = columns.find(item => item.key === input.dataset.filterKey);
            if (input.matches?.('input[type="search"]')) {
                input.value = isInteractiveTableColumnFilterLocked(column)
                    ? getInteractiveTableLockedFilterValue(column)
                    : '';
            }
        });
        thead?.querySelectorAll('.interactive-table-multi-filter').forEach(root => {
            const column = columns.find(item => item.key === root.dataset.filterKey);
            root.querySelectorAll('.interactive-table-multi-filter__checkbox').forEach(input => {
                input.checked = false;
            });
            syncInteractiveTableMultiSelectFilterUi(root, column);
        });
        closeInteractiveTableMultiSelectPanels();
        refreshBody();
    });

    clearSortsBtn?.addEventListener('click', () => {
        state.sorts = [];
        refreshSortIndicators();
        refreshBody();
    });

    thead?.querySelectorAll('.interactive-table-multi-filter').forEach(root => {
        const column = columns.find(item => item.key === root.dataset.filterKey);
        syncInteractiveTableMultiSelectFilterUi(root, column);
    });

    refreshBody();
    return state;
}

window.normalizeInteractiveTableSearch = normalizeInteractiveTableSearch;
window.mountInteractiveTable = mountInteractiveTable;
window.getInteractiveTableState = getInteractiveTableState;
