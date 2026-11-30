async function lookupMontagemProgOrderByCode(orderCode) {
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
        console.error('lookupMontagemProgOrderByCode:', result.error);
        return null;
    }

    return result.data;
}

async function lookupMontagemProgOrderById(orderId) {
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
        console.error('lookupMontagemProgOrderById:', result.error);
        return null;
    }

    return result.data;
}

async function persistMontagemProgAddrId(scheduleId, addrId) {
    const normalizedScheduleId = Number(scheduleId);
    if (!normalizedScheduleId) return;

    const normalizedAddrId = Number(addrId) || null;
    const missingHint = 'Execute supabase/feats/add-assembly-schedule-addr.sql no Supabase SQL Editor (cria AssemblySchedule.addrId).';

    const { data: rpcUpdated, error: rpcError } = await supabaseClient.rpc(
        'set_assembly_schedule_addr_id',
        {
            p_schedule_id: normalizedScheduleId,
            p_addr_id: normalizedAddrId
        }
    );

    if (!rpcError && rpcUpdated === true) return;

    const { error } = await supabaseClient
        .from('AssemblySchedule')
        .update({ addrId: normalizedAddrId })
        .eq('id', normalizedScheduleId);

    if (!error) return;

    if (/addrId/i.test(String(error.message || ''))
        || /set_assembly_schedule_addr_id|could not find the function/i.test(String(rpcError?.message || ''))) {
        throw new Error(missingHint);
    }
    throw error;
}

async function loadMontagemProgramacoesForWeek(weekStartKey = getMontagemProgWeekStartKey(), updateCache = true) {
    const weekEndKey = montagemProgToDateKey(montagemProgAddDays(montagemProgParseDateKey(weekStartKey), 6));

    const selectVariants = [
        `
            *,
            order:salesOrders(${getSalesOrderMinimalEmbedSelect()}),
            client:Client(id, name),
            installers:AssemblyScheduleInstaller(
                id, installerId,
                installer:Installer(id, name)
            ),
            cabinetMakers:AssemblyScheduleCabinetMaker(
                id, cabinetMakerId,
                cabinetMaker:CabinetMaker(id, name)
            )
        `,
        `
            *,
            installers:AssemblyScheduleInstaller(id, installerId, installer:Installer(id, name)),
            cabinetMakers:AssemblyScheduleCabinetMaker(id, cabinetMakerId, cabinetMaker:CabinetMaker(id, name))
        `,
        `
            *,
            installers:AssemblyScheduleInstaller(id, installerId),
            cabinetMakers:AssemblyScheduleCabinetMaker(id, cabinetMakerId)
        `,
        `
            *,
            installers:AssemblyScheduleInstaller(
                id, installerId,
                installer:Installer(id, name)
            )
        `,
        `
            *,
            installers:AssemblyScheduleInstaller(id, installerId, installer:Installer(id, name))
        `,
        `
            *,
            installers:AssemblyScheduleInstaller(id, installerId)
        `,
        '*'
    ];

    let result = { data: [], error: null };

    for (const selectColumns of selectVariants) {
        result = await supabaseClient
            .from('AssemblySchedule')
            .select(selectColumns)
            .lte('startDate', weekEndKey)
            .gte('endDate', weekStartKey)
            .order('startDate', { ascending: true })
            .order('id', { ascending: true });

        if (!result.error) break;

        if (result.error.message?.includes('AssemblySchedule')) {
            if (updateCache) montagemProgCache = [];
            return [];
        }
    }

    if (result.error) {
        console.error('loadMontagemProgramacoesForWeek:', result.error);
        if (updateCache) montagemProgCache = [];
        return [];
    }

    let programacoes = result.data || [];

    if (programacoes.some(prog => !prog.installers)) {
        const ids = programacoes.map(prog => prog.id).filter(Boolean);
        if (ids.length) {
            const { data: montadorRows } = await supabaseClient
                .from('AssemblyScheduleInstaller')
                .select('id, assemblyScheduleId, installerId, installer:Installer(id, name)')
                .in('assemblyScheduleId', ids);

            const byProgId = {};
            (montadorRows || []).forEach(row => {
                const progId = Number(row.assemblyScheduleId);
                if (!byProgId[progId]) byProgId[progId] = [];
                byProgId[progId].push(row);
            });

            programacoes = programacoes.map(prog => ({
                ...prog,
                installers: prog.installers || byProgId[Number(prog.id)] || []
            }));
        }
    }

    if (programacoes.some(prog => prog.cabinetMakers === undefined)) {
        const ids = programacoes.map(prog => prog.id).filter(Boolean);
        if (ids.length) {
            const { data: marceneiroRows, error: marceneiroError } = await supabaseClient
                .from('AssemblyScheduleCabinetMaker')
                .select('id, assemblyScheduleId, cabinetMakerId, cabinetMaker:CabinetMaker(id, name)')
                .in('assemblyScheduleId', ids);

            if (!marceneiroError) {
                const byProgId = {};
                (marceneiroRows || []).forEach(row => {
                    const progId = Number(row.assemblyScheduleId);
                    if (!byProgId[progId]) byProgId[progId] = [];
                    byProgId[progId].push(row);
                });

                programacoes = programacoes.map(prog => ({
                    ...prog,
                    cabinetMakers: prog.cabinetMakers || byProgId[Number(prog.id)] || []
                }));
            } else if (!marceneiroError.message?.includes('AssemblyScheduleCabinetMaker')) {
                console.warn('loadMontagemProgramacoesForWeek cabinetMakers:', marceneiroError);
            } else {
                programacoes = programacoes.map(prog => ({
                    ...prog,
                    cabinetMakers: prog.cabinetMakers || []
                }));
            }
        }
    }

    if (updateCache) montagemProgCache = programacoes;
    return programacoes;
}

