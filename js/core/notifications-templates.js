function hasOrderProject(projectName) {
    return Boolean(projectName && projectName !== 'Sem projeto');
}

const EMAIL_NO_REPLY_FOOTER_TEXT = 'Este é um e-mail automático. Por favor, não responda esta mensagem.';

function appendEmailNoReplyFooterText(body) {
    return `${body}\n\n---\n${EMAIL_NO_REPLY_FOOTER_TEXT}`;
}

function buildEmailNoReplyFooterHtml() {
    return `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">${escapeHtml(EMAIL_NO_REPLY_FOOTER_TEXT)}</p>`;
}

function getFgpEmailProdPublicUrl() {
    const prodUrl = window.FORMIGHIERI_CONFIG_PROD?.APP_PUBLIC_URL;
    if (prodUrl) {
        return String(prodUrl).replace(/\/$/, '');
    }
    return 'https://fgp.formighieri.com.br';
}

function getFgpLogoEmailUrl() {
    return `${getFgpEmailProdPublicUrl()}/images/fgp_logo.png`;
}

function buildEmailBrandHeaderHtml(eventTitle, accentColor = '#f59e0b') {
    const logoUrl = getFgpLogoEmailUrl();
    const brandContent = logoUrl
        ? `<img src="${escapeHtml(logoUrl)}" alt="FGP - Formighieri Gestão de Processo" style="height:54px;width:auto;display:block;max-width:300px;" />`
        : `<p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#d97706;">FGP</p>
           <p style="margin:2px 0 0;font-size:10px;color:#64748b;">Formighieri Gestão de Processo</p>`;

    return `<div style="background:#0f172a;padding:20px 24px;">
      <div style="display:inline-block;background:#ffffff;border-radius:8px;padding:3px 8px;margin-bottom:14px;box-shadow:0 1px 3px rgba(0,0,0,0.15);">
        ${brandContent}
      </div>
      <h1 style="margin:0;font-size:20px;font-weight:700;color:#ffffff;border-left:4px solid ${accentColor};padding-left:12px;line-height:1.3;">${escapeHtml(eventTitle)}</h1>
    </div>`;
}

function buildOrderRequestEmailSubject(eventType, orderCode, clientName, requestType) {
    const eventLabel = eventType === 'created' ? 'Criada' : 'Respondida';
    const typeSuffix = requestType === REQUEST_TYPE_DETAILING ? ' de Detalhamento' : '';
    let subject = `Requisição${typeSuffix} ${eventLabel}: Pedido ${orderCode}`;
    if (clientName && clientName !== '-') {
        subject += `, ${clientName}`;
    }
    return subject;
}

