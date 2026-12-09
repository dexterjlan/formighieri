const ORDER_PROJECT_AGGREGATOR_STATUS_START = 'Aguardando Projeto Técnico';
const ORDER_PROJECT_AGGREGATOR_STATUS_END = 'Aguardando Aprovação';

let orderProjectAggregatorEligibleStatusIdsCache = null;

function isOrderProjectAggregator(project) {
    return project?.isAggregator === true;
}

function isOrderProjectGroupedChild(project) {
    return Number(project?.aggregatorOrderProjectId) > 0;
}

function canManageOrderProjectAggregator(user = currentUser) {
    return (typeof isAdmin === 'function' && isAdmin(user))
        || (typeof isGestorProjetos === 'function' && isGestorProjetos(user));
}

async function getOrderProjectAggregatorEligibleStatusRange() {
    if (orderProjectAggregatorEligibleStatusIdsCache) {
        return orderProjectAggregatorEligibleStatusIdsCache;
    }

    const { data: statuses, error } = await supabaseClient
        .from('OrderProjectStatus')
        .select('id, name, sortOrder')
        .order('sortOrder', { ascending: true });

    if (error) {
        console.error('getOrderProjectAggregatorEligibleStatusRange:', error);
        return { statusIds: [], statusById: {}, minSort: null, maxSort: null };
    }

    const startStatus = (statuses || []).find(
        status => status.name === ORDER_PROJECT_AGGREGATOR_STATUS_START
    );
    const endStatus = (statuses || []).find(
        status => status.name === ORDER_PROJECT_AGGREGATOR_STATUS_END
    );

    if (startStatus?.sortOrder == null || endStatus?.sortOrder == null) {
        return { statusIds: [], statusById: {}, minSort: null, maxSort: null };
    }

    const minSort = Number(startStatus.sortOrder);
    const maxSort = Number(endStatus.sortOrder);

    const inRange = (statuses || []).filter(status => {
        const sortOrder = Number(status.sortOrder);
        return sortOrder >= minSort && sortOrder <= maxSort;
    });

    orderProjectAggregatorEligibleStatusIdsCache = {
        statusIds: inRange.map(status => status.id),
        statusById: Object.fromEntries(inRange.map(status => [status.id, status])),
        minSort,
        maxSort
    };

    return orderProjectAggregatorEligibleStatusIdsCache;
}

function isOrderProjectStatusInAggregatorEligibleRange(project, statusById = {}) {
    const statusId = Number(project?.statusId || project?.projectStatus?.id);
    if (!statusId) return false;

    if (statusById[statusId]) return true;

    const sortOrder = getOrderProjectStatusSortOrder(project);
    if (sortOrder == null) return false;

    const cache = orderProjectAggregatorEligibleStatusIdsCache;
    if (cache?.minSort != null && cache?.maxSort != null) {
        return sortOrder >= cache.minSort && sortOrder <= cache.maxSort;
    }

    return false;
}

function isOrderProjectEligibleForAggregation(project, eligibleStatusIds = []) {
    if (!project?.id) return false;
    if (isOrderProjectAggregator(project)) return false;
    if (isOrderProjectGroupedChild(project)) return false;
    if (typeof isComplementaryOrderProject === 'function' && isComplementaryOrderProject(project)) return false;
    if (typeof isReplacedOrderProject === 'function' && isReplacedOrderProject(project)) return false;
    if (typeof isReplacementOrderProject === 'function' && isReplacementOrderProject(project)) return false;

    const statusId = Number(project.statusId || project.projectStatus?.id);
    if (!statusId) return false;

    if (eligibleStatusIds.length) {
        return eligibleStatusIds.includes(statusId);
    }

    return isOrderProjectStatusInAggregatorEligibleRange(project);
}

function excludeGroupedChildPendenciasProjects(projects) {
    return (projects || []).filter(project => !isOrderProjectGroupedChild(project));
}

function getOrderProjectAggregatorChildProjects(order, aggregatorId) {
    const normalizedId = Number(aggregatorId);
    if (!normalizedId) return [];

    return (order?.projects || []).filter(
        project => Number(project.aggregatorOrderProjectId) === normalizedId
    );
}

