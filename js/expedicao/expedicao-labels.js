function buildExpeditionVolumesForItem(volumeCount) {
    const count = Number(volumeCount);
    if (!Number.isInteger(count) || count < 1) return [];
    const gen = typeof generateExpeditionVolumeCode === 'function'
        ? generateExpeditionVolumeCode
        : () => `VOL-${Date.now()}`;
    const volumes = [];
    for (let index = 1; index <= count; index += 1) {
        volumes.push({
            volumeIndex: index,
            volumeCode: gen()
        });
    }
    return volumes;
}

async function fetchExpeditionRouteVolumes(routeId) {
    const key = Number(routeId);
    if (!key) return [];

    const { data, error } = await supabaseClient
        .from('ExpeditionVolume')
        .select(`
            id, volumeIndex, volumeCode, routeId, stopItemId, boardedAt, boardedById, unloadedAt, unloadedById,
            stopItem:ExpeditionRouteStopItem(
                id, entityType, entityId, entityLabel, volumeCount,
                stop:ExpeditionRouteStop(id, sortOrder, addrSnapshot)
            )
        `)
        .eq('routeId', key)
        .order('id', { ascending: true });

    if (error) {
        if (typeof isExpeditionTablesMissingError === 'function' && isExpeditionTablesMissingError(error)) {
            alertAppDialog(expeditionSqlHint());
            return [];
        }
        console.error('fetchExpeditionRouteVolumes:', error);
        alertAppDialog('Erro ao carregar volumes: ' + error.message);
        return [];
    }

    return data || [];
}

function isExpeditionRouteVolumeLabelEntityType(entityType) {
    return String(entityType || '').trim() === 'OrderProject';
}

function filterExpeditionVolumesForRouteLabels(volumes = []) {
    return (volumes || []).filter(vol =>
        isExpeditionRouteVolumeLabelEntityType(vol.stopItem?.entityType));
}

function sortExpeditionVolumesForPrint(volumes) {
    return (volumes || []).slice().sort((a, b) => {
        const stopA = Number(a.stopItem?.stop?.sortOrder);
        const stopB = Number(b.stopItem?.stop?.sortOrder);
        if (stopA !== stopB) return stopA - stopB;

        const itemA = Number(a.stopItem?.id) || 0;
        const itemB = Number(b.stopItem?.id) || 0;
        if (itemA !== itemB) return itemA - itemB;

        return (Number(a.volumeIndex) || 0) - (Number(b.volumeIndex) || 0);
    });
}

function formatExpeditionPrintItemVolumeSuffix(item) {
    const count = Number(item?.volumeCount) || 0;
    if (count > 0) return `(${count} vol.)`;
    if (String(item?.entityType) === 'Pickup') return '(coleta)';
    if (String(item?.entityType) === 'Fueling') return '(abastecimento)';
    return '';
}

function buildExpeditionPrintDriverSummaryFromRouteStops(routeStops = []) {
    const stops = (routeStops || []).slice().sort((a, b) => {
        const orderA = Number(a.sortOrder);
        const orderB = Number(b.sortOrder);
        return orderA - orderB;
    }).map(stop => ({
        sortOrder: Number(stop.sortOrder) || 0,
        addr: stop.addrSnapshot || stop.addr || {},
        clientNamesLabel: stop.clientNamesLabel || '',
        items: (stop.items || []).map(item => ({
            stopItemId: Number(item.id),
            entityType: item.entityType || '',
            entityLabel: item.entityLabel || '',
            volumeCount: Number(item.volumeCount) || 0
        }))
    }));

    return {
        stops,
        totalStops: stops.length,
        totalVolumes: 0
    };
}

function buildExpeditionPrintDriverSummary(volumes, route) {
    const sortedVolumes = sortExpeditionVolumesForPrint(volumes);
    const stopsMap = new Map();

    sortedVolumes.forEach(vol => {
        const stop = vol.stopItem?.stop;
        const stopKey = Number(stop?.id) ?? Number(stop?.sortOrder);
        if (!stopsMap.has(stopKey)) {
            stopsMap.set(stopKey, {
                sortOrder: Number(stop?.sortOrder) || 0,
                addr: stop?.addrSnapshot || {},
                items: []
            });
        }

        const stopEntry = stopsMap.get(stopKey);
        const itemId = Number(vol.stopItem?.id);
        let itemEntry = stopEntry.items.find(item => item.stopItemId === itemId);
        if (!itemEntry) {
            itemEntry = {
                stopItemId: itemId,
                entityType: vol.stopItem?.entityType || '',
                entityLabel: vol.stopItem?.entityLabel || '',
                volumeCount: Number(vol.stopItem?.volumeCount) || 0
            };
            stopEntry.items.push(itemEntry);
        }
    });

    const stops = [...stopsMap.values()].sort((a, b) => a.sortOrder - b.sortOrder);

    return {
        sortedVolumes,
        stops,
        totalVolumes: sortedVolumes.length,
        totalStops: stops.length
    };
}

