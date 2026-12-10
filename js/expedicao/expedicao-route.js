const EXPEDITION_ROUTE_LIST_SELECT = `
    id, name, routeDate, vehicleLabel, driverName, status, mapsUrl, createdAt, confirmedAt, responsibleUserId
`;

const EXPEDITION_ROUTE_STATUS_OPTIONS = [
    { value: 'Draft', label: 'Rascunho' },
    { value: 'Confirmed', label: 'Confirmado' },
    { value: 'Printed', label: 'Impresso' },
    { value: 'BoardingStarted', label: 'Embarque Iniciado' },
    { value: 'Boarded', label: 'Embarcado' },
    { value: 'UnloadingStarted', label: 'Desembarque Iniciado' },
    { value: 'UnloadingFinished', label: 'Desembarque Finalizado' },
    { value: 'Completed', label: 'Concluído' }
];

const EXPEDITION_ROUTE_WIZARD_STATUS_OPTIONS = [
    { value: 'Draft', label: 'Rascunho' },
    { value: 'Confirmed', label: 'Confirmado' }
];

const EXPEDITION_DEFAULT_ROUTE_TIME = '08:00';
const EXPEDITION_ROUTE_TIME_STEP_MINUTES = 5;

function normalizeExpeditionRouteTimeValue(timeValue, stepMinutes = EXPEDITION_ROUTE_TIME_STEP_MINUTES) {
    const raw = String(timeValue || '').trim();
    if (!raw) return raw;
    const match = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return raw;
    const step = Math.max(1, Number(stepMinutes) || EXPEDITION_ROUTE_TIME_STEP_MINUTES);
    let hours = Number(match[1]) || 0;
    let minutes = Number(match[2]) || 0;
    minutes = Math.round(minutes / step) * step;
    if (minutes >= 60) {
        hours += Math.floor(minutes / 60);
        minutes %= 60;
    }
    hours = Math.min(23, Math.max(0, hours));
    minutes = Math.min(59, Math.max(0, minutes));
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function getExpeditionRouteTimeDefault() {
    const now = new Date();
    const raw = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return normalizeExpeditionRouteTimeValue(raw);
}

function toExpeditionRouteDateInputValue(routeDate) {
    if (!routeDate) return '';
    const raw = String(routeDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    if (typeof toInputDate === 'function') return toInputDate(raw);
    return raw.slice(0, 10);
}

function toExpeditionRouteTimeInputValue(routeDate) {
    if (!routeDate) return EXPEDITION_DEFAULT_ROUTE_TIME;
    const raw = String(routeDate).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return EXPEDITION_DEFAULT_ROUTE_TIME;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return EXPEDITION_DEFAULT_ROUTE_TIME;
    const timeLabel = `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
    return normalizeExpeditionRouteTimeValue(timeLabel);
}

function buildExpeditionRouteDateTimeIso(dateValue, timeValue) {
    const date = String(dateValue || '').trim();
    const time = normalizeExpeditionRouteTimeValue(
        String(timeValue || EXPEDITION_DEFAULT_ROUTE_TIME).trim() || EXPEDITION_DEFAULT_ROUTE_TIME
    );
    if (!date) return null;
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes] = time.split(':').map(part => Number(part) || 0);
    if (!year || !month || !day) return null;
    const local = new Date(year, month - 1, day, hours, minutes, 0, 0);
    return local.toISOString();
}

function formatExpeditionRouteDateTimeLabel(routeDate) {
    if (!routeDate) return '—';
    if (typeof formatDate === 'function') return formatDate(routeDate);
    return String(routeDate);
}

/** Itens ficam vinculados a rotas fora de rascunho (não podem ir para outra rota confirmada). */
const EXPEDITION_ROUTE_LOCKED_ITEM_STATUSES = [
    'Confirmed',
    'Printed',
    'BoardingStarted',
    'Boarded',
    'UnloadingStarted',
    'UnloadingFinished',
    'Completed'
];

let expedicaoRoutesCache = [];
let expedicaoRouteListFilterOrder = '';
let expedicaoRouteListFilterQuery = '';
let expedicaoRouteListOrderCombobox = null;

function formatExpeditionRouteStatus(status) {
    const match = EXPEDITION_ROUTE_STATUS_OPTIONS.find(item => item.value === status);
    return match?.label || 'Rascunho';
}

function normalizeExpeditionRouteStatus(status) {
    return EXPEDITION_ROUTE_STATUS_OPTIONS.some(item => item.value === status) ? status : 'Draft';
}

function normalizeExpeditionRouteWizardStatus(status) {
    return EXPEDITION_ROUTE_WIZARD_STATUS_OPTIONS.some(item => item.value === status) ? status : 'Draft';
}

function canEditExpeditionRoute(status) {
    return status === 'Draft';
}

function canPrintExpeditionRouteLabels(status) {
    const normalized = normalizeExpeditionRouteStatus(status);
    return EXPEDITION_ROUTE_LOCKED_ITEM_STATUSES.includes(normalized);
}

function getExpeditionRoutePrintActionLabel(status) {
    const normalized = normalizeExpeditionRouteStatus(status);
    return normalized === 'Confirmed' ? 'Imprimir etiquetas' : 'Imprimir novamente';
}

function expeditionRouteStatusBadgeClass(status) {
    switch (status) {
        case 'Draft':
            return 'bg-slate-100 text-slate-700';
        case 'Confirmed':
            return 'bg-emerald-100 text-emerald-800';
        case 'Printed':
            return 'bg-indigo-100 text-indigo-800';
        case 'BoardingStarted':
        case 'Boarded':
            return 'bg-amber-100 text-amber-900';
        case 'UnloadingStarted':
        case 'UnloadingFinished':
            return 'bg-sky-100 text-sky-900';
        case 'Completed':
            return 'bg-slate-200 text-slate-800';
        default:
            return 'bg-slate-100 text-slate-700';
    }
}

function collectExpeditionItemsFromStops(stops = []) {
    const items = [];
    (stops || []).forEach(stop => {
        (stop.items || []).forEach(item => {
            if (!item?.entityType || !item?.entityId) return;
            items.push(item);
        });
    });
    return items;
}

function validateExpeditionRouteItemsNotDuplicated(stops = []) {
    const seen = new Map();
    for (const item of collectExpeditionItemsFromStops(stops)) {
        const key = `${item.entityType}:${item.entityId}`;
        if (seen.has(key)) {
            const label = item.label || seen.get(key) || key;
            throw new Error(`O item "${label}" está repetido nesta rota. Remova a duplicata antes de salvar.`);
        }
        seen.set(key, item.label || key);
    }
}

function formatExpeditionStopItemInsertError(error, item) {
    const message = String(error?.message || '');
    if (error?.code === '23505' || /duplicate key|unique/i.test(message)) {
        const label = item?.label
            || (typeof getExpeditionEntityTypeLabel === 'function'
                ? getExpeditionEntityTypeLabel(item?.entityType)
                : item?.entityType);
        const sqlHint = /ExpeditionRouteStopItem_entity_unique_idx/i.test(message)
            ? ' Rode `supabase/feats/expedition-route-stop-item-unique-per-route.sql` no Supabase SQL Editor (DEV).'
            : '';
        return new Error(
            `O item "${label}" já está incluído nesta rota (ou em outra rota salva). Escolha outro item ou exclua a rota anterior.${sqlHint}`
        );
    }
    if (/ExpeditionRouteStopItem_entityType_check/i.test(message)) {
        return new Error(
            'Tipo de parada não permitido no banco. Execute os scripts de expedição pendentes em PENDING-PROD-SQL.md no Supabase SQL Editor (DEV).'
        );
    }
    if (/ExpeditionRouteStopItem_volumeCount_check/i.test(message)) {
        return new Error(
            'Quantidade de volumes inválida para este tipo de parada. Coleta e abastecimento usam 0 volumes — veja PENDING-PROD-SQL.md (DEV).'
        );
    }
    return error;
}

async function assertExpeditionItemsNotInLockedRoutes(items, excludeRouteId = null) {
    if (!items?.length) return;

    for (const item of items) {
        let result = await supabaseClient
            .from('ExpeditionRouteStopItem')
            .select(`
                id,
                entityLabel,
                route:ExpeditionRoute(id, routeDate, status)
            `)
            .eq('entityType', item.entityType)
            .eq('entityId', item.entityId);

        if (result.error && /routeId|relationship|schema cache/i.test(result.error.message || '')) {
            result = await supabaseClient
                .from('ExpeditionRouteStopItem')
                .select(`
                    id,
                    entityLabel,
                    stop:ExpeditionRouteStop(
                        route:ExpeditionRoute(id, routeDate, status)
                    )
                `)
                .eq('entityType', item.entityType)
                .eq('entityId', item.entityId);
        }

        if (result.error) {
            console.warn('assertExpeditionItemsNotInLockedRoutes:', result.error);
            continue;
        }

        const rows = result.data || [];
        const blocking = rows.find(row => {
            const route = row.route || row.stop?.route;
            if (!route) return false;
            if (excludeRouteId && Number(route.id) === Number(excludeRouteId)) return false;
            return EXPEDITION_ROUTE_LOCKED_ITEM_STATUSES.includes(route.status);
        });
        if (!blocking) continue;

        const route = blocking.route || blocking.stop?.route;
        const dateLabel = route?.routeDate && typeof formatDate === 'function'
            ? formatDate(route.routeDate)
            : '';
        const statusLabel = formatExpeditionRouteStatus(route?.status);
        const label = item.label || blocking.entityLabel || item.entityType;
        throw new Error(
            `"${label}" já está na rota #${route?.id}${dateLabel ? ` (${dateLabel})` : ''} — ${statusLabel}. Remova da outra rota ou mantenha esta em rascunho.`
        );
    }
}

