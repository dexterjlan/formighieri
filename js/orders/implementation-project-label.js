function normalizeImplantacaoProjectLabelCode(value) {
    return String(value || '').replace(/\D/g, '');
}

function resolveImplantacaoProjectLabelScriptBase() {
    const bootstrap = document.querySelector('script[src*="bootstrap.js"]');
    if (bootstrap?.src) {
        return bootstrap.src.replace(/\/js\/bootstrap\.js(\?.*)?$/, '');
    }
    const path = window.location.pathname.replace(/\/[^/]*$/, '');
    return `${window.location.origin}${path}`;
}

function resolveImplantacaoProjectLabelQrcodeScriptUrl() {
    const base = resolveImplantacaoProjectLabelScriptBase();
    const version = typeof APP_CACHE_VERSION !== 'undefined' ? APP_CACHE_VERSION : Date.now();
    return `${base}/js/vendor/qrcode.min.js?v=${encodeURIComponent(version)}`;
}

function escapeImplantacaoProjectLabelPrintAttr(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');
}

function buildImplantacaoProjectLabelQrcodeInlineScript() {
    return `
        function renderImplantacaoProjectLabelQrcodes() {
            document.querySelectorAll('.implantacao-project-label-qrcode[data-qr-text]').forEach(function (node) {
                var text = node.getAttribute('data-qr-text') || '';
                if (!text || typeof QRCode === 'undefined') return;
                try {
                    node.innerHTML = '';
                    var size = Number(node.getAttribute('data-qr-size')) || 112;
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

function renderImplantacaoProjectLabelListSection(title, itemsHtml, emptyText) {
    const hasItems = Boolean(String(itemsHtml || '').trim());
    return `
        <section class="implantacao-project-label-section">
            <h2 class="implantacao-project-label-section__title">${escapeHtml(title)}</h2>
            ${hasItems ? itemsHtml : `<p class="implantacao-project-label-empty">${escapeHtml(emptyText)}</p>`}
        </section>
    `;
}

function renderImplantacaoProjectLabelFieldRow(label, value) {
    return `
        <div class="implantacao-project-label-field">
            <span class="implantacao-project-label-field__label">${escapeHtml(label)}</span>
            <span class="implantacao-project-label-field__value">${escapeHtml(value || '—')}</span>
        </div>
    `;
}

function buildImplantacaoProjectLabelPrintHtml(data) {
    const orderCode = data.orderCode || '—';
    const clientName = data.clientName || '—';
    const projectName = data.projectName || 'Projeto';
    const qrText = normalizeImplantacaoProjectLabelCode(data.projectCode);
    const qrCodeDisplay = qrText || '—';

    const headerFieldsHtml = [
        renderImplantacaoProjectLabelFieldRow('Pedido:', orderCode),
        renderImplantacaoProjectLabelFieldRow('Cliente:', clientName),
        renderImplantacaoProjectLabelFieldRow('Projeto:', projectName)
    ].join('');

    const characteristicItems = (data.characteristics || [])
        .map(label => `<li>${escapeHtml(label)}</li>`)
        .join('');
    const characteristicsHtml = characteristicItems
        ? `<ul class="implantacao-project-label-list">${characteristicItems}</ul>`
        : '';

    const thirdPartyItems = (data.thirdPartyProjects || []).map(row => {
        const subtype = row.subtypeName || 'Terceiros';
        return `<li>${escapeHtml(subtype)}</li>`;
    }).join('');
    const thirdPartyHtml = thirdPartyItems
        ? `<ul class="implantacao-project-label-list">${thirdPartyItems}</ul>`
        : '';

    const descriptiveHtml = data.descriptiveHtml
        ? `<div class="implantacao-project-label-descriptive">${data.descriptiveHtml}</div>`
        : '';

    const qrcodeUrl = resolveImplantacaoProjectLabelQrcodeScriptUrl();
    const docTitle = `Etiqueta — ${projectName}`;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <title>${escapeHtml(docTitle)}</title>
    <style>
        * { box-sizing: border-box; }
        body {
            font-family: system-ui, -apple-system, sans-serif;
            margin: 0;
            color: #0f172a;
            background: #f8fafc;
        }
        .print-toolbar {
            position: sticky; top: 0; z-index: 10;
            display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: center;
            padding: 10px 12px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1;
        }
        .print-toolbar p {
            flex: 1 1 100%;
            margin: 0;
            text-align: center;
            font-size: 11px;
            color: #64748b;
        }
        .print-toolbar button {
            font: inherit; font-size: 13px; font-weight: 600;
            padding: 8px 14px; border-radius: 8px; border: 0;
            background: #0f172a; color: #fff; cursor: pointer;
        }
        .print-toolbar button.secondary {
            background: #fff; color: #334155; border: 1px solid #cbd5e1;
        }
        .implantacao-project-label-sheet {
            width: 100mm;
            max-width: 100%;
            margin: 16px auto;
            padding: 8mm 7mm;
            border: 1px dashed #334155;
            background: #fff;
        }
        .implantacao-project-label-fields {
            margin: 0 0 10px;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .implantacao-project-label-field {
            font-size: 11px;
            line-height: 1.35;
            display: flex;
            gap: 4px;
            align-items: baseline;
        }
        .implantacao-project-label-field__label {
            font-weight: 700;
            color: #475569;
            flex-shrink: 0;
        }
        .implantacao-project-label-field__value {
            font-weight: 600;
            color: #0f172a;
            min-width: 0;
            word-wrap: break-word;
        }
        .implantacao-project-label-qr-wrap {
            display: flex;
            flex-direction: column;
            align-items: center;
            margin: 0 0 10px;
        }
        .implantacao-project-label-qrcode { display: flex; justify-content: center; }
        .implantacao-project-label-qrcode img,
        .implantacao-project-label-qrcode canvas { display: block; }
        .implantacao-project-label-code {
            font-size: 11px;
            font-weight: 700;
            font-family: ui-monospace, monospace;
            letter-spacing: 0.06em;
            margin: 4px 0 0;
            text-align: center;
        }
        .implantacao-project-label-section {
            margin-top: 10px;
            padding-top: 8px;
            border-top: 1px solid #e2e8f0;
            page-break-inside: avoid;
        }
        .implantacao-project-label-section__title {
            font-size: 9px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #64748b;
            margin: 0 0 4px;
            font-weight: 700;
        }
        .implantacao-project-label-list {
            margin: 0;
            padding-left: 16px;
            font-size: 10px;
            line-height: 1.35;
        }
        .implantacao-project-label-list li { margin: 2px 0; }
        .implantacao-project-label-empty {
            margin: 0;
            font-size: 10px;
            color: #94a3b8;
            font-style: italic;
        }
        .implantacao-project-label-descriptive {
            font-size: 9px;
            line-height: 1.4;
            color: #334155;
            word-wrap: break-word;
        }
        .implantacao-project-label-descriptive p { margin: 0 0 4px; }
        .implantacao-project-label-descriptive ul,
        .implantacao-project-label-descriptive ol { margin: 0 0 4px; padding-left: 16px; }
        .implantacao-project-label-descriptive strong { font-weight: 700; }
        @media print {
            body { background: #fff; }
            .print-toolbar { display: none !important; }
            .implantacao-project-label-sheet {
                margin: 0 auto;
                border: 1px dashed #334155;
            }
        }
        @page { size: A4; margin: 10mm; }
    </style>
</head>
<body>
    <div class="print-toolbar no-print">
        <p>No diálogo de impressão, escolha <strong>Salvar como PDF</strong> para gerar o arquivo.</p>
        <button type="button" id="implantacao-project-label-print-btn">Imprimir / PDF</button>
        <button type="button" class="secondary" id="implantacao-project-label-close-btn">Fechar</button>
    </div>
    <article class="implantacao-project-label-sheet" aria-label="Etiqueta do projeto">
        <div class="implantacao-project-label-fields">
            ${headerFieldsHtml}
        </div>
        <div class="implantacao-project-label-qr-wrap">
            <div class="implantacao-project-label-qrcode" data-qr-text="${escapeImplantacaoProjectLabelPrintAttr(qrText)}" data-qr-size="108"></div>
            <p class="implantacao-project-label-code">${escapeHtml(qrCodeDisplay)}</p>
        </div>
        ${renderImplantacaoProjectLabelListSection('Características', characteristicsHtml, 'Nenhuma característica.')}
        ${renderImplantacaoProjectLabelListSection('Projetos terceiros', thirdPartyHtml, 'Nenhum projeto de terceiros.')}
        ${renderImplantacaoProjectLabelListSection('Descritivo do projeto', descriptiveHtml, 'Sem descritivo cadastrado.')}
    </article>
    <script src="${escapeImplantacaoProjectLabelPrintAttr(qrcodeUrl)}"><\/script>
    <script>
        (function () {
            ${buildImplantacaoProjectLabelQrcodeInlineScript()}

            function doPrint() {
                renderImplantacaoProjectLabelQrcodes();
                window.focus();
                window.print();
            }

            document.getElementById('implantacao-project-label-print-btn')?.addEventListener('click', doPrint);
            document.getElementById('implantacao-project-label-close-btn')?.addEventListener('click', function () {
                window.close();
            });

            window.addEventListener('load', function () {
                renderImplantacaoProjectLabelQrcodes();
                setTimeout(function () {
                    try { doPrint(); } catch (e) { console.warn(e); }
                }, 280);
            });
        })();
    <\/script>
</body>
</html>`;
}