function escapeExpeditionPrintAttr(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');
}

function renderExpeditionDriverSummaryHtml(route, summary) {
    const routeDate = route?.routeDate && typeof formatDate === 'function'
        ? formatDate(route.routeDate)
        : '';
    const vehicle = escapeHtml(route?.vehicleLabel || '—');
    const driver = escapeHtml(route?.driverName || '—');
    const routeTitle = typeof formatExpeditionRouteDisplayName === 'function'
        ? formatExpeditionRouteDisplayName(route)
        : (route?.id ? `Rota ${route.id}` : '');
    const distanceLabel = typeof formatExpeditionRouteDistanceSummary === 'function'
        ? formatExpeditionRouteDistanceSummary(route?.routeSummaryJson)
        : '';
    const metaRows = [
        `<tr><th>Rota</th><td>${escapeHtml(routeTitle || '—')}</td></tr>`,
        `<tr><th>Data / horário</th><td>${escapeHtml(routeDate || '—')}</td></tr>`,
        `<tr><th>Carro</th><td>${vehicle}</td></tr>`,
        `<tr><th>Motorista</th><td>${driver}</td></tr>`,
        `<tr><th>Paradas</th><td>${summary.totalStops}</td></tr>`,
        `<tr><th>Volumes</th><td>${summary.totalVolumes}</td></tr>`
    ];
    if (distanceLabel) {
        metaRows.push(`<tr><th>Trajeto</th><td>${escapeHtml(distanceLabel)}</td></tr>`);
    }

    const stopBlocks = summary.stops.map((stop, index) => {
        const addrText = escapeHtml(
            typeof formatExpeditionAddressOneLine === 'function'
                ? formatExpeditionAddressOneLine(stop.addr)
                : ''
        );
        const itemsHtml = (stop.items || []).map(item => {
            const typeLabel = typeof getExpeditionEntityTypeLabel === 'function'
                ? getExpeditionEntityTypeLabel(item.entityType)
                : item.entityType;
            const volSuffix = formatExpeditionPrintItemVolumeSuffix(item);
            return `<li>
                <span class="item-type">${escapeHtml(typeLabel)}</span> —
                ${escapeHtml(item.entityLabel || '')}
                ${volSuffix ? `<span class="item-vol">${escapeHtml(volSuffix)}</span>` : ''}
            </li>`;
        }).join('');

        const clientSuffix = stop.clientNamesLabel
            ? ` — ${escapeHtml(stop.clientNamesLabel)}`
            : '';

        return `
            <article class="stop-block">
                <h3>Parada ${index + 1}${clientSuffix}</h3>
                <p class="stop-addr">${addrText || '—'}</p>
                <ul class="stop-items">${itemsHtml || '<li>Sem itens</li>'}</ul>
            </article>
        `;
    }).join('');

    return `
        <section class="driver-sheet" aria-label="Resumo da rota para o motorista">
            <header class="driver-header">
                <h1>${escapeHtml(routeTitle || 'Rota de expedição')}</h1>
                <p class="driver-subtitle">Documento de conferência — fica com o motorista</p>
            </header>
            <table class="meta-table">
                <tbody>${metaRows.join('')}</tbody>
            </table>
            <h2 class="stops-title">Ordem das paradas</h2>
            <div class="stops-grid">${stopBlocks || '<p>Sem paradas.</p>'}</div>
        </section>
    `;
}