function getOrderProjectAggregatorChildNames(order, aggregatorId) {
    return getOrderProjectAggregatorChildProjects(order, aggregatorId)
        .map(project => project.name || project.projectCode || 'Projeto')
        .filter(Boolean);
}

function renderAggregatorProjectNoticeHtml(project) {
    if (!isOrderProjectAggregator(project)) return '';

    return `<span class="inline-flex items-center text-[10px] font-semibold text-violet-800 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded-full shrink-0" title="Projeto agrupador de ambientes">Agrupador</span>`;
}

function normalizeOrderProjectDeliveryDateKey(dateValue) {
    if (!dateValue) return '';
    return String(dateValue).split('T')[0];
}

function isPendenciasAggregatorColumnQueryError(message) {
    const normalized = String(message || '');
    return normalized.includes('aggregatorOrderProjectId') || normalized.includes('isAggregator');
}

function applyPendenciasExcludedOrderProjectQueryFilters(query, options = {}) {
    const { includeComplementarFilter = true, includeGroupedChildFilter = true } = options;

    if (includeComplementarFilter) {
        query = query.eq('isComplementary', false).eq('isReplaced', false);
    }
    if (includeGroupedChildFilter) {
        query = query.is('aggregatorOrderProjectId', null);
    }

    return query;
}

function getOrderProjectAggregatorChildProjectsFromList(projects = [], aggregatorId) {
    const normalizedId = Number(aggregatorId);
    if (!normalizedId) return [];

    return (projects || []).filter(
        project => Number(project.aggregatorOrderProjectId) === normalizedId
    );
}

/** Quantidade de “projetos” para métricas quando o pai é agrupador (soma dos filhos; mínimo 1). */
function getOrderProjectScheduleUnitCount(project, projects = []) {
    if (!isOrderProjectAggregator(project)) return 1;

    const childCount = getOrderProjectAggregatorChildProjectsFromList(projects, project.id).length;
    return childCount > 0 ? childCount : 1;
}

function getOrderProjectAggregatorChildrenSaleValueSum(aggregatorId, projects = []) {
    const normalizedId = Number(aggregatorId);
    if (!normalizedId) return 0;

    return (projects || [])
        .filter(project => Number(project.aggregatorOrderProjectId) === normalizedId)
        .reduce((sum, child) => {
            const value = typeof getProjectEffectiveSaleValue === 'function'
                ? getProjectEffectiveSaleValue(child)
                : Number(child.saleValue);
            return sum + (Number.isFinite(value) ? value : 0);
        }, 0);
}

function enrichOrderProjectsWithAggregatorChildrenSaleValue(projects = []) {
    const list = projects || [];

    return list.map(project => {
        if (!isOrderProjectAggregator(project)) return project;

        const sum = getOrderProjectAggregatorChildrenSaleValueSum(project.id, list);
        return {
            ...project,
            saleValue: sum
        };
    });
}

function prepareProgramacoesVisibleOrderProjects(projects = []) {
    const list = projects || [];
    const withAggregatorSaleValues = enrichOrderProjectsWithAggregatorChildrenSaleValue(list);

    if (typeof excludeInactivePendenciasProjects === 'function') {
        return excludeInactivePendenciasProjects(withAggregatorSaleValues);
    }

    return withAggregatorSaleValues.filter(project => !isOrderProjectGroupedChild(project));
}

/** Lista visível em relatórios sem ambientes vinculados ao agrupador (o agrupador permanece). */
function filterGestaoRelatorioOrderProjects(projects = []) {
    return (projects || []).filter(project => !isOrderProjectGroupedChild(project));
}

async function fetchOrderProjectAggregatorChildIds(aggregatorProjectId) {
    const normalizedId = Number(aggregatorProjectId);
    if (!normalizedId) return [];

    const { data, error } = await supabaseClient
        .from('OrderProject')
        .select('id')
        .eq('aggregatorOrderProjectId', normalizedId);

    if (error?.message?.includes('aggregatorOrderProjectId')) return [];
    if (error) {
        console.error('fetchOrderProjectAggregatorChildIds:', error);
        return [];
    }

    return (data || []).map(row => Number(row.id)).filter(Boolean);
}