async function updateMontagemProgDates(programacaoId, startDate, endDate) {
    if (!canEditProgramacaoMontagem()) return;

    const now = new Date().toISOString();
    const { error } = await supabaseClient
        .from('AssemblySchedule')
        .update({
            startDate,
            endDate,
            updatedAt: now,
            updatedById: currentUser.id
        })
        .eq('id', programacaoId);

    if (error) {
        alertAppDialog('Erro ao ajustar datas: ' + error.message);
        await loadMontagemProgramacaoView();
        return;
    }

    await loadMontagemProgramacaoView();
    warnMontagemProgConflictsIfNeeded();
}

async function persistMontagemProgMontadores(assemblyScheduleId, montadorIds) {
    const uniqueIds = [...new Set(montadorIds.map(id => Number(id)).filter(Boolean))].slice(0, 2);

    const { data: current } = await supabaseClient
        .from('AssemblyScheduleInstaller')
        .select('id, installerId')
        .eq('assemblyScheduleId', assemblyScheduleId);

    const keepIds = new Set(uniqueIds);
    const deleteIds = (current || [])
        .filter(row => !keepIds.has(Number(row.installerId)))
        .map(row => row.id);

    if (deleteIds.length) {
        const { error } = await supabaseClient
            .from('AssemblyScheduleInstaller')
            .delete()
            .in('id', deleteIds);
        if (error) throw error;
    }

    for (const installerId of uniqueIds) {
        const exists = (current || []).some(row => Number(row.installerId) === installerId);
        if (exists) continue;

        const { error } = await supabaseClient
            .from('AssemblyScheduleInstaller')
            .insert({ assemblyScheduleId, installerId });
        if (error) throw error;
    }
}

async function persistMontagemProgMarceneiros(assemblyScheduleId, cabinetMakerIds) {
    const uniqueIds = [...new Set(cabinetMakerIds.map(id => Number(id)).filter(Boolean))].slice(0, 2);

    const { data: current, error: readError } = await supabaseClient
        .from('AssemblyScheduleCabinetMaker')
        .select('id, cabinetMakerId')
        .eq('assemblyScheduleId', assemblyScheduleId);

    if (readError?.message?.includes('AssemblyScheduleCabinetMaker')) return;
    if (readError) throw readError;

    const keepIds = new Set(uniqueIds);
    const deleteIds = (current || [])
        .filter(row => !keepIds.has(Number(row.cabinetMakerId)))
        .map(row => row.id);

    if (deleteIds.length) {
        const { error } = await supabaseClient
            .from('AssemblyScheduleCabinetMaker')
            .delete()
            .in('id', deleteIds);
        if (error) throw error;
    }

    for (const cabinetMakerId of uniqueIds) {
        const exists = (current || []).some(row => Number(row.cabinetMakerId) === cabinetMakerId);
        if (exists) continue;

        const { error } = await supabaseClient
            .from('AssemblyScheduleCabinetMaker')
            .insert({ assemblyScheduleId, cabinetMakerId });
        if (error) throw error;
    }
}