function renderExpeditionVolumeLabelHtml(vol) {
    const stopOrder = Number(vol.stopItem?.stop?.sortOrder) || 0;
    const entityLabel = escapeHtml(vol.stopItem?.entityLabel || '');
    const entityType = typeof getExpeditionEntityTypeLabel === 'function'
        ? escapeHtml(getExpeditionEntityTypeLabel(vol.stopItem?.entityType))
        : escapeHtml(vol.stopItem?.entityType || '');
    const addrText = escapeHtml(
        typeof formatExpeditionAddressOneLine === 'function'
            ? formatExpeditionAddressOneLine(vol.stopItem?.stop?.addrSnapshot)
            : ''
    );
    const volumeCode = String(vol.volumeCode || '').trim();
    const volNum = Number(vol.volumeIndex) || 0;
    const volTotal = Number(vol.stopItem?.volumeCount) || volNum;

    return `
        <section class="volume-label">
            <div class="volume-label__head">
                <span class="volume-label__stop">Parada ${stopOrder + 1}</span>
                <span class="volume-label__vol">Vol. ${volNum}/${volTotal}</span>
            </div>
            <p class="volume-label__type">${entityType}</p>
            <p class="volume-label__entity">${entityLabel}</p>
            <p class="volume-label__addr">${addrText || '—'}</p>
            <div class="vol-qrcode" data-qr-text="${escapeExpeditionPrintAttr(volumeCode)}" data-qr-size="112"></div>
            <p class="vol-qrcode-code">${escapeHtml(volumeCode)}</p>
        </section>
    `;
}

function resolveExpeditionLabelsScriptBase() {
    const bootstrap = document.querySelector('script[src*="bootstrap.js"]');
    if (bootstrap?.src) {
        return bootstrap.src.replace(/\/js\/bootstrap\.js(\?.*)?$/, '');
    }
    const path = window.location.pathname.replace(/\/[^/]*$/, '');
    return `${window.location.origin}${path}`;
}

function resolveExpeditionJsBarcodeScriptUrl() {
    const base = resolveExpeditionLabelsScriptBase();
    const version = typeof APP_CACHE_VERSION !== 'undefined' ? APP_CACHE_VERSION : Date.now();
    return `${base}/js/vendor/JsBarcode.all.min.js?v=${encodeURIComponent(version)}`;
}

function resolveExpeditionQrcodeScriptUrl() {
    const base = resolveExpeditionLabelsScriptBase();
    const version = typeof APP_CACHE_VERSION !== 'undefined' ? APP_CACHE_VERSION : Date.now();
    return `${base}/js/vendor/qrcode.min.js?v=${encodeURIComponent(version)}`;
}

/** Script inline reutilizado nas janelas de impressão (etiquetas e requisições). */
function buildExpeditionPrintQrcodeInlineScript() {
    return `
            function renderExpeditionPrintQrcodes() {
                var selector = '.vol-qrcode[data-qr-text], .req-summary-print-qrcode[data-qr-text], .part-request-print-qrcode[data-qr-text]';
                document.querySelectorAll(selector).forEach(function (node) {
                    var text = node.getAttribute('data-qr-text') || '';
                    if (!text || typeof QRCode === 'undefined') return;
                    try {
                        node.innerHTML = '';
                        var size = Number(node.getAttribute('data-qr-size')) || 120;
                        new QRCode(node, {
                            text: text,
                            width: size,
                            height: size,
                            correctLevel: QRCode.CorrectLevel.M
                        });
                    } catch (err) {
                        console.error(err);
                    }
                });
            }
    `;
}

