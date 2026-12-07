const CALENDAR_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CALENDAR_VIEW_MODES = ['month', 'week'];

let calendarViewMode = 'month';
let calendarViewAnchor = startOfMonth(new Date());
let calendarSelectedDate = toDateKey(new Date());
let calendarEventsCache = [];
let calendarUsersCache = [];
let calendarEventTypesCache = [];
let editingCalendarEventId = null;
let calendarFilterResponsibleId = '';
let calendarFilterEventTypeId = '';
let calendarEventSelectedAddrId = null;
let calendarEventOrderCombobox = null;
let calendarEventFormGuestUserIds = [];
let calendarEventGuestsModalDraftIds = [];

const CALENDAR_EVENT_GUEST_THASSI_NAME_TOKEN = 'thassi';

const CALENDAR_SALE_EVENT_TYPE_NAME = 'Venda';
const CALENDAR_EVENT_TYPE_SELECT_COLUMNS = 'id, name, isActive, clientRequired, orderRequired, sortOrder, selectableFromCalendar';
const CALENDAR_EVENT_TYPE_SELECT_COLUMNS_BASIC = 'id, name, isActive, clientRequired, orderRequired, sortOrder';

const startOfWeek = startOfWeekSunday;
const formatCalendarMonthLabel = formatAppMonthYearLabel;
const formatCalendarWeekLabel = formatAppWeekRangeLabel;
const formatCalendarDayLabel = formatAppLongDayLabel;
const formatCalendarShortDate = formatAppShortDate;

function formatCalendarTimeValue(timeValue) {
    if (!timeValue) return '—';
    return String(timeValue).slice(0, 5);
}

function getCalendarVisibleRange(viewMode = calendarViewMode, anchor = calendarViewAnchor) {
    if (viewMode === 'week') {
        const weekStart = startOfWeek(anchor);
        return {
            startDate: toDateKey(weekStart),
            endDate: toDateKey(addDays(weekStart, 6))
        };
    }

    const year = anchor.getFullYear();
    const month = anchor.getMonth();
    return {
        startDate: toDateKey(new Date(year, month, 1)),
        endDate: toDateKey(new Date(year, month + 1, 0))
    };
}

function slugifyCalendarEventTypeName(typeName) {
    return String(typeName || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'evento';
}

function getCalendarEventTypeName(event) {
    return event?.eventType?.name || '';
}

function getCalendarEventTypeSlug(event) {
    return slugifyCalendarEventTypeName(getCalendarEventTypeName(event));
}

function getCalendarEventTypeBadgeClass(event) {
    return `calendar-event-type calendar-event-type--${getCalendarEventTypeSlug(event)}`;
}

function getCalendarResponsibleStyleAttr(event) {
    return `style="${getCalendarResponsibleCssVars(event)}"`;
}

function getCalendarEventTooltipClass(event) {
    const slug = slugifyCalendarEventTypeName(getCalendarEventTypeName(event));
    return `calendar-event-tooltip--${slug}`;
}

function getCalendarEventClientLabel(event) {
    if (!event) return '';
    return getOrderClientName(event.order)
        || event.client?.name
        || '';
}

function getCalendarEventOrderLabel(event) {
    return event?.order?.orderCode || '';
}

function getCalendarEventResponsibleLabel(event) {
    return event?.responsible?.name || '—';
}

function getCalendarEventDetailLines(event) {
    const clientLabel = getCalendarEventClientLabel(event) || '—';
    const orderLabel = getCalendarEventOrderLabel(event) || '—';
    return [
        `Resp:${getCalendarEventResponsibleLabel(event)}`,
        `Cliente: ${clientLabel}`,
        `Pedido:${orderLabel}`
    ];
}

function renderCalendarEventDetailLinesHtml(event, lineClass) {
    return getCalendarEventDetailLines(event)
        .map(line => `<span class="${lineClass}">${escapeHtml(line)}</span>`)
        .join('');
}

function getCalendarEventTooltipRows(event) {
    const rows = [
        ['Hora', formatCalendarTimeValue(event.eventTime)],
        ['Responsável', getCalendarEventResponsibleLabel(event)]
    ];
    const clientLabel = getCalendarEventClientLabel(event);
    const orderLabel = getCalendarEventOrderLabel(event);

    if (clientLabel) rows.push(['Cliente', clientLabel]);
    if (orderLabel) rows.push(['Pedido', orderLabel]);
    if (event.description) rows.push(['Observação', event.description]);

    return rows;
}

function renderCalendarEventTooltipHtml(event) {
    const rows = getCalendarEventTooltipRows(event);
    const typeClass = getCalendarEventTooltipClass(event);
    const typeName = getCalendarEventTypeName(event);

    return `
        <div class="calendar-event-tooltip ${typeClass}">
            <div class="calendar-event-tooltip__badge">${escapeHtml(typeName || '—')}</div>
            <dl class="calendar-event-tooltip__rows">
                ${rows.map(([label, value]) => `
                    <div class="calendar-event-tooltip__row">
                        <dt>${escapeHtml(label)}</dt>
                        <dd>${escapeHtml(value)}</dd>
                    </div>
                `).join('')}
            </dl>
        </div>
    `;
}

let calendarFloatingTooltipEl = null;
let calendarFloatingTooltipAnchor = null;

function ensureCalendarFloatingTooltip() {
    if (calendarFloatingTooltipEl) return calendarFloatingTooltipEl;

    calendarFloatingTooltipEl = document.createElement('div');
    calendarFloatingTooltipEl.id = 'calendar-event-floating-tooltip';
    calendarFloatingTooltipEl.className = 'calendar-event-floating-tooltip hidden';
    calendarFloatingTooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(calendarFloatingTooltipEl);
    return calendarFloatingTooltipEl;
}

function positionCalendarFloatingTooltip(anchorEl) {
    const tooltip = ensureCalendarFloatingTooltip();
    if (!anchorEl) return;

    const margin = 10;
    const rect = anchorEl.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();

    let top = rect.bottom + margin;
    let left = rect.left;

    if (top + tooltipRect.height > window.innerHeight - margin) {
        top = rect.top - tooltipRect.height - margin;
    }

    if (left + tooltipRect.width > window.innerWidth - margin) {
        left = window.innerWidth - tooltipRect.width - margin;
    }

    left = Math.max(margin, left);
    top = Math.max(margin, top);

    tooltip.style.top = `${Math.round(top)}px`;
    tooltip.style.left = `${Math.round(left)}px`;
}

function showCalendarFloatingTooltip(eventId, anchorEl) {
    const calendarEvent = calendarEventsCache.find(item => item.id === Number(eventId));
    if (!calendarEvent || !anchorEl) return;

    const tooltip = ensureCalendarFloatingTooltip();
    tooltip.innerHTML = renderCalendarEventTooltipHtml(calendarEvent);
    tooltip.classList.remove('hidden');
    calendarFloatingTooltipAnchor = anchorEl;

    requestAnimationFrame(() => {
        positionCalendarFloatingTooltip(anchorEl);
    });
}

function hideCalendarFloatingTooltip() {
    calendarFloatingTooltipEl?.classList.add('hidden');
    calendarFloatingTooltipAnchor = null;
}

function getCalendarMaxChipsForMode() {
    return calendarViewMode === 'week' ? 8 : 3;
}

function isCalendarSaleEventTypeName(name) {
    return String(name || '').trim().toLowerCase() === CALENDAR_SALE_EVENT_TYPE_NAME.toLowerCase();
}

function isCalendarEventTypeSelectableInForm(type) {
    if (!type) return false;
    if (type.selectableFromCalendar === false) return false;
    return !isCalendarSaleEventTypeName(type.name);
}

function getCalendarEventTypesForForm(selectedId = '') {
    return (calendarEventTypesCache || []).filter(type =>
        isCalendarEventTypeSelectableInForm(type) || String(type.id) === String(selectedId)
    );
}

function queryCalendarEventTypes(columns, activeOnly) {
    let query = supabaseClient
        .from('CalendarEventType')
        .select(columns)
        .order('sortOrder', { ascending: true })
        .order('name', { ascending: true });
    if (activeOnly) query = query.eq('isActive', true);
    return query;
}

async function loadCalendarEventTypes() {
    let { data, error } = await queryCalendarEventTypes(CALENDAR_EVENT_TYPE_SELECT_COLUMNS, true);
    if (error && /selectableFromCalendar/i.test(error.message || '')) {
        ({ data, error } = await queryCalendarEventTypes(CALENDAR_EVENT_TYPE_SELECT_COLUMNS_BASIC, true));
    }

    if (error) {
        console.error('loadCalendarEventTypes:', error);
        calendarEventTypesCache = [];
        return [];
    }

    calendarEventTypesCache = data || [];
    return calendarEventTypesCache;
}

function getCalendarEventTypeById(typeId) {
    return calendarEventTypesCache.find(type => String(type.id) === String(typeId)) || null;
}

function populateCalendarEventTypeSelects(selectedId = '') {
    const modalSelect = document.getElementById('cal-event-type');
    const filterSelect = document.getElementById('calendar-filter-type');
    const formTypes = getCalendarEventTypesForForm(selectedId);

    if (modalSelect) {
        if (!formTypes.length) {
            modalSelect.innerHTML = '<option value="">Nenhum tipo disponível</option>';
        } else {
            modalSelect.innerHTML = formTypes.map(type => `
                <option value="${type.id}" ${String(type.id) === String(selectedId) ? 'selected' : ''}>
                    ${escapeHtml(type.name)}
                </option>
            `).join('');
        }
        const selectedType = getCalendarEventTypeById(selectedId);
        modalSelect.disabled = Boolean(selectedId) && !isCalendarEventTypeSelectableInForm(selectedType);
    }

    if (filterSelect) {
        filterSelect.innerHTML = [
            '<option value="">Todos</option>',
            ...calendarEventTypesCache.map(type => `
                <option value="${type.id}" ${String(type.id) === String(calendarFilterEventTypeId) ? 'selected' : ''}>
                    ${escapeHtml(type.name)}
                </option>
            `)
        ].join('');
    }
}

function normalizeCalendarEventTime(value) {
    const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})/);
    if (!match) return '09:00:00';
    return `${String(match[1]).padStart(2, '0')}:${match[2]}:00`;
}