async function fetchImplantacaoProjectLabelData(orderProjectId) {
    const projectId = Number(orderProjectId);
    if (!projectId) throw new Error('Projeto inválido.');

    const orderEmbed = typeof getSalesOrderMinimalEmbedSelect === 'function'
        ? getSalesOrderMinimalEmbedSelect()
        : 'id, orderCode, clientId, client:Client(name)';

    let { data: project, error } = await supabaseClient
        .from('OrderProject')
        .select(`id, name, projectCode, orderId, order:salesOrders(${orderEmbed})`)
        .eq('id', projectId)
        .maybeSingle();

    if (error) throw new Error(error.message);
    if (!project) throw new Error('Projeto não encontrado.');

    const order = project.order || {};
    const clientName = typeof getOrderClientName === 'function'
        ? getOrderClientName(order)
        : (order.client?.name || '—');

    const characteristicsMap = typeof fetchOrderProjectCharacteristicsMap === 'function'
        ? await fetchOrderProjectCharacteristicsMap([projectId])
        : new Map();
    const characteristicRows = characteristicsMap.get(projectId) || [];
    const characteristics = typeof getProjectCharacteristicLabelsFromRows === 'function'
        ? getProjectCharacteristicLabelsFromRows(characteristicRows)
        : characteristicRows.map(row => row.characteristic?.name).filter(Boolean);

    let thirdPartyProjects = [];
    if (typeof fetchThirdPartyProjectsByOrderProjectId === 'function') {
        thirdPartyProjects = await fetchThirdPartyProjectsByOrderProjectId(projectId);
    }

    thirdPartyProjects = [...(thirdPartyProjects || [])].sort((a, b) => {
        const sortDiff = Number(a.thirdPartySubtype?.sortOrder) - Number(b.thirdPartySubtype?.sortOrder);
        if (sortDiff !== 0) return sortDiff;
        return String(a.thirdPartySubtype?.name || '').localeCompare(String(b.thirdPartySubtype?.name || ''), 'pt-BR');
    }).map(row => ({
        subtypeName: row.thirdPartySubtype?.name || 'Terceiros'
    }));

    let descriptiveHtml = '';
    if (typeof fetchOrderProjectDescriptiveRecord === 'function') {
        const record = await fetchOrderProjectDescriptiveRecord(projectId);
        descriptiveHtml = String(record?.htmlContent || '').trim();
    } else {
        const { data: record } = await supabaseClient
            .from('OrderProjectDescriptive')
            .select('htmlContent')
            .eq('orderProjectId', projectId)
            .maybeSingle();
        descriptiveHtml = String(record?.htmlContent || '').trim();
    }

    if (descriptiveHtml === '<p><br></p>') {
        descriptiveHtml = '';
    }

    return {
        orderCode: order.orderCode || '—',
        clientName: clientName || '—',
        projectName: project.name || activeImplantacaoProjectName || 'Projeto',
        projectCode: project.projectCode || '',
        characteristics,
        thirdPartyProjects,
        descriptiveHtml
    };
}

