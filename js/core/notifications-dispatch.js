const EMAIL_SEND_MAX_ATTEMPTS = 1;
const EMAIL_DEDUP_WINDOW_MS = 15000;
const recentEmailSendKeys = new Map();

function isGoogleAppsScriptConfigured() {
    return Boolean(GOOGLE_APPS_SCRIPT_URL && NOTIFICATION_SCRIPT_SECRET);
}

function buildEmailDedupKey(payload) {
    return [
        payload?.to_email || '',
        payload?.cc_email || '',
        payload?.subject || ''
    ].join('\u0001');
}

function isDuplicateEmailSend(payload) {
    const key = buildEmailDedupKey(payload);
    const lastSentAt = recentEmailSendKeys.get(key);
    if (!lastSentAt) return false;
    return Date.now() - lastSentAt < EMAIL_DEDUP_WINDOW_MS;
}

function registerEmailSend(payload) {
    recentEmailSendKeys.set(buildEmailDedupKey(payload), Date.now());
}

function buildEmailErrorLogPayload(payload, meta = {}) {
    return {
        subject: payload?.subject || null,
        to_email: payload?.to_email || null,
        cc_email: payload?.cc_email || null,
        attemptCount: meta.attemptCount || EMAIL_SEND_MAX_ATTEMPTS,
        ...(meta.extra && typeof meta.extra === 'object' ? meta.extra : {})
    };
}

const GOOGLE_APPS_SCRIPT_EMAIL_TIMEOUT_MS = 25000;

async function executeEmailFetch(payload) {
    // mode no-cors: não há confirmação de entrega; timeout evita overlay preso se a URL do Web App cair.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GOOGLE_APPS_SCRIPT_EMAIL_TIMEOUT_MS);

    try {
        await fetch(GOOGLE_APPS_SCRIPT_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                secret: NOTIFICATION_SCRIPT_SECRET,
                to_email: payload.to_email,
                from_name: payload.from_name,
                reply_to: payload.reply_to,
                subject: payload.subject,
                message_body: payload.message_body,
                message_html: payload.message_html,
                cc_email: payload.cc_email || ''
            }),
            signal: controller.signal
        });
    } catch (error) {
        if (error?.name === 'AbortError') {
            throw new Error(
                'Tempo esgotado ao contactar o Google Apps Script para e-mail. Verifique GOOGLE_APPS_SCRIPT_URL em js/core/config.js.'
            );
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}

async function deliverEmailWithRetries(payload, meta = {}) {
    if (isDuplicateEmailSend(payload)) {
        console.info('sendEmailViaGoogleAppsScript: envio duplicado ignorado', payload?.subject || '');
        return;
    }

    registerEmailSend(payload);

    let lastError = null;

    for (let attempt = 1; attempt <= EMAIL_SEND_MAX_ATTEMPTS; attempt += 1) {
        try {
            await executeEmailFetch(payload);
            return;
        } catch (error) {
            lastError = error;
            console.warn(`sendEmailViaGoogleAppsScript: tentativa ${attempt}/${EMAIL_SEND_MAX_ATTEMPTS} falhou`, error);
        }
    }

    const message = lastError?.message
        || String(lastError || 'Falha ao enviar e-mail');

    if (typeof logAppError === 'function') {
        await logAppError({
            source: APP_ERROR_SOURCES?.EMAIL || 'email',
            message,
            context: meta.context || payload?.subject || 'email',
            payload: buildEmailErrorLogPayload(payload, {
                ...meta,
                attemptCount: EMAIL_SEND_MAX_ATTEMPTS
            }),
            error: lastError
        });
    }
}

function parseEmailAddressList(text) {
    return String(text || '')
        .split(/[,;]+/)
        .map(entry => entry.trim().toLowerCase())
        .filter(Boolean);
}

function mergeEmailCcField(existingCc, extraEmails = []) {
    const merged = new Set(parseEmailAddressList(existingCc));
    extraEmails.forEach(email => {
        const normalized = String(email || '').trim().toLowerCase();
        if (normalized) merged.add(normalized);
    });
    return [...merged].join(', ');
}

async function resolveActorForEmailCopy(meta = {}) {
    const actorId = Number(meta.actorUserId ?? currentUser?.id);
    if (!actorId) return null;

    if (Number(currentUser?.id) === actorId && currentUser?.email) {
        if (currentUser.receiveEmailCopy !== undefined) {
            return currentUser;
        }
    }

    if (!supabaseClient) return null;

    let { data, error } = await supabaseClient
        .from('appUsers')
        .select('id, email, receiveEmailCopy')
        .eq('id', actorId)
        .maybeSingle();

    if (error?.message?.includes('receiveEmailCopy')) {
        ({ data, error } = await supabaseClient
            .from('appUsers')
            .select('id, email')
            .eq('id', actorId)
            .maybeSingle());
        if (data) data.receiveEmailCopy = false;
    }

    if (error || !data) return null;
    return typeof normalizeAppUserProfile === 'function' ? normalizeAppUserProfile(data) : data;
}

async function appendActorEmailCopyCc(payload, meta = {}) {
    const actor = await resolveActorForEmailCopy(meta);
    if (!actor?.receiveEmailCopy || !actor.email) return payload;

    const actorEmail = String(actor.email).trim();
    const actorNormalized = actorEmail.toLowerCase();
    const toList = parseEmailAddressList(payload?.to_email);
    const ccList = parseEmailAddressList(payload?.cc_email);

    if (toList.includes(actorNormalized) || ccList.includes(actorNormalized)) {
        return payload;
    }

    return {
        ...payload,
        cc_email: mergeEmailCcField(payload?.cc_email, [actorEmail])
    };
}

async function sendEmailViaGoogleAppsScript(payload, meta = {}) {
    const withActorCopy = await appendActorEmailCopyCc(payload, meta);
    return deliverEmailWithRetries(withActorCopy, meta);
}

const REVISION_EMAIL_IMAGE_URL_TTL = 60 * 60 * 24 * 7;

function getRevisionAttachmentBucketForPath(storagePath) {
    if (String(storagePath || '').includes('/third-party/')) {
        return typeof THIRD_PARTY_REVISION_ATTACHMENTS_BUCKET !== 'undefined'
            ? THIRD_PARTY_REVISION_ATTACHMENTS_BUCKET
            : 'third-party-revision-attachments';
    }
    return typeof REVISION_ACTIVITY_ATTACHMENTS_BUCKET !== 'undefined'
        ? REVISION_ACTIVITY_ATTACHMENTS_BUCKET
        : 'commercial-revision-attachments';
}

function getInMemoryRevisionAttachment(activity) {
    const keys = [activity?.id, activity?.rowId].filter(Boolean).map(String);
    for (const key of keys) {
        if (typeof revisionActivityAttachmentExisting !== 'undefined') {
            const existing = revisionActivityAttachmentExisting.get(key);
            if (existing?.storagePath || existing?.driveFileId || existing?.url) return existing;
        }
        if (typeof thirdPartyRevisionAttachmentExisting !== 'undefined') {
            const existing = thirdPartyRevisionAttachmentExisting.get(key);
            if (existing?.storagePath || existing?.driveFileId || existing?.url) return existing;
        }
    }
    return activity?.attachment || null;
}

function resolveRevisionAttachmentImageUrlForEmail(attachment) {
    if (!attachment) return null;
    if (attachment.driveFileId || attachment.entityType === 'RevisionActivity') {
        if (typeof resolveDriveFileDownloadUrl === 'function') {
            return resolveDriveFileDownloadUrl(attachment) || null;
        }
        return attachment.url || null;
    }
    return null;
}

async function signRevisionAttachmentUrlForEmail(storagePath) {
    if (!storagePath) return null;
    const { data, error } = await supabaseClient.storage
        .from(getRevisionAttachmentBucketForPath(storagePath))
        .createSignedUrl(storagePath, REVISION_EMAIL_IMAGE_URL_TTL);
    if (error) {
        console.warn('signRevisionAttachmentUrlForEmail:', error);
        return null;
    }
    return data?.signedUrl || null;
}

async function enrichRevisionActivitiesForEmail(activities = []) {
    if (!activities?.length) return activities || [];

    const ids = activities.map(activity => Number(activity.id)).filter(Boolean);
    let byActivity = {};
    if (ids.length && typeof fetchRevisionActivityAttachmentsByActivityIds === 'function') {
        byActivity = await fetchRevisionActivityAttachmentsByActivityIds(ids);
    }

    return Promise.all(activities.map(async activity => {
        if (activity.imageUrl) return activity;
        const attachment = (activity.id ? byActivity[String(activity.id)] : null)
            || getInMemoryRevisionAttachment(activity);
        const driveUrl = resolveRevisionAttachmentImageUrlForEmail(attachment);
        if (driveUrl) {
            return { ...activity, imageUrl: driveUrl };
        }
        const storagePath = attachment?.storagePath || null;
        if (!storagePath) return activity;
        const imageUrl = await signRevisionAttachmentUrlForEmail(storagePath);
        return imageUrl ? { ...activity, imageUrl } : activity;
    }));
}

async function notifyApprovalEmail(eventType, approval, options = {}) {
    if (!NOTIFICATIONS_ENABLED || !approval) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyApprovalEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const context = await fetchApprovalNotificationContext(approval);
        const eventTitle = APPROVAL_EMAIL_TITLE[eventType] || 'Aprovação Atualizada';
        let approvalNetworkPath = '';

        if (eventType === 'approval_requested' && approval.orderProjectId) {
            approvalNetworkPath = await fetchProjectApprovalNetworkPath(approval.orderProjectId);
        }

        const payload = {
            eventType,
            eventTitle,
            orderCode: context.orderCode,
            projectName: context.projectName,
            clientName: context.clientName,
            consultantName: context.consultantName,
            projetistaName: context.projetistaName,
            status: getApprovalStatusLabel(approval.status),
            actedByName: currentUser?.name || '-',
            actedByRole: currentUser?.role || '-',
            activities: await enrichRevisionActivitiesForEmail(options.activities || []),
            approvalNetworkPath
        };

        const subject = buildApprovalEmailSubject(
            eventType,
            payload.orderCode,
            payload.clientName
        );
        const body = buildApprovalEmailBody(payload);
        const html = buildApprovalEmailHtml(payload);
        const toEmail = await resolveApprovalNotificationToEmail(eventType, approval);

        await sendEmailViaGoogleAppsScript({
            to_email: toEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html,
            cc_email: getApprovalCcEmailsPayload()
        });
    } catch (err) {
        console.warn('notifyApprovalEmail:', err);
    }
}

