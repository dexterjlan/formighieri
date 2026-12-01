const BARCODE_TEST_LINEAR_WITH_PAYLOAD = [
    {
        format: 'CODE128',
        label: 'CODE 128',
        hint: 'Padrão das etiquetas de volume na expedição (embarque/desembarque).',
        expeditionStyle: true
    },
    {
        format: 'CODE39',
        label: 'CODE 39',
        hint: 'Leitores industriais comuns; útil para comparar com CODE 128.'
    }
];

const BARCODE_TEST_RETAIL_SAMPLES = [
    { format: 'EAN13', value: '7894900011515', label: 'EAN-13', hint: 'Varejo — 13 dígitos.' },
    { format: 'EAN8', value: '96385074', label: 'EAN-8', hint: 'Produtos pequenos — 8 dígitos.' },
    { format: 'UPC', value: '036000291452', label: 'UPC-A', hint: 'Padrão norte-americano.' },
    { format: 'ITF14', value: '12345678901231', label: 'ITF-14', hint: 'Logística / caixas (código de barras em barras).' }
];

function resolveBarcodeTestVendorUrl(fileName) {
    const bootstrap = document.querySelector('script[src*="bootstrap.js"]');
    let base = '';
    if (bootstrap?.src) {
        base = bootstrap.src.replace(/\/js\/bootstrap\.js(\?.*)?$/, '');
    } else {
        const path = window.location.pathname.replace(/\/[^/]*$/, '');
        base = `${window.location.origin}${path}`;
    }
    const version = typeof APP_CACHE_VERSION !== 'undefined' ? APP_CACHE_VERSION : Date.now();
    return `${base}/js/vendor/${fileName}?v=${encodeURIComponent(version)}`;
}

function loadBarcodeTestJsBarcode() {
    if (typeof JsBarcode !== 'undefined') return Promise.resolve();
    if (window.__barcodeTestJsBarcodePromise) return window.__barcodeTestJsBarcodePromise;

    window.__barcodeTestJsBarcodePromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-barcode-test-jsbarcode]');
        if (existing) {
            existing.addEventListener('load', () => resolve());
            existing.addEventListener('error', () => reject(new Error('JsBarcode')), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.dataset.barcodeTestJsbarcode = '1';
        script.src = resolveBarcodeTestVendorUrl('JsBarcode.all.min.js');
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('JsBarcode'));
        document.head.appendChild(script);
    });

    return window.__barcodeTestJsBarcodePromise;
}

function loadBarcodeTestQrcodeLibrary() {
    if (typeof QRCode !== 'undefined') return Promise.resolve();
    if (window.__barcodeTestQrcodePromise) return window.__barcodeTestQrcodePromise;

    window.__barcodeTestQrcodePromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-barcode-test-qrcode]');
        if (existing) {
            existing.addEventListener('load', () => resolve());
            existing.addEventListener('error', () => reject(new Error('QRCode')), { once: true });
            return;
        }
        const script = document.createElement('script');
        script.dataset.barcodeTestQrcode = '1';
        script.src = resolveBarcodeTestVendorUrl('qrcode.min.js');
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('QRCode'));
        document.head.appendChild(script);
    });

    return window.__barcodeTestQrcodePromise;
}

function getBarcodeTestPayloadValue() {
    const input = document.getElementById('barcode-test-payload');
    const raw = input?.value ?? '';
    if (typeof normalizeScannableTrackingCode === 'function') {
        return normalizeScannableTrackingCode(raw);
    }
    return String(raw).trim().toUpperCase();
}

function defaultBarcodeTestPayloadValue() {
    if (typeof generateExpeditionVolumeCode === 'function') {
        return generateExpeditionVolumeCode();
    }
    return 'VOL-ABCDEF012345';
}

function syncBarcodeTestPayloadHint() {
    const hint = document.getElementById('barcode-test-payload-hint');
    const value = getBarcodeTestPayloadValue();
    if (!hint) return;
    const validVol = /^VOL-[A-Z0-9]{8,20}$/.test(value);
    hint.textContent = validVol
        ? 'Formato compatível com código de volume da expedição.'
        : 'Use o mesmo texto das etiquetas (ex.: VOL-…). Será normalizado em maiúsculas.';
    hint.classList.toggle('text-emerald-700', validVol);
    hint.classList.toggle('text-slate-500', !validVol);
}

function barcodeTestEscapeAttr(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');
}

function renderJsBarcodeOnSvg(svg, code, format, expeditionStyle = false) {
    if (!svg || !code || typeof JsBarcode === 'undefined') return { ok: false, error: 'Biblioteca indisponível' };
    try {
        const options = expeditionStyle
            ? {
                format: 'CODE128',
                width: 1.35,
                height: 34,
                margin: 1,
                displayValue: true,
                fontSize: 9,
                textMargin: 1
            }
            : {
                format,
                displayValue: true,
                margin: 6,
                width: 1.6,
                height: 52,
                fontSize: 11
            };
        JsBarcode(svg, code, options);
        return { ok: true };
    } catch (error) {
        return { ok: false, error: error.message || String(error) };
    }
}