async function isOrderProjectAggregatorById(projectId) {
    const normalizedId = Number(projectId);
    if (!normalizedId) return false;

    const { data, error } = await supabaseClient
        .from('OrderProject')
        .select('isAggregator')
        .eq('id', normalizedId)
        .maybeSingle();

    if (error?.message?.includes('isAggregator')) return false;
    if (error) {
        console.error('isOrderProjectAggregatorById:', error);
        return false;
    }

    return data?.isAggregator === true;
}

/**
 * Projetista comum entre ambientes selecionados ao criar agrupador.
 * Se algum já tem projetista, todos precisam ter o mesmo; caso contrário, null.
 * @returns {{ designerId: number|null, error: string|null }}
 */
function resolveSharedOrderProjectDesignerIdForAggregation(projects) {
    const designerIds = (projects || []).map(project => {
        const id = Number(project?.designerId);
        return id > 0 ? id : null;
    });

    const withDesigner = designerIds.filter(id => id != null);
    if (!withDesigner.length) {
        return { designerId: null, error: null };
    }

    const sharedId = withDesigner[0];
    const allMatch = designerIds.every(id => id === sharedId);
    if (!allMatch) {
        return {
            designerId: null,
            error: 'Todos os projetos selecionados devem ter o mesmo projetista (ou nenhum com projetista definido).'
        };
    }

    return { designerId: sharedId, error: null };
}

/**
 * União das características dos ambientes agrupados (cada característica uma vez).
 * @returns {Promise<number[]>}
 */
async function mergeOrderProjectCharacteristicIdsForAggregation(childProjectIds = []) {
    const projectIds = [...new Set((childProjectIds || []).map(id => Number(id)).filter(Boolean))];
    if (!projectIds.length || typeof fetchOrderProjectCharacteristicsMap !== 'function') {
        return [];
    }

    const characteristicsMap = await fetchOrderProjectCharacteristicsMap(projectIds);
    const byCharacteristicId = new Map();

    projectIds.forEach(projectId => {
        (characteristicsMap.get(projectId) || []).forEach(row => {
            const characteristicId = Number(row.characteristicId || row.characteristic?.id);
            if (!characteristicId || byCharacteristicId.has(characteristicId)) return;
            byCharacteristicId.set(characteristicId, row);
        });
    });

    return [...byCharacteristicId.values()]
        .sort((a, b) => {
            const sortA = Number(a.characteristic?.sortOrder ?? 0);
            const sortB = Number(b.characteristic?.sortOrder ?? 0);
            if (sortA !== sortB) return sortA - sortB;
            return String(a.characteristic?.name || '').localeCompare(
                String(b.characteristic?.name || ''),
                'pt-BR',
                { sensitivity: 'base' }
            );
        })
        .map(row => Number(row.characteristicId || row.characteristic?.id))
        .filter(Boolean);
}

const THIRD_PARTY_PROJECT_AGGREGATOR_STATUS_RANK = {
    Approved: 4,
    InReview: 3,
    Sent: 2,
    Open: 1
};

function getThirdPartyProjectAggregatorKeepScore(thirdPartyProject) {
    const status = String(thirdPartyProject?.status || '');
    const rank = THIRD_PARTY_PROJECT_AGGREGATOR_STATUS_RANK[status] || 0;
    const hasFile = Boolean(String(thirdPartyProject?.filePath || '').trim());
    return {
        rank,
        hasFile,
        id: Number(thirdPartyProject?.id) || 0
    };
}

function getThirdPartyProjectAggregatorMergeKey(thirdPartyProject) {
    const subtypeId = Number(thirdPartyProject?.thirdPartySubtypeId);
    if (subtypeId > 0) return `subtype:${subtypeId}`;
    const characteristicId = Number(thirdPartyProject?.projectCharacteristicId);
    if (characteristicId > 0) return `char:${characteristicId}`;
    return `id:${Number(thirdPartyProject?.id) || 0}`;
}