async function notifyOrderRequestEmail(eventType, requestData) {
    if (!NOTIFICATIONS_ENABLED || !requestData) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyOrderRequestEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const context = await fetchOrderRequestNotificationContext(
            requestData.orderId,
            requestData.orderProjectId,
            requestData.designerId
        );

        const eventLabel = eventType === 'created' ? 'Criada' : 'Respondida';
        const payload = {
            eventType,
            eventLabel,
            orderCode: context.orderCode,
            projectName: context.projectName,
            clientName: context.clientName,
            consultantName: context.consultantName,
            projetistaName: context.projetistaName,
            requestProfile: requestData.requestProfile || 'Projetista',
            requestType: requestData.requestType || REQUEST_TYPE_PROJECT,
            requestText: requestData.designerRequest || requestData.requestText || '',
            commercialResponse: requestData.commercialResponse || '',
            designerResponse: requestData.designerResponse || '',
            status: normalizeRequestStatus(requestData),
            actedByName: currentUser?.name || '-',
            actedByRole: currentUser?.role || '-',
            activities: requestData.activities || null
        };

        const subject = buildOrderRequestEmailSubject(
            eventType,
            payload.orderCode,
            payload.clientName,
            requestData.requestType
        );
        const body = buildOrderRequestEmailBody(payload);
        const html = buildOrderRequestEmailHtml(payload);
        const toEmail = NOTIFICATION_TEST_MODE ? NOTIFICATION_TEST_EMAIL : NOTIFICATION_TEST_EMAIL;

        await sendEmailViaGoogleAppsScript({
            to_email: toEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html,
            cc_email: getRequestCcEmailsPayload()
        });
    } catch (err) {
        console.warn('notifyOrderRequestEmail:', err);
    }
}

async function notifyRequisicoesPurchaseEmail(details = {}) {
    if (!NOTIFICATIONS_ENABLED) return;
    if (!details.orderProjectId && !details.assistanceRequestId) return;

    if (typeof notifyMatrixRequisicoesPurchaseToCompras === 'function') {
        try {
            await notifyMatrixRequisicoesPurchaseToCompras(details);
        } catch (err) {
            console.warn('notifyRequisicoesPurchaseEmail (Matrix):', err);
        }
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyRequisicoesPurchaseEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const [context, recipients] = await Promise.all([
            details.orderProjectId
                ? fetchCompraLiberacaoNotificationContext(details.orderProjectId)
                : Promise.resolve({
                    orderCode: details.orderCode || '—',
                    clientName: details.clientName || '—',
                    projectName: details.projectName || '—',
                    consultantName: '—',
                    projetistaName: '—'
                }),
            fetchActiveComprasRecipientEmails()
        ]);
        const subtypeName = details.subtypeName || '';
        const purchaseType = details.purchaseType || '—';
        const tipoLabel = typeof formatCompraTipoLabel === 'function'
            ? formatCompraTipoLabel(purchaseType, subtypeName)
            : purchaseType;
        const payload = {
            eventTitle: 'Requisição de Compra',
            orderCode: context.orderCode || '—',
            projectName: details.projectName || context.projectName || '—',
            clientName: context.clientName || '—',
            consultantName: context.consultantName || '—',
            projetistaName: context.projetistaName || '—',
            purchaseType: tipoLabel,
            reasonName: details.reasonName || '',
            observation: details.observation || '',
            attachmentFileName: details.attachmentFileName || '',
            actedByName: currentUser?.name || '—',
            actedByRole: currentUser?.role || '—'
        };

        await sendEmailViaGoogleAppsScript({
            to_email: recipients.join(', '),
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject: buildRequisicoesPurchaseEmailSubject(
                purchaseType,
                payload.clientName,
                payload.orderCode,
                subtypeName
            ),
            message_body: buildRequisicoesPurchaseEmailBody(payload),
            message_html: buildRequisicoesPurchaseEmailHtml(payload)
        }, { context: 'requisicoes-purchase' });
    } catch (err) {
        console.warn('notifyRequisicoesPurchaseEmail:', err);
    }
}

async function buildCompraMedicaoNotificationPayload(details = {}) {
    const context = details.orderProjectId && typeof fetchCompraLiberacaoNotificationContext === 'function'
        ? await fetchCompraLiberacaoNotificationContext(details.orderProjectId)
        : {
            orderCode: details.orderCode || '—',
            clientName: details.clientName || '—',
            projectName: details.projectName || '—',
            consultantName: '—',
            projetistaName: '—'
        };

    const subtypeName = details.subtypeName || '';
    const purchaseType = details.purchaseType || '—';
    const tipoLabel = typeof formatCompraTipoLabel === 'function'
        ? formatCompraTipoLabel(purchaseType, subtypeName)
        : purchaseType;

    return {
        purchaseId: details.purchaseId || details.id,
        orderProjectId: details.orderProjectId,
        orderCode: details.orderCode || context.orderCode,
        clientName: details.clientName || context.clientName,
        projectName: details.projectName || context.projectName,
        purchaseType,
        subtypeName,
        tipoLabel,
        reasonName: details.reasonName || '',
        status: details.status || '',
        observation: details.observation || details.note || '',
        consultantName: context.consultantName || '—',
        projetistaName: context.projetistaName || '—'
    };
}