function buildOrderRequestEmailBody(payload) {
    const requestTitle = payload.requestProfile === 'Consultor'
        ? 'Solicitação do Consultor'
        : 'Solicitação do Projetista';

    const lines = [
        `Requisição ${payload.eventLabel}`,
        '',
        `Pedido: ${payload.orderCode}`,
    ];

    if (hasOrderProject(payload.projectName)) {
        lines.push(`Projeto: ${payload.projectName}`);
    }

    lines.push(
        `Cliente: ${payload.clientName}`,
        `Consultor: ${payload.consultantName}`,
        `Projetista: ${payload.projetistaName}`,
        `Tipo: ${typeof formatRequestType === 'function' ? formatRequestType(payload.requestType) : 'Projeto'}`,
        `Status: ${payload.status}`,
        `Ação por: ${payload.actedByName} (${payload.actedByRole})`,
        '',
        requestTitle,
        payload.requestText || '-'
    );

    if (payload.commercialResponse) {
        lines.push('', 'Resposta do Consultor', payload.commercialResponse);
    }

    if (payload.designerResponse) {
        lines.push('', 'Resposta do Projetista', payload.designerResponse);
    }

    if (payload.activities?.length) {
        lines.push('', 'Atividades');
        payload.activities.forEach((activity, index) => {
            lines.push(
                '',
                `${index + 1}. ${activity.description || '-'}`,
                `   Realizado: ${activity.completed ? 'Sim' : 'Não'}`,
                `   Observação: ${activity.observation || '—'}`
            );
            if (activity.imageUrl) {
                lines.push(`   Imagem: ${activity.imageUrl}`);
            }
        });
    }

    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function buildOrderRequestEmailHtml(payload) {
    const requestTitle = payload.requestProfile === 'Consultor'
        ? 'Solicitação do Consultor'
        : 'Solicitação do Projetista';

    const projectRow = hasOrderProject(payload.projectName)
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projeto</td>
            <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projectName)}</td>
           </tr>`
        : '';

    const commercialBlock = payload.commercialResponse
        ? `<div style="margin-top:16px;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.04em;">Resposta do Consultor</p>
            <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:12px;font-size:14px;color:#0f172a;white-space:pre-wrap;">${escapeHtml(payload.commercialResponse)}</div>
           </div>`
        : '';

    const designerBlock = payload.designerResponse
        ? `<div style="margin-top:16px;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#0369a1;text-transform:uppercase;letter-spacing:0.04em;">Resposta do Projetista</p>
            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:12px;font-size:14px;color:#0f172a;white-space:pre-wrap;">${escapeHtml(payload.designerResponse)}</div>
           </div>`
        : '';

    const activitiesBlock = buildActivitiesEmailHtml(payload.activities);

    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,0.06);">
    ${buildEmailBrandHeaderHtml(`Requisição ${payload.eventLabel}`, '#f59e0b')}
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:120px;">Pedido</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.orderCode)}</td>
        </tr>
        ${projectRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Cliente</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.clientName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Consultor</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.consultantName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projetista</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projetistaName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Tipo</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(typeof formatRequestType === 'function' ? formatRequestType(payload.requestType) : 'Projeto')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Status</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.status)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;">Ação por</td>
          <td style="padding:8px 12px;">${escapeHtml(payload.actedByName)} <span style="color:#64748b;">(${escapeHtml(payload.actedByRole)})</span></td>
        </tr>
      </table>
      <div>
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(requestTitle)}</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-size:14px;color:#0f172a;white-space:pre-wrap;">${escapeHtml(payload.requestText || '-')}</div>
      </div>
      ${commercialBlock}
      ${designerBlock}
      ${activitiesBlock}
      ${buildEmailNoReplyFooterHtml()}
    </div>
  </div>
</body>
</html>`;
}

async function fetchOrderRequestNotificationContext(orderId, orderProjectId, designerId) {
    let order = typeof ordersCache !== 'undefined'
        ? ordersCache.find(o => o.id === orderId)
        : null;

    if (!order && orderId) {
        const { data } = await supabaseClient
            .from('salesOrders')
            .select(`orderCode, ${SALES_ORDER_RELATIONS_SELECT}`)
            .eq('id', orderId)
            .maybeSingle();
        order = data;
    }

    let projectName = null;
    if (orderProjectId) {
        const cachedProject = typeof orderProjectsCache !== 'undefined'
            ? orderProjectsCache.find(p => p.id === orderProjectId)
            : null;

        if (cachedProject?.name) {
            projectName = cachedProject.name;
        } else {
            const { data: project } = await supabaseClient
                .from('OrderProject')
                .select('name')
                .eq('id', orderProjectId)
                .maybeSingle();
            projectName = project?.name || null;
        }
    }

    let projetistaName = '-';
    if (designerId) {
        const { data: user } = await supabaseClient
            .from('appUsers')
            .select('name')
            .eq('id', designerId)
            .maybeSingle();
        projetistaName = user?.name || '-';
    }

    return {
        orderCode: order?.orderCode || '-',
        clientName: getOrderClientName(order) || '-',
        consultantName: getOrderConsultantNameFromRecord(order) || '-',
        projectName,
        projetistaName
    };
}

const APPROVAL_EMAIL_TITLE = {
    approval_requested: 'Aprovação Solicitada',
    revision_created: 'Revisão Criada',
    revision_updated: 'Revisão Atualizada',
    revision_started: 'Revisão Iniciada',
    sent_back_to_approval: 'Aprovação Reenviada',
    approved: 'Aprovação Aprovada'
};

function buildApprovalEmailSubject(eventType, orderCode, clientName) {
    const prefix = APPROVAL_EMAIL_TITLE[eventType] || 'Aprovação Atualizada';
    let subject = `${prefix}: Pedido ${orderCode}`;
    if (clientName && clientName !== '-') {
        subject += `, ${clientName}`;
    }
    return subject;
}