function openExpeditionLabelsPrintShell() {
    const printWindow = window.open('about:blank', '_blank', 'width=960,height=720');
    if (!printWindow) return null;

    printWindow.document.open();
    printWindow.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <title>Etiquetas — carregando</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 0; padding: 32px; text-align: center; color: #475569; }
    </style>
</head>
<body><p>Carregando etiquetas…</p></body>
</html>`);
    printWindow.document.close();
    return printWindow;
}

function printExpeditionVolumeLabels(route, volumes, options = {}) {
    const printWindow = options.printWindow || null;
    const allVolumes = volumes || [];
    const labelVolumes = typeof filterExpeditionVolumesForRouteLabels === 'function'
        ? filterExpeditionVolumesForRouteLabels(allVolumes)
        : allVolumes.filter(vol => String(vol.stopItem?.entityType) === 'OrderProject');

    const volumeSummary = allVolumes.length
        ? buildExpeditionPrintDriverSummary(allVolumes, route)
        : { sortedVolumes: [], stops: [], totalStops: 0, totalVolumes: 0 };
    const routeStopsSummary = options.routeStops?.length
        ? buildExpeditionPrintDriverSummaryFromRouteStops(options.routeStops)
        : null;
    const summary = routeStopsSummary
        ? {
            ...volumeSummary,
            stops: routeStopsSummary.stops,
            totalStops: routeStopsSummary.totalStops,
            totalVolumes: volumeSummary.totalVolumes
        }
        : volumeSummary;

    const hasDriverSheet = summary.stops?.some(stop => stop.items?.length);
    if (!allVolumes.length && !hasDriverSheet) {
        alertAppDialog('Nenhum item na rota para imprimir.');
        if (printWindow && !printWindow.closed) printWindow.close();
        return;
    }
    const routeDate = route?.routeDate && typeof formatDate === 'function'
        ? formatDate(route.routeDate)
        : '';
    const routeDocTitle = typeof formatExpeditionRouteDisplayName === 'function'
        ? formatExpeditionRouteDisplayName(route)
        : `Rota ${route?.id || ''}`;
    const driverSheet = renderExpeditionDriverSummaryHtml(route, summary);
    const sortedLabelVolumes = sortExpeditionVolumesForPrint(labelVolumes);
    const volumeCards = sortedLabelVolumes
        .map(vol => renderExpeditionVolumeLabelHtml(vol))
        .join('');
    const hasVolumeLabels = labelVolumes.length > 0;
    const requisitionHint = hasVolumeLabels && allVolumes.length > labelVolumes.length
        ? `<p class="volume-labels-hint requisition-hint">Requisições de peça e compra não entram nesta impressão — use a impressão da própria requisição (código RPP/RPC).</p>`
        : '';
    const volumeGrid = hasVolumeLabels
        ? `
        <section class="volume-labels-sheet" aria-label="Etiquetas de volume">
            <h2 class="volume-labels-title">Etiquetas de volume (projeto)</h2>
            <p class="volume-labels-hint">Impressão em A4 — recorte e cole nos volumes. Apenas itens do tipo <strong>Projeto</strong>.</p>
            ${requisitionHint}
            <div class="volume-labels-grid">${volumeCards}</div>
        </section>
    `
        : '';

    const driverSheetHtml = driverSheet.replace(
        'class="driver-sheet"',
        `class="driver-sheet${hasVolumeLabels ? ' driver-sheet--with-labels' : ''}"`
    );

    const qrcodeUrl = resolveExpeditionQrcodeScriptUrl();

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <title>Expedição — ${escapeHtml(routeDocTitle)}</title>
    <style>
        * { box-sizing: border-box; }
        body { font-family: system-ui, -apple-system, sans-serif; margin: 0; color: #0f172a; }
        .driver-sheet {
            padding: 14px 18px 20px;
            max-width: 210mm;
            margin: 0 auto;
        }
        .driver-header h1 { font-size: 20px; margin: 0 0 4px; }
        .driver-subtitle { font-size: 11px; color: #64748b; margin: 0 0 16px; }
        .meta-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 18px; }
        .meta-table th {
            text-align: left; width: 110px; padding: 6px 8px 6px 0;
            color: #475569; font-weight: 600; vertical-align: top;
        }
        .meta-table td { padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
        .stops-title { font-size: 14px; margin: 0 0 10px; }
        .stops-grid { display: flex; flex-direction: column; gap: 10px; }
        .stop-block {
            border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; page-break-inside: avoid;
        }
        .stop-block h3 { font-size: 12px; margin: 0 0 6px; }
        .stop-addr { font-size: 11px; margin: 0 0 8px; white-space: pre-wrap; color: #334155; }
        .stop-items { margin: 0; padding-left: 18px; font-size: 11px; color: #1e293b; }
        .stop-items li { margin: 2px 0; }
        .item-type { font-weight: 600; }
        .item-vol { color: #64748b; }
        .volume-labels-sheet {
            padding: 12px 14px 16px;
            max-width: 210mm;
            margin: 0 auto;
        }
        .volume-labels-title { font-size: 14px; margin: 0 0 4px; }
        .volume-labels-hint {
            font-size: 10px; color: #64748b; margin: 0 0 12px;
        }
        .volume-labels-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
        }
        .volume-label {
            border: 1px dashed #334155;
            border-radius: 4px;
            padding: 6px 8px 4px;
            page-break-inside: avoid;
            break-inside: avoid;
        }
        .volume-label__head {
            display: flex; justify-content: space-between; align-items: center;
            font-size: 11px; font-weight: 700; margin-bottom: 4px;
        }
        .volume-label__vol { color: #334155; }
        .volume-label__type { font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; margin: 0 0 2px; }
        .volume-label__entity { font-size: 11px; font-weight: 600; margin: 0 0 4px; line-height: 1.25; }
        .volume-label__addr { font-size: 9px; margin: 0 0 4px; white-space: pre-wrap; line-height: 1.25; color: #334155; }
        .vol-qrcode { display: flex; justify-content: center; margin: 4px auto 0; }
        .vol-qrcode img, .vol-qrcode canvas { display: block; }
        .vol-qrcode-code { font-size: 10px; font-weight: 700; letter-spacing: 0.05em; font-family: ui-monospace, monospace; text-align: center; margin: 2px 0 0; }
        .print-toolbar {
            position: sticky; top: 0; z-index: 10;
            display: flex; gap: 8px; justify-content: center; align-items: center;
            padding: 10px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1;
        }
        .print-toolbar button {
            font: inherit; font-size: 13px; font-weight: 600;
            padding: 8px 14px; border-radius: 8px; border: 0;
            background: #0f172a; color: #fff; cursor: pointer;
        }
        .print-toolbar button.secondary { background: #fff; color: #334155; border: 1px solid #cbd5e1; }
        @media print {
            body { padding: 0; }
            .print-toolbar { display: none !important; }
            .volume-labels-hint { display: none; }
            .driver-sheet--with-labels { page-break-after: always; }
            .requisition-hint { page-break-before: avoid; }
        }
        @page { size: A4; margin: 10mm; }
    </style>
</head>
<body>
    <div class="print-toolbar no-print">
        <button type="button" id="expedition-labels-print-btn">Imprimir</button>
        <button type="button" class="secondary" id="expedition-labels-close-btn">Fechar</button>
    </div>
    ${driverSheetHtml}
    ${volumeGrid}
    <script src="${escapeExpeditionPrintAttr(qrcodeUrl)}"><\/script>
    <script>
        (function () {
            ${buildExpeditionPrintQrcodeInlineScript()}

            function doPrint() {
                renderExpeditionPrintQrcodes();
                window.focus();
                window.print();
            }

            document.getElementById('expedition-labels-print-btn')?.addEventListener('click', doPrint);
            document.getElementById('expedition-labels-close-btn')?.addEventListener('click', function () {
                window.close();
            });

            window.addEventListener('load', function () {
                renderExpeditionPrintQrcodes();
                if (window.opener) {
                    try { window.opener.postMessage({ type: 'expedition-labels-ready' }, '*'); } catch (e) { /* ignore */ }
                }
                setTimeout(function () {
                    try { doPrint(); } catch (e) { console.warn(e); }
                }, 250);
            });
        })();
    <\/script>
</body>
</html>`;

    let targetWindow = printWindow;
    if (!targetWindow || targetWindow.closed) {
        targetWindow = openExpeditionLabelsPrintShell();
    }
    if (!targetWindow) {
        alertAppDialog('Permita pop-ups para imprimir as etiquetas.');
        return;
    }

    targetWindow.document.open();
    targetWindow.document.write(html);
    targetWindow.document.close();
    targetWindow.focus();

    if (typeof options.onPrintDialog === 'function') {
        const onReady = (event) => {
            if (event.source !== targetWindow) return;
            if (event.data?.type !== 'expedition-labels-ready') return;
            window.removeEventListener('message', onReady);
            options.onPrintDialog();
        };
        window.addEventListener('message', onReady);
    }
}