async function notifyCompraMedicaoLiberadaToCompras(details = {}) {
    if (!NOTIFICATIONS_ENABLED) return;
    if (!details.purchaseId && !details.id && !details.orderProjectId) return;

    try {
        const payload = await buildCompraMedicaoNotificationPayload(details);

        if (typeof notifyMatrixCompraMedicaoLiberadaToCompras === 'function') {
            await notifyMatrixCompraMedicaoLiberadaToCompras(payload);
        }

        if (!isGoogleAppsScriptConfigured()) {
            console.info('notifyCompraMedicaoLiberadaToCompras: Google Apps Script não configurado em js/core/config.js');
            return;
        }

        const recipients = await fetchActiveComprasRecipientEmails();
        const emailPayload = {
            eventTitle: 'Medição liberada — requisição de compra',
            orderCode: payload.orderCode,
            projectName: payload.projectName,
            clientName: payload.clientName,
            consultantName: payload.consultantName,
            projetistaName: payload.projetistaName,
            purchaseType: payload.tipoLabel,
            reasonName: payload.reasonName,
            observation: payload.status
                ? `Novo status: ${payload.status}`
                : (payload.observation || '—'),
            actedByName: currentUser?.name || '—',
            actedByRole: currentUser?.role || '—'
        };

        await sendEmailViaGoogleAppsScript({
            to_email: recipients.join(', '),
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject: `Medição liberada — compra de ${payload.tipoLabel} - ${payload.clientName} (${payload.orderCode})`,
            message_body: buildRequisicoesPurchaseEmailBody(emailPayload),
            message_html: buildRequisicoesPurchaseEmailHtml(emailPayload)
        }, { context: 'compra-medicao-liberada' });
    } catch (err) {
        console.warn('notifyCompraMedicaoLiberadaToCompras:', err);
    }
}

async function notifyCompraAguardandoLibMedicaoToCoordenacao(details = {}) {
    if (!NOTIFICATIONS_ENABLED) return;
    if (!details.purchaseId && !details.id && !details.orderProjectId) return;

    try {
        const payload = await buildCompraMedicaoNotificationPayload(details);

        if (typeof notifyMatrixCompraAguardandoLibMedicaoToCoordenacao === 'function') {
            await notifyMatrixCompraAguardandoLibMedicaoToCoordenacao(payload);
        }

        if (!isGoogleAppsScriptConfigured()) {
            console.info('notifyCompraAguardandoLibMedicaoToCoordenacao: Google Apps Script não configurado em js/core/config.js');
            return;
        }

        const recipients = await fetchActiveGestorProjetosRecipientEmails();
        if (!recipients.length) return;

        const emailPayload = {
            eventTitle: 'Aguardando liberação de medição — requisição de compra',
            orderCode: payload.orderCode,
            projectName: payload.projectName,
            clientName: payload.clientName,
            consultantName: payload.consultantName,
            projetistaName: payload.projetistaName,
            purchaseType: payload.tipoLabel,
            reasonName: payload.reasonName,
            observation: payload.status
                ? `Status: ${payload.status}`
                : (payload.observation || '—'),
            actedByName: currentUser?.name || '—',
            actedByRole: currentUser?.role || '—'
        };

        await sendEmailViaGoogleAppsScript({
            to_email: recipients.join(', '),
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject: `Aguardando liberação de medição — ${payload.clientName} (${payload.orderCode})`,
            message_body: buildRequisicoesPurchaseEmailBody(emailPayload),
            message_html: buildRequisicoesPurchaseEmailHtml(emailPayload)
        }, { context: 'compra-aguardando-lib-medicao' });
    } catch (err) {
        console.warn('notifyCompraAguardandoLibMedicaoToCoordenacao:', err);
    }
}

async function notifyCompraLiberacaoEmails(options = {}) {
    const { items = [], formValues = {}, orderProjectId } = options;
    if (!NOTIFICATIONS_ENABLED || !items.length || !orderProjectId) return;

    if (typeof notifyMatrixCompraLiberacaoToCompras === 'function') {
        try {
            await notifyMatrixCompraLiberacaoToCompras({ items, orderProjectId, formValues });
        } catch (err) {
            console.warn('notifyCompraLiberacaoEmails (Matrix):', err);
        }
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyCompraLiberacaoEmails: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const [context, recipients] = await Promise.all([
            fetchCompraLiberacaoNotificationContext(orderProjectId),
            fetchActiveComprasRecipientEmails()
        ]);
        const toEmail = recipients.join(', ');

        for (const item of items) {
            const subtypeName = item.thirdPartySubtype?.name || item.subtypeName || '';
            const tipoLabel = typeof formatCompraTipoLabel === 'function'
                ? formatCompraTipoLabel(item.purchaseType || item.purchaseType, subtypeName)
                : (item.purchaseType || item.purchaseType || '—');
            const filePath = item.folderPath || item.path || '';
            const payload = {
                eventTitle: 'Liberação de Compra',
                orderCode: context.orderCode || '—',
                projectName: context.projectName || activeImplantacaoProjectName || '—',
                clientName: context.clientName || '—',
                consultantName: context.consultantName || '—',
                projetistaName: context.projetistaName || '—',
                purchaseType: tipoLabel,
                actedByName: currentUser?.name || '—',
                actedByRole: currentUser?.role || '—',
                filePath
            };

            const subject = buildCompraLiberacaoEmailSubject(
                item.purchaseType || item.purchaseType,
                payload.clientName,
                payload.orderCode,
                subtypeName
            );
            const body = buildCompraLiberacaoEmailBody(payload);
            const html = buildCompraLiberacaoEmailHtml(payload);

            await sendEmailViaGoogleAppsScript({
                to_email: toEmail,
                from_name: NOTIFICATION_FROM_NAME,
                reply_to: NOTIFICATION_FROM_EMAIL,
                subject,
                message_body: body,
                message_html: html
            });
        }
    } catch (err) {
        console.warn('notifyCompraLiberacaoEmails:', err);
    }
}
async function buildProcessNotificationPayload(eventType, options = {}) {
    const context = await fetchOrderRequestNotificationContext(
        options.orderId,
        options.orderProjectIds?.[0] || null,
        options.designerId || null
    );

    const projectNamesMap = await resolveOrderProjectNames(options.orderProjectIds || []);
    const projectRows = (options.orderProjectIds || []).map(orderProjectId => {
        const name = projectNamesMap[orderProjectId] || `Projeto ${orderProjectId}`;
        const details = typeof options.buildProjectDetails === 'function'
            ? options.buildProjectDetails(orderProjectId, name)
            : [];
        return { name, details: details.filter(Boolean) };
    });

    return {
        eventType,
        eventTitle: PROCESS_EMAIL_TITLE[eventType] || 'Atualização de Processo',
        orderCode: context.orderCode,
        clientName: context.clientName,
        consultantName: context.consultantName,
        projetistaName: options.includeProjetista ? context.projetistaName : null,
        projectRows,
        projectSectionTitle: options.projectSectionTitle || 'Projetos',
        showProjectDetails: options.showProjectDetails !== false,
        extraFields: options.extraFields || [],
        activities: options.activities || null,
        activitiesTitle: options.activitiesTitle || 'Atividades',
        observationGroups: options.observationGroups || null,
        observationGroupsTitle: options.observationGroupsTitle || 'Observações da conferência',
        accentColor: options.accentColor || '#0d9488',
        actedByName: currentUser?.name || '—',
        actedByRole: currentUser?.role || '—'
    };
}