function buildApprovalEmailBody(payload) {
    const lines = [
        payload.eventTitle,
        '',
        `Pedido: ${payload.orderCode}`,
    ];

    if (hasOrderProject(payload.projectName)) {
        lines.push(`Projeto: ${payload.projectName}`);
    }

    lines.push(
        `Cliente: ${payload.clientName}`,
        `Consultor: ${payload.consultantName}`,
        `Projetista: ${payload.projetistaName}`,
        `Status: ${payload.status}`,
        `Ação por: ${payload.actedByName} (${payload.actedByRole})`
    );

    if (payload.activities?.length) {
        lines.push('', 'Atividades da revisão');
        payload.activities.forEach((activity, index) => {
            lines.push(
                '',
                `${index + 1}. ${activity.description || '-'}`,
                `   Realizado: ${activity.completed ? 'Sim' : 'Não'}`,
                `   Observação: ${activity.observation || '—'}`
            );
            if (activity.imageUrl) {
                lines.push(`   Imagem: ${activity.imageUrl}`);
            }
        });
    }

    if (payload.approvalNetworkPath) {
        lines.push(`Caminho da rede para aprovação: ${payload.approvalNetworkPath}`);
    }

    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function formatConferenceEmailLabeledValue(label, value) {
    return `${label}: ${value || '—'}`;
}

function buildConferenceEmailLabeledHtml(label, value) {
    return `<div style="margin:0 0 4px;font-size:13px;color:#0f172a;white-space:pre-wrap;">
        <span style="font-weight:700;color:#475569;">${escapeHtml(label)}:</span>
        ${escapeHtml(value || '—')}
    </div>`;
}

function appendConferenceObservationGroupLines(lines, groups, title = 'Observações da conferência') {
    if (!groups?.length) return lines;

    lines.push('', title);
    groups.forEach(project => {
        lines.push('', formatConferenceEmailLabeledValue('Projeto', project.projectName));
        (project.modules || []).forEach(module => {
            lines.push(`  ${formatConferenceEmailLabeledValue('Módulo', module.moduleName)}`);
            (module.observations || []).forEach(observation => {
                lines.push(`    ${formatConferenceEmailLabeledValue('Conferente', observation.text)}`);
                lines.push(`    ${formatConferenceEmailLabeledValue('Classificação', observation.dispositionLabel)}`);
                lines.push(`    ${formatConferenceEmailLabeledValue('Resp. Consultor', observation.consultantResponse)}`);
            });
        });
    });
    return lines;
}

function buildConferenceObservationGroupsHtml(groups, title = 'Observações da conferência') {
    if (!groups?.length) return '';

    const projectRows = groups.map((project, projectIndex) => {
        const moduleRows = (project.modules || []).map(module => {
            const observationRows = (module.observations || []).map(observation => `
                <tr>
                    <td style="padding:6px 12px 10px 40px;vertical-align:top;">
                        ${buildConferenceEmailLabeledHtml('Conferente', observation.text)}
                        ${buildConferenceEmailLabeledHtml('Classificação', observation.dispositionLabel)}
                        ${buildConferenceEmailLabeledHtml('Resp. Consultor', observation.consultantResponse)}
                    </td>
                </tr>
            `).join('');

            return `<tr>
                    <td style="padding:8px 12px 4px 24px;vertical-align:top;">
                        ${buildConferenceEmailLabeledHtml('Módulo', module.moduleName || 'Módulo')}
                    </td>
                </tr>${observationRows}`;
        }).join('');

        const projectBorder = projectIndex === 0 ? '' : 'border-top:1px solid #e2e8f0;';
        return `<tr>
                <td style="padding:10px 12px 6px;background:#f8fafc;${projectBorder}">
                    ${buildConferenceEmailLabeledHtml('Projeto', project.projectName || 'Projeto')}
                </td>
            </tr>${moduleRows}`;
    }).join('');

    return `<div style="margin-top:16px;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(title)}</p>
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          <tbody>${projectRows}</tbody>
        </table>
      </div>`;
}

function appendActivitiesEmailLines(lines, activities, title = 'Atividades') {
    if (!activities?.length) return lines;

    lines.push('', title);
    activities.forEach((activity, index) => {
        lines.push(
            '',
            `${index + 1}. ${activity.description || '-'}`,
            `   Realizado: ${activity.completed ? 'Sim' : 'Não'}`,
            `   Observação: ${activity.observation || '—'}`
        );
        if (activity.imageUrl) {
            lines.push(`   Imagem: ${activity.imageUrl}`);
        }
    });
    return lines;
}

function buildActivityImageEmailHtml(activity) {
    if (!activity?.imageUrl) return '';
    const url = escapeHtml(activity.imageUrl);
    return `<div style="margin-top:6px;font-size:12px;word-break:break-all;">
        <span style="font-weight:700;color:#475569;">Imagem:</span>
        <a href="${url}" style="color:#2563eb;text-decoration:underline;">${url}</a>
    </div>`;
}

function buildActivitiesEmailHtml(activities, title = 'Atividades') {
    if (!activities?.length) return '';

    const rows = activities.map(activity => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top;white-space:pre-wrap;">${escapeHtml(activity.description || '-')}${buildActivityImageEmailHtml(activity)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;text-align:center;vertical-align:middle;white-space:nowrap;">${activity.completed ? '<span style="color:#047857;font-weight:600;">Sim</span>' : '<span style="color:#94a3b8;">Não</span>'}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top;white-space:pre-wrap;">${escapeHtml(activity.observation || '—')}</td>
        </tr>
    `).join('');

    return `<div style="margin-top:16px;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#7c3aed;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(title)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          <thead>
            <tr style="background:#f5f3ff;">
              <th style="padding:8px 12px;text-align:left;font-size:10px;color:#64748b;text-transform:uppercase;">Atividade</th>
              <th style="padding:8px 12px;text-align:center;font-size:10px;color:#64748b;text-transform:uppercase;">Realizado</th>
              <th style="padding:8px 12px;text-align:left;font-size:10px;color:#64748b;text-transform:uppercase;">Observação</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
}

function buildApprovalActivitiesHtml(activities) {
    return buildActivitiesEmailHtml(activities, 'Atividades da Revisão');
}

function buildApprovalEmailHtml(payload) {
    const projectRow = hasOrderProject(payload.projectName)
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projeto</td>
            <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projectName)}</td>
           </tr>`
        : '';

    const networkPathBlock = payload.approvalNetworkPath
        ? `<div style="margin-top:16px;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">Caminho da rede para aprovação</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-family:Consolas,Monaco,monospace;font-size:13px;color:#0f172a;word-break:break-all;">${escapeHtml(payload.approvalNetworkPath)}</div>
           </div>`
        : '';

    const activitiesBlock = buildApprovalActivitiesHtml(payload.activities);

    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,0.06);">
    ${buildEmailBrandHeaderHtml(payload.eventTitle, '#10b981')}
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:120px;">Pedido</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.orderCode)}</td>
        </tr>
        ${projectRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Cliente</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.clientName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Consultor</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.consultantName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projetista</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projetistaName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Status</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.status)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;">Ação por</td>
          <td style="padding:8px 12px;">${escapeHtml(payload.actedByName)} <span style="color:#64748b;">(${escapeHtml(payload.actedByRole)})</span></td>
        </tr>
      </table>
      ${activitiesBlock}
      ${networkPathBlock}
      ${buildEmailNoReplyFooterHtml()}
    </div>
  </div>
</body>
</html>`;
}
function buildRequisicoesPurchaseEmailSubject(purchaseType, clientName, orderCode, subtypeName = '') {
    const tipoLabel = typeof formatCompraTipoLabel === 'function'
        ? formatCompraTipoLabel(purchaseType, subtypeName)
        : (purchaseType || '—');
    const client = clientName || '—';
    const order = orderCode || '—';
    return `Requisição de compra de ${tipoLabel} - ${client} (${order})`;
}