async function persistMontagemProgCrew(assemblyScheduleId, montadorIds, cabinetMakerIds) {
    const normalizedMontadorIds = [...new Set(montadorIds.map(id => Number(id)).filter(Boolean))].slice(0, 2);
    const normalizedMarceneiroIds = [...new Set(cabinetMakerIds.map(id => Number(id)).filter(Boolean))].slice(0, 2);

    if (normalizedMontadorIds.length && normalizedMarceneiroIds.length) {
        throw new Error('Marceneiro e montador não podem ser agendados juntos na mesma montagem.');
    }

    await persistMontagemProgMontadores(assemblyScheduleId, normalizedMontadorIds);
    await persistMontagemProgMarceneiros(assemblyScheduleId, normalizedMarceneiroIds);
}

async function createMontagemProgFromDrop(worker, dateKey, targetProgramacaoId = null) {
    if (!canEditProgramacaoMontagem() || !worker?.type || !worker?.id) return;

    try {
        if (targetProgramacaoId) {
            const prog = montagemProgCache.find(item => Number(item.id) === Number(targetProgramacaoId));
            if (!prog) return;

            const crewMembers = getMontagemProgCrewMembers(prog);
            if (crewMembers.some(member => member.type === worker.type && member.id === worker.id)) return;

            if (crewMembers.length >= 2) {
                alertAppDialog('Esta montagem já possui dupla.', { variant: 'warning', title: 'Aviso' });
                return;
            }

            if (crewMembers.length === 1 && crewMembers[0].type !== worker.type) {
                alertAppDialog('Marceneiro e montador não podem formar dupla.', { variant: 'warning', title: 'Aviso' });
                return;
            }

            const montadorIds = getMontagemProgMontadorIds(prog);
            const cabinetMakerIds = getMontagemProgMarceneiroIds(prog);

            if (worker.type === 'montador') {
                await persistMontagemProgCrew(targetProgramacaoId, [...montadorIds, worker.id], cabinetMakerIds);
            } else {
                await persistMontagemProgCrew(targetProgramacaoId, montadorIds, [...cabinetMakerIds, worker.id]);
            }

            await loadMontagemProgramacaoView();
            warnMontagemProgConflictsIfNeeded();
            return;
        }

        if (!dateKey) return;

        const now = new Date().toISOString();
        const { data: created, error } = await supabaseClient
            .from('AssemblySchedule')
            .insert({
                startDate: dateKey,
                endDate: dateKey,
                observation: '',
                createdById: currentUser.id,
                updatedById: currentUser.id,
                updatedAt: now
            })
            .select('id')
            .single();

        if (error) throw error;

        if (worker.type === 'montador') {
            await persistMontagemProgCrew(created.id, [worker.id], []);
        } else {
            await persistMontagemProgCrew(created.id, [], [worker.id]);
        }

        await loadMontagemProgramacaoView();

        const createdProg = montagemProgCache.find(item => Number(item.id) === Number(created.id));
        openMontagemProgModal(createdProg || {
            id: created.id,
            startDate: dateKey,
            endDate: dateKey,
            installers: [],
            cabinetMakers: []
        }, null, worker);
        warnMontagemProgConflictsIfNeeded();
    } catch (error) {
        console.error('createMontagemProgFromDrop:', error);
        const sqlHint = error.message?.includes('AssemblyScheduleCabinetMaker')
            ? '\n\nConsulte PENDING-PROD-SQL.md ou supabase/schema/.'
            : (error.message?.includes('AssemblySchedule')
                ? '\n\nConsulte PENDING-PROD-SQL.md ou supabase/schema/.'
                : '');
        alertAppDialog('Erro ao criar montagem: ' + error.message + sqlHint);
    }
}