async function sendProcessNotificationEmail(eventType, options = {}) {
    if (!NOTIFICATIONS_ENABLED) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('sendProcessNotificationEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    const payload = await buildProcessNotificationPayload(eventType, options);
    const subject = buildProcessEmailSubject(eventType, payload.orderCode, payload.clientName);
    const body = buildProcessEmailBody(payload);
    const html = buildProcessEmailHtml(payload);

    let toEmail = NOTIFICATION_TEST_EMAIL;
    let ccEmail = '';

    if (options.recipientMode === 'gestores') {
        const gestores = await fetchActiveGestoresRecipientEmails();
        toEmail = gestores.join(', ');
    } else if (options.recipientMode === 'consultor_and_gestores') {
        if (NOTIFICATION_TEST_MODE) {
            toEmail = NOTIFICATION_TEST_EMAIL;
        } else {
            const [consultorEmail, gestores] = await Promise.all([
                fetchConsultorEmailForOrder(options.orderId),
                fetchActiveGestoresRecipientEmails()
            ]);
            toEmail = consultorEmail;
            ccEmail = uniqueEmails(gestores.filter(email => email !== consultorEmail)).join(', ');
        }
    } else if (options.recipientMode === 'consultor') {
        if (NOTIFICATION_TEST_MODE) {
            toEmail = NOTIFICATION_TEST_EMAIL;
        } else {
            toEmail = await fetchConsultorEmailForOrder(options.orderId);
        }
    } else if (options.recipientEmails?.length) {
        toEmail = uniqueEmails(options.recipientEmails).join(', ');
    }

    await sendEmailViaGoogleAppsScript({
        to_email: toEmail,
        from_name: NOTIFICATION_FROM_NAME,
        reply_to: NOTIFICATION_FROM_EMAIL,
        subject,
        message_body: body,
        message_html: html,
        cc_email: ccEmail
    });
}

async function notifyOrderProjectStatusChangeEmail(options = {}) {
    const {
        statusName,
        orderId,
        orderProjectIds = [],
        designerId = null,
        extraFields = [],
        activities = null,
        activitiesTitle = 'Atividades',
        observationGroups = null,
        observationGroupsTitle = 'Observações da conferência',
        buildProjectDetails = null,
        projectSectionTitle = 'Projetos',
        showProjectDetails = true,
        accentColor = '#0d9488',
        includeProjetista = null
    } = options;

    if (!NOTIFICATIONS_ENABLED || !statusName || !orderId || !orderProjectIds.length) return;
    if (!hasOrderProjectStatusEmailRule(statusName)) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyOrderProjectStatusChangeEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const roles = [...new Set([
            ...getOrderProjectStatusEmailRoles(statusName),
            ...(options.extraRoles || [])
        ])];
        const recipientEmails = await fetchEmailsForProjectStatusRoles(roles, { orderId, designerId });
        if (!recipientEmails.length) {
            console.warn('notifyOrderProjectStatusChangeEmail: sem destinatários', { statusName, roles, orderId });
            return;
        }

        if (NOTIFICATION_TEST_MODE) {
            console.info('notifyOrderProjectStatusChangeEmail: modo teste →', NOTIFICATION_TEST_EMAIL, statusName);
        }

        const shouldIncludeProjetista = includeProjetista != null
            ? includeProjetista
            : roles.includes(PROJECT_STATUS_RECIPIENT_ROLE.PROJETISTA);

        const emailActivities = await enrichRevisionActivitiesForEmail(activities || []);

        const payload = await buildProcessNotificationPayload('project_status_change', {
            orderId,
            orderProjectIds,
            designerId,
            includeProjetista: shouldIncludeProjetista,
            extraFields,
            activities: emailActivities,
            activitiesTitle,
            observationGroups,
            observationGroupsTitle,
            buildProjectDetails,
            projectSectionTitle,
            showProjectDetails,
            accentColor
        });
        payload.eventTitle = statusName;

        const subject = buildProjectStatusEmailSubject(statusName, payload.orderCode, payload.clientName);
        const body = buildProcessEmailBody(payload);
        const html = buildProcessEmailHtml(payload);

        await sendEmailViaGoogleAppsScript({
            to_email: recipientEmails.join(', '),
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html
        });
    } catch (err) {
        console.warn('notifyOrderProjectStatusChangeEmail:', err);
    }
}

window.notifyOrderProjectStatusChangeEmail = notifyOrderProjectStatusChangeEmail;

async function notifyOrderProjectDescriptiveUpdatedEmail(options = {}) {
    const designerId = Number(options.designerId);
    const orderId = Number(options.orderId);
    const orderProjectId = Number(options.orderProjectId);
    if (!NOTIFICATIONS_ENABLED || !designerId || !orderId || !orderProjectId) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyOrderProjectDescriptiveUpdatedEmail: Google Apps Script não configurado.');
        return;
    }

    try {
        const recipientEmail = await fetchDesignerEmailById(designerId);
        if (!recipientEmail) return;

        const payload = await buildProcessNotificationPayload('order_project_descriptive_updated', {
            orderId,
            orderProjectIds: [orderProjectId],
            designerId,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto',
            accentColor: '#0f766e',
            extraFields: [
                { label: 'Alteração', value: 'O descritivo comercial do projeto foi atualizado. Confira no FGP (Pedido → lista de projetos → Descritivo).' }
            ]
        });

        const subject = buildProjectStatusEmailSubject(
            'Descritivo atualizado',
            payload.orderCode,
            payload.clientName
        );
        const body = buildProcessEmailBody(payload);
        const html = buildProcessEmailHtml(payload);

        await sendEmailViaGoogleAppsScript({
            to_email: recipientEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html
        });
    } catch (err) {
        console.warn('notifyOrderProjectDescriptiveUpdatedEmail:', err);
    }
}

window.notifyOrderProjectDescriptiveUpdatedEmail = notifyOrderProjectDescriptiveUpdatedEmail;

async function notifyDesignerAssignedToProjectEmail(options = {}) {
    const { orderId, orderProjectIds = [], designerId = null } = options;
    if (!NOTIFICATIONS_ENABLED || !orderId || !orderProjectIds.length || !designerId) return;

    if (typeof notifyMatrixDesignerAssignedToProject === 'function') {
        try {
            await notifyMatrixDesignerAssignedToProject(options);
        } catch (matrixErr) {
            console.warn('notifyDesignerAssignedToProjectEmail (Matrix):', matrixErr);
        }
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyDesignerAssignedToProjectEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmail = await fetchDesignerEmailById(designerId);
        if (!recipientEmail) return;

        const payload = await buildProcessNotificationPayload('designer_assigned', {
            orderId,
            orderProjectIds,
            designerId,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto atribuído',
            accentColor: '#7c3aed'
        });

        const subject = buildProjectStatusEmailSubject('Projetista associado', payload.orderCode, payload.clientName);
        const body = buildProcessEmailBody(payload);
        const html = buildProcessEmailHtml(payload);

        await sendEmailViaGoogleAppsScript({
            to_email: recipientEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html
        });
    } catch (err) {
        console.warn('notifyDesignerAssignedToProjectEmail:', err);
    }
}

window.notifyDesignerAssignedToProjectEmail = notifyDesignerAssignedToProjectEmail;