function openImplantacaoProjectLabelPrintWindow(data) {
    const html = buildImplantacaoProjectLabelPrintHtml(data);
    const printWindow = window.open('about:blank', '_blank', 'width=520,height=720');
    if (!printWindow) {
        alertAppDialog('Permita pop-ups para abrir a etiqueta em PDF.');
        return false;
    }

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    return true;
}

async function printImplantacaoProjectLabel(orderProjectId = activeImplantacaoOrderProjectId) {
    const projectId = Number(orderProjectId);
    if (!projectId) {
        alertAppDialog('Abra a implantação de um projeto antes de imprimir a etiqueta.');
        return;
    }

    if (typeof canAccessImplantacaoModal === 'function' && !canAccessImplantacaoModal()) {
        alertAppDialog('Sem permissão para imprimir a etiqueta.', { variant: 'warning', title: 'Aviso' });
        return;
    }

    try {
        if (typeof setImplantacaoModalLoading === 'function') {
            setImplantacaoModalLoading(true, 'Gerando etiqueta...');
        }
        const data = await fetchImplantacaoProjectLabelData(projectId);
        if (!normalizeImplantacaoProjectLabelCode(data.projectCode)) {
            throw new Error('O projeto precisa de um código numérico para gerar o QR Code da etiqueta.');
        }
        openImplantacaoProjectLabelPrintWindow(data);
    } catch (error) {
        alertAppDialog(error.message || 'Não foi possível gerar a etiqueta.');
    } finally {
        if (typeof setImplantacaoModalLoading === 'function') {
            setImplantacaoModalLoading(false);
        }
    }
}

function bindImplantacaoProjectLabelEvents() {
    document.getElementById('btn-implantacao-print-label')?.addEventListener('click', () => {
        void printImplantacaoProjectLabel();
    });
}

window.printImplantacaoProjectLabel = printImplantacaoProjectLabel;
window.bindImplantacaoProjectLabelEvents = bindImplantacaoProjectLabelEvents;