const MONTAGEM_PROG_ASSISTANCE_CALENDAR_STATUSES = ['AwaitingScheduling', 'Scheduled', 'Execution'];

function montagemProgAssistanceScheduledDateKey(scheduledAt) {
    if (!scheduledAt) return '';
    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime())) return '';
    return date.toISOString().slice(0, 10);
}

function mapAssistanceRequestToMontagemProgEntry(row) {
    if (!row) return null;
    const scheduledKey = montagemProgAssistanceScheduledDateKey(row.scheduledAt);
    if (!scheduledKey) return null;

    const assistanceId = Number(row.id);
    if (!assistanceId) return null;

    const installers = [];
    const montadorId = Number(row.montadorId);
    if (montadorId) {
        installers.push({
            installerId: montadorId,
            installer: row.montador || { id: montadorId, name: getMontagemProgMontadorName(montadorId) }
        });
    }

    const cabinetMakers = [];
    const cabinetMakerId = Number(row.cabinetMakerId);
    if (cabinetMakerId) {
        cabinetMakers.push({
            cabinetMakerId,
            cabinetMaker: row.cabinetMaker || { id: cabinetMakerId, name: getMontagemProgMarceneiroName(cabinetMakerId) }
        });
    }

    return {
        id: -assistanceId,
        montagemProgKind: 'assistance',
        assistanceRequestId: assistanceId,
        startDate: scheduledKey,
        endDate: scheduledKey,
        client: row.client || null,
        order: row.order || null,
        installers,
        cabinetMakers,
        observation: String(row.description || '').trim()
    };
}

async function loadMontagemProgAssistanceForWeek(weekStartKey = getMontagemProgWeekStartKey(), updateCache = true) {
    const weekEndKey = montagemProgToDateKey(montagemProgAddDays(montagemProgParseDateKey(weekStartKey), 6));

    const select = `
        id, description, status, scheduledAt, montadorId, cabinetMakerId,
        client:Client(id, name),
        order:salesOrders(id, orderCode),
        montador:Installer(id, name),
        cabinetMaker:CabinetMaker(id, name)
    `;

    const { data, error } = await supabaseClient
        .from('AssistanceRequest')
        .select(select)
        .in('status', MONTAGEM_PROG_ASSISTANCE_CALENDAR_STATUSES)
        .not('scheduledAt', 'is', null);

    if (error) {
        if (/AssistanceRequest|scheduledAt|schema cache|does not exist/i.test(error.message || '')) {
            if (updateCache) montagemProgAssistanceCache = [];
            return [];
        }
        console.error('loadMontagemProgAssistanceForWeek:', error);
        if (updateCache) montagemProgAssistanceCache = [];
        return [];
    }

    const entries = (data || [])
        .map(mapAssistanceRequestToMontagemProgEntry)
        .filter(entry => entry
            && entry.startDate >= weekStartKey
            && entry.startDate <= weekEndKey);

    if (updateCache) montagemProgAssistanceCache = entries;
    return entries;
}

async function openMontagemProgAssistanceFromCalendar(assistanceRequestId) {
    const key = Number(assistanceRequestId);
    if (!key || typeof openAssistanceForm !== 'function') return;

    const select = `
        id, clientId, orderId, addrId, isWarranty, description, status, totalValue,
        quoteFilePath, quoteFileName, scheduledAt, finishedAt, montadorId, cabinetMakerId, createdAt,
        client:Client(id, name), order:salesOrders(id, orderCode),
        montador:Installer(id, name), cabinetMaker:CabinetMaker(id, name)
    `;

    const { data, error } = await supabaseClient
        .from('AssistanceRequest')
        .select(select)
        .eq('id', key)
        .maybeSingle();

    if (error || !data) {
        alertAppDialog(error?.message || 'Assistência não encontrada.');
        return;
    }

    await openAssistanceForm(data, { returnTo: 'gestao' });
}

window.loadMontagemProgAssistanceForWeek = loadMontagemProgAssistanceForWeek;
window.openMontagemProgAssistanceFromCalendar = openMontagemProgAssistanceFromCalendar;