function renderRequisitionTrackingLabelHtml(meta = {}) {
    const trackingCode = String(meta.trackingCode || '').trim();
    const title = escapeHtml(String(meta.title || 'Requisição').trim() || 'Requisição');
    const subtitle = escapeHtml(String(meta.subtitle || '').trim());
    const kind = escapeHtml(String(meta.kindLabel || '').trim());
    return `
        <section class="volume-label requisition-tracking-label">
            <p class="volume-label__type">${kind || 'Requisição'}</p>
            <p class="volume-label__entity">${title}</p>
            ${subtitle ? `<p class="volume-label__addr">${subtitle}</p>` : ''}
            <div class="vol-qrcode" data-qr-text="${escapeExpeditionPrintAttr(trackingCode)}" data-qr-size="128"></div>
            <p class="vol-qrcode-code">${escapeHtml(trackingCode)}</p>
        </section>
    `;
}

function requisitionSummaryPrintFieldBox(label, value) {
    const safeLabel = escapeHtml(String(label || '').trim());
    const safeValue = escapeHtml(String(value ?? '').trim() || '—');
    return `<div class="req-summary-print-field">
        <span class="req-summary-print-field__label">${safeLabel}</span>
        <span class="req-summary-print-field__value">${safeValue}</span>
    </div>`;
}