function buildRequisicoesPurchaseEmailBody(payload) {
    const lines = [
        payload.eventTitle,
        '',
        `Pedido: ${payload.orderCode}`
    ];

    if (hasOrderProject(payload.projectName)) {
        lines.push(`Projeto: ${payload.projectName}`);
    }

    lines.push(
        `Cliente: ${payload.clientName}`,
        `Consultor: ${payload.consultantName}`,
        `Projetista: ${payload.projetistaName}`,
        `Tipo: ${payload.purchaseType}`,
        `Motivo: ${payload.reasonName || '—'}`,
        `Observação: ${payload.observation || '—'}`,
        `Ação por: ${payload.actedByName} (${payload.actedByRole})`
    );

    if (payload.attachmentFileName) {
        lines.push(`Arquivo: ${payload.attachmentFileName}`);
    }

    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function buildRequisicoesPurchaseEmailHtml(payload) {
    const projectRow = hasOrderProject(payload.projectName)
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projeto</td>
            <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projectName)}</td>
           </tr>`
        : '';
    const fileRow = payload.attachmentFileName
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Arquivo</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.attachmentFileName)}</td>
           </tr>`
        : '';

    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,0.06);">
    ${buildEmailBrandHeaderHtml(payload.eventTitle, '#f59e0b')}
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:120px;">Pedido</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.orderCode)}</td>
        </tr>
        ${projectRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Cliente</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.clientName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Consultor</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.consultantName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projetista</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projetistaName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Tipo</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.purchaseType)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Motivo</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.reasonName || '—')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Observação</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.observation || '—')}</td>
        </tr>
        ${fileRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;">Ação por</td>
          <td style="padding:8px 12px;">${escapeHtml(payload.actedByName)} <span style="color:#64748b;">(${escapeHtml(payload.actedByRole)})</span></td>
        </tr>
      </table>
      ${buildEmailNoReplyFooterHtml()}
    </div>
  </div>
</body>
</html>`;
}

function buildCompraLiberacaoEmailSubject(purchaseType, clientName, orderCode, subtypeName = '') {
    const tipoLabel = typeof formatCompraTipoLabel === 'function'
        ? formatCompraTipoLabel(purchaseType, subtypeName)
        : (purchaseType || '—');
    const client = clientName || '—';
    const order = orderCode || '—';
    return `Liberação de compra de ${tipoLabel} - ${client} (${order})`;
}

function buildCompraLiberacaoEmailBody(payload) {
    const lines = [
        payload.eventTitle,
        '',
        `Pedido: ${payload.orderCode}`,
    ];

    if (hasOrderProject(payload.projectName)) {
        lines.push(`Projeto: ${payload.projectName}`);
    }

    lines.push(
        `Cliente: ${payload.clientName}`,
        `Consultor: ${payload.consultantName}`,
        `Projetista: ${payload.projetistaName}`,
        `Tipo: ${payload.purchaseType}`,
        `Ação por: ${payload.actedByName} (${payload.actedByRole})`
    );

    if (payload.filePath) {
        lines.push(`Caminho do arquivo na rede: ${payload.filePath}`);
    }

    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function buildCompraLiberacaoEmailHtml(payload) {
    const projectRow = hasOrderProject(payload.projectName)
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projeto</td>
            <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projectName)}</td>
           </tr>`
        : '';

    const caminhoArquivoBlock = payload.filePath
        ? `<div style="margin-top:16px;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">Caminho do arquivo na rede</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-family:Consolas,Monaco,monospace;font-size:13px;color:#0f172a;word-break:break-all;">${escapeHtml(payload.filePath)}</div>
           </div>`
        : '';

    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,0.06);">
    ${buildEmailBrandHeaderHtml(payload.eventTitle, '#f59e0b')}
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:120px;">Pedido</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.orderCode)}</td>
        </tr>
        ${projectRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Cliente</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.clientName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Consultor</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.consultantName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projetista</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projetistaName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Tipo</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.purchaseType)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;">Ação por</td>
          <td style="padding:8px 12px;">${escapeHtml(payload.actedByName)} <span style="color:#64748b;">(${escapeHtml(payload.actedByRole)})</span></td>
        </tr>
      </table>
      ${caminhoArquivoBlock}
      ${buildEmailNoReplyFooterHtml()}
    </div>
  </div>