function renderBarcodeTestQrPreview(mount, text) {
    if (!mount) return;
    mount.innerHTML = '';
    if (!text) {
        mount.innerHTML = '<p class="text-[10px] text-slate-400 text-center py-6">Informe um código.</p>';
        return;
    }
    if (typeof QRCode === 'undefined') {
        mount.innerHTML = '<p class="text-[10px] text-red-600 text-center py-6">QR Code indisponível.</p>';
        return;
    }
    try {
        /* global QRCode */
        mount.innerHTML = '';
        // eslint-disable-next-line no-new
        new QRCode(mount, {
            text,
            width: 128,
            height: 128,
            correctLevel: QRCode.CorrectLevel.M
        });
    } catch (error) {
        mount.innerHTML = `<p class="text-[10px] text-red-600 text-center py-4">${escapeHtml(error.message || 'Erro QR')}</p>`;
    }
}

async function renderBarcodeTestPreviews() {
    const payload = getBarcodeTestPayloadValue();
    syncBarcodeTestPayloadHint();

    try {
        await loadBarcodeTestJsBarcode();
    } catch {
        document.getElementById('barcode-test-preview-status')?.replaceChildren();
        const status = document.getElementById('barcode-test-preview-status');
        if (status) status.textContent = 'Não foi possível carregar JsBarcode.';
        return;
    }

    const payloadCards = document.querySelectorAll('[data-barcode-test-payload-card]');
    payloadCards.forEach(card => {
        const format = card.dataset.format || 'CODE128';
        const expeditionStyle = card.dataset.expeditionStyle === '1';
        const svg = card.querySelector('svg');
        const errNode = card.querySelector('[data-barcode-test-error]');
        if (!payload) {
            if (svg) svg.innerHTML = '';
            if (errNode) errNode.textContent = 'Informe o código.';
            return;
        }
        const result = renderJsBarcodeOnSvg(svg, payload, format, expeditionStyle);
        if (errNode) {
            errNode.textContent = result.ok ? '' : (result.error || 'Formato inválido para este código.');
        }
    });

    document.querySelectorAll('[data-barcode-test-retail-card]').forEach(card => {
        const format = card.dataset.format;
        const code = card.dataset.value || '';
        const svg = card.querySelector('svg');
        const errNode = card.querySelector('[data-barcode-test-error]');
        const result = renderJsBarcodeOnSvg(svg, code, format, false);
        if (errNode) {
            errNode.textContent = result.ok ? '' : (result.error || 'Erro ao gerar.');
        }
    });

    const includeQr = document.getElementById('barcode-test-include-qr')?.checked;
    const qrWrap = document.getElementById('barcode-test-qr-preview');
    const qrSection = document.getElementById('barcode-test-qr-section');
    qrSection?.classList.toggle('hidden', !includeQr);
    if (includeQr) {
        try {
            await loadBarcodeTestQrcodeLibrary();
            renderBarcodeTestQrPreview(qrWrap, payload);
        } catch {
            if (qrWrap) qrWrap.innerHTML = '<p class="text-[10px] text-red-600 text-center py-4">Falha ao carregar biblioteca QR.</p>';
        }
    }

    const status = document.getElementById('barcode-test-preview-status');
    if (status) {
        status.textContent = payload
            ? `Pré-visualização: ${payload}`
            : 'Informe o código de barras das etiquetas de volume.';
    }
}