/**
 * Move projetos de terceiros dos ambientes agrupados para o agrupador.
 * Mesmo subtipo/característica: mantém o mais avançado (com arquivo, se houver) e exclui duplicados.
 */
async function moveMergedThirdPartyProjectsToAggregatorFromChildren(
    aggregatorId,
    childProjectIds = [],
    options = {}
) {
    const normalizedAggregatorId = Number(aggregatorId);
    const projectIds = [...new Set((childProjectIds || []).map(id => Number(id)).filter(Boolean))];
    if (!normalizedAggregatorId || !projectIds.length) {
        return { movedIds: [], deletedIds: [] };
    }

    if (typeof fetchThirdPartyProjectsByOrderProjectIds !== 'function') {
        return { movedIds: [], deletedIds: [] };
    }

    const thirdPartyProjects = await fetchThirdPartyProjectsByOrderProjectIds(projectIds);
    if (!thirdPartyProjects.length) {
        return { movedIds: [], deletedIds: [] };
    }

    const groups = new Map();
    thirdPartyProjects.forEach(project => {
        const key = getThirdPartyProjectAggregatorMergeKey(project);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(project);
    });

    const now = new Date().toISOString();
    const designerId = Number(options.designerId) || null;
    const movedIds = [];
    const deletedIds = [];

    for (const group of groups.values()) {
        const sorted = [...group].sort((a, b) => {
            const scoreA = getThirdPartyProjectAggregatorKeepScore(a);
            const scoreB = getThirdPartyProjectAggregatorKeepScore(b);
            if (scoreB.rank !== scoreA.rank) return scoreB.rank - scoreA.rank;
            if (scoreB.hasFile !== scoreA.hasFile) return scoreB.hasFile ? 1 : -1;
            return scoreA.id - scoreB.id;
        });

        const keeper = sorted[0];
        const duplicates = sorted.slice(1);
        const keeperId = Number(keeper?.id);
        if (!keeperId) continue;

        const updatePayload = {
            orderProjectId: normalizedAggregatorId,
            updatedAt: now,
            updatedById: currentUser?.id || null
        };
        if (designerId && !Number(keeper.designerId)) {
            updatePayload.designerId = designerId;
        }

        const { error: updateError } = await supabaseClient
            .from('ThirdPartyProject')
            .update(updatePayload)
            .eq('id', keeperId);

        if (updateError) {
            throw new Error(formatThirdPartyProjectMutationError?.(updateError) || updateError.message);
        }

        movedIds.push(keeperId);

        const duplicateIds = duplicates.map(row => Number(row.id)).filter(Boolean);
        if (duplicateIds.length) {
            const { error: deleteError } = await supabaseClient
                .from('ThirdPartyProject')
                .delete()
                .in('id', duplicateIds);

            if (deleteError) {
                throw new Error(formatThirdPartyProjectMutationError?.(deleteError) || deleteError.message);
            }

            deletedIds.push(...duplicateIds);
        }
    }

    return { movedIds, deletedIds };
}

function getOrderProjectAggregatorRevisionTypes() {
    if (typeof ORDER_PROJECT_REVISION_DB_TYPES !== 'undefined' && ORDER_PROJECT_REVISION_DB_TYPES.length) {
        return ORDER_PROJECT_REVISION_DB_TYPES;
    }
    return ['commercial_technical', 'commercial_commercial', 'technical_reviewer'];
}

function sortOrderProjectAggregatorRevisionsChronologically(revisions = []) {
    return [...(revisions || [])].sort((left, right) => {
        const leftTime = new Date(left?.createdAt || 0).getTime();
        const rightTime = new Date(right?.createdAt || 0).getTime();
        if (leftTime !== rightTime) return leftTime - rightTime;
        return Number(left?.id || 0) - Number(right?.id || 0);
    });
}