async function resolveCalendarSaleEventType() {
    await loadCalendarEventTypes();
    const cached = calendarEventTypesCache.find(type => isCalendarSaleEventTypeName(type.name));
    if (cached) return cached;

    let { data, error } = await supabaseClient
        .from('CalendarEventType')
        .select(CALENDAR_EVENT_TYPE_SELECT_COLUMNS)
        .ilike('name', CALENDAR_SALE_EVENT_TYPE_NAME)
        .maybeSingle();
    if (error && /selectableFromCalendar/i.test(error.message || '')) {
        ({ data, error } = await supabaseClient
            .from('CalendarEventType')
            .select(CALENDAR_EVENT_TYPE_SELECT_COLUMNS_BASIC)
            .ilike('name', CALENDAR_SALE_EVENT_TYPE_NAME)
            .maybeSingle());
    }
    if (error) {
        console.error('resolveCalendarSaleEventType:', error);
        return null;
    }
    return data || null;
}

async function createCalendarEventFromDealActivity({
    dueDate,
    dueTime,
    typeLabel,
    subject,
    ownerUserId,
    clientId
} = {}) {
    const eventType = await resolveCalendarSaleEventType();
    if (!eventType) {
        alertAppDialog('Tipo de evento "Venda" não encontrado. Execute o SQL no Supabase SQL Editor.');
        return false;
    }
    if (!dueDate) {
        alertAppDialog('Informe a data da atividade para criar o evento no calendário.');
        return false;
    }
    const responsibleId = Number(ownerUserId);
    if (!responsibleId) {
        alertAppDialog('O negócio precisa de um responsável para criar o evento no calendário.');
        return false;
    }

    const now = new Date().toISOString();
    const payload = {
        eventDate: dueDate,
        eventTime: normalizeCalendarEventTime(dueTime),
        eventTypeId: eventType.id,
        responsibleId,
        description: [typeLabel, subject].filter(Boolean).join(' · '),
        clientId: Number(clientId) || null,
        orderId: null,
        createdAt: now,
        updatedAt: now,
        createdById: currentUser?.id || null,
        updatedById: currentUser?.id || null
    };

    const { data, error } = await supabaseClient
        .from('CalendarEvent')
        .insert(payload)
        .select('id')
        .single();
    if (error) {
        alertAppDialog('Atividade salva, mas não foi possível criar o evento no calendário: ' + error.message);
        return false;
    }
    if (data?.id && typeof syncCalendarEventToGoogle === 'function') {
        syncCalendarEventToGoogle(data.id);
    }
    return true;
}