</body>
</html>`;
}
const PROCESS_EMAIL_TITLE = {
    medicao_realizada: 'Medição Realizada',
    planta_levantada: 'Planta Levantada',
    planta_base_alterada: 'Planta Base Alterada',
    conferencia_enviada: 'Conferência Enviada',
    conferencia_confirmada: 'Conferência Confirmada',
    conferencia_aprovada: 'Conferência Aprovada',
    conferencia_devolvida: 'Conferência Devolvida ao Consultor',
    liberacao_medicao: 'Liberação para Medição',
    projeto_nomeado: 'Projeto Nomeado',
    projeto_tecnico_iniciado: 'Projeto Técnico Iniciado',
    implantacao_enviado_producao: 'Projeto Enviado para Produção',
    aguardando_detalhamento: 'Aguardando Detalhamento',
    detalhamento_projetista_associado: 'Detalhamento Atribuído',
    montagem_externa_finalizada: 'Montagem Externa Finalizada',
    pedido_entregue: 'Pedido Entregue',
    third_party_project_status: 'Projeto de Terceiros — Atualização de Status',
    third_party_designer_assigned: 'Projeto de Terceiros Atribuído',
    technical_reviewer_revision_started: 'Revisão Iniciada',
    technical_reviewer_assigned: 'Revisor técnico associado',
    order_project_descriptive_updated: 'Descritivo do projeto atualizado'
};
function buildProcessEmailSubject(eventType, orderCode, clientName) {
    const prefix = PROCESS_EMAIL_TITLE[eventType] || 'Atualização de Processo';
    let subject = `${prefix}: Pedido ${orderCode || '—'}`;
    if (clientName && clientName !== '-') {
        subject += `, ${clientName}`;
    }
    return subject;
}

function buildProcessEmailBody(payload) {
    const lines = [
        payload.eventTitle,
        '',
        `Pedido: ${payload.orderCode}`,
        `Cliente: ${payload.clientName}`,
        `Consultor: ${payload.consultantName}`
    ];

    if (payload.projetistaName) {
        lines.push(`Projetista: ${payload.projetistaName}`);
    }

    if (payload.projectRows?.length && !payload.observationGroups?.length) {
        lines.push('', payload.projectSectionTitle || 'Projetos');
        payload.projectRows.forEach(row => {
            if (payload.showProjectDetails === false) {
                lines.push(`• ${row.name}`);
                return;
            }
            const details = row.details?.length ? ` (${row.details.join(' · ')})` : '';
            lines.push(`• ${row.name}${details}`);
        });
    }

    (payload.extraFields || []).forEach(field => {
        if (field.value) {
            lines.push('', `${field.label}:`, field.value);
        }
    });

    if (payload.observationGroups?.length) {
        appendConferenceObservationGroupLines(
            lines,
            payload.observationGroups,
            payload.observationGroupsTitle || payload.activitiesTitle || 'Observações da conferência'
        );
    } else {
        appendActivitiesEmailLines(lines, payload.activities, payload.activitiesTitle || 'Atividades');
    }

    lines.push(
        '',
        `Ação por: ${payload.actedByName} (${payload.actedByRole})`
    );

    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function buildProcessProjectRowsHtml(projectRows, title = 'Projetos', showProjectDetails = true) {
    if (!projectRows?.length) return '';

    const rows = projectRows.map(row => {
        if (!showProjectDetails) {
            return `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(row.name)}</td>
        </tr>`;
        }
        return `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(row.name)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(row.details?.join(' · ') || '—')}</td>
        </tr>`;
    }).join('');

    const header = showProjectDetails
        ? `<tr style="background:#f0fdfa;">
              <th style="padding:8px 12px;text-align:left;font-size:10px;color:#64748b;text-transform:uppercase;">Projeto</th>
              <th style="padding:8px 12px;text-align:left;font-size:10px;color:#64748b;text-transform:uppercase;">Detalhes</th>
            </tr>`
        : `<tr style="background:#f0fdfa;">
              <th style="padding:8px 12px;text-align:left;font-size:10px;color:#64748b;text-transform:uppercase;">Projeto</th>
            </tr>`;

    return `<div style="margin-top:16px;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#0d9488;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(title)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          <thead>${header}</thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
}