async function notifyTechnicalReviewerAssignedToDesignerEmail(options = {}) {
    const {
        orderId,
        orderProjectIds = [],
        designerId = null,
        reviewerId = null,
        reviewerName = null
    } = options;
    if (!NOTIFICATIONS_ENABLED || !orderId || !orderProjectIds.length) return;

    if (typeof notifyMatrixTechnicalReviewerAssignedToProject === 'function') {
        try {
            await notifyMatrixTechnicalReviewerAssignedToProject({
                orderId,
                orderProjectIds,
                designerId,
                reviewerId,
                reviewerName
            });
        } catch (matrixErr) {
            console.warn('notifyTechnicalReviewerAssignedToDesignerEmail (Matrix):', matrixErr);
        }
    }

    if (!designerId) {
        console.warn('notifyTechnicalReviewerAssignedToDesignerEmail: projeto sem projetista associado');
        return;
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyTechnicalReviewerAssignedToDesignerEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmail = await fetchDesignerEmailById(designerId);
        if (!recipientEmail) return;

        const resolvedReviewerName = reviewerName
            || (reviewerId && typeof fetchAppUserDisplayNameById === 'function'
                ? await fetchAppUserDisplayNameById(reviewerId)
                : null)
            || '—';

        const payload = await buildProcessNotificationPayload('technical_reviewer_assigned', {
            orderId,
            orderProjectIds,
            designerId,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto',
            accentColor: '#0d9488',
            extraFields: [
                { label: 'Revisor técnico', value: resolvedReviewerName }
            ]
        });

        const subject = buildProcessEmailSubject(
            'technical_reviewer_assigned',
            payload.orderCode,
            payload.clientName
        );
        const body = buildProcessEmailBody(payload);
        const html = buildProcessEmailHtml(payload);

        await sendEmailViaGoogleAppsScript({
            to_email: recipientEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html
        });
    } catch (err) {
        console.warn('notifyTechnicalReviewerAssignedToDesignerEmail:', err);
    }
}

window.notifyTechnicalReviewerAssignedToDesignerEmail = notifyTechnicalReviewerAssignedToDesignerEmail;

async function notifyTechnicalReviewerRevisionStartedEmail(options = {}) {
    const { orderId, orderProjectIds = [], designerId = null, activities = null } = options;
    if (!NOTIFICATIONS_ENABLED || !orderId || !orderProjectIds.length) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyTechnicalReviewerRevisionStartedEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmails = NOTIFICATION_TEST_MODE && NOTIFICATION_TEST_EMAIL
            ? [NOTIFICATION_TEST_EMAIL]
            : (typeof fetchActiveReviewerRecipientEmails === 'function'
                ? await fetchActiveReviewerRecipientEmails()
                : []);

        if (!recipientEmails.length) {
            console.warn('notifyTechnicalReviewerRevisionStartedEmail: sem destinatários');
            return;
        }

        const payload = await buildProcessNotificationPayload('technical_reviewer_revision_started', {
            orderId,
            orderProjectIds,
            designerId,
            includeProjetista: true,
            accentColor: '#0d9488',
            activities: await enrichRevisionActivitiesForEmail(activities || []),
            activitiesTitle: 'Atividades da revisão'
        });

        const subject = buildProjectStatusEmailSubject('Revisão Iniciada', payload.orderCode, payload.clientName);
        const body = buildProcessEmailBody(payload);
        const html = buildProcessEmailHtml(payload);

        await sendEmailViaGoogleAppsScript({
            to_email: recipientEmails.join(', '),
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject,
            message_body: body,
            message_html: html
        });
    } catch (err) {
        console.warn('notifyTechnicalReviewerRevisionStartedEmail:', err);
    }
}

window.notifyTechnicalReviewerRevisionStartedEmail = notifyTechnicalReviewerRevisionStartedEmail;

async function notifyMedicaoRealizadaEmail(options = {}) {
    const { orderId, projects = [], observation = null } = options;
    if (!orderId || !projects.length) return;

    try {
        const measurementDates = Object.fromEntries(
            projects.map(project => [Number(project.orderProjectId), project.measurementDate])
        );
        const extraFields = [];
        const observationText = String(observation || '').trim();
        if (observationText) {
            extraFields.push({ label: 'Observação', value: observationText });
        }

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Medição Realizada',
            orderId,
            orderProjectIds: projects.map(project => project.orderProjectId),
            projectSectionTitle: 'Projetos medidos',
            accentColor: '#14b8a6',
            extraFields,
            buildProjectDetails: (orderProjectId) => {
                const date = measurementDates[Number(orderProjectId)];
                return date ? [`Data da medição: ${formatNotificationDate(date)}`] : [];
            }
        });
    } catch (err) {
        console.warn('notifyMedicaoRealizadaEmail:', err);
    }
}

async function notifyPlantaLevantadaEmail(options = {}) {
    const { orderId, projects = [] } = options;
    if (!orderId || !projects.length) return;

    try {
        const plantaDates = Object.fromEntries(
            projects.map(project => [Number(project.orderProjectId), project.floorPlanRaisedDate])
        );

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Planta Levantada',
            orderId,
            orderProjectIds: projects.map(project => project.orderProjectId),
            projectSectionTitle: 'Projetos com planta levantada',
            accentColor: '#0891b2',
            buildProjectDetails: (orderProjectId) => {
                const date = plantaDates[Number(orderProjectId)];
                return date ? [`Data da planta: ${formatNotificationDate(date)}`] : [];
            }
        });
    } catch (err) {
        console.warn('notifyPlantaLevantadaEmail:', err);
    }
}

async function notifyDesignerPlantaBaseChangedEmail(options = {}) {
    const { orderId, projects = [], observation = null } = options;
    if (!NOTIFICATIONS_ENABLED || !orderId || !projects.length) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyDesignerPlantaBaseChangedEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    const byDesigner = new Map();
    projects.forEach(project => {
        const designerId = project.designerId;
        const orderProjectId = Number(project.orderProjectId);
        if (!designerId || !orderProjectId) return;
        if (!byDesigner.has(designerId)) byDesigner.set(designerId, []);
        byDesigner.get(designerId).push(project);
    });

    const measurementDates = Object.fromEntries(
        projects.map(project => [Number(project.orderProjectId), project.measurementDate])
    );
    const plantaDates = Object.fromEntries(
        projects.map(project => [Number(project.orderProjectId), project.floorPlanRaisedDate])
    );

    const extraFields = [{
        label: 'Informação',
        value: 'A planta/base do projeto foi alterada nesta medição. Revise o material conforme os dados abaixo.'
    }];
    const observationText = String(observation || '').trim();
    if (observationText) {
        extraFields.push({ label: 'Observação da medição', value: observationText });
    }

    for (const [designerId, designerProjects] of byDesigner.entries()) {
        try {
            const recipientEmail = await fetchDesignerEmailById(designerId);
            if (!recipientEmail) continue;

            const orderProjectIds = designerProjects.map(project => project.orderProjectId);
            await sendProcessNotificationEmail('planta_base_alterada', {
                orderId,
                orderProjectIds,
                designerId,
                recipientEmails: [recipientEmail],
                includeProjetista: true,
                projectSectionTitle: 'Projetos com planta levantada nesta medição',
                accentColor: '#0891b2',
                extraFields,
                buildProjectDetails: (orderProjectId) => {
                    const details = [];
                    const measurementDate = measurementDates[Number(orderProjectId)];
                    const plantaDate = plantaDates[Number(orderProjectId)];
                    if (measurementDate) {
                        details.push(`Data da medição: ${formatNotificationDate(measurementDate)}`);
                    }
                    if (plantaDate) {
                        details.push(`Data da planta: ${formatNotificationDate(plantaDate)}`);
                    }
                    return details;
                }
            });
        } catch (err) {
            console.warn('notifyDesignerPlantaBaseChangedEmail:', err);
        }
    }
}