function getOrderProjectAggregatorRevisionOpenStatus() {
    return typeof REVISION_STATUS_OPEN !== 'undefined' ? REVISION_STATUS_OPEN : 'open';
}

function getOrderProjectAggregatorRevisionClosedStatus() {
    return typeof REVISION_STATUS_CLOSED !== 'undefined' ? REVISION_STATUS_CLOSED : 'closed';
}

function normalizeOrderProjectAggregatorRevisionStatus(status) {
    const openStatus = getOrderProjectAggregatorRevisionOpenStatus();
    const normalized = String(status || '').trim().toLowerCase();
    return normalized === openStatus ? openStatus : getOrderProjectAggregatorRevisionClosedStatus();
}

function buildMergedOpenOrderProjectRevisionMeta(revisions = []) {
    const sorted = sortOrderProjectAggregatorRevisionsChronologically(revisions);
    if (!sorted.length) return null;

    const openStatus = getOrderProjectAggregatorRevisionOpenStatus();

    return {
        status: openStatus,
        revisionStartedAt: sorted
            .map(revision => revision?.revisionStartedAt)
            .filter(Boolean)
            .sort()[0] || null,
        revisionCompletedAt: null,
        createdById: sorted.find(revision => revision?.createdById)?.createdById || currentUser?.id || null
    };
}

function getOrderProjectRevisionActivitiesSorted(revisionId, activitiesByRevisionId = {}) {
    const normalizedRevisionId = Number(revisionId);
    if (!normalizedRevisionId) return [];

    return (activitiesByRevisionId[normalizedRevisionId] || []).slice().sort((left, right) => {
        const orderDiff = Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0);
        if (orderDiff !== 0) return orderDiff;
        return Number(left?.id || 0) - Number(right?.id || 0);
    });
}

function collectMergedOrderProjectRevisionActivities(revisions = [], activitiesByRevisionId = {}) {
    const sortedRevisions = sortOrderProjectAggregatorRevisionsChronologically(revisions);
    const merged = [];

    sortedRevisions.forEach(revision => {
        const revisionId = Number(revision?.id);
        const activities = (activitiesByRevisionId[revisionId] || []).slice().sort((left, right) => {
            const orderDiff = Number(left?.sortOrder || 0) - Number(right?.sortOrder || 0);
            if (orderDiff !== 0) return orderDiff;
            return Number(left?.id || 0) - Number(right?.id || 0);
        });
        merged.push(...activities);
    });

    return merged;
}

/**
 * Migra revisões dos ambientes para o agrupador:
 * - Fechadas: uma revisão no agrupador por revisão de origem (datas preservadas).
 * - Abertas: uma revisão unificada por tipo, com todas as atividades.
 */