function buildBarcodeTestPreviewHtml() {
  const payloadCards = BARCODE_TEST_LINEAR_WITH_PAYLOAD.map(spec => `
        <article class="border border-slate-200 rounded-xl p-3 bg-white" data-barcode-test-payload-card data-format="${escapeHtml(spec.format)}" data-expedition-style="${spec.expeditionStyle ? '1' : '0'}">
            <p class="text-xs font-bold text-slate-800">${escapeHtml(spec.label)}${spec.expeditionStyle ? ' — expedição' : ''}</p>
            <p class="text-[10px] text-slate-500 mt-0.5 mb-2">${escapeHtml(spec.hint)}</p>
            <svg class="w-full max-w-md mx-auto block" role="img" aria-label="${escapeHtml(spec.label)}"></svg>
            <p class="text-[10px] text-red-600 mt-1 min-h-[1rem]" data-barcode-test-error></p>
        </article>
    `).join('');

    const retailCards = BARCODE_TEST_RETAIL_SAMPLES.map(spec => `
        <article class="border border-slate-200 rounded-xl p-3 bg-slate-50/60" data-barcode-test-retail-card data-format="${escapeHtml(spec.format)}" data-value="${barcodeTestEscapeAttr(spec.value)}">
            <p class="text-xs font-bold text-slate-800">${escapeHtml(spec.label)}</p>
            <p class="text-[10px] text-slate-500 mt-0.5 mb-1">${escapeHtml(spec.hint)}</p>
            <p class="text-[10px] font-mono text-slate-600 mb-2">${escapeHtml(spec.value)}</p>
            <svg class="w-full max-w-sm mx-auto block bg-white rounded-lg p-1" role="img"></svg>
            <p class="text-[10px] text-red-600 mt-1 min-h-[1rem]" data-barcode-test-error></p>
        </article>
    `).join('');

    return `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${payloadCards}</div>
        <h3 class="text-xs font-bold text-slate-700 pt-2">Outros padrões (amostras fixas para calibrar impressora/leitor)</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">${retailCards}</div>
        <div id="barcode-test-qr-section" class="border border-slate-200 rounded-xl p-4 bg-white">
            <p class="text-xs font-bold text-slate-800">QR Code</p>
            <p class="text-[10px] text-slate-500 mt-0.5 mb-3">Mesmo conteúdo do campo digitado — teste se o leitor suporta 2D.</p>
            <div id="barcode-test-qr-preview" class="flex justify-center min-h-[8rem]"></div>
        </div>
    `;
}