/** IDs de entidades já vinculadas a alguma rota (exceto excludeRouteId, ex.: rota em edição). */
async function fetchExpeditionEntityIdsAlreadyRouted(entityType, excludeRouteId = null) {
    const type = String(entityType || '').trim();
    if (!type) return [];

    const exclude = Number(excludeRouteId) || null;

    let result = await supabaseClient
        .from('ExpeditionRouteStopItem')
        .select('entityId, routeId')
        .eq('entityType', type);

    if (result.error && /routeId|relationship|embed|schema cache/i.test(result.error.message || '')) {
        result = await supabaseClient
            .from('ExpeditionRouteStopItem')
            .select('entityId, stop:ExpeditionRouteStop(routeId)')
            .eq('entityType', type);
    }

    if (result.error) {
        console.warn('fetchExpeditionEntityIdsAlreadyRouted:', result.error);
        return [];
    }

    const ids = new Set();
    (result.data || []).forEach(row => {
        const entityId = Number(row.entityId);
        const routeId = Number(row.routeId) || Number(row.stop?.routeId);
        if (!entityId) return;
        if (exclude && routeId === exclude) return;
        ids.add(entityId);
    });

    return [...ids];
}

async function deleteExpeditionRouteChildren(routeId) {
    const key = Number(routeId);
    if (!key) return;

    const { error: volError } = await supabaseClient
        .from('ExpeditionVolume')
        .delete()
        .eq('routeId', key);
    if (volError) throw volError;

    const { error: stopError } = await supabaseClient
        .from('ExpeditionRouteStop')
        .delete()
        .eq('routeId', key);
    if (stopError) throw stopError;
}

async function buildWizardStateFromRoute(routeId) {
    const key = Number(routeId);
    if (!key) throw new Error('Rota inválida.');

    const routeSelects = [
        `id, name, routeDate, vehicleLabel, driverName, responsibleUserId, status, mapsUrl, routeSummaryJson,
            stops:ExpeditionRouteStop(
                id, sortOrder, addrId, addrSnapshot,
                items:ExpeditionRouteStopItem(id, entityType, entityId, entityLabel, volumeCount, metadataJson, pickupUnloadedAt)
            )`,
        `id, routeDate, vehicleLabel, driverName, responsibleUserId, status, mapsUrl, routeSummaryJson,
            stops:ExpeditionRouteStop(
                id, sortOrder, addrId, addrSnapshot,
                items:ExpeditionRouteStopItem(id, entityType, entityId, entityLabel, volumeCount, metadataJson, pickupUnloadedAt)
            )`,
        `id, routeDate, vehicleLabel, driverName, status, mapsUrl, routeSummaryJson,
            stops:ExpeditionRouteStop(
                id, sortOrder, addrId, addrSnapshot,
                items:ExpeditionRouteStopItem(id, entityType, entityId, entityLabel, volumeCount, metadataJson, pickupUnloadedAt)
            )`
    ];

    let route = null;
    let error = null;
    for (const select of routeSelects) {
        const result = await supabaseClient
            .from('ExpeditionRoute')
            .select(select)
            .eq('id', key)
            .maybeSingle();
        if (!result.error) {
            route = result.data;
            error = null;
            break;
        }
        error = result.error;
        if (!(typeof isExpeditionResponsibleUserSchemaError === 'function'
            && isExpeditionResponsibleUserSchemaError(result.error))) {
            break;
        }
    }

    if (error) throw error;
    if (!route) throw new Error('Rota não encontrada.');
    if (!canEditExpeditionRoute(route.status)) {
        throw new Error('Só é possível editar rota em status Rascunho.');
    }

    const volumes = await fetchExpeditionRouteVolumes(key);
    const volumesByStopItemId = new Map();
    (volumes || []).forEach(vol => {
        const stopItemId = Number(vol.stopItemId);
        if (!volumesByStopItemId.has(stopItemId)) volumesByStopItemId.set(stopItemId, []);
        volumesByStopItemId.get(stopItemId).push({
            volumeIndex: vol.volumeIndex,
            volumeCode: vol.volumeCode
        });
    });

    const sortedStops = (route.stops || []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
    const stops = sortedStops.map(stop => ({
        localId: `stop-${stop.id}-${Math.random().toString(36).slice(2, 7)}`,
        addr: stop.addrSnapshot || {},
        items: (stop.items || []).map(item => {
            const savedVolumes = volumesByStopItemId.get(Number(item.id)) || [];
            const zeroVolume = typeof isExpeditionZeroVolumeRouteEntityType === 'function'
                ? isExpeditionZeroVolumeRouteEntityType(item.entityType)
                : String(item.entityType) === 'Pickup';
            const volumeCount = zeroVolume
                ? 0
                : (Number(item.volumeCount) || savedVolumes.length || 1);
            let itemVolumes = savedVolumes.slice().sort((a, b) => a.volumeIndex - b.volumeIndex);
            if (!zeroVolume && !itemVolumes.length && typeof buildExpeditionVolumesForItem === 'function') {
                itemVolumes = buildExpeditionVolumesForItem(volumeCount);
            }
            const isRequisition = typeof isExpeditionRequisitionEntityType === 'function'
                && isExpeditionRequisitionEntityType(item.entityType);
            return {
                localItemId: `item-${item.id}-${Math.random().toString(36).slice(2, 7)}`,
                entityType: item.entityType,
                entityId: item.entityId,
                label: item.entityLabel || '',
                volumeCount: isRequisition ? Math.max(1, Math.min(volumeCount, 1)) : volumeCount,
                volumes: itemVolumes,
                metadata: item.metadataJson || {}
            };
        })
    }));

    const empty = typeof createEmptyExpedicaoWizardState === 'function'
        ? createEmptyExpedicaoWizardState()
        : { step: 'meta', stops: [], currentStop: null, pendingItem: null, maps: null };

    return {
        ...empty,
        editingRouteId: key,
        routeDate: toExpeditionRouteDateInputValue(route.routeDate) || empty.routeDate,
        routeTime: toExpeditionRouteTimeInputValue(route.routeDate) || empty.routeTime,
        routeName: route.name || '',
        vehicleLabel: route.vehicleLabel || '',
        driverName: route.driverName || '',
        responsibleUserId: route.responsibleUserId ? Number(route.responsibleUserId) : null,
        routeStatus: 'Draft',
        stops,
        maps: route.mapsUrl ? { url: route.mapsUrl, summary: route.routeSummaryJson || null } : null
    };
}

async function markExpeditionRoutePrinted(routeId) {
    const key = Number(routeId);
    if (!key) return;

    const { data: route, error: readError } = await supabaseClient
        .from('ExpeditionRoute')
        .select('status')
        .eq('id', key)
        .maybeSingle();

    if (readError || !route || route.status !== 'Confirmed') return;

    const now = new Date().toISOString();
    const { error } = await supabaseClient
        .from('ExpeditionRoute')
        .update({ status: 'Printed', updatedAt: now })
        .eq('id', key);

    if (error) {
        console.warn('markExpeditionRoutePrinted:', error);
        return;
    }

    const cached = expedicaoRoutesCache.find(item => Number(item.id) === key);
    if (cached) cached.status = 'Printed';
}

async function insertExpeditionRouteStopItem({ routeId, stopId, item }) {
    const volumeCount = Number(item.volumeCount);
    const base = {
        stopId,
        routeId,
        entityType: item.entityType,
        entityId: item.entityId,
        entityLabel: item.label || '',
        volumeCount: Number.isFinite(volumeCount) ? volumeCount : 1
    };

    const metadata = item.metadata || item.metadataJson;
    if (metadata && Object.keys(metadata).length) {
        base.metadataJson = metadata;
    }

    let result = await supabaseClient
        .from('ExpeditionRouteStopItem')
        .insert(base)
        .select('id')
        .single();

    if (result.error && /routeId|schema cache|does not exist/i.test(result.error.message || '')) {
        const legacy = { ...base };
        delete legacy.routeId;
        result = await supabaseClient
            .from('ExpeditionRouteStopItem')
            .insert(legacy)
            .select('id')
            .single();
    }

    if (result.error && base.metadataJson && /metadataJson|schema cache|column/i.test(result.error.message || '')) {
        const legacy = { ...base };
        delete legacy.metadataJson;
        result = await supabaseClient
            .from('ExpeditionRouteStopItem')
            .insert(legacy)
            .select('id')
            .single();
    }

    if (result.error) {
        throw formatExpeditionStopItemInsertError(result.error, item);
    }

    return result.data;
}

function closeExpedicaoRouteHistoryModal() {
    document.getElementById('expedition-route-history-modal')?.classList.add('hidden');
}

function setExpeditionRouteHistoryModalTitle(route) {
    const title = document.getElementById('expedition-route-history-title');
    if (!title) return;
    if (route?.id) {
        title.textContent = `Histórico · ${typeof formatExpeditionRouteDisplayName === 'function'
            ? formatExpeditionRouteDisplayName(route)
            : `Rota ${Number(route.id)}`}`;
        return;
    }
    title.textContent = 'Histórico de embarque e desembarque';
}

function expeditionHistoryStatusBadgeClass(tone) {
    if (tone === 'done') return 'bg-emerald-100 text-emerald-800';
    if (tone === 'boarded') return 'bg-sky-100 text-sky-800';
    return 'bg-slate-100 text-slate-600';
}

function renderExpeditionVolumeHistoryMetaLine(label, at, user) {
    const pending = !at;
    if (pending) {
        return `<span class="text-slate-400"><span class="font-semibold text-slate-500">${escapeHtml(label)}:</span> Pendente</span>`;
    }
    const when = formatExpeditionVolumeHistoryMoment(at);
    const who = formatExpeditionVolumeHistoryUser(user);
    return `<span class="text-slate-600"><span class="font-semibold text-slate-700">${escapeHtml(label)}:</span> ${escapeHtml(when)} · ${escapeHtml(who)}</span>`;
}

function renderExpeditionRouteHistoryMetricChip(value, label, hint = '', extraClass = '') {
    return `
        <div class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-center min-w-0 ${extraClass}">
            <p class="text-lg font-bold text-slate-900 leading-none tabular-nums">${escapeHtml(String(value))}</p>
            <p class="text-[10px] font-semibold text-slate-600 mt-1">${escapeHtml(label)}</p>
            ${hint ? `<p class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(hint)}</p>` : ''}
        </div>
    `;
}