function renderPurchaseRequisitionPrintAddressLine(parts) {
    const items = (parts || []).map((part) => String(part || '').trim()).filter(Boolean);
    if (!items.length) return '';
    return `<p class="req-summary-print-address__line">${items
        .map((part) => `<span class="req-summary-print-address__part">${escapeHtml(part)}</span>`)
        .join('')}</p>`;
}

function renderPurchaseRequisitionPrintAddressBlock(addr) {
    if (!addr || typeof addr !== 'object') return '';

    const tipoLabel = [addr.labelName, addr.nickname]
        .map((value) => String(value || '').trim())
        .filter(Boolean)
        .join(' · ');
    const principalLabel = addr.isPrimary ? 'Principal' : '';
    const tipoLine = [tipoLabel, principalLabel].filter(Boolean).join(' — ');

    const streetLine = [addr.street, addr.number, addr.complement, addr.neighborhood]
        .map((value) => String(value || '').trim())
        .filter(Boolean);
    const postalCode = typeof formatPostalCodeDisplay === 'function'
        ? formatPostalCodeDisplay(addr.postalCode)
        : String(addr.postalCode || '').trim();
    const cityLine = [postalCode, addr.city, addr.state]
        .map((value) => String(value || '').trim())
        .filter(Boolean);

    if (!tipoLine && !streetLine.length && !cityLine.length) return '';

    const lines = [
        tipoLine ? renderPurchaseRequisitionPrintAddressLine([tipoLine]) : '',
        renderPurchaseRequisitionPrintAddressLine(streetLine),
        renderPurchaseRequisitionPrintAddressLine(cityLine)
    ].filter(Boolean);

    return `<div class="req-summary-print-obs req-summary-print-address">
        <span class="req-summary-print-field__label">Endereço</span>
        ${lines.join('')}
    </div>`;
}