function buildProcessExtraFieldsHtml(extraFields = []) {
    return extraFields
        .filter(field => field.value)
        .map(field => `
        <div style="margin-top:16px;">
            <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">${escapeHtml(field.label)}</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-size:14px;color:#0f172a;white-space:pre-wrap;word-break:break-word;">${escapeHtml(field.value)}</div>
        </div>`)
        .join('');
}

function buildProcessEmailHtml(payload) {
    const projetistaRow = payload.projetistaName
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Projetista</td>
            <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.projetistaName)}</td>
           </tr>`
        : '';

    const accentColor = payload.accentColor || '#0d9488';

    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,0.06);">
    ${buildEmailBrandHeaderHtml(payload.eventTitle, accentColor)}
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:120px;">Pedido</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.orderCode)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Cliente</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.clientName)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Consultor</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.consultantName)}</td>
        </tr>
        ${projetistaRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;">Ação por</td>
          <td style="padding:8px 12px;">${escapeHtml(payload.actedByName)} <span style="color:#64748b;">(${escapeHtml(payload.actedByRole)})</span></td>
        </tr>
      </table>
      ${payload.observationGroups?.length
          ? ''
          : buildProcessProjectRowsHtml(payload.projectRows, payload.projectSectionTitle, payload.showProjectDetails !== false)}
      ${buildProcessExtraFieldsHtml(payload.extraFields)}
      ${payload.observationGroups?.length
          ? buildConferenceObservationGroupsHtml(
              payload.observationGroups,
              payload.observationGroupsTitle || payload.activitiesTitle || 'Observações da conferência'
          )
          : buildActivitiesEmailHtml(payload.activities, payload.activitiesTitle || 'Atividades')}
      ${buildEmailNoReplyFooterHtml()}
    </div>
  </div>
</body>
</html>`;
}