function renderExpeditionRouteHistoryHero(route, metrics = {}) {
    const dateLabel = typeof formatExpeditionRouteDateTimeLabel === 'function'
        ? formatExpeditionRouteDateTimeLabel(route.routeDate)
        : (typeof formatDate === 'function' ? formatDate(route.routeDate) : '—');
    const statusLabel = typeof formatExpeditionRouteStatus === 'function'
        ? formatExpeditionRouteStatus(route.status)
        : (route.status || '—');

    const {
        total = 0,
        boarded = 0,
        unloaded = 0,
        pickupTotal = 0,
        pickupDone = 0,
        pendingBoard = 0,
        pendingUnload = 0,
        pickupPending = 0
    } = metrics;

    const boardHint = pendingBoard
        ? `${pendingBoard} pendente${pendingBoard === 1 ? '' : 's'}`
        : '';
    const unloadHint = pendingUnload
        ? `${pendingUnload} aguardando`
        : '';
    const pickupHint = pickupPending
        ? `${pickupPending} pendente${pickupPending === 1 ? '' : 's'}`
        : '';

    const metricsHtml = [
        renderExpeditionRouteHistoryMetricChip(total, 'Volumes'),
        renderExpeditionRouteHistoryMetricChip(boarded, 'Embarcados', boardHint, 'border-sky-100 bg-sky-50/60'),
        renderExpeditionRouteHistoryMetricChip(unloaded, 'Desembarcados', unloadHint, 'border-emerald-100 bg-emerald-50/60')
    ];
    if (pickupTotal > 0) {
        metricsHtml.push(renderExpeditionRouteHistoryMetricChip(
            pickupDone,
            'Coletas',
            pickupHint,
            'border-indigo-100 bg-indigo-50/60'
        ));
    }

    return `
        <motion></motion>
    `.replace('<motion></motion>', `
        <div class="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-sm font-bold text-slate-900">${escapeHtml(typeof formatExpeditionRouteDisplayName === 'function'
                    ? formatExpeditionRouteDisplayName(route)
                    : `Rota ${Number(route.id)}`)} · ${escapeHtml(dateLabel)}</p>
                <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">${escapeHtml(statusLabel)}</span>
            </div>
            ${typeof renderExpeditionRouteCrewMobile === 'function' ? renderExpeditionRouteCrewMobile(route) : ''}
            ${typeof renderExpeditionRouteCrewDesktopLine === 'function' ? renderExpeditionRouteCrewDesktopLine(route) : ''}
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                ${metricsHtml.join('')}
            </div>
        </div>
    `);
}

function formatExpeditionVolumeHistoryUser(user) {
    return String(user?.name || '').trim() || '—';
}

function formatExpeditionVolumeHistoryMoment(value) {
    if (!value) return '—';
    if (typeof formatDate === 'function') return formatDate(value);
    return String(value);
}

function expeditionVolumeHistoryStopNumber(vol) {
    const sortOrder = Number(vol?.stopItem?.stop?.sortOrder);
    return Number.isFinite(sortOrder) && sortOrder >= 0 ? sortOrder + 1 : null;
}

function expeditionVolumeHistoryStopAddress(vol) {
    return typeof formatExpeditionAddressOneLine === 'function'
        ? formatExpeditionAddressOneLine(vol?.stopItem?.stop?.addrSnapshot)
        : '';
}

function expeditionVolumeHistoryStatusMeta(vol) {
    if (vol?.unloadedAt) return { label: 'Desembarcado', tone: 'done' };
    if (vol?.boardedAt) return { label: 'Embarcado', tone: 'boarded' };
    return { label: 'Pendente', tone: 'pending' };
}

function expeditionVolumeHistoryTypeLabel(entityType) {
    if (typeof getExpeditionEntityTypeLabel === 'function') {
        return getExpeditionEntityTypeLabel(entityType);
    }
    return entityType || '—';
}

function groupExpeditionVolumesForHistory(volumes = []) {
    const sorted = typeof sortExpeditionVolumesForPrint === 'function'
        ? sortExpeditionVolumesForPrint(volumes)
        : volumes || [];

    const byKey = new Map();
    sorted.forEach(vol => {
        const stopItem = vol?.stopItem;
        const stopItemId = Number(stopItem?.id);
        const key = stopItemId
            ? `item:${stopItemId}`
            : `vol:${Number(vol.id) || Math.random()}`;

        if (!byKey.has(key)) {
            byKey.set(key, {
                sortOrder: Number(stopItem?.stop?.sortOrder),
                parada: expeditionVolumeHistoryStopNumber(vol),
                addr: expeditionVolumeHistoryStopAddress(vol),
                entityType: stopItem?.entityType,
                entityId: stopItem?.entityId,
                entityLabel: String(stopItem?.entityLabel || '').trim() || '—',
                volumes: []
            });
        }
        byKey.get(key).volumes.push(vol);
    });

    return [...byKey.values()].sort((a, b) => {
        const orderA = Number.isFinite(a.sortOrder) ? a.sortOrder : 9999;
        const orderB = Number.isFinite(b.sortOrder) ? b.sortOrder : 9999;
        if (orderA !== orderB) return orderA - orderB;
        const typeA = String(a.entityType || '');
        const typeB = String(b.entityType || '');
        if (typeA !== typeB) return typeA.localeCompare(typeB);
        return Number(a.entityId) - Number(b.entityId);
    });
}

function renderExpeditionVolumeHistoryRow(vol) {
    const volCode = vol.volumeCode
        ? String(vol.volumeCode)
        : `#${Number(vol.volumeIndex) || '—'}`;
    const volIndex = Number(vol.volumeIndex) || '—';
    const status = expeditionVolumeHistoryStatusMeta(vol);
    const rowClass = vol.unloadedAt
        ? 'border-emerald-200 bg-emerald-50/70'
        : (vol.boardedAt ? 'is-boarded' : '');

    return `
        <li class="expedicao-boarding-volume ${rowClass}">
            <div class="flex-1 min-w-0">
                <p class="text-[11px] font-semibold text-slate-800 font-mono tracking-tight">${escapeHtml(volCode)}</p>
                <p class="text-[10px] text-slate-500">Vol. ${escapeHtml(String(volIndex))}</p>
                <div class="text-[10px] leading-relaxed mt-1.5 space-y-0.5">
                    <div>${renderExpeditionVolumeHistoryMetaLine('Embarque', vol.boardedAt, vol.boardedBy)}</div>
                    <div>${renderExpeditionVolumeHistoryMetaLine('Desembarque', vol.unloadedAt, vol.unloadedBy)}</div>
                </div>
            </div>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${expeditionHistoryStatusBadgeClass(status.tone)}">
                ${escapeHtml(status.label)}
            </span>
        </li>
    `;
}

async function prepareExpeditionRouteVolumeHistoryGroups(volumes) {
    const groups = groupExpeditionVolumesForHistory(volumes || []);
    const build = typeof buildExpeditionHistoryItemSummary === 'function'
        ? buildExpeditionHistoryItemSummary
        : null;

    await Promise.all(groups.map(async group => {
        if (build && group.entityType && group.entityId) {
            group.itemSummary = await build(group.entityType, group.entityId);
        } else {
            group.itemSummary = String(group.entityLabel || '—').trim() || '—';
        }
    }));

    return groups;
}

function expeditionPickupHistoryStatusMeta(pickupItem) {
    if (pickupItem?.pickupUnloadedAt) return { label: 'Registrada', tone: 'done' };
    return { label: 'Pendente', tone: 'pending' };
}

function renderExpeditionPickupHistoryPhotoHtml(driveFile) {
    if (!driveFile) {
        return '<p class="text-[10px] text-slate-400">Sem foto registrada.</p>';
    }

    const attrs = typeof driveFilePreviewImgAttrs === 'function'
        ? driveFilePreviewImgAttrs(driveFile)
        : (typeof resolveDriveFilePreviewUrl === 'function'
            ? `src="${escapeHtml(resolveDriveFilePreviewUrl(driveFile))}" referrerpolicy="no-referrer"`
            : '');

    return `
        <button type="button" class="expedition-route-history-pickup-photo" aria-label="Abrir foto da coleta">
            <img class="expedition-route-history-pickup-photo__img" alt="Foto da coleta" ${attrs}>
        </button>
    `;
}

function renderExpeditionPickupHistoryRow(group) {
    const pickupItem = group.pickupItem || {};
    const status = expeditionPickupHistoryStatusMeta(pickupItem);
    const unloadedBy = pickupItem.pickupUnloadedBy || null;

    return `
        <li class="rounded-lg border border-indigo-200 bg-white p-2.5 space-y-2">
            <div class="flex items-start justify-between gap-2">
                <p class="text-[11px] font-semibold text-indigo-950">Foto no desembarque</p>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${expeditionHistoryStatusBadgeClass(status.tone)}">
                    ${escapeHtml(status.label)}
                </span>
            </div>
            <p class="text-[10px] text-slate-500 leading-relaxed">
                ${renderExpeditionVolumeHistoryMetaLine('Registro', pickupItem.pickupUnloadedAt, unloadedBy)}
            </p>
            ${renderExpeditionPickupHistoryPhotoHtml(group.drivePhoto)}
        </li>
    `;
}

function sortExpeditionRouteHistoryGroups(groups = []) {
    return [...(groups || [])].sort((a, b) => {
        const orderA = Number.isFinite(a.sortOrder) ? a.sortOrder : 9999;
        const orderB = Number.isFinite(b.sortOrder) ? b.sortOrder : 9999;
        if (orderA !== orderB) return orderA - orderB;
        const typeA = String(a.entityType || '');
        const typeB = String(b.entityType || '');
        if (typeA !== typeB) return typeA.localeCompare(typeB);
        if (a.isPickup && !b.isPickup) return 1;
        if (!a.isPickup && b.isPickup) return -1;
        return Number(a.entityId || a.stopItemId) - Number(b.entityId || b.stopItemId);
    });
}