function normalizeCalendarGuestPersonName(name) {
    return String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

function isCalendarEventGuestThassiUser(user) {
    return normalizeCalendarGuestPersonName(user?.name).includes(CALENDAR_EVENT_GUEST_THASSI_NAME_TOKEN);
}

function isCalendarEventGuestCommercialProfileUser(user) {
    return user?.role === 'Consultor';
}

function isCalendarEventGuestCandidate(user) {
    if (!user || user.isActive === false) return false;
    return isCalendarEventGuestCommercialProfileUser(user) || isCalendarEventGuestThassiUser(user);
}

function getCalendarEventResponsibleIdFromForm() {
    return Number(document.getElementById('cal-event-responsible')?.value) || null;
}

function getCalendarEventGuestCandidates(excludeUserId = null) {
    const exclude = Number(excludeUserId) || getCalendarEventResponsibleIdFromForm() || 0;
    return getActiveCalendarUsers()
        .filter(isCalendarEventGuestCandidate)
        .filter(user => !exclude || Number(user.id) !== exclude)
        .sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
}

function syncCalendarEventFormGuestsWithResponsible() {
    const responsibleId = getCalendarEventResponsibleIdFromForm();
    if (!responsibleId) return;
    calendarEventFormGuestUserIds = calendarEventFormGuestUserIds.filter(
        id => Number(id) !== Number(responsibleId)
    );
    renderCalendarEventGuestsSummary();
}

function renderCalendarEventGuestsSummary() {
    const summaryEl = document.getElementById('cal-event-guests-summary');
    if (!summaryEl) return;

    const ids = calendarEventFormGuestUserIds || [];
    if (!ids.length) {
        summaryEl.textContent = 'Nenhum convidado';
        return;
    }

    const names = ids
        .map(id => calendarUsersCache.find(user => Number(user.id) === Number(id))?.name)
        .filter(Boolean);

    summaryEl.textContent = names.length
        ? names.join(', ')
        : `${ids.length} selecionado(s)`;
}

function isCalendarEventGuestTableMissingError(error) {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('calendareventguest');
}

async function fetchCalendarEventGuestUserIds(calendarEventId) {
    const eventId = Number(calendarEventId);
    if (!eventId) return [];

    const { data, error } = await supabaseClient
        .from('CalendarEventGuest')
        .select('userId')
        .eq('calendarEventId', eventId);

    if (error) {
        if (isCalendarEventGuestTableMissingError(error)) return [];
        throw error;
    }

    return (data || []).map(row => Number(row.userId)).filter(Boolean);
}

async function replaceCalendarEventGuests(calendarEventId, userIds = []) {
    const eventId = Number(calendarEventId);
    if (!eventId) return;

    const normalizedIds = [...new Set(
        (userIds || []).map(id => Number(id)).filter(Boolean)
    )];

    const { error: deleteError } = await supabaseClient
        .from('CalendarEventGuest')
        .delete()
        .eq('calendarEventId', eventId);

    if (deleteError) {
        if (isCalendarEventGuestTableMissingError(deleteError)) return;
        throw deleteError;
    }

    if (!normalizedIds.length) return;

    const rows = normalizedIds.map(userId => ({
        calendarEventId: eventId,
        userId
    }));

    const { error: insertError } = await supabaseClient
        .from('CalendarEventGuest')
        .insert(rows);

    if (insertError) throw insertError;
}

function renderCalendarEventGuestsModalList(selectedIds = []) {
    const listEl = document.getElementById('calendar-event-guests-list');
    if (!listEl) return;

    const selectedSet = new Set((selectedIds || []).map(id => String(id)));
    const candidates = getCalendarEventGuestCandidates();

    if (!candidates.length) {
        listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Nenhuma pessoa disponível para convidar.</p>';
        return;
    }

    listEl.innerHTML = candidates.map(user => {
        const id = String(user.id);
        const checked = selectedSet.has(id) ? 'checked' : '';
        const roleLabel = isCalendarEventGuestThassiUser(user) && user.role !== 'Consultor'
            ? 'Thassi'
            : (user.role || 'Comercial');
        const email = String(user.email || '').trim();
        const emailHint = email
            ? escapeHtml(email)
            : '<span class="text-amber-700">Sem e-mail no cadastro</span>';
        return `
            <label class="flex items-start gap-2 text-sm text-slate-700 cursor-pointer py-1">
                <input type="checkbox" class="calendar-event-guest-checkbox mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                    value="${escapeHtml(id)}" ${checked}>
                <span>
                    <span class="font-medium text-slate-800">${escapeHtml(user.name)}</span>
                    <span class="block text-[10px] text-slate-400">${escapeHtml(roleLabel)} · ${emailHint}</span>
                </span>
            </label>
        `;
    }).join('');
}

function openCalendarEventGuestsModal() {
    calendarEventGuestsModalDraftIds = [...calendarEventFormGuestUserIds];
    renderCalendarEventGuestsModalList(calendarEventGuestsModalDraftIds);
    toggleModal('calendar-event-guests-modal', true);
}

function closeCalendarEventGuestsModal() {
    toggleModal('calendar-event-guests-modal', false);
}

function confirmCalendarEventGuestsModal() {
    const listEl = document.getElementById('calendar-event-guests-list');
    const checked = listEl
        ? [...listEl.querySelectorAll('.calendar-event-guest-checkbox:checked')]
            .map(input => Number(input.value))
            .filter(Boolean)
        : [];

    calendarEventFormGuestUserIds = checked;
    syncCalendarEventFormGuestsWithResponsible();
    closeCalendarEventGuestsModal();
}

async function loadCalendarUsers() {
    if (calendarUsersCache.length) return calendarUsersCache;

    let result = await supabaseClient
        .from('appUsers')
        .select('id, name, email, role, isActive, calendarColor')
        .order('name', { ascending: true });

    if (result.error?.message?.includes('calendarColor')) {
        result = await supabaseClient
            .from('appUsers')
            .select('id, name, email, role, isActive')
            .order('name', { ascending: true });
    }

    const { data, error } = result;

    if (error) {
        console.error('loadCalendarUsers:', error);
        return [];
    }

    calendarUsersCache = data || [];
    return calendarUsersCache;
}

function invalidateCalendarUsersCache() {
    calendarUsersCache = [];
}

function getActiveCalendarUsers() {
    return calendarUsersCache.filter(user => user.isActive !== false);
}

async function loadCalendarEventsForVisibleRange(viewMode = calendarViewMode, anchor = calendarViewAnchor) {
    const { startDate, endDate } = getCalendarVisibleRange(viewMode, anchor);

    const runQuery = (includeGoogle, includeAddr) => {
        const fields = [
            'id, eventDate, eventTime, eventTypeId, description, orderId, clientId, responsibleId',
            includeAddr ? 'addrId' : null,
            includeGoogle ? 'googleCalendarEventId' : null,
            'eventType:CalendarEventType(id, name, clientRequired, orderRequired)',
            'client:Client(id, name)',
            'order:salesOrders(orderCode, clientId, consultantUserId, client:Client(name), consultor:appUsers!consultantUserId(name))'
        ].filter(Boolean).join(',\n            ');

        return supabaseClient
            .from('CalendarEvent')
            .select(fields)
            .gte('eventDate', startDate)
            .lte('eventDate', endDate)
            .order('eventDate', { ascending: true })
            .order('eventTime', { ascending: true });
    };

    let includeGoogle = true;
    let includeAddr = true;
    let result = await runQuery(includeGoogle, includeAddr);

    if (result.error?.message?.includes('googleCalendarEventId')) {
        includeGoogle = false;
        result = await runQuery(includeGoogle, includeAddr);
    }
    if (result.error?.message?.includes('addrId')) {
        includeAddr = false;
        result = await runQuery(includeGoogle, includeAddr);
    }

    const { data, error } = result;

    if (error) {
        console.error('loadCalendarEventsForVisibleRange:', error);
        calendarEventsCache = [];
        return [];
    }

    calendarEventsCache = (data || []).map(event => ({
        ...event,
        responsible: calendarUsersCache.find(user => user.id === event.responsibleId) || null
    }));
    return calendarEventsCache;
}

function matchesCalendarFilters(event) {
    if (calendarFilterEventTypeId && String(event.eventTypeId) !== String(calendarFilterEventTypeId)) {
        return false;
    }

    if (calendarFilterResponsibleId && String(event.responsibleId) !== String(calendarFilterResponsibleId)) {
        return false;
    }

    return true;
}

function getCalendarEventsByDate(dateKey) {
    return calendarEventsCache
        .filter(event => event.eventDate === dateKey)
        .filter(matchesCalendarFilters)
        .sort((a, b) => String(a.eventTime).localeCompare(String(b.eventTime)));
}

function renderCalendarDayCell(dateKey, options = {}) {
    const {
        dayNumber,
        shortDate = '',
        isToday = false,
        isSelected = false,
        maxChips = 3
    } = options;
    const dayEvents = getCalendarEventsByDate(dateKey);
    const chips = dayEvents.slice(0, maxChips).map(event => {
        const typeName = getCalendarEventTypeName(event) || 'Evento';
        return `
        <button type="button"
            class="calendar-event-chip"
            ${getCalendarResponsibleStyleAttr(event)}
            data-calendar-event-id="${event.id}"
            aria-label="${escapeHtml([typeName, ...getCalendarEventDetailLines(event)].join(', '))}">
            <span class="calendar-event-chip__head">
                <span class="${getCalendarEventTypeBadgeClass(event)}">${escapeHtml(typeName)}</span>
                <span class="calendar-event-chip__time">${escapeHtml(formatCalendarTimeValue(event.eventTime))}</span>
            </span>
            <span class="calendar-event-chip__lines">
                ${renderCalendarEventDetailLinesHtml(event, 'calendar-event-chip__line')}
            </span>
        </button>
    `;
    }).join('');
    const moreCount = dayEvents.length > maxChips ? dayEvents.length - maxChips : 0;

    return `
        <button type="button"
            class="calendar-day-cell ${isToday ? 'calendar-day-cell--today' : ''} ${isSelected ? 'is-selected' : ''}"
            data-calendar-date="${dateKey}"
            aria-label="${escapeHtml(formatCalendarDayLabel(dateKey))}">
            <span class="calendar-day-cell__number">${dayNumber}</span>
            ${shortDate ? `<span class="calendar-day-cell__date">${escapeHtml(shortDate)}</span>` : ''}
            <span class="calendar-day-cell__events">
                ${chips}
                ${moreCount ? `<span class="calendar-day-cell__more">+${moreCount}</span>` : ''}
            </span>
        </button>
    `;
}

function renderCalendarWeekdays() {
    const weekdaysEl = document.getElementById('calendar-weekdays');
    if (!weekdaysEl) return;

    weekdaysEl.innerHTML = CALENDAR_WEEKDAYS
        .map(day => `<span class="calendar-weekday">${day}</span>`)
        .join('');
}

function renderCalendarMonthGrid() {
    const gridEl = document.getElementById('calendar-month-grid');
    const periodLabelEl = document.getElementById('calendar-month-label');
    if (!gridEl || !periodLabelEl) return;

    gridEl.classList.remove('calendar-month-grid--week');
    periodLabelEl.textContent = formatCalendarMonthLabel(calendarViewAnchor);

    const year = calendarViewAnchor.getFullYear();
    const month = calendarViewAnchor.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = toDateKey(new Date());
    const maxChips = getCalendarMaxChipsForMode();
    const cells = [];

    for (let i = 0; i < firstWeekday; i += 1) {
        cells.push('<div class="calendar-day-cell calendar-day-cell--empty" aria-hidden="true"></div>');
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
        const date = new Date(year, month, day);
        const dateKey = toDateKey(date);
        cells.push(renderCalendarDayCell(dateKey, {
            dayNumber: day,
            isToday: dateKey === todayKey,
            isSelected: dateKey === calendarSelectedDate,
            maxChips
        }));
    }

    gridEl.innerHTML = cells.join('');
}

function renderCalendarWeekGrid() {
    const gridEl = document.getElementById('calendar-month-grid');
    const periodLabelEl = document.getElementById('calendar-month-label');
    if (!gridEl || !periodLabelEl) return;

    const weekStart = startOfWeek(calendarViewAnchor);
    gridEl.classList.add('calendar-month-grid--week');
    periodLabelEl.textContent = formatCalendarWeekLabel(weekStart);

    const todayKey = toDateKey(new Date());
    const maxChips = getCalendarMaxChipsForMode();
    const cells = [];

    for (let offset = 0; offset < 7; offset += 1) {
        const date = addDays(weekStart, offset);
        const dateKey = toDateKey(date);
        cells.push(renderCalendarDayCell(dateKey, {
            dayNumber: date.getDate(),
            shortDate: formatCalendarShortDate(date),
            isToday: dateKey === todayKey,
            isSelected: dateKey === calendarSelectedDate,
            maxChips
        }));
    }

    gridEl.innerHTML = cells.join('');
}

function renderCalendarGrid() {
    if (calendarViewMode === 'week') {
        renderCalendarWeekGrid();
        return;
    }
    renderCalendarMonthGrid();
}

function renderCalendarDayEvents() {
    const listEl = document.getElementById('calendar-day-events-list');
    const labelEl = document.getElementById('calendar-selected-day-label');
    if (!listEl || !labelEl) return;

    labelEl.textContent = formatCalendarDayLabel(calendarSelectedDate);
    const dayEvents = getCalendarEventsByDate(calendarSelectedDate);

    if (!calendarSelectedDate) {
        listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Nenhum dia selecionado.</p>';
        return;
    }

    if (!dayEvents.length) {
        const hasActiveFilters = Boolean(calendarFilterResponsibleId || calendarFilterEventTypeId);
        listEl.innerHTML = hasActiveFilters
            ? '<p class="text-xs text-slate-400 text-center py-6">Nenhum evento neste dia com os filtros aplicados.</p>'
            : '<p class="text-xs text-slate-400 text-center py-6">Nenhum evento neste dia.</p>';
        return;
    }

    listEl.innerHTML = dayEvents.map(event => {
        const typeName = getCalendarEventTypeName(event) || 'Evento';
        const descriptionHtml = event.description
            ? `<p class="calendar-day-event-card__description">${escapeHtml(event.description)}</p>`
            : '';

        return `
            <button type="button"
                class="calendar-day-event-card"
                ${getCalendarResponsibleStyleAttr(event)}
                data-calendar-event-id="${event.id}">
                <div class="calendar-day-event-card__top">
                    <span class="calendar-day-event-card__time">${escapeHtml(formatCalendarTimeValue(event.eventTime))}</span>
                    <span class="${getCalendarEventTypeBadgeClass(event)}">${escapeHtml(typeName)}</span>
                </div>
                <p class="calendar-day-event-card__lines">
                    ${renderCalendarEventDetailLinesHtml(event, 'calendar-day-event-card__line')}
                </p>
                ${descriptionHtml}
            </button>
        `;
    }).join('');
}

function syncCalendarViewModeButtons() {
    document.getElementById('btn-calendar-view-month')?.classList.toggle('is-active', calendarViewMode === 'month');
    document.getElementById('btn-calendar-view-week')?.classList.toggle('is-active', calendarViewMode === 'week');
}

async function refreshCalendarView() {
    renderCalendarWeekdays();
    syncCalendarViewModeButtons();
    await loadCalendarUsers();
    await loadCalendarEventTypes();
    populateCalendarEventTypeSelects();
    populateCalendarFilterSelects();
    await loadCalendarEventsForVisibleRange();
    renderCalendarGrid();
    renderCalendarDayEvents();
}

function populateCalendarFilterSelects() {
    const responsibleSelect = document.getElementById('calendar-filter-responsible');

    if (!responsibleSelect) return;

    const activeUsers = getActiveCalendarUsers();
    if (!activeUsers.length) {
        responsibleSelect.innerHTML = '<option value="">Todos os responsáveis</option>';
        return;
    }

    responsibleSelect.innerHTML = [
        '<option value="">Todos os responsáveis</option>',
        ...activeUsers.map(user => `
            <option value="${user.id}" ${String(user.id) === String(calendarFilterResponsibleId) ? 'selected' : ''}>
                ${escapeHtml(user.name)} (${escapeHtml(user.role || '—')})
            </option>
        `)
    ].join('');
}

function applyCalendarFilters() {
    calendarFilterResponsibleId = document.getElementById('calendar-filter-responsible')?.value || '';
    calendarFilterEventTypeId = document.getElementById('calendar-filter-type')?.value || '';
    renderCalendarGrid();
    renderCalendarDayEvents();
}

function populateCalendarResponsibleSelect(selectedId = '') {
    const select = document.getElementById('cal-event-responsible');
    if (!select) return;

    const activeUsers = getActiveCalendarUsers();
    if (!activeUsers.length) {
        select.innerHTML = '<option value="">Nenhum usuário ativo</option>';
        return;
    }

    select.innerHTML = [
        '<option value="">Selecione...</option>',
        ...activeUsers.map(user => `
            <option value="${user.id}" ${String(user.id) === String(selectedId) ? 'selected' : ''}>
                ${escapeHtml(user.name)} (${escapeHtml(user.role || '—')})
            </option>
        `)
    ].join('');
}

function getCalendarEventFormOrderId() {
    return Number(document.getElementById('cal-event-order-id')?.value) || null;
}

function setCalendarEventFormOrderId(orderId) {
    const hidden = document.getElementById('cal-event-order-id');
    if (hidden) hidden.value = orderId ? String(orderId) : '';
}

function calendarEventFormHasOrder() {
    if (getCalendarEventFormOrderId()) return true;
    if (calendarEventOrderCombobox?.getSelectedOrder?.()?.id) return true;
    return Boolean(document.getElementById('cal-event-order-search')?.value.trim());
}

function parseCalendarEventOrderCodeFromSearchValue(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    return raw.split('—')[0].split('–')[0].trim();
}

async function ensureCalendarEventOrderInPicker(orderId) {
    const normalizedId = Number(orderId);
    if (!normalizedId || typeof fetchOrderSearchComboboxOrders !== 'function') return;

    const orders = await fetchOrderSearchComboboxOrders();
    if (orders.some(order => Number(order.id) === normalizedId)) return;

    const { data, error } = await supabaseClient
        .from('salesOrders')
        .select('id, orderCode, client:Client(name)')
        .eq('id', normalizedId)
        .maybeSingle();

    if (error || !data) return;
    if (typeof appendOrderSearchComboboxOrder === 'function') {
        appendOrderSearchComboboxOrder(data);
    }
}

function initCalendarEventOrderCombobox(selectedOrderId) {
    const wrap = document.getElementById('cal-event-order-wrap');
    const input = document.getElementById('cal-event-order-search');
    const list = document.getElementById('cal-event-order-list');
    const hidden = document.getElementById('cal-event-order-id');
    if (!wrap || !input || !list || !hidden) return;

    if (calendarEventOrderCombobox?.destroy) {
        calendarEventOrderCombobox.destroy();
        calendarEventOrderCombobox = null;
    }

    if (typeof mountOrderSearchCombobox !== 'function') return;

    setCalendarEventFormOrderId(selectedOrderId);

    calendarEventOrderCombobox = mountOrderSearchCombobox({
        wrap,
        input,
        list,
        selectedOrderId: selectedOrderId || null,
        onSelect: order => {
            setCalendarEventFormOrderId(order?.id || null);
            void (async () => {
                const full = order ? await lookupCalendarOrderById(order.id) : null;
                fillCalendarEventClientFromOrder(full || order);
                await applyCalendarOrderAddress(full || order);
                syncCalendarClientNameField();
            })();
        },
        onClear: () => {
            setCalendarEventFormOrderId(null);
            setCalendarEventSelectedAddr(null);
            syncCalendarClientNameField();
        }
    });
}

async function resolveCalendarEventOrderFromInput() {
    const selected = calendarEventOrderCombobox?.getSelectedOrder?.();
    if (selected?.id) {
        setCalendarEventFormOrderId(selected.id);
        syncCalendarClientNameField();
        return;
    }

    const input = document.getElementById('cal-event-order-search');
    const raw = input?.value.trim() || '';
    if (!raw) {
        setCalendarEventFormOrderId(null);
        syncCalendarClientNameField();
        return;
    }

    const order = await lookupCalendarOrderByCode(parseCalendarEventOrderCodeFromSearchValue(raw));
    if (!order) {
        syncCalendarClientNameField();
        return;
    }

    setCalendarEventFormOrderId(order.id);
    if (typeof appendOrderSearchComboboxOrder === 'function') {
        appendOrderSearchComboboxOrder(order);
    }
    if (typeof formatOrderSearchComboboxLabel === 'function') {
        input.value = formatOrderSearchComboboxLabel(order);
    }
    fillCalendarEventClientFromOrder(order);
    await applyCalendarOrderAddress(order);
    syncCalendarClientNameField();
}

function syncCalendarEventTypeRequirements() {
    const typeId = document.getElementById('cal-event-type')?.value;
    const selectedType = getCalendarEventTypeById(typeId);
    const hasOrder = calendarEventFormHasOrder();
    const clientRequired = Boolean(selectedType?.clientRequired);
    const orderRequired = Boolean(selectedType?.orderRequired);

    document.getElementById('cal-event-client-required')?.classList.toggle('hidden', !clientRequired);
    document.getElementById('cal-event-order-required')?.classList.toggle('hidden', !orderRequired);

    const clientBtn = document.getElementById('btn-cal-event-client-picker');
    if (clientBtn) {
        clientBtn.disabled = hasOrder;
    }
    syncCalendarClientViewButton();
    syncCalendarAddrField();
}

function getCalendarEventFormClientId() {
    return Number(document.getElementById('cal-event-client-id')?.value) || null;
}

function fillCalendarEventClientFromOrder(order) {
    if (!order) {
        syncCalendarClientViewButton();
        return;
    }
    const nameInput = document.getElementById('cal-event-client-name');
    const idInput = document.getElementById('cal-event-client-id');
    if (nameInput) nameInput.value = getOrderClientName(order) || '';
    if (idInput) {
        idInput.value = order.clientId || order.client?.id || '';
    }
    syncCalendarClientViewButton();
}

function syncCalendarClientViewButton() {
    const viewBtn = document.getElementById('btn-cal-event-client-view');
    if (viewBtn) viewBtn.disabled = !getCalendarEventFormClientId();
}

function getCalendarEventFormClient() {
    return {
        id: Number(document.getElementById('cal-event-client-id')?.value) || null,
        name: document.getElementById('cal-event-client-name')?.value.trim() || ''
    };
}

function formatCalendarEventAddrLabel(record) {
    if (!record) return '';
    if (typeof formatGestaoAddrPickerLabel === 'function') {
        return formatGestaoAddrPickerLabel(record);
    }
    return [record.labelName, record.nickname, record.street, record.city].filter(Boolean).join(' · ');
}

function setCalendarEventSelectedAddr(record) {
    calendarEventSelectedAddrId = record?.id ? Number(record.id) : null;
    const nameInput = document.getElementById('cal-event-addr');
    const idInput = document.getElementById('cal-event-addr-id');
    if (idInput) idInput.value = calendarEventSelectedAddrId ? String(calendarEventSelectedAddrId) : '';
    if (nameInput) {
        nameInput.value = formatCalendarEventAddrLabel(record);
        if (typeof applyAddrFieldHoverTitle === 'function') {
            applyAddrFieldHoverTitle(nameInput, record);
        } else {
            nameInput.title = nameInput.value || '';
        }
    }
    syncCalendarAddrField();
}

function getCalendarEventSelectedAddrId() {
    return Number(calendarEventSelectedAddrId)
        || Number(document.getElementById('cal-event-addr-id')?.value)
        || null;
}

function syncCalendarAddrField() {
    const hasOrder = calendarEventFormHasOrder();
    const clientId = Number(document.getElementById('cal-event-client-id')?.value) || null;
    const canPick = !hasOrder && Boolean(clientId);
    const btn = document.getElementById('btn-cal-event-addr-picker');
    const input = document.getElementById('cal-event-addr');

    if (btn) btn.disabled = !canPick;
    if (!input) return;

    input.classList.toggle('cursor-pointer', canPick);
    input.classList.toggle('cursor-not-allowed', !canPick);
    if (hasOrder) {
        input.placeholder = 'Endereço do pedido';
    } else if (!clientId) {
        input.placeholder = 'Selecione o cliente (sem pedido) para buscar o endereço';
    } else {
        input.placeholder = 'Clique em ... para buscar o endereço do cliente';
    }
}

async function applyCalendarOrderAddress(order) {
    const addrId = Number(order?.addrId) || null;
    if (!addrId || typeof fetchGestaoClientAddrs !== 'function') {
        setCalendarEventSelectedAddr(null);
        return;
    }
    const record = await fetchGestaoClientAddrs(null, { addrId });
    setCalendarEventSelectedAddr(record);
}

async function applyCalendarEventAddressFromContext(event) {
    const orderId = Number(event?.orderId) || Number(event?.order?.id) || null;
    if (orderId) {
        const order = await lookupCalendarOrderById(orderId);
        if (order) {
            await applyCalendarOrderAddress(order);
            return;
        }
    }

    const addrId = Number(event?.addrId) || null;
    if (!addrId || typeof fetchGestaoClientAddrs !== 'function') {
        setCalendarEventSelectedAddr(null);
        return;
    }
    const record = await fetchGestaoClientAddrs(null, { addrId });
    setCalendarEventSelectedAddr(record);
}

async function persistCalendarEventAddrId(eventId, addrId) {
    const normalizedEventId = Number(eventId);
    if (!normalizedEventId) return;

    const normalizedAddrId = Number(addrId) || null;
    const missingHint = 'Execute supabase/feats/add-calendar-event-addr.sql no Supabase SQL Editor (cria CalendarEvent.addrId).';

    const { data: rpcUpdated, error: rpcError } = await supabaseClient.rpc(
        'set_calendar_event_addr_id',
        {
            p_event_id: normalizedEventId,
            p_addr_id: normalizedAddrId
        }
    );

    if (!rpcError && rpcUpdated === true) return;

    const { error } = await supabaseClient
        .from('CalendarEvent')
        .update({ addrId: normalizedAddrId })
        .eq('id', normalizedEventId);

    if (!error) return;

    if (/addrId/i.test(String(error.message || ''))
        || /set_calendar_event_addr_id|could not find the function/i.test(String(rpcError?.message || ''))) {
        throw new Error(missingHint);
    }
    throw error;
}

function syncCalendarClientNameField() {
    syncCalendarEventTypeRequirements();
}

async function lookupCalendarOrderByCode(orderCode) {
    const trimmed = String(orderCode || '').trim();
    if (!trimmed) return null;

    let result = await supabaseClient
        .from('salesOrders')
        .select(getSalesOrderMinimalEmbedSelect('addrId'))
        .eq('orderCode', trimmed)
        .maybeSingle();

    if (result.error && /addrId/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('salesOrders')
            .select(getSalesOrderMinimalEmbedSelect())
            .eq('orderCode', trimmed)
            .maybeSingle();
    }

    if (result.error) {
        console.error('lookupCalendarOrderByCode:', result.error);
        return null;
    }

    return result.data;
}

async function lookupCalendarOrderById(orderId) {
    const normalizedId = Number(orderId);
    if (!normalizedId) return null;

    let result = await supabaseClient
        .from('salesOrders')
        .select(getSalesOrderMinimalEmbedSelect('addrId'))
        .eq('id', normalizedId)
        .maybeSingle();

    if (result.error && /addrId/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('salesOrders')
            .select(getSalesOrderMinimalEmbedSelect())
            .eq('id', normalizedId)
            .maybeSingle();
    }

    if (result.error) {
        console.error('lookupCalendarOrderById:', result.error);
        return null;
    }

    return result.data;
}

async function openCalendarEventModal(event = null, presetDate = calendarSelectedDate) {
    await loadCalendarUsers();
    await loadCalendarEventTypes();
    const selectedTypeId = event?.eventTypeId || event?.eventType?.id
        || getCalendarEventTypesForForm()[0]?.id
        || '';
    populateCalendarEventTypeSelects(selectedTypeId);

    let responsibleId = event?.responsibleId || event?.responsible?.id || '';
    if (!event && currentUser?.id) {
        const currentUserInList = getActiveCalendarUsers().some(user => String(user.id) === String(currentUser.id));
        if (currentUserInList) {
            responsibleId = currentUser.id;
        }
    }
    populateCalendarResponsibleSelect(responsibleId);

    editingCalendarEventId = event?.id || null;
    const titleEl = document.getElementById('calendar-event-modal-title');
    const deleteBtn = document.getElementById('btn-cal-event-delete');

    if (titleEl) {
        titleEl.textContent = editingCalendarEventId ? 'Editar evento' : 'Novo evento';
    }
    deleteBtn?.classList.toggle('hidden', !editingCalendarEventId);

    document.getElementById('cal-event-date').value = event?.eventDate || presetDate || toDateKey(new Date());
    document.getElementById('cal-event-time').value = formatCalendarTimeValue(event?.eventTime || '09:00');
    document.getElementById('cal-event-description').value = event?.description || '';

    const selectedOrderId = Number(event?.orderId) || Number(event?.order?.id) || null;
    if (selectedOrderId) {
        await ensureCalendarEventOrderInPicker(selectedOrderId);
    }

    const clientName = getCalendarEventClientLabel(event);
    document.getElementById('cal-event-client-name').value = clientName;
    document.getElementById('cal-event-client-id').value =
        event?.clientId || event?.client?.id || event?.order?.clientId || event?.order?.client?.id || '';

    syncCalendarClientNameField();
    initCalendarEventOrderCombobox(selectedOrderId);

    if (event?.id) {
        try {
            calendarEventFormGuestUserIds = await fetchCalendarEventGuestUserIds(event.id);
        } catch (guestError) {
            console.warn('openCalendarEventModal guests:', guestError);
            calendarEventFormGuestUserIds = [];
        }
    } else {
        calendarEventFormGuestUserIds = [];
    }
    syncCalendarEventFormGuestsWithResponsible();
    renderCalendarEventGuestsSummary();

    await applyCalendarEventAddressFromContext(event);
    toggleModal('calendar-event-modal', true);
}

async function saveCalendarEvent(event) {
    event.preventDefault();

    const eventDate = document.getElementById('cal-event-date').value;
    const eventTime = document.getElementById('cal-event-time').value;
    const eventTypeId = Number(document.getElementById('cal-event-type').value);
    const responsibleId = Number(document.getElementById('cal-event-responsible').value);
    const description = document.getElementById('cal-event-description').value.trim();
    const orderSearchValue = document.getElementById('cal-event-order-search')?.value.trim() || '';
    const clientName = document.getElementById('cal-event-client-name').value.trim();
    const clientIdInput = document.getElementById('cal-event-client-id');
    let clientId = Number(clientIdInput?.value) || null;
    const selectedType = getCalendarEventTypeById(eventTypeId);

    if (!eventDate || !eventTime || !eventTypeId || !responsibleId) {
        alertAppDialog('Preencha dia, hora, tipo e responsável.');
        return;
    }

    if (!selectedType) {
        alertAppDialog('Tipo de evento inválido.');
        return;
    }

    if (!editingCalendarEventId && !isCalendarEventTypeSelectableInForm(selectedType)) {
        alertAppDialog('O tipo Venda é criado pelo funil comercial, não pelo calendário.');
        return;
    }

    let orderId = getCalendarEventFormOrderId();
    let order = null;
    if (orderId) {
        order = await lookupCalendarOrderById(orderId);
        if (!order) {
            alertAppDialog('Pedido não encontrado para o código informado.');
            return;
        }
        clientId = null;
    } else if (orderSearchValue) {
        order = await lookupCalendarOrderByCode(parseCalendarEventOrderCodeFromSearchValue(orderSearchValue));
        if (!order) {
            alertAppDialog('Pedido não encontrado para o código informado.');
            return;
        }
        orderId = order.id;
        clientId = null;
    } else if (selectedType.orderRequired) {
        alertAppDialog('Informe o código do pedido para este tipo de evento.');
        return;
    }

    const resolvedClientName = order
        ? getOrderClientName(order)
        : clientName;

    if (selectedType.clientRequired && !resolvedClientName && !clientId) {
        alertAppDialog('Informe o cliente para este tipo de evento.');
        return;
    }

    const now = new Date().toISOString();
    let addrId = getCalendarEventSelectedAddrId() || null;
    if (order) {
        addrId = Number(order.addrId) || null;
    } else if (addrId && clientId && typeof fetchGestaoClientAddrs === 'function') {
        const addrRecord = await fetchGestaoClientAddrs(null, { addrId });
        if (addrRecord && Number(addrRecord.ownerId) !== Number(clientId)) {
            alertAppDialog('O endereço selecionado não pertence a este cliente.');
            return;
        }
    }

    const payload = {
        eventDate,
        eventTime: `${eventTime}:00`,
        eventTypeId,
        responsibleId,
        description: description || '',
        orderId,
        clientId: orderId ? null : (clientId || null),
        updatedAt: now,
        updatedById: currentUser?.id || null
    };

    const saveBtn = document.getElementById('btn-cal-event-save');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Salvando...';
    }

    try {
        let savedEventId = editingCalendarEventId;

        if (editingCalendarEventId) {
            const { error } = await supabaseClient
                .from('CalendarEvent')
                .update(payload)
                .eq('id', editingCalendarEventId);

            if (error) throw error;
        } else {
            const insertPayload = {
                ...payload,
                createdAt: now,
                createdById: currentUser?.id || null
            };

            const { data: created, error } = await supabaseClient
                .from('CalendarEvent')
                .insert(insertPayload)
                .select('id')
                .single();

            if (error) throw error;
            savedEventId = created?.id || null;
        }

        if (savedEventId) {
            try {
                await persistCalendarEventAddrId(savedEventId, addrId);
            } catch (addrError) {
                console.warn('persistCalendarEventAddrId:', addrError);
                alertAppDialog(addrError.message || 'Evento salvo, mas o endereço não pôde ser gravado.');
            }
        }

        if (savedEventId) {
            try {
                await replaceCalendarEventGuests(savedEventId, calendarEventFormGuestUserIds);
            } catch (guestError) {
                console.warn('replaceCalendarEventGuests:', guestError);
                if (!isCalendarEventGuestTableMissingError(guestError)) {
                    alertAppDialog(
                        guestError.message || 'Evento salvo, mas os convidados não puderam ser gravados.',
                        { variant: 'warning', title: 'Aviso' }
                    );
                }
            }
        }

        if (savedEventId && typeof syncCalendarEventToGoogle === 'function') {
            syncCalendarEventToGoogle(savedEventId);
        }

        toggleModal('calendar-event-modal', false);
        editingCalendarEventId = null;
        calendarSelectedDate = eventDate;

        if (calendarViewMode === 'week') {
            calendarViewAnchor = startOfWeek(parseDateKey(eventDate) || new Date());
        } else {
            const selectedDate = parseDateKey(eventDate);
            if (selectedDate) {
                calendarViewAnchor = startOfMonth(selectedDate);
            }
        }

        await refreshCalendarView();
    } catch (error) {
        console.error('saveCalendarEvent:', error);
        alertAppDialog(error.message || 'Não foi possível salvar o evento.');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Salvar';
        }
    }
}