async function migrateMergedOrderProjectRevisionsToAggregator(aggregatorId, childProjectIds = []) {
    const normalizedAggregatorId = Number(aggregatorId);
    const projectIds = [...new Set((childProjectIds || []).map(id => Number(id)).filter(Boolean))];
    if (!normalizedAggregatorId || !projectIds.length) {
        return { mergedRevisionIds: [], deletedRevisionIds: [], movedActivityCount: 0 };
    }

    if (typeof fetchRevisionsByOrderProjectIds !== 'function') {
        return { mergedRevisionIds: [], deletedRevisionIds: [], movedActivityCount: 0 };
    }

    const revisionTypes = getOrderProjectAggregatorRevisionTypes();
    const childRevisions = await fetchRevisionsByOrderProjectIds(projectIds, revisionTypes);
    if (!childRevisions.length) {
        return { mergedRevisionIds: [], deletedRevisionIds: [], movedActivityCount: 0 };
    }

    const openStatus = getOrderProjectAggregatorRevisionOpenStatus();
    const closedStatus = getOrderProjectAggregatorRevisionClosedStatus();
    const openRevisionsByType = new Map();
    const closedRevisions = [];

    (childRevisions || []).forEach(revision => {
        const revisionType = String(revision?.revisionType || '').trim();
        if (!revisionType) return;

        if (normalizeOrderProjectAggregatorRevisionStatus(revision?.status) === openStatus) {
            if (!openRevisionsByType.has(revisionType)) {
                openRevisionsByType.set(revisionType, []);
            }
            openRevisionsByType.get(revisionType).push(revision);
            return;
        }

        closedRevisions.push(revision);
    });

    const allChildRevisionIds = childRevisions.map(revision => Number(revision.id)).filter(Boolean);
    const activities = typeof fetchRevisionActivitiesByRevisionIds === 'function'
        ? await fetchRevisionActivitiesByRevisionIds(allChildRevisionIds)
        : [];

    const activitiesByRevisionId = {};
    (activities || []).forEach(activity => {
        const revisionId = Number(activity?.revisionId);
        if (!revisionId) return;
        if (!activitiesByRevisionId[revisionId]) activitiesByRevisionId[revisionId] = [];
        activitiesByRevisionId[revisionId].push(activity);
    });

    const mergedRevisionIds = [];
    const deletedRevisionIds = [...allChildRevisionIds];
    let movedActivityCount = 0;
    const now = new Date().toISOString();
    const activityRollbackRows = [];

    const rollbackMergedOrderProjectRevisions = async () => {
        for (const row of activityRollbackRows.slice().reverse()) {
            if (typeof updateRevisionActivity !== 'function') continue;
            await updateRevisionActivity(row.id, {
                revisionId: row.revisionId,
                sortOrder: row.sortOrder,
                updatedAt: now
            });
        }

        if (mergedRevisionIds.length) {
            await supabaseClient
                .from('Revision')
                .delete()
                .in('id', mergedRevisionIds);
        }
    };

    const moveActivityToRevision = async (activity, targetRevisionId, sortOrder) => {
        const activityId = Number(activity?.id);
        const targetId = Number(targetRevisionId);
        if (!activityId || !targetId) return;

        if (typeof updateRevisionActivity !== 'function') {
            throw new Error('Não foi possível mover atividades de revisão para o agrupador.');
        }

        activityRollbackRows.push({
            id: activityId,
            revisionId: Number(activity.revisionId),
            sortOrder: Number(activity.sortOrder || 0)
        });

        const { error: activityError } = await updateRevisionActivity(activityId, {
            revisionId: targetId,
            sortOrder: Number(sortOrder),
            updatedAt: activity?.updatedAt || now
        });

        if (activityError) {
            throw new Error(activityError.message || 'Erro ao mover atividade de revisão para o agrupador.');
        }

        movedActivityCount += 1;
    };

    try {
        const sortedClosedRevisions = sortOrderProjectAggregatorRevisionsChronologically(closedRevisions);
        for (const sourceRevision of sortedClosedRevisions) {
            const revisionType = String(sourceRevision?.revisionType || '').trim();
            const sourceRevisionId = Number(sourceRevision?.id);
            if (!revisionType || !sourceRevisionId) continue;

            const { data: createdRevision, error: createError } = await supabaseClient
                .from('Revision')
                .insert([{
                    orderProjectId: normalizedAggregatorId,
                    revisionType,
                    status: closedStatus,
                    revisionStartedAt: sourceRevision.revisionStartedAt || null,
                    revisionCompletedAt: sourceRevision.revisionCompletedAt || null,
                    createdAt: sourceRevision.createdAt || now,
                    updatedAt: sourceRevision.updatedAt || sourceRevision.createdAt || now,
                    createdById: sourceRevision.createdById || currentUser?.id || null,
                    updatedById: sourceRevision.updatedById || sourceRevision.createdById || currentUser?.id || null
                }])
                .select('id')
                .single();

            if (createError) {
                throw new Error(createError.message || 'Erro ao migrar revisão fechada para o agrupador.');
            }

            const targetRevisionId = Number(createdRevision?.id);
            if (!targetRevisionId) {
                throw new Error('Não foi possível migrar revisão fechada para o agrupador.');
            }

            mergedRevisionIds.push(targetRevisionId);

            const sourceActivities = getOrderProjectRevisionActivitiesSorted(sourceRevisionId, activitiesByRevisionId);
            for (const activity of sourceActivities) {
                await moveActivityToRevision(activity, targetRevisionId, activity.sortOrder);
            }
        }

        for (const [revisionType, openRevisionsOfType] of openRevisionsByType.entries()) {
            const mergedActivities = collectMergedOrderProjectRevisionActivities(openRevisionsOfType, activitiesByRevisionId);
            const meta = buildMergedOpenOrderProjectRevisionMeta(openRevisionsOfType);

            if (typeof createRevisionRecord !== 'function' || !meta) {
                throw new Error('Não foi possível consolidar revisões abertas dos ambientes.');
            }

            const { data: createdRevision, error: createError } = await createRevisionRecord({
                orderProjectId: normalizedAggregatorId,
                revisionType,
                status: meta.status
            });

            if (createError) {
                if (typeof isRevisionOneOpenPerSubjectConstraintError === 'function'
                    && isRevisionOneOpenPerSubjectConstraintError(createError)) {
                    throw new Error('Já existe revisão aberta no agrupador para o mesmo tipo. Conclua ou cancele antes de agrupar.');
                }
                throw new Error(createError.message || 'Erro ao criar revisão aberta consolidada no agrupador.');
            }

            const mergedRevisionId = Number(createdRevision?.id);
            if (!mergedRevisionId) {
                throw new Error('Não foi possível criar revisão aberta consolidada no agrupador.');
            }

            mergedRevisionIds.push(mergedRevisionId);

            const metaPayload = {
                revisionStartedAt: meta.revisionStartedAt,
                revisionCompletedAt: null,
                createdAt: sortOrderProjectAggregatorRevisionsChronologically(openRevisionsOfType)[0]?.createdAt || now,
                updatedAt: openRevisionsOfType
                    .map(revision => revision?.updatedAt)
                    .filter(Boolean)
                    .sort()
                    .pop() || now
            };
            if (meta.createdById) {
                metaPayload.createdById = meta.createdById;
            }
            if (currentUser?.id) {
                metaPayload.updatedById = currentUser.id;
            }

            const { error: metaError } = await supabaseClient
                .from('Revision')
                .update(metaPayload)
                .eq('id', mergedRevisionId);

            if (metaError) {
                throw new Error(metaError.message || 'Erro ao atualizar revisão aberta consolidada.');
            }

            for (let index = 0; index < mergedActivities.length; index += 1) {
                await moveActivityToRevision(mergedActivities[index], mergedRevisionId, index);
            }
        }

        if (deletedRevisionIds.length) {
            const { error: deleteError } = await supabaseClient
                .from('Revision')
                .delete()
                .in('id', deletedRevisionIds);

            if (deleteError) {
                throw new Error(deleteError.message || 'Erro ao remover revisões antigas dos ambientes.');
            }
        }
    } catch (error) {
        await rollbackMergedOrderProjectRevisions();
        throw error;
    }

    return { mergedRevisionIds, deletedRevisionIds, movedActivityCount };
}