function renderExpeditionRouteHistoryList(groups) {
    if (!groups?.length) {
        return '<p class="text-xs text-slate-400 text-center py-8">Nenhum volume ou coleta nesta rota.</p>';
    }

    const sections = groups.map(group => {
        const typeLabel = expeditionVolumeHistoryTypeLabel(group.entityType);
        const paradaLabel = group.parada != null ? `Parada ${group.parada}` : 'Parada';
        const isPickup = Boolean(group.isPickup);
        const countLabel = isPickup
            ? 'Coleta'
            : `${group.volumes.length} vol.`;
        const typeBadgeClass = isPickup
            ? 'bg-indigo-50 text-indigo-800'
            : 'bg-slate-100 text-slate-700';

        return `
            <article class="border border-slate-200 rounded-xl p-3 ${isPickup ? 'bg-indigo-50/40 border-indigo-100' : 'bg-slate-50/60'}">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="text-xs font-bold text-slate-900">${escapeHtml(paradaLabel)}</h4>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full ${typeBadgeClass}">${escapeHtml(typeLabel)}</span>
                        <span class="text-[10px] font-medium text-slate-500">${escapeHtml(countLabel)}</span>
                    </div>
                </div>
                ${group.addr ? `<p class="text-[11px] text-slate-600 whitespace-pre-wrap mt-1">${escapeHtml(group.addr)}</p>` : ''}
                <p class="text-[11px] font-semibold text-slate-800 mt-2">${escapeHtml(group.itemSummary || group.entityLabel || '—')}</p>
                <ul class="mt-2 space-y-2 list-none m-0 p-0">
                    ${isPickup
            ? renderExpeditionPickupHistoryRow(group)
            : group.volumes.map(renderExpeditionVolumeHistoryRow).join('')}
                </ul>
            </article>
        `;
    }).join('');

    return `<div class="space-y-2">${sections}</div>`;
}

function bindExpeditionRouteHistoryPickupPhotoEvents(mount) {
    if (!mount) return;
    mount.querySelectorAll('.expedition-route-history-pickup-photo').forEach(btn => {
        btn.addEventListener('click', () => {
            const img = btn.querySelector('img');
            const url = img?.dataset?.attachmentDriveUrl || img?.currentSrc || img?.src;
            if (!url || typeof openImageAttachmentLightbox !== 'function') return;
            openImageAttachmentLightbox(url, img?.getAttribute('alt') || 'Foto da coleta');
        });
    });
}

async function fetchExpeditionRouteVolumesForHistory(routeId) {
    const key = Number(routeId);
    if (!key) return { volumes: [], missingColumn: false, error: null };

    const selects = [
        `id, volumeIndex, volumeCode, routeId, boardedAt, boardedById, unloadedAt, unloadedById,
            boardedBy:appUsers!boardedById(id, name),
            unloadedBy:appUsers!unloadedById(id, name),
            stopItem:ExpeditionRouteStopItem(
                id, entityType, entityId, entityLabel,
                stop:ExpeditionRouteStop(id, sortOrder, addrSnapshot)
            )`,
        `id, volumeIndex, volumeCode, routeId, boardedAt, boardedById, unloadedAt, unloadedById,
            stopItem:ExpeditionRouteStopItem(
                id, entityType, entityId, entityLabel,
                stop:ExpeditionRouteStop(id, sortOrder, addrSnapshot)
            )`
    ];

    let lastError = null;
    for (const select of selects) {
        const result = await supabaseClient
            .from('ExpeditionVolume')
            .select(select)
            .eq('routeId', key)
            .order('id', { ascending: true });

        if (!result.error) {
            return { volumes: result.data || [], missingColumn: false, error: null };
        }
        lastError = result.error;
        if (!/boardedAt|boardedBy|unloadedAt|unloadedBy|relationship|embed|schema cache/i.test(result.error.message || '')) {
            break;
        }
    }

    const missingColumn = /boardedAt|unloadedAt/i.test(lastError?.message || '');
    return { volumes: [], missingColumn, error: lastError };
}

async function openExpedicaoRouteBoardingHistoryModal(routeId) {
    const key = Number(routeId);
    if (!key) return;

    const modal = document.getElementById('expedition-route-history-modal');
    const mount = document.getElementById('expedition-route-history-mount');
    if (!modal || !mount) return;

    modal.classList.remove('hidden');
    mount.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">Carregando histórico...</p>';
    setExpeditionRouteHistoryModalTitle({ id: key });

    try {
        const route = typeof fetchExpeditionRouteById === 'function'
            ? await fetchExpeditionRouteById(key)
            : null;
        if (!route) {
            mount.innerHTML = '<p class="text-xs text-red-600 text-center py-6">Rota não encontrada.</p>';
            return;
        }

        setExpeditionRouteHistoryModalTitle(route);

        const { volumes, missingColumn, error } = await fetchExpeditionRouteVolumesForHistory(key);
        if (error) throw error;

        if (missingColumn) {
            mount.innerHTML = `
                <p class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Colunas de embarque/desembarque não encontradas. ${escapeHtml(expeditionSqlHint())}
                </p>
            `;
            return;
        }

        const total = volumes.length;
        const boarded = volumes.filter(vol => vol.boardedAt).length;
        const unloaded = volumes.filter(vol => vol.unloadedAt).length;

        const pendingBoard = Math.max(total - boarded, 0);
        const pendingUnload = Math.max(boarded - unloaded, 0);

        const pickupItems = typeof fetchExpeditionRoutePickupStopItems === 'function'
            ? await fetchExpeditionRoutePickupStopItems(key)
            : [];
        const volumeHistoryGroups = await prepareExpeditionRouteVolumeHistoryGroups(volumes);
        const pickupHistoryGroups = typeof prepareExpeditionRoutePickupHistoryGroups === 'function'
            ? await prepareExpeditionRoutePickupHistoryGroups(pickupItems)
            : [];
        const historyGroups = sortExpeditionRouteHistoryGroups([
            ...volumeHistoryGroups,
            ...pickupHistoryGroups
        ]);

        const pickupTotal = pickupItems.length;
        const pickupDone = pickupItems.filter(item => item.pickupUnloadedAt).length;
        const pickupPending = Math.max(pickupTotal - pickupDone, 0);

        mount.innerHTML = `
            ${renderExpeditionRouteHistoryHero(route, {
            total,
            boarded,
            unloaded,
            pickupTotal,
            pickupDone,
            pendingBoard,
            pendingUnload,
            pickupPending
        })}
            ${renderExpeditionRouteHistoryList(historyGroups)}
        `;
        bindExpeditionRouteHistoryPickupPhotoEvents(mount);
    } catch (err) {
        console.error('openExpedicaoRouteBoardingHistoryModal:', err);
        mount.innerHTML = `<p class="text-xs text-red-600 text-center py-6">${escapeHtml(err.message || 'Erro ao carregar histórico.')}</p>`;
    }
}

async function fetchExpeditionRouteStopItemsForRouteList(routeIds = []) {
    const keys = [...new Set((routeIds || []).map(id => Number(id)).filter(Boolean))];
    if (!keys.length) return [];

    const stopEmbedInner = 'stop:ExpeditionRouteStop!inner(id, routeId)';
    const selects = [
        `id, entityType, entityId, entityLabel, metadataJson, routeId, ${stopEmbedInner}`,
        `id, entityType, entityId, entityLabel, metadataJson, ${stopEmbedInner}`
    ];

    for (const select of selects) {
        const { data, error } = await supabaseClient
            .from('ExpeditionRouteStopItem')
            .select(select)
            .in('stop.routeId', keys);
        if (!error) return data || [];
        if (!/relationship|routeId|schema cache/i.test(error.message || '')) throw error;
    }
    return [];
}

function parseExpeditionEntityLabelForOrderClient(entityLabel) {
    const parts = String(entityLabel || '').split('·').map(part => part.trim()).filter(Boolean);
    let orderCode = parts[0] || '';
    let clientName = parts[1] || '';
    if (/^pedido\s+/i.test(orderCode)) {
        orderCode = orderCode.replace(/^pedido\s+/i, '').trim();
    }
    return { orderCode, clientName };
}

function addExpeditionRouteListOrderClient(orderCodes, clientNames, orderCode, clientName) {
    const code = String(orderCode || '').trim();
    const client = String(clientName || '').trim();
    if (code && code !== '—') orderCodes.add(code);
    if (client && client !== '—') clientNames.add(client);
}

async function loadExpeditionRouteListOrderClientMaps(items = []) {
    const orderProjectIds = new Set();
    const partRequestIds = new Set();
    const purchaseIds = new Set();
    const assistanceIds = new Set();
    const inspectionIds = new Set();
    const pickupOrderIds = new Set();

    (items || []).forEach(item => {
        const id = Number(item.entityId);
        switch (item.entityType) {
            case 'OrderProject':
                if (id) orderProjectIds.add(id);
                break;
            case 'PartRequest':
                if (id) partRequestIds.add(id);
                break;
            case 'Purchase':
                if (id) purchaseIds.add(id);
                break;
            case 'Assistance':
                if (id) assistanceIds.add(id);
                break;
            case 'ExternalAssemblyInspection':
                if (id) inspectionIds.add(id);
                break;
            case 'Pickup': {
                const orderId = Number(item.metadataJson?.orderId);
                if (orderId) pickupOrderIds.add(orderId);
                break;
            }
            default:
                break;
        }
    });

    const maps = {
        orderProject: new Map(),
        partRequest: new Map(),
        purchase: new Map(),
        assistance: new Map(),
        inspection: new Map(),
        orderById: new Map()
    };

    const tasks = [];

    if (orderProjectIds.size) {
        tasks.push((async () => {
            const { data } = await supabaseClient
                .from('OrderProject')
                .select('id, order:salesOrders(orderCode, client:Client(name))')
                .in('id', [...orderProjectIds]);
            (data || []).forEach(row => maps.orderProject.set(Number(row.id), row));
        })());
    }

    if (partRequestIds.size) {
        tasks.push((async () => {
            const { data } = await supabaseClient
                .from('PartRequest')
                .select('id, client:Client(name), order:salesOrders(orderCode, client:Client(name))')
                .in('id', [...partRequestIds]);
            (data || []).forEach(row => maps.partRequest.set(Number(row.id), row));
        })());
    }

    if (purchaseIds.size) {
        tasks.push((async () => {
            const { data, error } = await supabaseClient
                .from('Purchase')
                .select('id, order:salesOrders(orderCode, client:Client(name)), orderProject:OrderProject(order:salesOrders(orderCode, client:Client(name)))')
                .in('id', [...purchaseIds]);
            if (!error) {
                (data || []).forEach(row => maps.purchase.set(Number(row.id), row));
            }
        })());
    }

    if (assistanceIds.size) {
        tasks.push((async () => {
            const { data } = await supabaseClient
                .from('AssistanceRequest')
                .select('id, order:salesOrders(orderCode, client:Client(name)), client:Client(name)')
                .in('id', [...assistanceIds]);
            (data || []).forEach(row => maps.assistance.set(Number(row.id), row));
        })());
    }

    if (inspectionIds.size) {
        tasks.push((async () => {
            const { data } = await supabaseClient
                .from('ExternalAssemblyInspection')
                .select('id, order:salesOrders(orderCode, client:Client(name))')
                .in('id', [...inspectionIds]);
            (data || []).forEach(row => maps.inspection.set(Number(row.id), row));
        })());
    }

    if (pickupOrderIds.size) {
        tasks.push((async () => {
            const { data } = await supabaseClient
                .from('salesOrders')
                .select('id, orderCode, client:Client(name)')
                .in('id', [...pickupOrderIds]);
            (data || []).forEach(row => maps.orderById.set(Number(row.id), row));
        })());
    }

    await Promise.all(tasks);
    return maps;
}