function readConferenceObservationText(observation) {
    if (typeof getObservationConferenteText === 'function') {
        return String(getObservationConferenteText(observation) || '').trim();
    }
    return String(observation?.text || observation?.observation?.text || '').trim();
}

function readConferenceObservationDispositionLabel(observation) {
    const disposition = typeof normalizeConsultorDisposition === 'function'
        ? normalizeConsultorDisposition(observation)
        : (observation?.consultantDisposition || null);
    const label = typeof getConsultorDispositionLabel === 'function'
        ? getConsultorDispositionLabel(disposition)
        : '';
    return label && label !== '—' ? label : '';
}

function buildConferenceObservationGroups(conference = {}) {
    const projects = [...(conference.conferenceProjects || [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );

    return projects.map((project, projectIndex) => {
        const projectName = project.orderProject?.name
            || project.label
            || `Projeto ${projectIndex + 1}`;
        const modules = [...(project.modules || [])]
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
                || ((Number(a.id) || 0) - (Number(b.id) || 0)))
            .map(module => {
                const raw = module.observations;
                const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
                const observations = list.map(observation => ({
                    text: readConferenceObservationText(observation),
                    dispositionLabel: readConferenceObservationDispositionLabel(observation),
                    consultantResponse: String(observation?.consultantResponse || '').trim()
                })).filter(observation => observation.text);

                return {
                    moduleName: module.name || 'Módulo',
                    observations
                };
            })
            .filter(module => module.observations.length);

        return { projectName, modules };
    }).filter(project => project.modules.length);
}

function buildConferenceNotificationContent(conference = {}, overrides = {}) {
    const sketchUpPath = overrides.sketchUpPath
        ?? (typeof getConferenceSketchUpPath === 'function'
            ? getConferenceSketchUpPath(conference)
            : conference.sketchUpPath);
    const conferenceObservation = overrides.conferenceObservation
        ?? conference.conferenceObservation
        ?? null;

    const extraFields = [];
    if (sketchUpPath) {
        extraFields.push({ label: 'Caminho SketchUp', value: sketchUpPath });
    }
    if (conferenceObservation) {
        extraFields.push({ label: 'Observação da conferência', value: conferenceObservation });
    }

    return {
        extraFields,
        observationGroups: buildConferenceObservationGroups(conference)
    };
}

async function notifyConferenciaEnviadaEmail(options = {}) {
    const {
        orderId,
        orderProjectIds = [],
        designerId = null,
        sketchUpPath = null,
        conferenceObservation = null,
        conference = null
    } = options;

    if (!orderId || !orderProjectIds.length) return;

    try {
        const content = buildConferenceNotificationContent(conference || {}, {
            sketchUpPath,
            conferenceObservation
        });

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Conferência Enviada',
            orderId,
            orderProjectIds,
            designerId,
            includeProjetista: true,
            projectSectionTitle: 'Projetos da conferência',
            showProjectDetails: false,
            accentColor: '#8b5cf6',
            extraFields: content.extraFields,
            observationGroups: content.observationGroups,
            observationGroupsTitle: 'Observações da conferência'
        });
    } catch (err) {
        console.warn('notifyConferenciaEnviadaEmail:', err);
    }
}

window.notifyMedicaoRealizadaEmail = notifyMedicaoRealizadaEmail;
window.notifyPlantaLevantadaEmail = notifyPlantaLevantadaEmail;
window.notifyDesignerPlantaBaseChangedEmail = notifyDesignerPlantaBaseChangedEmail;
window.notifyConferenciaEnviadaEmail = notifyConferenciaEnviadaEmail;

async function notifyConferenciaConfirmadaEmail(options = {}) {
    const { orderId, orderProjectIds = [], conference = null } = options;
    if (!orderId || !orderProjectIds.length) return;

    try {
        const content = buildConferenceNotificationContent(conference || {});

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Conferência Realizada',
            orderId,
            orderProjectIds,
            showProjectDetails: false,
            projectSectionTitle: 'Projetos da conferência confirmada',
            accentColor: '#0ea5e9',
            extraFields: content.extraFields,
            observationGroups: content.observationGroups,
            observationGroupsTitle: 'Observações da conferência'
        });
    } catch (err) {
        console.warn('notifyConferenciaConfirmadaEmail:', err);
    }
}

window.notifyConferenciaConfirmadaEmail = notifyConferenciaConfirmadaEmail;

async function notifyConferenciaAprovadaEmail(options = {}) {
    const { orderId, orderProjectIds = [], networkPath = null } = options;
    if (!orderId || !orderProjectIds.length) return;

    try {
        const extraFields = [];
        if (networkPath) {
            extraFields.push({ label: 'Pasta / Caminho da rede da conferência', value: networkPath });
        }

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Aguardando Projeto Técnico',
            orderId,
            orderProjectIds,
            showProjectDetails: false,
            projectSectionTitle: 'Projetos aguardando projeto técnico',
            accentColor: '#6366f1',
            extraFields
        });
    } catch (err) {
        console.warn('notifyConferenciaAprovadaEmail:', err);
    }
}

window.notifyConferenciaAprovadaEmail = notifyConferenciaAprovadaEmail;

async function notifyConferenciaDevolvidaConsultorEmail(options = {}) {
    const { orderId, orderProjectIds = [], observation = null } = options;
    if (!orderId || !orderProjectIds.length) return;

    try {
        const extraFields = [];
        if (observation) {
            extraFields.push({ label: 'Observações do gestor comercial', value: observation });
        }

        await sendProcessNotificationEmail('conferencia_devolvida', {
            orderId,
            orderProjectIds,
            recipientMode: 'consultor',
            showProjectDetails: false,
            projectSectionTitle: 'Projetos da conferência devolvida',
            accentColor: '#d97706',
            extraFields
        });
    } catch (err) {
        console.warn('notifyConferenciaDevolvidaConsultorEmail:', err);
    }
}

window.notifyConferenciaDevolvidaConsultorEmail = notifyConferenciaDevolvidaConsultorEmail;

async function notifyProjetoNomeadoEmail(options = {}) {
    const { orderId, orderProjectIds = [], designerId = null } = options;
    if (!orderId || !orderProjectIds.length) return;

    try {
        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Aguardando PPCP',
            orderId,
            orderProjectIds,
            designerId,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto nomeado',
            accentColor: '#a855f7',
            extraFields: [
                { label: 'Novo status', value: 'Aguardando PPCP' }
            ]
        });
    } catch (err) {
        console.warn('notifyProjetoNomeadoEmail:', err);
    }
}

window.notifyProjetoNomeadoEmail = notifyProjetoNomeadoEmail;

async function notifyProjetoTecnicoIniciadoEmail(options = {}) {
    const {
        orderId,
        orderProjectId,
        designerId = null,
        technicalProjectForecastEndDate = null,
        technicalProjectForecastStartDate = null
    } = options;

    if (!orderId || !orderProjectId) return;

    try {
        const extraFields = [
            { label: 'Novo status', value: 'Projeto Técnico' }
        ];

        if (technicalProjectForecastStartDate) {
            extraFields.push({
                label: 'Início previsto',
                value: formatNotificationDate(technicalProjectForecastStartDate)
            });
        }

        if (technicalProjectForecastEndDate) {
            extraFields.push({
                label: 'Previsão de conclusão',
                value: formatNotificationDate(technicalProjectForecastEndDate)
            });
        }

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Projeto Técnico',
            orderId,
            orderProjectIds: [orderProjectId],
            designerId,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto técnico iniciado',
            accentColor: '#6366f1',
            extraFields
        });
    } catch (err) {
        console.warn('notifyProjetoTecnicoIniciadoEmail:', err);
    }
}

window.notifyProjetoTecnicoIniciadoEmail = notifyProjetoTecnicoIniciadoEmail;