function openBarcodeTestPrintWindow() {
    const payload = getBarcodeTestPayloadValue();
    if (!payload) {
        alertAppDialog('Informe o código de barras (mesmo das etiquetas de volume).');
        return;
    }
    const includeQr = Boolean(document.getElementById('barcode-test-include-qr')?.checked);
    const jsBarcodeUrl = resolveBarcodeTestVendorUrl('JsBarcode.all.min.js');
    const qrcodeUrl = resolveBarcodeTestVendorUrl('qrcode.min.js');

    const retailBlocks = BARCODE_TEST_RETAIL_SAMPLES.map(spec => `
        <section class="card">
            <h2>${escapeHtml(spec.label)}</h2>
            <p class="meta">${escapeHtml(spec.hint)} · <span class="mono">${escapeHtml(spec.value)}</span></p>
            <svg class="barcode" data-format="${escapeHtml(spec.format)}" data-value="${barcodeTestEscapeAttr(spec.value)}"></svg>
        </section>
    `).join('');

    const linearBlocks = BARCODE_TEST_LINEAR_WITH_PAYLOAD.map(spec => `
        <section class="card">
            <h2>${escapeHtml(spec.label)}${spec.expeditionStyle ? ' (expedição)' : ''}</h2>
            <p class="meta">${escapeHtml(spec.hint)}</p>
            <p class="mono payload">${escapeHtml(payload)}</p>
            <svg class="barcode" data-format="${escapeHtml(spec.format)}" data-expedition-style="${spec.expeditionStyle ? '1' : '0'}" data-value="${barcodeTestEscapeAttr(payload)}"></svg>
        </section>
    `).join('');

    const qrBlock = includeQr ? `
        <section class="card qr-card">
            <h2>QR Code</h2>
            <p class="meta">Conteúdo: <span class="mono">${escapeHtml(payload)}</span></p>
            <div id="print-qr" class="qr-mount"></div>
        </section>
    ` : '';

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <title>Teste de códigos de barras</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 16px; color: #0f172a; }
        h1 { font-size: 16px; margin: 0 0 8px; }
        .intro { font-size: 12px; color: #64748b; margin-bottom: 16px; }
        .toolbar { margin-bottom: 16px; display: flex; gap: 8px; flex-wrap: wrap; }
        button { font-size: 12px; padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #0f172a; color: #fff; cursor: pointer; }
        button.secondary { background: #fff; color: #334155; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
        .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; break-inside: avoid; page-break-inside: avoid; }
        .card h2 { font-size: 12px; margin: 0 0 4px; }
        .meta { font-size: 10px; color: #64748b; margin: 0 0 8px; }
        .mono { font-family: ui-monospace, monospace; font-size: 11px; font-weight: 600; }
        .payload { margin-bottom: 8px; }
        .barcode { width: 100%; height: auto; display: block; }
        .err { font-size: 10px; color: #b91c1c; min-height: 14px; }
        .qr-mount { display: flex; justify-content: center; padding: 8px; }
        @media print { .toolbar { display: none; } body { margin: 8mm; } }
    </style>
</head>
<body>
    <h1>Teste de códigos de barras — FGP</h1>
    <p class="intro">Código de volume: <strong class="mono">${escapeHtml(payload)}</strong>. Compare leitura com o fluxo de embarque/desembarque (CODE 128).</p>
    <div class="toolbar">
        <button type="button" id="btn-print">Imprimir</button>
        <button type="button" class="secondary" id="btn-close">Fechar</button>
    </div>
    <div class="grid">
        ${linearBlocks}
        ${retailBlocks}
        ${qrBlock}
    </div>
    <script src="${barcodeTestEscapeAttr(jsBarcodeUrl)}"><\/script>
    ${includeQr ? `<script src="${barcodeTestEscapeAttr(qrcodeUrl)}"><\/script>` : ''}
    <script>
    (function () {
        function render() {
            document.querySelectorAll('.barcode').forEach(function (node) {
                var code = node.getAttribute('data-value') || '';
                var format = node.getAttribute('data-format') || 'CODE128';
                var expedition = node.getAttribute('data-expedition-style') === '1';
                var err = document.createElement('p');
                err.className = 'err';
                try {
                    if (typeof JsBarcode !== 'undefined' && code) {
                        var opts = expedition
                            ? { format: 'CODE128', width: 1.35, height: 34, margin: 1, displayValue: true, fontSize: 9, textMargin: 1 }
                            : { format: format, displayValue: true, margin: 6, width: 1.6, height: 52, fontSize: 11 };
                        JsBarcode(node, code, opts);
                    }
                } catch (e) {
                    err.textContent = e.message || 'Erro';
                    node.insertAdjacentElement('afterend', err);
                }
            });
            var qrMount = document.getElementById('print-qr');
            if (qrMount && typeof QRCode !== 'undefined') {
                new QRCode(qrMount, { text: ${JSON.stringify(payload)}, width: 160, height: 160, correctLevel: QRCode.CorrectLevel.M });
            }
        }
        document.getElementById('btn-print')?.addEventListener('click', function () { render(); window.print(); });
        document.getElementById('btn-close')?.addEventListener('click', function () { window.close(); });
        render();
    })();
    <\/script>
</body>
</html>`;

    const printWindow = window.open('about:blank', '_blank', 'width=1024,height=800');
    if (!printWindow) {
        alertAppDialog('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.');
        return;
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
}

async function initBarcodeTestSettingsPanel() {
    if (!isAdmin() || isThirdParty()) return;

    const input = document.getElementById('barcode-test-payload');
    if (input && !String(input.value || '').trim()) {
        input.value = defaultBarcodeTestPayloadValue();
    }

    const mount = document.getElementById('barcode-test-preview-mount');
    if (mount && !mount.dataset.rendered) {
        mount.innerHTML = buildBarcodeTestPreviewHtml();
        mount.dataset.rendered = '1';
    }

    const includeQr = document.getElementById('barcode-test-include-qr');
    if (includeQr && includeQr.dataset.userTouched !== '1') {
        includeQr.checked = true;
    }

    await renderBarcodeTestPreviews();
}

async function showBarcodeTestSettings() {
    if (!isAdmin() || isThirdParty()) return;

    if (typeof showSystemSettings === 'function') {
        await showSystemSettings('barcode-test');
        return;
    }

    hideSubViews?.();
    document.getElementById('system-settings-view')?.classList.remove('hidden');
    setSettingsNavActive?.('barcode-test');
    await initBarcodeTestSettingsPanel();
}

function bindBarcodeTestSettingsEvents() {
    document.getElementById('settings-nav-barcode-test')?.addEventListener('click', () => {
        if (typeof editingGestaoOrderId !== 'undefined') editingGestaoOrderId = null;
        showBarcodeTestSettings();
    });

    document.getElementById('barcode-test-generate-vol')?.addEventListener('click', () => {
        const input = document.getElementById('barcode-test-payload');
        if (!input) return;
        input.value = defaultBarcodeTestPayloadValue();
        void renderBarcodeTestPreviews();
    });

    let debounceTimer = null;
    const schedulePreview = () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => { void renderBarcodeTestPreviews(); }, 200);
    };

    document.getElementById('barcode-test-payload')?.addEventListener('input', schedulePreview);
    document.getElementById('barcode-test-payload')?.addEventListener('change', () => {
        const input = document.getElementById('barcode-test-payload');
        if (input && typeof normalizeScannableTrackingCode === 'function') {
            input.value = normalizeScannableTrackingCode(input.value);
        }
        void renderBarcodeTestPreviews();
    });

    document.getElementById('barcode-test-include-qr')?.addEventListener('change', event => {
        event.target.dataset.userTouched = '1';
        void renderBarcodeTestPreviews();
    });

    document.getElementById('barcode-test-refresh')?.addEventListener('click', () => {
        void renderBarcodeTestPreviews();
    });

    document.getElementById('barcode-test-print')?.addEventListener('click', () => {
        openBarcodeTestPrintWindow();
    });
}

bindBarcodeTestSettingsEvents();

window.initBarcodeTestSettingsPanel = initBarcodeTestSettingsPanel;
window.showBarcodeTestSettings = showBarcodeTestSettings;