function accumulateExpeditionRouteStopItemOrderClient(item, maps, orderCodes, clientNames) {
    const entityId = Number(item.entityId);
    const pickOrderClient = (order, clientFallback) => {
        addExpeditionRouteListOrderClient(
            orderCodes,
            clientNames,
            order?.orderCode,
            order?.client?.name || clientFallback
        );
    };

    if (item.entityType === 'OrderProject') {
        const row = maps.orderProject.get(entityId);
        pickOrderClient(row?.order);
        return;
    }
    if (item.entityType === 'PartRequest') {
        const row = maps.partRequest.get(entityId);
        pickOrderClient(row?.order, row?.client?.name);
        return;
    }
    if (item.entityType === 'Purchase') {
        const row = maps.purchase.get(entityId);
        const order = row?.order || row?.orderProject?.order;
        pickOrderClient(order);
        return;
    }
    if (item.entityType === 'Assistance') {
        const row = maps.assistance.get(entityId);
        pickOrderClient(row?.order, row?.client?.name);
        return;
    }
    if (item.entityType === 'ExternalAssemblyInspection') {
        const row = maps.inspection.get(entityId);
        pickOrderClient(row?.order);
        return;
    }
    if (item.entityType === 'Pickup') {
        const meta = item.metadataJson || {};
        const orderRow = maps.orderById.get(Number(meta.orderId));
        addExpeditionRouteListOrderClient(
            orderCodes,
            clientNames,
            meta.orderCode || orderRow?.orderCode,
            orderRow?.client?.name
        );
        return;
    }

    const parsed = parseExpeditionEntityLabelForOrderClient(item.entityLabel);
    addExpeditionRouteListOrderClient(orderCodes, clientNames, parsed.orderCode, parsed.clientName);
}

async function enrichExpeditionRoutesWithOrderClient(rows = []) {
    const routeIds = (rows || []).map(row => Number(row.id)).filter(Boolean);
    if (!routeIds.length) return rows || [];

    const items = await fetchExpeditionRouteStopItemsForRouteList(routeIds);
    const maps = await loadExpeditionRouteListOrderClientMaps(items);

    const itemsByRoute = new Map();
    (items || []).forEach(item => {
        const routeId = Number(item.routeId || item.stop?.routeId);
        if (!routeId) return;
        if (!itemsByRoute.has(routeId)) itemsByRoute.set(routeId, []);
        itemsByRoute.get(routeId).push(item);
    });

    return (rows || []).map(row => {
        const orderCodes = new Set();
        const clientNames = new Set();
        (itemsByRoute.get(Number(row.id)) || []).forEach(item => {
            accumulateExpeditionRouteStopItemOrderClient(item, maps, orderCodes, clientNames);
        });

        const codes = [...orderCodes].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true }));
        const clients = [...clientNames].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base' }));

        return {
            ...row,
            orderCodesList: codes,
            clientNamesList: clients
        };
    });
}

function routeMatchesExpeditionOrderSearch(row) {
    const orderCode = String(expedicaoRouteListFilterOrder || '').trim();
    const query = String(expedicaoRouteListFilterQuery || '').trim();
    if (!orderCode && !query) return true;

    const normalize = typeof normalizeOrderSearchComboboxQuery === 'function'
        ? normalizeOrderSearchComboboxQuery
        : (typeof normalizeInteractiveTableSearch === 'function'
            ? normalizeInteractiveTableSearch
            : value => String(value || '').toLowerCase().trim());

    const codes = Array.isArray(row?.orderCodesList) ? row.orderCodesList : [];
    const clients = Array.isArray(row?.clientNamesList) ? row.clientNamesList : [];

    if (orderCode) {
        const term = normalize(orderCode);
        return codes.some(code => normalize(code).includes(term));
    }

    const term = normalize(query);
    if (!term) return true;
    return codes.some(code => normalize(code).includes(term))
        || clients.some(name => normalize(name).includes(term));
}

function filterExpeditionRoutesForList(rows = expedicaoRoutesCache) {
    return (rows || []).filter(row => routeMatchesExpeditionOrderSearch(row));
}

function mountExpedicaoRouteListInteractiveTable(tableMount) {
    if (!tableMount || typeof mountInteractiveTable !== 'function') return;

    const rows = filterExpeditionRoutesForList(expedicaoRoutesCache);
    if (!expedicaoRoutesCache.length) {
        tableMount.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">Nenhuma rota cadastrada.</p>';
        return;
    }

    mountInteractiveTable(tableMount, {
        tableId: 'expedicao-route-list',
        rows,
        minWidth: '880px',
        defaultSort: [{ key: 'routeDate', direction: 'desc' }],
        filteredEmptyMessage: expedicaoRouteListFilterOrder || expedicaoRouteListFilterQuery
            ? 'Nenhuma rota com parada para esse pedido ou cliente.'
            : 'Nenhuma rota encontrada com os filtros aplicados.',
        onBind: tbody => bindExpedicaoRouteListTableActions(tbody),
        columns: [
            {
                key: 'routeDate',
                label: 'Dia',
                type: 'date',
                thClass: 'whitespace-nowrap',
                cellClass: 'p-3 text-xs text-slate-800 whitespace-nowrap',
                getValue: row => (row.routeDate && typeof formatDate === 'function' ? formatDate(row.routeDate) : '—'),
                getSortValue: row => row.routeDate
            },
            {
                key: 'routeName',
                label: 'Nome',
                cellClass: 'p-3 text-xs font-semibold text-slate-800',
                getValue: row => (typeof formatExpeditionRouteDisplayName === 'function'
                    ? formatExpeditionRouteDisplayName(row)
                    : (row.name || `Rota ${row.id}`)),
                getSortValue: row => (typeof formatExpeditionRouteDisplayName === 'function'
                    ? formatExpeditionRouteDisplayName(row)
                    : (row.name || '')).toLowerCase(),
                getFilterValue: row => (typeof formatExpeditionRouteDisplayName === 'function'
                    ? formatExpeditionRouteDisplayName(row)
                    : (row.name || `Rota ${row.id}`))
            },
            {
                key: 'vehicleLabel',
                label: 'Carro',
                cellClass: 'p-3 text-xs text-slate-700 whitespace-nowrap',
                getValue: row => row.vehicleLabel || '—'
            },
            {
                key: 'driverName',
                label: 'Motorista',
                cellClass: 'p-3 text-xs text-slate-700 whitespace-nowrap',
                getValue: row => row.driverName || '—'
            },
            {
                key: 'responsible',
                label: 'Responsável',
                cellClass: 'p-3 text-xs text-slate-700 whitespace-nowrap',
                getValue: row => (typeof getExpeditionResponsibleLabel === 'function'
                    ? getExpeditionResponsibleLabel(row)
                    : '—'),
                getFilterValue: row => (typeof getExpeditionResponsibleLabel === 'function'
                    ? getExpeditionResponsibleLabel(row)
                    : '')
            },
            {
                key: 'status',
                label: 'Status',
                cellClass: 'p-3 text-xs whitespace-nowrap',
                getFilterValue: row => formatExpeditionRouteStatus(row.status),
                getSortValue: row => formatExpeditionRouteStatus(row.status),
                render: row => {
                    const cls = expeditionRouteStatusBadgeClass(row.status);
                    const label = formatExpeditionRouteStatus(row.status);
                    return `<span class="text-[10px] px-2 py-0.5 rounded-full font-semibold ${cls}">${escapeHtml(label)}</span>`;
                }
            },
            {
                key: 'actions',
                label: 'Ações',
                type: 'action',
                sortable: false,
                filterable: false,
                thClass: 'whitespace-nowrap',
                cellClass: 'p-3 text-xs whitespace-nowrap',
                render: row => `
                    <div class="flex flex-wrap gap-1.5 justify-end">
                        <button type="button"
                            class="expedicao-route-open-btn text-xs bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-medium hover:bg-slate-50"
                            data-route-id="${row.id}">Abrir</button>
                        <button type="button"
                            class="expedicao-route-history-btn text-xs bg-white border border-blue-200 text-blue-800 px-2.5 py-1 rounded-lg font-medium hover:bg-blue-50"
                            data-route-id="${row.id}">Histórico</button>
                        ${canEditExpeditionRoute(row.status)
        ? `<button type="button"
                            class="expedicao-route-edit-btn text-xs bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-medium hover:bg-slate-50"
                            data-route-id="${row.id}">Editar</button>`
        : ''}
                        ${canPrintExpeditionRouteLabels(row.status)
        ? `<button type="button"
                            class="expedicao-route-print-btn text-xs bg-slate-900 text-white px-2.5 py-1 rounded-lg font-medium hover:bg-slate-800"
                            data-route-id="${row.id}">${escapeHtml(getExpeditionRoutePrintActionLabel(row.status))}</button>`
        : ''}
                    </div>
                `
            }
        ]
    });
}