async function notifyImplantacaoEnviarProducaoEmail(options = {}) {
    const {
        orderId,
        orderProjectId,
        designerId = null,
        wpsOpCode = '',
        projectFilePath = ''
    } = options;

    if (!orderId || !orderProjectId) return;

    try {
        const extraFields = [
            { label: 'Novo status', value: 'Em Produção' }
        ];

        if (projectFilePath) {
            extraFields.push({ label: 'Caminho do projeto', value: projectFilePath });
        }
        if (wpsOpCode) {
            extraFields.push({ label: 'Código da OP no WPS', value: wpsOpCode });
        }

        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Em Produção',
            orderId,
            orderProjectIds: [orderProjectId],
            designerId,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto enviado para produção',
            accentColor: '#7c3aed',
            extraFields
        });
    } catch (err) {
        console.warn('notifyImplantacaoEnviarProducaoEmail:', err);
    }
}

window.notifyImplantacaoEnviarProducaoEmail = notifyImplantacaoEnviarProducaoEmail;

async function notifyAguardandoDetalhamentoEmail(options = {}) {
    const { orderProjectId, projectFilePath = '' } = options;
    if (!orderProjectId) return;

    if (!NOTIFICATIONS_ENABLED) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyAguardandoDetalhamentoEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmails = await fetchActiveGestorProjetosRecipientEmails();
        if (!recipientEmails.length) return;

        const { data: project, error } = await supabaseClient
            .from('OrderProject')
            .select('id, orderId, designerId')
            .eq('id', orderProjectId)
            .maybeSingle();

        if (error) throw error;
        if (!project?.orderId) return;

        const extraFields = [
            {
                label: 'Mensagem',
                value: 'Há um projeto aguardando detalhamento. Associe o projetista responsável em Pendências > Aguardando Detalhamento.'
            }
        ];

        if (projectFilePath) {
            extraFields.push({ label: 'Caminho do projeto (implantação)', value: projectFilePath });
        }

        await sendProcessNotificationEmail('aguardando_detalhamento', {
            orderId: project.orderId,
            orderProjectIds: [orderProjectId],
            designerId: project.designerId,
            recipientEmails,
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto aguardando detalhamento',
            accentColor: '#4f46e5',
            extraFields
        });
    } catch (err) {
        console.warn('notifyAguardandoDetalhamentoEmail:', err);
    }
}

window.notifyAguardandoDetalhamentoEmail = notifyAguardandoDetalhamentoEmail;

async function notifyDetalhamentoProjetistaAssociadoEmail(options = {}) {
    const { orderProjectId, designerId, projectFilePath = '' } = options;
    if (!orderProjectId || !designerId) return;

    if (!NOTIFICATIONS_ENABLED) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyDetalhamentoProjetistaAssociadoEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmail = await fetchDesignerEmailById(designerId);
        if (!recipientEmail) return;

        const { data: project, error } = await supabaseClient
            .from('OrderProject')
            .select('id, orderId')
            .eq('id', orderProjectId)
            .maybeSingle();

        if (error) throw error;
        if (!project?.orderId) return;

        const extraFields = [
            {
                label: 'Mensagem',
                value: 'Você foi associado ao detalhamento deste projeto. Acesse Pendências > Detalhamento para iniciar.'
            }
        ];

        if (projectFilePath) {
            extraFields.push({ label: 'Pasta (implantação)', value: projectFilePath });
        }

        await sendProcessNotificationEmail('detalhamento_projetista_associado', {
            orderId: project.orderId,
            orderProjectIds: [orderProjectId],
            designerId,
            recipientEmails: [recipientEmail],
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Detalhamento atribuído',
            accentColor: '#4f46e5',
            extraFields
        });
    } catch (err) {
        console.warn('notifyDetalhamentoProjetistaAssociadoEmail:', err);
    }
}

window.notifyDetalhamentoProjetistaAssociadoEmail = notifyDetalhamentoProjetistaAssociadoEmail;

async function notifyMontagemExternaFinalizadaEmail(options = {}) {
    const { orderId, orderProjectId } = options;
    if (!orderId || !orderProjectId) return;

    try {
        const recipientEmails = await fetchMontagemExternaFinalizadaRecipientEmails(orderId);

        await sendProcessNotificationEmail('montagem_externa_finalizada', {
            orderId,
            orderProjectIds: [orderProjectId],
            recipientEmails,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto finalizado',
            accentColor: '#059669',
            extraFields: [
                { label: 'Novo status', value: 'Aguardando Entrega Técnica' }
            ]
        });
    } catch (err) {
        console.warn('notifyMontagemExternaFinalizadaEmail:', err);
    }
}

window.notifyMontagemExternaFinalizadaEmail = notifyMontagemExternaFinalizadaEmail;

async function notifyOrderDeliveredEmail(options = {}) {
    const { orderId, orderProjectId, orderProjectIds, actualDeliveryDate } = options;
    const resolvedProjectIds = [...new Set(
        (Array.isArray(orderProjectIds) ? orderProjectIds : [orderProjectId])
            .map(id => Number(id))
            .filter(Boolean)
    )];
    if (!orderId || !resolvedProjectIds.length) return;

    try {
        const recipientEmails = await fetchActiveGestoresRecipientEmails();
        const dateLabel = typeof formatDisplayDate === 'function'
            ? formatDisplayDate(actualDeliveryDate)
            : (actualDeliveryDate || '—');
        const multipleProjects = resolvedProjectIds.length > 1;

        await sendProcessNotificationEmail('pedido_entregue', {
            orderId,
            orderProjectIds: resolvedProjectIds,
            recipientEmails,
            showProjectDetails: multipleProjects,
            projectSectionTitle: multipleProjects ? 'Projetos entregues' : 'Projeto entregue',
            accentColor: '#059669',
            extraFields: [
                { label: 'Data de entrega', value: dateLabel },
                { label: 'Novo status', value: 'Entregue' }
            ]
        });
    } catch (err) {
        console.warn('notifyOrderDeliveredEmail:', err);
    }
}

window.notifyOrderDeliveredEmail = notifyOrderDeliveredEmail;

async function notifyLiberacaoMedicaoEmail(options = {}) {
    const { orderId, projects = [] } = options;
    if (!orderId || !projects.length) return;

    try {
        await notifyOrderProjectStatusChangeEmail({
            statusName: 'Aguardando Medição',
            orderId,
            orderProjectIds: projects.map(project => project.id),
            showProjectDetails: false,
            projectSectionTitle: 'Projetos liberados para medição',
            accentColor: '#06b6d4'
        });
    } catch (err) {
        console.warn('notifyLiberacaoMedicaoEmail:', err);
    }
}

window.notifyLiberacaoMedicaoEmail = notifyLiberacaoMedicaoEmail;

async function notifyThirdPartyProjectStatusEmail(options = {}) {
    const {
        orderId,
        orderProjectId,
        designerId = null,
        statusLabel = '—',
        previousStatusLabel = '—',
        subtypeName = '',
        filePath = ''
    } = options;

    if (!orderId || !orderProjectId) return;

    if (!NOTIFICATIONS_ENABLED) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyThirdPartyProjectStatusEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmails = await fetchThirdPartyProjectStatusRecipientEmails(orderId, designerId);
        const extraFields = [
            { label: 'Subtipo', value: subtypeName || '—' },
            { label: 'Status anterior', value: previousStatusLabel || '—' },
            { label: 'Novo status', value: statusLabel || '—' }
        ];

        if (filePath) {
            extraFields.push({ label: 'Caminho do arquivo', value: filePath });
        }

        if (options.activities?.length) {
            const revisionActivities = await enrichRevisionActivitiesForEmail(options.activities);
            extraFields.push({
                label: 'Atividades da revisão',
                value: revisionActivities.map((activity, index) => {
                    const parts = [`${index + 1}. ${activity.description || '—'}`];
                    if (activity.observation) parts.push(`Obs: ${activity.observation}`);
                    if (activity.completed) parts.push('[Realizado]');
                    if (activity.imageUrl) parts.push(`Imagem: ${activity.imageUrl}`);
                    return parts.join('\n');
                }).join('\n\n')
            });
        }

        await sendProcessNotificationEmail('third_party_project_status', {
            orderId,
            orderProjectIds: [orderProjectId],
            designerId,
            includeProjetista: true,
            recipientEmails,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto de terceiros',
            accentColor: '#7c3aed',
            extraFields
        });
    } catch (err) {
        console.warn('notifyThirdPartyProjectStatusEmail:', err);
    }
}