async function deleteCalendarEvent() {
    if (!editingCalendarEventId) return;

    const confirmed = await confirmAppDialog('Excluir este evento do calendário?');
    if (!confirmed) return;

    const deleteBtn = document.getElementById('btn-cal-event-delete');
    if (deleteBtn) {
        deleteBtn.disabled = true;
        deleteBtn.textContent = 'Excluindo...';
    }

    try {
        if (typeof deleteCalendarEventFromGoogle === 'function') {
            await deleteCalendarEventFromGoogle({ id: editingCalendarEventId });
        }

        const { error } = await supabaseClient
            .from('CalendarEvent')
            .delete()
            .eq('id', editingCalendarEventId);

        if (error) throw error;

        toggleModal('calendar-event-modal', false);
        editingCalendarEventId = null;
        await refreshCalendarView();
    } catch (error) {
        console.error('deleteCalendarEvent:', error);
        alertAppDialog(error.message || 'Não foi possível excluir o evento.');
    } finally {
        if (deleteBtn) {
            deleteBtn.disabled = false;
            deleteBtn.textContent = 'Excluir';
        }
    }
}

function shiftCalendarPeriod(delta) {
    if (calendarViewMode === 'week') {
        calendarViewAnchor = addDays(startOfWeek(calendarViewAnchor), delta * 7);
    } else {
        calendarViewAnchor = startOfMonth(new Date(
            calendarViewAnchor.getFullYear(),
            calendarViewAnchor.getMonth() + delta,
            1
        ));
    }
    refreshCalendarView();
}