function bindExpedicaoRouteListTableActions(container) {
    if (!container) return;
    container.querySelectorAll('.expedicao-route-open-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const routeId = Number(btn.dataset.routeId);
            if (typeof openExpedicaoRouteDetail === 'function') openExpedicaoRouteDetail(routeId);
        });
    });
    container.querySelectorAll('.expedicao-route-history-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            void openExpedicaoRouteBoardingHistoryModal(Number(btn.dataset.routeId));
        });
    });
    container.querySelectorAll('.expedicao-route-edit-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const routeId = Number(btn.dataset.routeId);
            if (typeof openExpedicaoRouteWizard === 'function') {
                await openExpedicaoRouteWizard(routeId);
            }
        });
    });
    container.querySelectorAll('.expedicao-route-print-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const routeId = Number(btn.dataset.routeId);
            const printWindow = typeof openExpeditionLabelsPrintShell === 'function'
                ? openExpeditionLabelsPrintShell()
                : null;
            if (!printWindow) {
                alertAppDialog('Permita pop-ups para imprimir as etiquetas.');
                return;
            }
            void printExpedicaoRouteLabelsById(routeId, printWindow);
        });
    });
}

async function loadExpedicaoRouteList() {
    if (typeof canAccessExpedicaoRouteSection === 'function' && !canAccessExpedicaoRouteSection()) {
        if (typeof showExpedicao === 'function') showExpedicao('boarding');
        return;
    }
    const mount = document.getElementById('expedicao-content');
    if (!mount) return;

    setExpedicaoActionLoading(true, 'Carregando rotas...');

    try {
        let data = [];
        try {
            if (typeof fetchExpeditionRoutesForUi === 'function') {
                data = await fetchExpeditionRoutesForUi({ limit: 80 });
            } else {
                const result = await supabaseClient
                    .from('ExpeditionRoute')
                    .select(EXPEDITION_ROUTE_LIST_SELECT)
                    .order('routeDate', { ascending: false })
                    .order('id', { ascending: false })
                    .limit(80);
                if (result.error) throw result.error;
                data = result.data || [];
            }
        } catch (error) {
            if (isExpeditionTablesMissingError(error)) {
                mount.innerHTML = `
                    <div class="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
                        <p class="font-semibold mb-1">Tabelas de expedição não encontradas</p>
                        <p>${escapeHtml(expeditionSqlHint())}</p>
                    </div>
                `;
                return;
            }
            throw error;
        }

        expedicaoRoutesCache = await enrichExpeditionRoutesWithOrderClient(data);
        renderExpedicaoRouteList(mount, expedicaoRoutesCache);
    } catch (error) {
        console.error('loadExpedicaoRouteList:', error);
        mount.innerHTML = `<p class="text-xs text-red-600 text-center py-8">Erro ao carregar rotas: ${escapeHtml(error.message)}</p>`;
    } finally {
        setExpedicaoActionLoading(false);
    }
}

function renderExpedicaoRouteList(mount, rows) {
    void rows;
    mount.innerHTML = `
        <div class="flex flex-col gap-4 min-h-[calc(100vh-140px)]">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 class="text-lg font-bold text-slate-900">Rota</h2>
                    <p class="text-xs text-slate-500 mt-1">Monte paradas, gere volumes e confirme a rota. Filtre por pedido/cliente nas paradas ou use os cabeçalhos da tabela.</p>
                </div>
                <button type="button" id="btn-expedicao-new-route"
                    class="text-xs bg-slate-900 text-white px-4 py-2 rounded-lg font-semibold hover:bg-slate-800">
                    Nova rota
                </button>
            </div>
            <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-3 md:p-4 space-y-3">
                <div class="grid grid-cols-1 sm:grid-cols-[minmax(0,22rem)_auto] gap-3 items-end max-w-2xl">
                    <div id="expedicao-route-order-combobox-wrap" class="relative z-30">
                        <label class="block text-[10px] font-semibold text-slate-500 mb-1" for="expedicao-route-order-combobox-input">Pedido</label>
                        <input id="expedicao-route-order-combobox-input" type="text" autocomplete="off"
                            role="combobox" aria-expanded="false" aria-controls="expedicao-route-order-combobox-list" aria-autocomplete="list"
                            placeholder="Digite o código ou nome do cliente"
                            class="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                        <div id="expedicao-route-order-combobox-list"
                            class="hidden absolute z-20 mt-1 w-full max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg"
                            role="listbox"></div>
                    </div>
                    <button type="button" id="expedicao-route-filter-clear"
                        class="text-xs bg-slate-100 text-slate-600 px-4 py-2 rounded-lg font-medium hover:bg-slate-200 sm:mb-0.5">
                        Limpar pedido
                    </button>
                </div>
                <p class="text-[10px] text-slate-400">Lista rotas com pelo menos uma parada do pedido selecionado. Enquanto digita, filtra por código ou nome do cliente (sem precisar escolher na lista).</p>
                <div id="expedicao-route-list-table"></div>
            </div>
        </div>
    `;

    mount.querySelector('#btn-expedicao-new-route')?.addEventListener('click', () => {
        if (typeof openExpedicaoRouteWizard === 'function') openExpedicaoRouteWizard();
    });

    const tableMount = mount.querySelector('#expedicao-route-list-table');
    const clearBtn = mount.querySelector('#expedicao-route-filter-clear');

    const refreshTable = () => {
        mountExpedicaoRouteListInteractiveTable(tableMount);
    };

    if (expedicaoRouteListOrderCombobox?.destroy) {
        expedicaoRouteListOrderCombobox.destroy();
        expedicaoRouteListOrderCombobox = null;
    }

    if (typeof mountOrderSearchCombobox === 'function') {
        expedicaoRouteListOrderCombobox = mountOrderSearchCombobox({
            wrap: mount.querySelector('#expedicao-route-order-combobox-wrap'),
            input: mount.querySelector('#expedicao-route-order-combobox-input'),
            list: mount.querySelector('#expedicao-route-order-combobox-list'),
            selectedOrderCode: expedicaoRouteListFilterOrder,
            onSelect: order => {
                expedicaoRouteListFilterOrder = order?.orderCode ? String(order.orderCode).trim() : '';
                expedicaoRouteListFilterQuery = '';
                refreshTable();
            },
            onClear: () => {
                expedicaoRouteListFilterOrder = '';
                expedicaoRouteListFilterQuery = '';
                refreshTable();
            },
            onQueryChange: ({ query, selectedOrder }) => {
                if (selectedOrder) return;
                expedicaoRouteListFilterOrder = '';
                expedicaoRouteListFilterQuery = query;
                refreshTable();
            }
        });
    }

    clearBtn?.addEventListener('click', () => {
        expedicaoRouteListFilterOrder = '';
        expedicaoRouteListFilterQuery = '';
        if (expedicaoRouteListOrderCombobox?.clear) {
            expedicaoRouteListOrderCombobox.clear();
        } else {
            refreshTable();
        }
    });

    if (typeof mountInteractiveTable !== 'function') {
        if (tableMount) {
            tableMount.innerHTML = '<p class="text-xs text-red-500 text-center py-8">Componente de tabela indisponível.</p>';
        }
        return;
    }

    refreshTable();
}