/**
 * Grava no agrupador o merge das características dos filhos (e projetos de terceiros vinculados, se aplicável).
 * @returns {Promise<number[]>} ids de características aplicados
 */
async function applyMergedOrderProjectCharacteristicsToAggregator(
    aggregatorId,
    childProjectIds = [],
    options = {}
) {
    const normalizedAggregatorId = Number(aggregatorId);
    const projectIds = [...new Set((childProjectIds || []).map(id => Number(id)).filter(Boolean))];
    if (!normalizedAggregatorId || !projectIds.length) return [];

    await moveMergedThirdPartyProjectsToAggregatorFromChildren(
        normalizedAggregatorId,
        projectIds,
        options
    );

    const characteristicIds = await mergeOrderProjectCharacteristicIdsForAggregation(projectIds);
    if (characteristicIds.length && typeof replaceOrderProjectCharacteristics === 'function') {
        await replaceOrderProjectCharacteristics(normalizedAggregatorId, characteristicIds);
    }

    const orderId = Number(options.orderId);
    if (orderId && characteristicIds.length && typeof createThirdPartyProjectsForOrderProjectCharacteristics === 'function') {
        await createThirdPartyProjectsForOrderProjectCharacteristics({
            orderProjectId: normalizedAggregatorId,
            orderId,
            characteristicIds,
            designerId: options.designerId || null
        });
    }

    return characteristicIds;
}