function buildPurchaseRequisitionSummaryPrintHtml(meta = {}) {
    const trackingCode = String(meta.trackingCode || '').trim();
    const requestId = Number(meta.requestId);
    const requestIdLabel = Number.isFinite(requestId) && requestId > 0 ? String(requestId) : '—';
    const title = escapeHtml(String(meta.title || 'Requisição de compra').trim() || 'Requisição de compra');
    const subtitle = escapeHtml(String(meta.subtitle || '').trim());
    const printedAt = escapeHtml(
        typeof formatDateTime === 'function'
            ? formatDateTime(new Date().toISOString())
            : new Date().toLocaleString('pt-BR')
    );

    let addressBlock = renderPurchaseRequisitionPrintAddressBlock(meta.deliveryAddress);
    if (!addressBlock) {
        const addressLabel = escapeHtml(String(meta.deliveryAddressLabel || '').trim());
        if (addressLabel) {
            addressBlock = `<div class="req-summary-print-obs req-summary-print-address">
                <span class="req-summary-print-field__label">Endereço</span>
                <p class="req-summary-print-obs__text">${addressLabel}</p>
           </div>`;
        }
    }

    const fieldsHtml = [
        requisitionSummaryPrintFieldBox('Cliente', meta.clientName),
        requisitionSummaryPrintFieldBox('Projeto', meta.projectName),
        addressBlock,
        requisitionSummaryPrintFieldBox('Requisição Nº', requestIdLabel),
        requisitionSummaryPrintFieldBox('Status', meta.status),
        requisitionSummaryPrintFieldBox('Motivo', meta.reasonName),
        requisitionSummaryPrintFieldBox('Pedido', meta.orderCode),
        requisitionSummaryPrintFieldBox('Tipo', meta.purchaseTypeLabel),
        meta.designerName ? requisitionSummaryPrintFieldBox('Projetista', meta.designerName) : '',
        meta.ppcpName ? requisitionSummaryPrintFieldBox('PPCP', meta.ppcpName) : '',
        meta.requesterName ? requisitionSummaryPrintFieldBox('Solicitante', meta.requesterName) : '',
        requisitionSummaryPrintFieldBox('Previsão de entrega', meta.expectedDeliveryLabel),
        meta.requestObservation
            ? `<div class="req-summary-print-obs">
                <span class="req-summary-print-field__label">Observação da requisição</span>
                <p class="req-summary-print-obs__text">${escapeHtml(meta.requestObservation)}</p>
               </div>`
            : '',
        meta.note
            ? `<div class="req-summary-print-obs">
                <span class="req-summary-print-field__label">Observação (compras)</span>
                <p class="req-summary-print-obs__text">${escapeHtml(meta.note)}</p>
               </div>`
            : ''
    ].filter(Boolean).join('');

    const trackingBlock = trackingCode
        ? `<div class="req-summary-print-tracking" aria-label="Código de expedição">
            <span class="req-summary-print-field__label">Código expedição (embarque / desembarque)</span>
            <div class="req-summary-print-qrcode" data-qr-text="${escapeExpeditionPrintAttr(trackingCode)}" data-qr-size="140"></div>
            <p class="req-summary-print-tracking__code">${escapeHtml(trackingCode)}</p>
           </div>`
        : '';

    return `
        <article class="req-summary-print-sheet" role="document">
            <header class="req-summary-print-sheet__header">
                <p class="req-summary-print-sheet__kicker">FGP · Compra · Nº ${escapeHtml(requestIdLabel)}</p>
                <h1 class="req-summary-print-sheet__title">${title}</h1>
                ${subtitle ? `<p class="req-summary-print-sheet__subtitle">${subtitle}</p>` : ''}
                <div class="req-summary-print-sheet__fields">${fieldsHtml}</div>
                ${trackingBlock}
                <p class="req-summary-print-sheet__printed-at">Impresso em: ${printedAt}</p>
            </header>
        </article>
    `;
}