async function fetchExpeditionRouteStopsForPrint(routeId) {
    const key = Number(routeId);
    if (!key) return [];

    const { data, error } = await supabaseClient
        .from('ExpeditionRoute')
        .select(`
            stops:ExpeditionRouteStop(
                id, sortOrder, addrSnapshot,
                items:ExpeditionRouteStopItem(id, entityType, entityId, entityLabel, volumeCount, metadataJson)
            )
        `)
        .eq('id', key)
        .maybeSingle();

    if (error) throw error;
    const sorted = (data?.stops || []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
    return enrichExpeditionRouteStopsWithClientNames(sorted);
}

async function enrichExpeditionRouteStopsWithClientNames(sortedStops = []) {
    const stops = sortedStops || [];
    const routeItems = [];
    stops.forEach(stop => {
        (stop.items || []).forEach(item => routeItems.push(item));
    });
    if (!routeItems.length) {
        return stops.map(stop => ({ ...stop, clientNamesLabel: '' }));
    }

    const maps = await loadExpeditionRouteListOrderClientMaps(routeItems);
    return stops.map(stop => {
        const clientNames = new Set();
        const orderCodes = new Set();
        (stop.items || []).forEach(item => {
            accumulateExpeditionRouteStopItemOrderClient(item, maps, orderCodes, clientNames);
        });
        return {
            ...stop,
            clientNamesLabel: [...clientNames].filter(Boolean).join(' · ')
        };
    });
}

async function enrichExpeditionUnloadingStopsWithClientNames(stops = []) {
    const routeItems = [];
    (stops || []).forEach(stop => {
        (stop.pickupItems || []).forEach(item => routeItems.push(item));
        (stop.fuelingItems || []).forEach(item => routeItems.push(item));
        (stop.volumes || []).forEach(vol => {
            const stopItem = vol.stopItem;
            if (!stopItem) return;
            routeItems.push({
                entityType: stopItem.entityType,
                entityId: stopItem.entityId,
                entityLabel: stopItem.entityLabel,
                metadataJson: stopItem.metadataJson || null
            });
        });
    });
    if (!routeItems.length) {
        return (stops || []).map(stop => ({ ...stop, clientNamesLabel: '' }));
    }

    const maps = await loadExpeditionRouteListOrderClientMaps(routeItems);
    return (stops || []).map(stop => {
        const clientNames = new Set();
        const orderCodes = new Set();
        const accumulate = item => accumulateExpeditionRouteStopItemOrderClient(item, maps, orderCodes, clientNames);
        (stop.pickupItems || []).forEach(accumulate);
        (stop.fuelingItems || []).forEach(accumulate);
        (stop.volumes || []).forEach(vol => {
            if (vol.stopItem) accumulate(vol.stopItem);
        });
        return {
            ...stop,
            clientNamesLabel: [...clientNames].filter(Boolean).join(' · ')
        };
    });
}

async function printExpedicaoRouteLabelsById(routeId, printWindow = null) {
    const key = Number(routeId);

    const { data: route, error } = await supabaseClient
        .from('ExpeditionRoute')
        .select('id, routeDate, vehicleLabel, driverName, status, routeSummaryJson, mapsUrl')
        .eq('id', key)
        .maybeSingle();

    if (error) {
        if (printWindow && !printWindow.closed) printWindow.close();
        alertAppDialog('Erro ao carregar rota: ' + error.message);
        return;
    }

    if (!route || !canPrintExpeditionRouteLabels(route.status)) {
        if (printWindow && !printWindow.closed) printWindow.close();
        alertAppDialog('Etiquetas só podem ser impressas após confirmar a rota (status Rascunho).');
        return;
    }

    const [volumes, routeStops] = await Promise.all([
        fetchExpeditionRouteVolumes(key),
        fetchExpeditionRouteStopsForPrint(key)
    ]);
    printExpeditionVolumeLabels(route, volumes, {
        printWindow,
        routeStops,
        onPrintDialog: () => markExpeditionRoutePrinted(key).then(() => loadExpedicaoRouteList())
    });
}

function renderExpeditionRouteStopsSequenceHtml(sortedStops) {
    if (!sortedStops?.length) {
        return '<p class="text-xs text-slate-400 text-center py-4">Sem paradas cadastradas.</p>';
    }

    const cards = sortedStops.map((stop, index) => {
        const addr = typeof formatExpeditionAddressOneLine === 'function'
            ? formatExpeditionAddressOneLine(stop.addrSnapshot)
            : '';
        const stopItems = (stop.items || []).map(item => {
            const volCount = Number(item.volumeCount) || 0;
            let volSuffix = volCount > 0 ? `${volCount} vol.` : '';
            if (!volSuffix && item.entityType === 'Pickup') volSuffix = 'coleta';
            if (!volSuffix && item.entityType === 'Fueling') volSuffix = 'abastecimento';
            const volHtml = volSuffix
                ? `<span class="text-slate-400"> (${escapeHtml(volSuffix)})</span>`
                : '';
            return `
            <li class="expedition-route-stop-card__item text-[11px] text-slate-600">
                <span class="font-semibold text-slate-700">${escapeHtml(getExpeditionEntityTypeLabel(item.entityType))}</span>
                <span> — ${escapeHtml(item.entityLabel || '')}</span>
                ${volHtml}
            </li>
        `;
        }).join('');
        const clientSuffix = stop.clientNamesLabel
            ? ` — ${escapeHtml(stop.clientNamesLabel)}`
            : '';
        return `
            <li class="expedition-route-stop-card">
                <div class="expedition-route-stop-card__head">
                    <span class="expedition-route-stop-card__seq" aria-hidden="true">${index + 1}</span>
                    <p class="expedition-route-stop-card__title text-xs font-bold text-slate-900">Parada ${index + 1}${clientSuffix}</p>
                </div>
                <p class="expedition-route-stop-card__addr text-[11px] text-slate-600 whitespace-pre-wrap mt-1.5">${escapeHtml(addr || '—')}</p>
                ${stopItems
            ? `<ul class="expedition-route-stop-card__items mt-2 space-y-1">${stopItems}</ul>`
            : '<p class="text-[11px] text-slate-400 mt-2">Sem itens nesta parada.</p>'}
            </li>
        `;
    }).join('');

    return `<ol class="expedition-route-stops-sequence" role="list">${cards}</ol>`;
}

function setExpeditionRouteDetailModalActionsVisibility(options = {}) {
    const stopsView = options.view === 'stops';
    ['btn-expedition-route-detail-edit', 'btn-expedition-route-detail-print', 'btn-expedition-route-detail-history'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (stopsView) {
            el.classList.add('hidden');
            return;
        }
        if (id === 'btn-expedition-route-detail-history') {
            el.classList.remove('hidden');
            return;
        }
    });
}

async function openExpedicaoRouteDetail(routeId, options = {}) {
    const key = Number(routeId);
    if (!key) return;
    const stopsView = options.view === 'stops';

    setExpedicaoActionLoading(true, 'Carregando rota...');
    try {
        const detailSelects = [
            `id, routeDate, vehicleLabel, driverName, responsibleUserId, status, mapsUrl, routeSummaryJson, confirmedAt,
                responsibleUser:appUsers!responsibleUserId(id, name),
                stops:ExpeditionRouteStop(
                    id, sortOrder, addrId, addrSnapshot,
                    items:ExpeditionRouteStopItem(id, entityType, entityId, entityLabel, volumeCount, metadataJson, pickupUnloadedAt)
                )`,
            `id, routeDate, vehicleLabel, driverName, status, mapsUrl, routeSummaryJson, confirmedAt,
                stops:ExpeditionRouteStop(
                    id, sortOrder, addrId, addrSnapshot,
                    items:ExpeditionRouteStopItem(id, entityType, entityId, entityLabel, volumeCount, metadataJson, pickupUnloadedAt)
                )`
        ];

        let route = null;
        let error = null;
        for (const select of detailSelects) {
            const result = await supabaseClient
                .from('ExpeditionRoute')
                .select(select)
                .eq('id', key)
                .maybeSingle();
            if (!result.error) {
                route = result.data;
                error = null;
                break;
            }
            error = result.error;
            if (!(typeof isExpeditionResponsibleUserSchemaError === 'function'
                && isExpeditionResponsibleUserSchemaError(result.error))) {
                break;
            }
        }

        if (error) throw error;
        if (!route) {
            alertAppDialog('Rota não encontrada.');
            return;
        }

        if (typeof ensureCurrentUserCanAccessExpeditionRoute === 'function') {
            ensureCurrentUserCanAccessExpeditionRoute(route, {
                filterByLoggedResponsibleUnlessAdmin: Boolean(options.filterByLoggedResponsibleUnlessAdmin ?? stopsView)
            });
        }

        const sortedStops = await enrichExpeditionRouteStopsWithClientNames(
            (route.stops || []).slice().sort((a, b) => a.sortOrder - b.sortOrder)
        );
        const stopsHtml = renderExpeditionRouteStopsSequenceHtml(sortedStops);

        const distanceLabel = typeof formatExpeditionRouteDistanceSummary === 'function'
            ? formatExpeditionRouteDistanceSummary(route.routeSummaryJson)
            : '';
        let mapsHref = route.mapsUrl || '';
        if (typeof resolveExpeditionRouteMapsUrlFromStops === 'function') {
            mapsHref = await resolveExpeditionRouteMapsUrlFromStops(sortedStops, mapsHref);
        }
        const mapsLink = mapsHref
            ? `<a href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener noreferrer"
                class="text-xs text-indigo-700 underline font-medium touch-manipulation">Abrir no Google Maps</a>`
            : '<span class="text-xs text-slate-400">Sem rota calculada</span>';

        const detailMount = document.getElementById('expedition-route-detail-mount');
        const detailModal = document.getElementById('expedition-route-detail-modal');
        if (detailMount && detailModal) {
            const titleEl = detailModal.querySelector('h3');
            if (titleEl) {
                titleEl.textContent = stopsView ? 'Paradas da rota' : 'Detalhe da rota';
            }

            setExpeditionRouteDetailModalActionsVisibility(options);

            detailMount.innerHTML = `
                <p class="text-sm font-bold text-slate-900">${escapeHtml(typeof formatExpeditionRouteDisplayName === 'function'
        ? formatExpeditionRouteDisplayName(route)
        : `Rota ${route.id}`)} · ${escapeHtml(formatDate(route.routeDate))}</p>
                <p class="text-xs text-slate-600 mt-1">Status: ${escapeHtml(formatExpeditionRouteStatus(route.status))}</p>
                <p class="text-xs text-slate-600 mt-1">Carro: ${escapeHtml(route.vehicleLabel || '—')} · Motorista: ${escapeHtml(route.driverName || '—')}</p>
                <p class="text-xs text-slate-600 mt-1">Responsável: ${typeof getExpeditionResponsibleLabel === 'function'
        ? escapeHtml(getExpeditionResponsibleLabel(route))
        : '—'}</p>
                ${distanceLabel ? `<p class="text-xs text-slate-800 mt-1 font-semibold">Distância: ${escapeHtml(distanceLabel)}</p>` : ''}
                <p class="text-xs mt-2">${mapsLink}</p>
                <div class="mt-4">
                    <p class="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-2">Sequência de paradas</p>
                    <div class="expedition-route-stops-sequence-wrap max-h-[min(52vh,28rem)] md:max-h-80 overflow-y-auto -mx-1 px-1">
                        ${stopsHtml}
                    </div>
                </div>
            `;
            detailModal.classList.remove('hidden');
            const printBtn = document.getElementById('btn-expedition-route-detail-print');
            if (printBtn && !stopsView) {
                printBtn.classList.toggle('hidden', !canPrintExpeditionRouteLabels(route.status));
                printBtn.textContent = getExpeditionRoutePrintActionLabel(route.status);
                printBtn.onclick = () => {
                    const printWindow = typeof openExpeditionLabelsPrintShell === 'function'
                        ? openExpeditionLabelsPrintShell()
                        : null;
                    if (!printWindow) {
                        alertAppDialog('Permita pop-ups para imprimir as etiquetas.');
                        return;
                    }
                    void printExpedicaoRouteLabelsById(route.id, printWindow);
                };
            }
            const editBtn = document.getElementById('btn-expedition-route-detail-edit');
            if (editBtn && !stopsView) {
                editBtn.classList.toggle('hidden', !canEditExpeditionRoute(route.status));
                editBtn.onclick = async () => {
                    closeExpedicaoRouteDetailModal();
                    if (typeof openExpedicaoRouteWizard === 'function') {
                        await openExpedicaoRouteWizard(route.id);
                    }
                };
            }
            const historyBtn = document.getElementById('btn-expedition-route-detail-history');
            if (historyBtn && !stopsView) {
                historyBtn.onclick = () => void openExpedicaoRouteBoardingHistoryModal(route.id);
            }
        }
    } catch (error) {
        console.error('openExpedicaoRouteDetail:', error);
        alertAppDialog('Erro ao abrir rota: ' + error.message);
    } finally {
        setExpedicaoActionLoading(false);
    }
}