function setCalendarViewMode(mode) {
    if (!CALENDAR_VIEW_MODES.includes(mode) || mode === calendarViewMode) return;

    calendarViewMode = mode;
    const selectedDate = parseDateKey(calendarSelectedDate) || new Date();
    calendarViewAnchor = mode === 'week'
        ? startOfWeek(selectedDate)
        : startOfMonth(selectedDate);
    refreshCalendarView();
}

function goToCalendarToday() {
    const today = new Date();
    calendarSelectedDate = toDateKey(today);
    calendarViewAnchor = calendarViewMode === 'week'
        ? startOfWeek(today)
        : startOfMonth(today);
    refreshCalendarView();
}

function getCalendarFilteredEvents() {
    return calendarEventsCache
        .filter(matchesCalendarFilters)
        .sort((left, right) => String(left.eventDate).localeCompare(String(right.eventDate))
            || String(left.eventTime).localeCompare(String(right.eventTime)));
}

function escapeIcsText(value) {
    return String(value || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

function foldIcsLine(line) {
    const maxLength = 75;
    if (line.length <= maxLength) return line;

    let result = line.slice(0, maxLength);
    let rest = line.slice(maxLength);

    while (rest.length) {
        result += `\r\n ${rest.slice(0, maxLength - 1)}`;
        rest = rest.slice(maxLength - 1);
    }

    return result;
}

function formatIcsUtcStamp(date = new Date()) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function buildCalendarIcsDateTime(dateKey, timeValue) {
    const timeParts = String(timeValue || '09:00:00').split(':');
    const hours = String(Number(timeParts[0]) || 9).padStart(2, '0');
    const minutes = String(Number(timeParts[1]) || 0).padStart(2, '0');
    return `${String(dateKey || '').replace(/-/g, '')}T${hours}${minutes}00`;
}

function buildCalendarIcsEndDateTime(dateKey, timeValue, durationMinutes = 60) {
    const date = parseDateKey(dateKey);
    if (!date) return buildCalendarIcsDateTime(dateKey, timeValue);

    const timeParts = String(timeValue || '09:00:00').split(':');
    let hours = Number(timeParts[0]) || 9;
    let minutes = Number(timeParts[1]) || 0;
    minutes += durationMinutes;
    hours += Math.floor(minutes / 60);
    minutes %= 60;

    const endDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, 0);
    const pad = value => String(value).padStart(2, '0');
    return `${endDate.getFullYear()}${pad(endDate.getMonth() + 1)}${pad(endDate.getDate())}T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`;
}

function buildCalendarIcsEventSummary(event) {
    const parts = [getCalendarEventTypeName(event) || 'Evento'];
    const clientLabel = getCalendarEventClientLabel(event);
    const orderLabel = getCalendarEventOrderLabel(event);

    if (clientLabel) parts.push(clientLabel);
    else if (orderLabel) parts.push(`Pedido ${orderLabel}`);

    return parts.join(' - ');
}

function buildCalendarIcsEventDescription(event) {
    const lines = [
        `Responsável: ${getCalendarEventResponsibleLabel(event)}`
    ];
    const clientLabel = getCalendarEventClientLabel(event);
    const orderLabel = getCalendarEventOrderLabel(event);

    if (clientLabel) lines.push(`Cliente: ${clientLabel}`);
    if (orderLabel) lines.push(`Pedido: ${orderLabel}`);
    if (event.description) lines.push(`Observação: ${event.description}`);

    return lines.join('\n');
}

function buildCalendarIcsEventLines(event) {
    const dtStart = buildCalendarIcsDateTime(event.eventDate, event.eventTime);
    const dtEnd = buildCalendarIcsEndDateTime(event.eventDate, event.eventTime);
    const uid = `fgp-calendar-event-${event.id}@formighieri`;

    return [
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${formatIcsUtcStamp()}`,
        `DTSTART;TZID=America/Sao_Paulo:${dtStart}`,
        `DTEND;TZID=America/Sao_Paulo:${dtEnd}`,
        `SUMMARY:${escapeIcsText(buildCalendarIcsEventSummary(event))}`,
        `DESCRIPTION:${escapeIcsText(buildCalendarIcsEventDescription(event))}`,
        `COLOR:${getCalendarResponsibleColorHex(event)}`,
        'END:VEVENT'
    ];
}

function buildCalendarIcsDocument(events) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Formighieri//FGP Calendario//PT',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:FGP Calendário',
        'BEGIN:VTIMEZONE',
        'TZID:America/Sao_Paulo',
        'END:VTIMEZONE'
    ];

    events.forEach(event => {
        lines.push(...buildCalendarIcsEventLines(event));
    });

    lines.push('END:VCALENDAR');
    return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

function slugifyCalendarExportLabel(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'export';
}

function getCalendarExportFilename() {
    const { startDate } = getCalendarVisibleRange();
    const periodLabel = calendarViewMode === 'week' ? 'semana' : 'mes';
    let responsibleSlug = 'todos';

    if (calendarFilterResponsibleId) {
        const user = calendarUsersCache.find(item => String(item.id) === String(calendarFilterResponsibleId));
        responsibleSlug = slugifyCalendarExportLabel(user?.name || calendarFilterResponsibleId);
    }

    let typeSlug = '';
    if (calendarFilterEventTypeId) {
        const type = getCalendarEventTypeById(calendarFilterEventTypeId);
        typeSlug = `-${slugifyCalendarExportLabel(type?.name || calendarFilterEventTypeId)}`;
    }

    return `fgp-calendario-${periodLabel}-${startDate}-${responsibleSlug}${typeSlug}.ics`;
}

function downloadCalendarIcsFile(content, filename) {
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

async function exportCalendarToIcs() {
    if (!canAccessCalendar()) return;

    const events = getCalendarFilteredEvents();
    if (!events.length) {
        alertAppDialog(
            'Nenhum evento no período visível com os filtros aplicados.',
            { variant: 'warning', title: 'Aviso' }
        );
        return;
    }

    if (!calendarFilterResponsibleId) {
        const confirmed = await confirmAppDialog(
            'Nenhum responsável selecionado no filtro. Deseja exportar os eventos de todos os responsáveis deste período?'
        );
        if (!confirmed) return;
    }

    const content = buildCalendarIcsDocument(events);
    downloadCalendarIcsFile(content, getCalendarExportFilename());

    const responsibleName = calendarFilterResponsibleId
        ? (calendarUsersCache.find(item => String(item.id) === String(calendarFilterResponsibleId))?.name || 'responsável')
        : 'todos os responsáveis';

    alertAppDialog(
        `${events.length} evento(s) exportado(s) para ${responsibleName}.\n\nNo Google Calendar: Configurações → Importar e exportar → Importar → selecione o arquivo .ics.`,
        { variant: 'success', title: 'Arquivo .ics gerado' }
    );
}

function sortCalendarColorUsers(users) {
    const currentId = Number(currentUser?.id);
    return [...users].sort((a, b) => {
        const aSelf = Number(a.id) === currentId;
        const bSelf = Number(b.id) === currentId;
        if (aSelf !== bSelf) return aSelf ? -1 : 1;
        return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
    });
}

function renderCalendarColorsModalList() {
    const listEl = document.getElementById('calendar-colors-list');
    if (!listEl) return;

    const users = sortCalendarColorUsers(getActiveCalendarUsers());
    if (!users.length) {
        listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Nenhum usuário ativo.</p>';
        return;
    }

    const takenHexes = getTakenCalendarColorHexes(users, currentUser?.id);

    listEl.innerHTML = users.map(user => {
        const assigned = typeof getAssignedCalendarPaletteColor === 'function'
            ? getAssignedCalendarPaletteColor(user)
            : null;
        const color = assigned || (
            user.isActive === false || (typeof isInactiveCalendarColorHex === 'function' && isInactiveCalendarColorHex(user?.calendarColor))
                ? INACTIVE_USER_CALENDAR_COLOR
                : { hex: '#ffffff', label: 'Sem cor' }
        );
        const isNone = !assigned && color.label === 'Sem cor';
        const isSelf = Number(user.id) === Number(currentUser?.id);
        const pickerHtml = isSelf
            ? renderUserCalendarColorPickerHtml(user, { takenHexes, caption: 'Escolher outra cor' })
            : '';

        return `
            <article class="calendar-colors-user ${isSelf ? 'is-self' : ''}">
                <span class="calendar-colors-user__swatch${isNone ? ' user-calendar-color-swatch--none' : ''}" style="background:${color.hex}" title="${escapeHtml(color.label)}"></span>
                <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-slate-900">
                        ${escapeHtml(user.name || '—')}
                        ${isSelf ? '<span class="text-amber-700 font-medium">(você)</span>' : ''}
                    </p>
                    <p class="text-[11px] text-slate-500">${escapeHtml(color.label)}</p>
                    ${pickerHtml}
                </div>
            </article>
        `;
    }).join('');

    if (currentUser?.id) {
        bindUserCalendarColorPicker(currentUser.id, listEl);
    }
}

async function openCalendarColorsModal() {
    if (!canAccessCalendar()) return;

    const listEl = document.getElementById('calendar-colors-list');
    if (listEl) {
        listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Carregando...</p>';
    }

    toggleModal('calendar-colors-modal', true);
    invalidateCalendarUsersCache();
    await loadCalendarUsers();
    renderCalendarColorsModalList();
}

async function saveCurrentUserCalendarColor() {
    if (!currentUser?.id) return;

    const hex = normalizeGoogleCalendarColorHex(
        getCalendarColorInput(currentUser.id, document.getElementById('calendar-colors-modal'))?.value
    );
    if (!getGoogleCalendarPaletteColor(hex)) {
        alertAppDialog('Selecione uma cor da paleta.');
        return;
    }

    invalidateCalendarUsersCache();
    const users = await loadCalendarUsers();
    const taken = getTakenCalendarColorHexes(users, currentUser.id);
    if (taken.has(hex)) {
        alertAppDialog(`Essa cor já está em uso por ${taken.get(hex)}. Escolha outra.`);
        renderCalendarColorsModalList();
        return;
    }

    const saveBtn = document.getElementById('btn-calendar-colors-save');
    if (saveBtn) saveBtn.disabled = true;

    try {
        const { error } = await supabaseClient
            .from('appUsers')
            .update({ calendarColor: hex })
            .eq('id', currentUser.id);

        if (error) {
            alertAppDialog(`Erro ao salvar cor: ${error.message}`);
            return;
        }

        currentUser.calendarColor = hex;
        invalidateCalendarUsersCache();
        await refreshCalendarView();
        toggleModal('calendar-colors-modal', false);
        alertAppDialog('Cor atualizada com sucesso.', { variant: 'success', title: 'Sucesso' });
    } finally {
        if (saveBtn) saveBtn.disabled = false;
    }
}

async function showCalendar() {
    if (!canAccessCalendar()) return;

    hideCalendarFloatingTooltip();
    hideSubViews();
    document.getElementById('calendar-view')?.classList.remove('hidden');
    updateMainNavActive('calendar');
    updateAdminNav();
    if (typeof updateCalendarGoogleSyncControls === 'function') {
        updateCalendarGoogleSyncControls();
    }
    if (typeof saveAppNavState === 'function') saveAppNavState({ view: 'calendar' });
    await refreshCalendarView();
}

window.showCalendar = showCalendar;
window.showGoogleCalendar = showCalendar;
window.invalidateCalendarUsersCache = invalidateCalendarUsersCache;

function bindCalendarTooltipEvents() {
    const calendarView = document.getElementById('calendar-view');
    if (!calendarView || calendarView.dataset.tooltipBound === '1') return;

    calendarView.dataset.tooltipBound = '1';

    calendarView.addEventListener('mouseover', event => {
        const target = event.target.closest('.calendar-event-chip, .calendar-day-event-card[data-calendar-event-id]');
        if (!target?.dataset.calendarEventId) return;
        showCalendarFloatingTooltip(target.dataset.calendarEventId, target);
    });

    calendarView.addEventListener('mouseout', event => {
        const target = event.target.closest('.calendar-event-chip, .calendar-day-event-card[data-calendar-event-id]');
        if (!target) return;

        const related = event.relatedTarget;
        if (related && target.contains(related)) return;
        if (related?.closest?.('#calendar-event-floating-tooltip')) return;

        const nextTarget = related?.closest?.('.calendar-event-chip, .calendar-day-event-card[data-calendar-event-id]');
        if (nextTarget?.dataset.calendarEventId) {
            showCalendarFloatingTooltip(nextTarget.dataset.calendarEventId, nextTarget);
            return;
        }

        hideCalendarFloatingTooltip();
    });

    calendarView.addEventListener('scroll', hideCalendarFloatingTooltip, true);
    window.addEventListener('resize', hideCalendarFloatingTooltip);
    document.addEventListener('scroll', hideCalendarFloatingTooltip, true);
}

function bindCalendarEvents() {
    bindCalendarTooltipEvents();
    document.getElementById('btn-calendario')?.addEventListener('click', showCalendar);
    document.getElementById('btn-calendar-view-month')?.addEventListener('click', () => setCalendarViewMode('month'));
    document.getElementById('btn-calendar-view-week')?.addEventListener('click', () => setCalendarViewMode('week'));
    document.getElementById('btn-calendar-prev')?.addEventListener('click', () => shiftCalendarPeriod(-1));
    document.getElementById('btn-calendar-next')?.addEventListener('click', () => shiftCalendarPeriod(1));
    document.getElementById('btn-calendar-today')?.addEventListener('click', goToCalendarToday);
    document.getElementById('btn-calendar-colors')?.addEventListener('click', openCalendarColorsModal);
    document.getElementById('btn-calendar-colors-save')?.addEventListener('click', saveCurrentUserCalendarColor);
    document.getElementById('btn-calendar-new')?.addEventListener('click', () => openCalendarEventModal());
    document.getElementById('btn-calendar-export-ics')?.addEventListener('click', exportCalendarToIcs);
    document.getElementById('btn-calendar-sync-google')?.addEventListener('click', () => {
        if (typeof syncAllCalendarEventsToGoogle === 'function') {
            syncAllCalendarEventsToGoogle();
        }
    });
    document.getElementById('calendar-filter-responsible')?.addEventListener('change', applyCalendarFilters);
    document.getElementById('calendar-filter-type')?.addEventListener('change', applyCalendarFilters);
    document.getElementById('cal-event-type')?.addEventListener('change', syncCalendarEventTypeRequirements);
    document.getElementById('cal-event-responsible')?.addEventListener('change', syncCalendarEventFormGuestsWithResponsible);
    document.getElementById('btn-cal-event-guests')?.addEventListener('click', openCalendarEventGuestsModal);
    document.getElementById('btn-calendar-event-guests-cancel')?.addEventListener('click', closeCalendarEventGuestsModal);
    document.getElementById('btn-calendar-event-guests-confirm')?.addEventListener('click', confirmCalendarEventGuestsModal);

    document.getElementById('calendar-month-grid')?.addEventListener('click', event => {
        const eventBtn = event.target.closest('[data-calendar-event-id]');
        if (eventBtn) {
            hideCalendarFloatingTooltip();
            const eventId = Number(eventBtn.dataset.calendarEventId);
            const calendarEvent = calendarEventsCache.find(item => item.id === eventId);
            if (calendarEvent) {
                openCalendarEventModal(calendarEvent);
            }
            return;
        }

        const dayBtn = event.target.closest('[data-calendar-date]');
        if (!dayBtn) return;

        calendarSelectedDate = dayBtn.dataset.calendarDate;
        renderCalendarGrid();
        renderCalendarDayEvents();
    });

    document.getElementById('calendar-day-events-list')?.addEventListener('click', event => {
        const card = event.target.closest('[data-calendar-event-id]');
        if (!card) return;

        hideCalendarFloatingTooltip();
        const eventId = Number(card.dataset.calendarEventId);
        const calendarEvent = calendarEventsCache.find(item => item.id === eventId);
        if (calendarEvent) {
            openCalendarEventModal(calendarEvent);
        }
    });

    document.getElementById('calendar-event-form')?.addEventListener('submit', saveCalendarEvent);
    document.getElementById('btn-cal-event-delete')?.addEventListener('click', deleteCalendarEvent);

    const triggerCalendarClientPicker = () => {
        if (calendarEventFormHasOrder()) return;
        if (typeof openClientePickerModal === 'function') {
            openClientePickerModal(cliente => {
                const input = document.getElementById('cal-event-client-name');
                const idInput = document.getElementById('cal-event-client-id');
                const previousClientId = Number(idInput?.value) || null;
                if (input) input.value = cliente.name;
                if (idInput) idInput.value = cliente.id;
                if (previousClientId !== Number(cliente.id)) {
                    setCalendarEventSelectedAddr(null);
                }
                syncCalendarClientNameField();
            });
        }
    };
    document.getElementById('btn-cal-event-client-picker')?.addEventListener('click', triggerCalendarClientPicker);
    document.getElementById('cal-event-client-name')?.addEventListener('click', triggerCalendarClientPicker);
    document.getElementById('btn-cal-event-client-view')?.addEventListener('click', () => {
        if (typeof openClientDetailsModal !== 'function') return;
        openClientDetailsModal(getCalendarEventFormClientId());
    });

    const triggerCalendarAddrPicker = () => {
        const btn = document.getElementById('btn-cal-event-addr-picker');
        if (btn?.disabled) return;
        if (typeof openCalendarEventAddrPicker === 'function') {
            openCalendarEventAddrPicker();
        }
    };
    document.getElementById('btn-cal-event-addr-picker')?.addEventListener('click', triggerCalendarAddrPicker);
    document.getElementById('cal-event-addr')?.addEventListener('click', triggerCalendarAddrPicker);

    document.getElementById('cal-event-order-search')?.addEventListener('blur', () => {
        void resolveCalendarEventOrderFromInput();
    });
}

window.getCalendarEventFormClient = getCalendarEventFormClient;
window.setCalendarEventSelectedAddr = setCalendarEventSelectedAddr;
window.getCalendarEventSelectedAddrId = getCalendarEventSelectedAddrId;
window.syncCalendarClientNameField = syncCalendarClientNameField;
window.calendarEventFormHasOrder = calendarEventFormHasOrder;