function printPurchaseRequisitionSummary(meta = {}) {
    const trackingCode = String(meta.trackingCode || '').trim();
    if (!trackingCode) {
        alertAppDialog('Requisição sem código de expedição.');
        return;
    }
    const printWindow = openExpeditionLabelsPrintShell();
    if (!printWindow) {
        alertAppDialog('Permita pop-ups para imprimir.');
        return;
    }
    const qrcodeUrl = resolveExpeditionQrcodeScriptUrl();
    const bodyHtml = buildPurchaseRequisitionSummaryPrintHtml(meta);
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <title>Requisição de compra ${escapeHtml(String(meta.requestId || ''))}</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 0; padding: 16px; color: #0f172a; }
        .req-summary-print-page { max-width: 210mm; margin: 0 auto; }
        .req-summary-print-sheet__header { border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px 18px; }
        .req-summary-print-sheet__kicker { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; margin: 0 0 6px; }
        .req-summary-print-sheet__title { font-size: 18px; font-weight: 700; margin: 0 0 4px; }
        .req-summary-print-sheet__subtitle { font-size: 12px; color: #475569; margin: 0 0 12px; }
        .req-summary-print-sheet__fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 14px; margin-top: 12px; }
        .req-summary-print-field { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .req-summary-print-field__label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.03em; color: #64748b; }
        .req-summary-print-field__value { font-size: 12px; font-weight: 600; word-break: break-word; }
        .req-summary-print-obs { grid-column: 1 / -1; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
        .req-summary-print-address { margin-top: 4px; }
        .req-summary-print-address__line {
            display: flex;
            flex-wrap: wrap;
            align-items: baseline;
            font-size: 11px;
            margin: 4px 0 0;
            line-height: 1.45;
            font-weight: 600;
            color: #0f172a;
        }
        .req-summary-print-address__part + .req-summary-print-address__part::before {
            content: ', ';
            font-weight: 400;
            color: #64748b;
        }
        .req-summary-print-obs__text { font-size: 11px; margin: 4px 0 0; white-space: pre-wrap; line-height: 1.45; }
        .req-summary-print-tracking { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #cbd5e1; }
        .req-summary-print-qrcode { display: flex; justify-content: flex-start; margin-top: 6px; }
        .req-summary-print-qrcode img, .req-summary-print-qrcode canvas { display: block; }
        .req-summary-print-tracking__code { font-size: 12px; font-weight: 700; font-family: ui-monospace, monospace; letter-spacing: 0.06em; margin: 6px 0 0; }
        .req-summary-print-sheet__printed-at { font-size: 10px; color: #64748b; margin: 12px 0 0; }
        .print-toolbar { text-align: center; padding: 0 0 12px; }
        .print-toolbar button { font: inherit; padding: 8px 14px; border-radius: 8px; border: 0; background: #0f172a; color: #fff; cursor: pointer; }
        @media print { .print-toolbar { display: none; } body { padding: 0; } }
    </style>
</head>
<body>
    <div class="print-toolbar"><button type="button" onclick="window.print()">Imprimir</button></div>
    <div class="req-summary-print-page">${bodyHtml}</div>
    <script src="${escapeExpeditionPrintAttr(qrcodeUrl)}"><\/script>
    <script>
        (function () {
            ${buildExpeditionPrintQrcodeInlineScript()}
            renderExpeditionPrintQrcodes();
        })();
    <\/script>
</body>
</html>`;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
}

function printRequisitionTrackingLabel(meta = {}) {
    const trackingCode = String(meta.trackingCode || '').trim();
    if (!trackingCode) {
        alertAppDialog('Requisição sem código de expedição.');
        return;
    }
    const printWindow = openExpeditionLabelsPrintShell();
    if (!printWindow) {
        alertAppDialog('Permita pop-ups para imprimir.');
        return;
    }
    const qrcodeUrl = resolveExpeditionQrcodeScriptUrl();
    const labelHtml = renderRequisitionTrackingLabelHtml(meta);
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <title>Código ${escapeHtml(trackingCode)}</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 0; padding: 16px; }
        .volume-labels-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; max-width: 210mm; margin: 0 auto; }
        .volume-label { border: 1px dashed #334155; border-radius: 4px; padding: 8px; page-break-inside: avoid; }
        .volume-label__type { font-size: 9px; text-transform: uppercase; color: #64748b; margin: 0 0 4px; }
        .volume-label__entity { font-size: 12px; font-weight: 600; margin: 0 0 6px; }
        .volume-label__addr { font-size: 10px; margin: 0 0 6px; color: #334155; }
        .vol-qrcode { display: flex; justify-content: center; margin: 4px auto 0; }
        .vol-qrcode img, .vol-qrcode canvas { display: block; }
        .vol-qrcode-code { font-size: 11px; font-weight: 700; letter-spacing: 0.05em; font-family: ui-monospace, monospace; text-align: center; margin: 4px 0 0; }
        .print-toolbar { text-align: center; padding: 8px; }
        .print-toolbar button { font: inherit; padding: 8px 14px; border-radius: 8px; border: 0; background: #0f172a; color: #fff; cursor: pointer; }
        @media print { .print-toolbar { display: none; } }
    </style>
</head>
<body>
    <div class="print-toolbar"><button type="button" onclick="window.print()">Imprimir</button></div>
    <div class="volume-labels-grid">${labelHtml}${labelHtml}</div>
    <script src="${escapeExpeditionPrintAttr(qrcodeUrl)}"><\/script>
    <script>
        (function () {
            ${buildExpeditionPrintQrcodeInlineScript()}
            renderExpeditionPrintQrcodes();
        })();
    <\/script>
</body>
</html>`;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
}

window.buildExpeditionVolumesForItem = buildExpeditionVolumesForItem;
window.fetchExpeditionRouteVolumes = fetchExpeditionRouteVolumes;
window.openExpeditionLabelsPrintShell = openExpeditionLabelsPrintShell;
window.printExpeditionVolumeLabels = printExpeditionVolumeLabels;
window.isExpeditionRouteVolumeLabelEntityType = isExpeditionRouteVolumeLabelEntityType;
window.filterExpeditionVolumesForRouteLabels = filterExpeditionVolumesForRouteLabels;
window.printRequisitionTrackingLabel = printRequisitionTrackingLabel;
window.printPurchaseRequisitionSummary = printPurchaseRequisitionSummary;
window.resolveExpeditionQrcodeScriptUrl = resolveExpeditionQrcodeScriptUrl;
window.buildExpeditionPrintQrcodeInlineScript = buildExpeditionPrintQrcodeInlineScript;