async function persistExpeditionRoute(wizardState, options = {}) {
    const now = new Date().toISOString();
    const maps = wizardState.maps || {};
    const status = normalizeExpeditionRouteWizardStatus(wizardState.routeStatus);
    const isConfirmed = status === 'Confirmed';
    const isDraft = status === 'Draft';
    const editingRouteId = wizardState.editingRouteId ? Number(wizardState.editingRouteId) : null;
    const allowEmptyStops = Boolean(options.allowEmptyStops) && isDraft;

    if (isConfirmed && !maps.url) {
        throw new Error('Para status Confirmado, calcule a rota no Google Maps antes de salvar.');
    }

    if (!wizardState.stops?.length && !allowEmptyStops) {
        throw new Error('Inclua ao menos uma parada antes de salvar.');
    }

    const routeItems = collectExpeditionItemsFromStops(wizardState.stops || []);
    if (wizardState.stops?.length) {
        validateExpeditionRouteItemsNotDuplicated(wizardState.stops);
    }
    if (isConfirmed) {
        await assertExpeditionItemsNotInLockedRoutes(routeItems, editingRouteId);
    }

    if (wizardState.stops?.length && typeof buildExpeditionRouteMapsUrl === 'function' && typeof getExpeditionFactoryAddressSnapshot === 'function') {
        try {
            const factory = await getExpeditionFactoryAddressSnapshot();
            if (factory.ok) {
                const base = buildExpeditionRouteMapsUrl(
                    wizardState.stops.map(stop => ({ addr: stop.addr })),
                    factory.snapshot
                );
                if (base.ok) {
                    const manual = maps.summary || {};
                    const merged = typeof mergeExpeditionRouteManualMetrics === 'function'
                        ? mergeExpeditionRouteManualMetrics(base.summary, {
                            totalDistanceKm: manual.totalDistanceKm,
                            totalDurationMinutes: manual.totalDurationMinutes
                        })
                        : { ...base.summary, ...manual };
                    if (!wizardState.maps) wizardState.maps = {};
                    wizardState.maps.summary = merged;
                    wizardState.maps.url = base.url;
                }
            }
        } catch (rebuildError) {
            console.warn('persistExpeditionRoute: rebuild summary', rebuildError);
        }
    }

    const mapsPayload = wizardState.maps || maps;

    if (editingRouteId) {
        const { data: existing, error: existingError } = await supabaseClient
            .from('ExpeditionRoute')
            .select('status')
            .eq('id', editingRouteId)
            .maybeSingle();

        if (existingError) throw existingError;
        if (!existing) throw new Error('Rota não encontrada.');
        if (!canEditExpeditionRoute(existing.status)) {
            throw new Error('Só é possível editar rota em status Rascunho.');
        }
    }

    const routePayload = {
        routeDate: buildExpeditionRouteDateTimeIso(wizardState.routeDate, wizardState.routeTime),
        vehicleLabel: wizardState.vehicleLabel,
        driverName: wizardState.driverName,
        responsibleUserId: Number(wizardState.responsibleUserId) || null,
        status,
        mapsUrl: mapsPayload.url || null,
        routeSummaryJson: mapsPayload.summary || null,
        updatedAt: now,
        confirmedAt: isConfirmed ? now : null,
        confirmedById: isConfirmed ? (currentUser?.id || null) : null
    };

    let routeId;
    const resolveRouteName = typeof resolveExpeditionRouteNameForPersist === 'function'
        ? resolveExpeditionRouteNameForPersist
        : (id, raw) => {
            const trimmed = String(raw ?? '').trim();
            return trimmed || (Number(id) > 0 ? `Rota ${id}` : '');
        };

    const withRouteName = (payload, targetRouteId) => {
        const nameValue = resolveRouteName(targetRouteId, wizardState.routeName);
        return nameValue ? { ...payload, name: nameValue } : payload;
    };

    if (editingRouteId) {
        routeId = editingRouteId;
        let updatePayload = withRouteName(routePayload, routeId);
        let { error: updateError } = await supabaseClient
            .from('ExpeditionRoute')
            .update(updatePayload)
            .eq('id', editingRouteId);

        if (updateError && typeof isExpeditionRouteNameSchemaError === 'function'
            && isExpeditionRouteNameSchemaError(updateError)) {
            const { name, ...legacy } = updatePayload;
            ({ error: updateError } = await supabaseClient
                .from('ExpeditionRoute')
                .update(legacy)
                .eq('id', editingRouteId));
        }

        if (updateError) {
            if (isExpeditionTablesMissingError(updateError)) {
                throw new Error(expeditionSqlHint());
            }
            if (typeof isExpeditionResponsibleUserSchemaError === 'function'
                && isExpeditionResponsibleUserSchemaError(updateError)) {
                throw new Error(expeditionResponsibleUserSqlHint());
            }
            throw updateError;
        }

        await deleteExpeditionRouteChildren(editingRouteId);
    } else {
        const insertPayload = {
            ...routePayload,
            createdById: currentUser?.id || null
        };

        let { data: routeRow, error: routeError } = await supabaseClient
            .from('ExpeditionRoute')
            .insert(insertPayload)
            .select('id')
            .single();

        if (routeError) {
            if (isExpeditionTablesMissingError(routeError)) {
                throw new Error(expeditionSqlHint());
            }
            if (typeof isExpeditionResponsibleUserSchemaError === 'function'
                && isExpeditionResponsibleUserSchemaError(routeError)) {
                throw new Error(expeditionResponsibleUserSqlHint());
            }
            throw routeError;
        }

        routeId = routeRow.id;
        const nameValue = resolveRouteName(routeId, wizardState.routeName);
        if (nameValue) {
            const { error: nameError } = await supabaseClient
                .from('ExpeditionRoute')
                .update({ name: nameValue, updatedAt: now })
                .eq('id', routeId);
            if (nameError && typeof isExpeditionRouteNameSchemaError === 'function'
                && !isExpeditionRouteNameSchemaError(nameError)) {
                console.warn('persistExpeditionRoute: name', nameError);
            }
        }
    }

    try {
        for (let stopIndex = 0; stopIndex < wizardState.stops.length; stopIndex += 1) {
            const stop = wizardState.stops[stopIndex];
            const { data: stopRow, error: stopError } = await supabaseClient
                .from('ExpeditionRouteStop')
                .insert({
                    routeId,
                    sortOrder: stopIndex,
                    addrId: stop.addr?.id || null,
                    addrSnapshot: stop.addr || {}
                })
                .select('id')
                .single();

            if (stopError) throw stopError;

            for (const item of stop.items || []) {
                const itemRow = await insertExpeditionRouteStopItem({
                    routeId,
                    stopId: stopRow.id,
                    item
                });

                const volumeRows = (item.volumes || []).map(vol => ({
                    routeId,
                    stopItemId: itemRow.id,
                    volumeIndex: vol.volumeIndex,
                    volumeCode: vol.volumeCode
                }));

                if (volumeRows.length && Number(item.volumeCount) !== 0) {
                    const { error: volError } = await supabaseClient
                        .from('ExpeditionVolume')
                        .insert(volumeRows);
                    if (volError) throw volError;
                }
            }
        }
    } catch (error) {
        if (!editingRouteId) {
            await supabaseClient.from('ExpeditionRoute').delete().eq('id', routeId);
        }
        throw error;
    }

    return routeId;
}

window.loadExpedicaoRouteList = loadExpedicaoRouteList;
window.openExpedicaoRouteBoardingHistoryModal = openExpedicaoRouteBoardingHistoryModal;
window.closeExpedicaoRouteHistoryModal = closeExpedicaoRouteHistoryModal;
window.persistExpeditionRoute = persistExpeditionRoute;
window.persistExpeditionRouteDraft = persistExpeditionRoute;
window.EXPEDITION_ROUTE_STATUS_OPTIONS = EXPEDITION_ROUTE_STATUS_OPTIONS;
window.EXPEDITION_ROUTE_WIZARD_STATUS_OPTIONS = EXPEDITION_ROUTE_WIZARD_STATUS_OPTIONS;
window.formatExpeditionRouteStatus = formatExpeditionRouteStatus;
window.normalizeExpeditionRouteStatus = normalizeExpeditionRouteStatus;
window.normalizeExpeditionRouteWizardStatus = normalizeExpeditionRouteWizardStatus;
window.canEditExpeditionRoute = canEditExpeditionRoute;
window.canPrintExpeditionRouteLabels = canPrintExpeditionRouteLabels;
window.getExpeditionRoutePrintActionLabel = getExpeditionRoutePrintActionLabel;
window.buildWizardStateFromRoute = buildWizardStateFromRoute;
window.openExpedicaoRouteDetail = openExpedicaoRouteDetail;
window.setExpeditionRouteDetailModalActionsVisibility = setExpeditionRouteDetailModalActionsVisibility;
window.renderExpeditionRouteStopsSequenceHtml = renderExpeditionRouteStopsSequenceHtml;
window.printExpedicaoRouteLabelsById = printExpedicaoRouteLabelsById;
window.fetchExpeditionRouteStopsForPrint = fetchExpeditionRouteStopsForPrint;
window.enrichExpeditionRouteStopsWithClientNames = enrichExpeditionRouteStopsWithClientNames;
window.enrichExpeditionUnloadingStopsWithClientNames = enrichExpeditionUnloadingStopsWithClientNames;
window.fetchExpeditionEntityIdsAlreadyRouted = fetchExpeditionEntityIdsAlreadyRouted;
window.EXPEDITION_DEFAULT_ROUTE_TIME = EXPEDITION_DEFAULT_ROUTE_TIME;
window.EXPEDITION_ROUTE_TIME_STEP_MINUTES = EXPEDITION_ROUTE_TIME_STEP_MINUTES;
window.normalizeExpeditionRouteTimeValue = normalizeExpeditionRouteTimeValue;
window.getExpeditionRouteTimeDefault = getExpeditionRouteTimeDefault;
window.buildExpeditionRouteDateTimeIso = buildExpeditionRouteDateTimeIso;
window.formatExpeditionRouteDateTimeLabel = formatExpeditionRouteDateTimeLabel;