function buildWpsItemRegistrationEmailSubject(actionLabel, requestId) {
    const id = requestId ? `#${requestId}` : '';
    return `Cadastro Item WPS — ${actionLabel} ${id}`.trim();
}

function buildWpsItemRegistrationEmailBody(payload) {
    const lines = [
        payload.eventTitle,
        '',
        `Solicitação: #${payload.requestId || '—'}`,
        `Tipo: ${payload.typeName || '—'}`,
        `Descritivo: ${payload.description || '—'}`,
        `Solicitante: ${payload.createdByName || '—'}`
    ];

    if (payload.wpsCode) {
        lines.push(`Código WPS: ${payload.wpsCode}`);
    }

    lines.push(
        '',
        `Ação por: ${payload.actedByName || '—'} (${payload.actedByRole || '—'})`,
        '',
        'Acesse Pendências → Compras → Cadastro Item WPS para tratar a solicitação.'
    );

    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function buildWpsItemRegistrationEmailHtml(payload) {
    const wpsCodeRow = payload.wpsCode
        ? `<tr>
            <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Código WPS</td>
            <td style="padding:8px 12px;font-family:monospace;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.wpsCode)}</td>
        </tr>`
        : '';

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:system-ui,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    ${buildEmailBrandHeaderHtml(payload.eventTitle, '#6366f1')}
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;width:140px;">Solicitação</td>
          <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">#${escapeHtml(String(payload.requestId || '—'))}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Tipo</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.typeName || '—')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;vertical-align:top;">Descritivo</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;white-space:pre-wrap;">${escapeHtml(payload.description || '—')}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px;color:#64748b;border-bottom:1px solid #e2e8f0;">Solicitante</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.createdByName || '—')}</td>
        </tr>
        ${wpsCodeRow}
        <tr>
          <td style="padding:8px 12px;color:#64748b;">Ação por</td>
          <td style="padding:8px 12px;">${escapeHtml(payload.actedByName || '—')} <span style="color:#64748b;">(${escapeHtml(payload.actedByRole || '—')})</span></td>
        </tr>
      </table>
      ${buildEmailNoReplyFooterHtml()}
    </div>
  </div>
</body>
</html>`;
}

function buildWpsItemRegistrationRegisteredEmailBody(payload) {
    const lines = [
        payload.eventTitle,
        '',
        `Solicitação: #${payload.requestId || '—'}`,
        `Tipo: ${payload.typeName || '—'}`,
        `Descritivo: ${payload.description || '—'}`,
        `Código WPS: ${payload.wpsCode || '—'}`,
        '',
        `Cadastrado por: ${payload.actedByName || '—'} (${payload.actedByRole || '—'})`
    ];
    return appendEmailNoReplyFooterText(lines.join('\n'));
}

function buildWpsItemRegistrationRegisteredEmailHtml(payload) {
    return buildWpsItemRegistrationEmailHtml({
        ...payload,
        wpsCode: payload.wpsCode || '—'
    });
}