window.notifyThirdPartyProjectStatusEmail = notifyThirdPartyProjectStatusEmail;

async function notifyThirdPartyDesignerAssignedEmail(options = {}) {
    const {
        orderId,
        orderProjectId,
        designerId,
        subtypeName = '',
        characteristicName = ''
    } = options;

    if (!orderId || !orderProjectId || !designerId) return;

    if (!NOTIFICATIONS_ENABLED) return;

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyThirdPartyDesignerAssignedEmail: Google Apps Script não configurado em js/core/config.js');
        return;
    }

    try {
        const recipientEmail = await fetchDesignerEmailById(designerId);
        if (!recipientEmail) return;

        const extraFields = [
            {
                label: 'Mensagem',
                value: 'Você foi associado a este projeto de terceiros. Acesse Pendências > Projetista > Projetos de Terceiros para iniciar.'
            }
        ];

        if (characteristicName) {
            extraFields.unshift({ label: 'Característica', value: characteristicName });
        }

        if (subtypeName) {
            extraFields.unshift({ label: 'Subtipo', value: subtypeName });
        }

        await sendProcessNotificationEmail('third_party_designer_assigned', {
            orderId,
            orderProjectIds: [orderProjectId],
            designerId,
            recipientEmails: [recipientEmail],
            includeProjetista: true,
            showProjectDetails: false,
            projectSectionTitle: 'Projeto de terceiros atribuído',
            accentColor: '#7c3aed',
            extraFields
        });
    } catch (err) {
        console.warn('notifyThirdPartyDesignerAssignedEmail:', err);
    }
}

window.notifyThirdPartyDesignerAssignedEmail = notifyThirdPartyDesignerAssignedEmail;

function buildWpsItemRegistrationNotificationPayload(request = {}) {
    return {
        requestId: request.id,
        typeName: request?.wpsItemType?.name || '—',
        description: request?.description || '—',
        wpsCode: request?.wpsCode || '',
        createdByName: request?.createdBy?.name || '—',
        actedByName: currentUser?.name || '—',
        actedByRole: currentUser?.role || '—'
    };
}

async function notifyWpsItemRegistrationSentToCompras(request = {}) {
    if (!NOTIFICATIONS_ENABLED || !request?.id) return;

    if (typeof notifyMatrixWpsItemRegistrationSentToCompras === 'function') {
        try {
            await notifyMatrixWpsItemRegistrationSentToCompras(request);
        } catch (err) {
            console.warn('notifyWpsItemRegistrationSentToCompras (Matrix):', err);
        }
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyWpsItemRegistrationSentToCompras: Google Apps Script não configurado.');
        return;
    }

    try {
        const recipients = typeof fetchActiveComprasRecipientEmails === 'function'
            ? await fetchActiveComprasRecipientEmails()
            : [NOTIFICATION_TEST_EMAIL];

        const payload = {
            eventTitle: 'Nova solicitação — Cadastro Item WPS',
            ...buildWpsItemRegistrationNotificationPayload(request)
        };

        await sendEmailViaGoogleAppsScript({
            to_email: recipients.join(', '),
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject: buildWpsItemRegistrationEmailSubject('enviada para Compras', request.id),
            message_body: buildWpsItemRegistrationEmailBody(payload),
            message_html: buildWpsItemRegistrationEmailHtml(payload)
        }, { context: 'wps-item-registration-sent', actorUserId: currentUser?.id });
    } catch (err) {
        console.warn('notifyWpsItemRegistrationSentToCompras:', err);
    }
}

async function notifyWpsItemRegistrationRegistered(request = {}) {
    if (!NOTIFICATIONS_ENABLED || !request?.id) return;

    if (typeof notifyMatrixWpsItemRegistrationRegistered === 'function') {
        try {
            await notifyMatrixWpsItemRegistrationRegistered(request);
        } catch (err) {
            console.warn('notifyWpsItemRegistrationRegistered (Matrix):', err);
        }
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyWpsItemRegistrationRegistered: Google Apps Script não configurado.');
        return;
    }

    try {
        const creatorId = Number(request.createdById ?? request.createdBy?.id);
        const toEmail = typeof fetchAppUserRecipientEmail === 'function'
            ? await fetchAppUserRecipientEmail(creatorId)
            : NOTIFICATION_TEST_EMAIL;

        const payload = {
            eventTitle: 'Item cadastrado no WPS',
            ...buildWpsItemRegistrationNotificationPayload(request)
        };

        await sendEmailViaGoogleAppsScript({
            to_email: toEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject: buildWpsItemRegistrationEmailSubject('cadastrado', request.id),
            message_body: buildWpsItemRegistrationRegisteredEmailBody(payload),
            message_html: buildWpsItemRegistrationRegisteredEmailHtml(payload)
        }, { context: 'wps-item-registration-registered', actorUserId: currentUser?.id });
    } catch (err) {
        console.warn('notifyWpsItemRegistrationRegistered:', err);
    }
}

async function notifyWpsItemRegistrationInBudget(request = {}) {
    if (!NOTIFICATIONS_ENABLED || !request?.id) return;

    if (typeof notifyMatrixWpsItemRegistrationInBudget === 'function') {
        try {
            await notifyMatrixWpsItemRegistrationInBudget(request);
        } catch (err) {
            console.warn('notifyWpsItemRegistrationInBudget (Matrix):', err);
        }
    }

    if (!isGoogleAppsScriptConfigured()) {
        console.info('notifyWpsItemRegistrationInBudget: Google Apps Script não configurado.');
        return;
    }

    try {
        const creatorId = Number(request.createdById ?? request.createdBy?.id);
        const toEmail = typeof fetchAppUserRecipientEmail === 'function'
            ? await fetchAppUserRecipientEmail(creatorId)
            : NOTIFICATION_TEST_EMAIL;

        const payload = {
            eventTitle: 'Solicitação em processo de orçamento',
            ...buildWpsItemRegistrationNotificationPayload(request)
        };

        await sendEmailViaGoogleAppsScript({
            to_email: toEmail,
            from_name: NOTIFICATION_FROM_NAME,
            reply_to: NOTIFICATION_FROM_EMAIL,
            subject: buildWpsItemRegistrationEmailSubject('em processo de orçamento', request.id),
            message_body: buildWpsItemRegistrationEmailBody(payload),
            message_html: buildWpsItemRegistrationEmailHtml(payload)
        }, { context: 'wps-item-registration-in-budget', actorUserId: currentUser?.id });
    } catch (err) {
        console.warn('notifyWpsItemRegistrationInBudget:', err);
    }
}

window.notifyWpsItemRegistrationSentToCompras = notifyWpsItemRegistrationSentToCompras;
window.notifyWpsItemRegistrationRegistered = notifyWpsItemRegistrationRegistered;
window.notifyWpsItemRegistrationInBudget = notifyWpsItemRegistrationInBudget;
