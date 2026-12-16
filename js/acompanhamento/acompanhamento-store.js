function getFollowUpEntityKey(entityType, entityId) {
    return `${String(entityType || '').trim()}:${Number(entityId)}`;
}

async function fetchUserFollowUpRows() {
    if (!currentUser?.id) return [];

    const { data, error } = await supabaseClient
        .from('UserFollowUp')
        .select('id, userId, entityType, entityId, freeTextTitle, freeTextNote, orderId, orderProjectId, createdAt')
        .eq('userId', Number(currentUser.id))
        .order('createdAt', { ascending: false });

    if (error) {
        console.error('fetchUserFollowUpRows:', error);
        throw error;
    }

    return data || [];
}

async function insertUserFollowUpRow(payload) {
    if (!currentUser?.id) {
        return { data: null, error: new Error('Usuário não autenticado.') };
    }

    const row = {
        userId: Number(currentUser.id),
        entityType: payload.entityType,
        entityId: payload.entityId != null ? Number(payload.entityId) : null,
        freeTextTitle: payload.freeTextTitle || null,
        freeTextNote: payload.freeTextNote || null,
        orderId: payload.orderId != null ? Number(payload.orderId) : null,
        orderProjectId: payload.orderProjectId != null ? Number(payload.orderProjectId) : null
    };

    const { data, error } = await supabaseClient
        .from('UserFollowUp')
        .insert([row])
        .select('id, entityType, entityId, freeTextTitle, freeTextNote, orderId, orderProjectId, createdAt')
        .single();

    return { data, error };
}

async function deleteUserFollowUpRow(followUpId) {
    const id = Number(followUpId);
    if (!id) return { error: new Error('Item inválido.') };

    const { error } = await supabaseClient
        .from('UserFollowUp')
        .delete()
        .eq('id', id)
        .eq('userId', Number(currentUser.id));

    return { error };
}

async function addEntityToUserFollowUp(entityType, entityId, context = {}) {
    const type = String(entityType || '').trim();
    const eid = Number(entityId);
    if (!type || type === FOLLOW_UP_ENTITY_TYPE.FREE_TEXT || !eid) {
        return { ok: false, error: 'Entidade inválida.' };
    }

    const { data, error } = await insertUserFollowUpRow({
        entityType: type,
        entityId: eid,
        orderId: context.orderId,
        orderProjectId: context.orderProjectId
    });

    if (error) {
        if (error.code === '23505') {
            return { ok: true, duplicate: true, data };
        }
        return { ok: false, error: error.message || 'Erro ao adicionar.' };
    }

    return { ok: true, data };
}

async function addFreeTextUserFollowUp(title, note = '', context = {}) {
    const trimmedTitle = String(title || '').trim();
    if (!trimmedTitle) {
        return { ok: false, error: 'Informe um título para a nota.' };
    }

    const { data, error } = await insertUserFollowUpRow({
        entityType: FOLLOW_UP_ENTITY_TYPE.FREE_TEXT,
        entityId: null,
        freeTextTitle: trimmedTitle,
        freeTextNote: String(note || '').trim() || null,
        orderId: context.orderId || null,
        orderProjectId: context.orderProjectId || null
    });

    if (error) {
        return { ok: false, error: error.message || 'Erro ao salvar nota.' };
    }

    return { ok: true, data };
}

window.getFollowUpEntityKey = getFollowUpEntityKey;
window.fetchUserFollowUpRows = fetchUserFollowUpRows;
window.deleteUserFollowUpRow = deleteUserFollowUpRow;
window.addEntityToUserFollowUp = addEntityToUserFollowUp;
window.addFreeTextUserFollowUp = addFreeTextUserFollowUp;