/** IDs de projetos para o e-mail de associação do projetista (só o agrupador, não os filhos). */
function resolveDesignerAssignmentNotificationProjectIds(projectId, project = null) {
    const normalizedId = Number(projectId);
    if (!normalizedId) return [];

    if (project && isOrderProjectGroupedChild(project)) {
        return [];
    }

    if (project && isOrderProjectAggregator(project)) {
        return [normalizedId];
    }

    return [normalizedId];
}

/**
 * Replica designerId do agrupador para os filhos vinculados (sem e-mail).
 * Retorna os ids dos filhos atualizados.
 */
async function allocateAggregatorOrderProjectCode() {
    const { data, error } = await supabaseClient.rpc('allocate_aggregator_order_project_code');

    if (error) {
        if (error.message?.includes('allocate_aggregator_order_project_code')) {
            throw new Error('Execute supabase/feats/order-project-aggregator-project-code-and-sync.sql no Supabase SQL Editor.');
        }
        throw error;
    }

    const code = String(data || '').trim();
    if (!code) {
        throw new Error('Não foi possível gerar o código do projeto agrupador.');
    }

    return code;
}

async function replicateOrderProjectAggregatorChildFields(projectId, fieldValues = {}, meta = {}, project = null) {
    const normalizedId = Number(projectId);
    if (!normalizedId) return [];

    const isAggregator = project
        ? isOrderProjectAggregator(project)
        : await isOrderProjectAggregatorById(normalizedId);

    if (!isAggregator) return [];

    const childIds = await fetchOrderProjectAggregatorChildIds(normalizedId);
    if (!childIds.length) return [];

    const allowedKeys = [
        'statusId',
        'designerId',
        'cabinetMakerId',
        'internalAssemblyStartDate',
        'internalAssemblyEndDate',
        'productionMonth'
    ];
    const payload = {};
    allowedKeys.forEach(key => {
        if (Object.prototype.hasOwnProperty.call(fieldValues, key)) {
            payload[key] = fieldValues[key];
        }
    });

    if (!Object.keys(payload).length) return childIds;

    if (meta.updatedById) payload.updatedById = meta.updatedById;
    if (meta.updatedAt) payload.updatedAt = meta.updatedAt;

    const { error } = await supabaseClient
        .from('OrderProject')
        .update(payload)
        .in('id', childIds);

    if (error) {
        console.error('replicateOrderProjectAggregatorChildFields:', error);
        throw error;
    }

    return childIds;
}

async function applyOrderProjectDesignerAssignmentToAggregatorChildren(
    projectId,
    designerId,
    meta = {},
    project = null,
    options = {}
) {
    const normalizedProjectId = Number(projectId);
    const normalizedDesignerId = Number(designerId) || null;
    const childIds = await replicateOrderProjectAggregatorChildFields(
        projectId,
        { designerId: normalizedDesignerId },
        meta,
        project
    );

    if (normalizedDesignerId && typeof syncThirdPartyProjectDesignersForOrderProjects === 'function') {
        const orderProjectIds = [...new Set(
            [normalizedProjectId, ...(childIds || [])].map(id => Number(id)).filter(Boolean)
        )];
        await syncThirdPartyProjectDesignersForOrderProjects(
            orderProjectIds,
            normalizedDesignerId,
            options
        );
    }

    return childIds;
}

function renderPendenciasProjectNameHtml(project, nameOverride = null) {
    const name = escapeHtml(
        nameOverride
        || project?.name
        || project?.orderProject?.name
        || '—'
    );
    const badge = typeof renderAggregatorProjectNoticeHtml === 'function'
        ? renderAggregatorProjectNoticeHtml(project)
        : '';

    return `<span class="inline-flex flex-wrap items-center gap-1.5">${name}${badge}</span>`;
}
