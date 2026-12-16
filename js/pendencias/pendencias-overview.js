const PENDENCIAS_OVERVIEW_DESCRIPTIONS = {
    consultor: {
        conferencia: 'Conferências enviadas aguardando retorno do consultor.',
        'em-revisao-comercial': 'Projetos em revisão comercial (consultor) aguardando aprovação.',
        'aguardando-aprovacao': 'Projetos aguardando aprovação comercial.',
        'aguardando-entrega-tecnica': 'Projetos dos seus pedidos aguardando entrega técnica (somente visualização).',
        requisicoes: 'Requisições (projeto e detalhamento) aguardando resposta do consultor.'
    },
    projetista: {
        'aguardando-projeto-tecnico': 'Projetos aguardando projeto técnico associados ao projetista.',
        'projeto-tecnico': 'Projetos em projeto técnico associados ao projetista.',
        'projetos-terceiros': 'Projetos de terceiros não aprovados sob responsabilidade do projetista.',
        'em-revisao': 'Projetos em revisão comercial (projetista) sob responsabilidade do projetista.',
        'em-revisao-tecnica-revisor': 'Projetos aguardando revisão técnica do revisor.',
        'em-revisao-tecnica-proj': 'Projetos em revisão técnica do projetista.',
        requisicao: 'Requisições aguardando resposta do projetista.',
        nomear: 'Projetos aguardando nomeação pelo projetista responsável.',
        'aguardando-ppcp': 'Projetos aguardando implantação PPCP.',
        implantacao: 'Implantações em aberto associadas ao PPCP.',
        detalhamento: 'Detalhamentos aguardando início ou em andamento.',
        'aguardando-medicao': 'Pedidos com projetos aguardando medição.',
        'aguardando-planta': 'Medições com projetos aguardando planta levantada.',
        conferencias: 'Pedidos com projetos em planta levantada aguardando conferência.'
    },
    'gestor-comercial': {
        'pendencia-por-consultor': 'Pendências de cada consultor ativo, agrupadas por tipo, pedido e projeto.',
        'aguardando-medicao': 'Projetos vendidos ou aguardando obra.',
        'aprovar-conferencia': 'Conferências confirmadas aguardando aprovação comercial.',
        'aguardando-entrega-tecnica': 'Projetos aguardando confirmação de entrega pelo gestor comercial.'
    },
    'gestor-projetos': {
        'carga-por-projetista': 'Carga atual de cada projetista: Aguardando Projeto Técnico até Detalhamento, mais projetos de terceiros. Projetista inativo aparece em Outros. Implantação conta para quem iniciou.',
        'projetos-sem-projetistas': 'Projetos aguardando projeto técnico sem responsável.',
        'terceiros-sem-projetistas': 'Projetos de terceiros sem projetista responsável.',
        'revisao-tecnica-revisor-gestor': 'Projetos em revisão técnica do revisor ainda sem revisor associado.',
        'aguardando-detalhamento': 'Detalhamentos sem projetista associado — associe na lista dedicada.'
    },
    'gestor-fabrica': {
        'aguardando-montagem-interna': 'Projetos em produção aguardando início da montagem interna.',
        'em-montagem': 'Projetos em montagem interna aguardando finalização.',
        expedicao: 'Projetos em expedição aguardando início da montagem externa.',
        'montagem-externa': 'Projetos em montagem externa aguardando finalização.',
        rota: 'Itens elegíveis para paradas de rota (todos os tipos somados), como na busca ao adicionar parada na expedição.',
        'ag-lib-medicao': 'Requisições de compra nos status Ag. Lib. de Medição (Fábrica ou Obra).'
    },
    compras: {
        'enviados-compras': 'Solicitações de compra em aberto geradas pela implantação.',
        'wps-item-registration': 'Cadastros de item WPS enviados ou em processo de orçamento.',
        assistencias: 'Assistências em orçamento ou separação aguardando Compras.'
    }
};

async function fetchPendenciasOverviewItemCount(sectionId, itemId) {
    try {
        switch (`${sectionId}:${itemId}`) {
            case 'consultor:conferencia': {
                const { error, projects, conferenceByProjectId } = await fetchPendenciasConsultorConferenciaProjects();
                if (error) return null;
                return groupPendenciasConsultorConferenciaByConference(projects, conferenceByProjectId).length;
            }
            case 'consultor:em-revisao-comercial': {
                const { error, projects } = await fetchPendenciasConsultorAguardandoAprovacaoProjects(PENDENCIAS_STATUS_EM_REVISAO_COMERCIAL);
                return error ? null : projects.length;
            }
            case 'consultor:aguardando-aprovacao': {
                const { error, projects } = await fetchPendenciasConsultorAguardandoAprovacaoProjects(PENDENCIAS_STATUS_AGUARDANDO_APROVACAO);
                return error ? null : projects.length;
            }
            case 'consultor:aguardando-entrega-tecnica': {
                if (typeof fetchPendenciasConsultorAguardandoEntregaTecnicaProjects !== 'function') return null;
                const { error, projects } = await fetchPendenciasConsultorAguardandoEntregaTecnicaProjects();
                return error ? null : projects.length;
            }
            case 'consultor:requisicoes': {
                const { error, requests } = await fetchPendenciasConsultorRequisicaoRequests();
                return error ? null : requests.length;
            }
            case 'consultor:projetos-terceiros': {
                if (typeof fetchThirdPartyProjectsSentForConsultor !== 'function') return null;
                const overviewMode = typeof isPendenciasConsultorConferenciaOverviewMode === 'function'
                    ? isPendenciasConsultorConferenciaOverviewMode()
                    : isAdmin();
                const projects = await fetchThirdPartyProjectsSentForConsultor({ overviewMode });
                return projects.length;
            }
            case 'projetista:aguardando-projeto-tecnico': {
                const { error, mine } = await fetchPendenciasAguardandoProjetoTecnico();
                return error ? null : mine.length;
            }
            case 'projetista:projeto-tecnico': {
                const { error, projects } = await fetchPendenciasProjetoTecnicoProjects();
                return error ? null : projects.length;
            }
            case 'projetista:projetos-terceiros': {
                if (typeof fetchThirdPartyProjectsForProjetista !== 'function') return null;
                const overviewMode = typeof isPendenciasProjetistaOverviewMode === 'function'
                    ? isPendenciasProjetistaOverviewMode()
                    : isAdmin();
                const projects = typeof filterPendenciasThirdPartyForProjetista === 'function'
                    ? filterPendenciasThirdPartyForProjetista(
                        await fetchThirdPartyProjectsForProjetista(currentUser?.id, {
                            includeAll: overviewMode
                        })
                    )
                    : await fetchThirdPartyProjectsForProjetista(currentUser?.id, {
                        includeAll: overviewMode
                    });
                return projects.length;
            }
            case 'projetista:em-revisao': {
                const { error, projects } = await fetchPendenciasEmRevisaoProjects();
                return error ? null : projects.length;
            }
            case 'projetista:em-revisao-tecnica-revisor': {
                const { error, projects } = await fetchPendenciasEmRevisaoTecnicaRevisorProjects();
                return error ? null : projects.length;
            }
            case 'projetista:em-revisao-tecnica-proj': {
                const { error, projects } = await fetchPendenciasEmRevisaoTecnicaProjProjects();
                return error ? null : projects.length;
            }
            case 'projetista:requisicao': {
                const { error, requests } = await fetchPendenciasRequisicaoRequests();
                return error ? null : requests.length;
            }
            case 'projetista:nomear': {
                const overviewMode = typeof isPendenciasProjetistaOverviewMode === 'function'
                    ? isPendenciasProjetistaOverviewMode()
                    : (isAdmin() || isGestorProjetos());
                const statusId = await getPendenciasStatusIdByName(PENDENCIAS_STATUS_NOMEAR);
                if (!statusId) return null;
                const result = await countPendenciasProjects(
                    overviewMode
                        ? { statusId }
                        : { statusId, designerId: Number(currentUser?.id) }
                );
                return result.error ? null : result.count;
            }
            case 'projetista:aguardando-ppcp': {
                const { error, count } = await countPendenciasProjectsByStatusName(PENDENCIAS_STATUS_AGUARDANDO_PPCP);
                return error ? null : count;
            }
            case 'projetista:implantacao': {
                const { error, count } = await countPendenciasImplantacoesAbertas();
                return error ? null : count;
            }
            case 'projetista:detalhamento': {
                const { error, records } = await fetchPendenciasDetalhamentosForProjetista(currentUser?.id, {
                    includeAll: typeof isPendenciasProjetistaOverviewMode === 'function'
                        && isPendenciasProjetistaOverviewMode()
                });
                return error ? null : records.length;
            }
            case 'projetista:aguardando-medicao': {
                const { error, orders } = await fetchPendenciasProjetistaAguardandoMedicaoOrders();
                return error ? null : orders.length;
            }
            case 'projetista:aguardando-planta': {
                const { error, medicoes } = await fetchPendenciasAguardandoPlantaMedicoes();
                return error ? null : medicoes.length;
            }
            case 'projetista:conferencias': {
                const { error, orders } = await fetchPendenciasProjetistaConferenciasOrders();
                return error ? null : orders.length;
            }
            case 'gestor-comercial:pendencia-por-consultor': {
                if (typeof countPendenciasConsultantPendingTotal !== 'function') return null;
                const { error, count } = await countPendenciasConsultantPendingTotal();
                return error ? null : count;
            }
            case 'gestor-comercial:aguardando-medicao': {
                const statusIds = await getPendenciasStatusIdsByNames(PENDENCIAS_AGUARDANDO_MEDICAO_LIST_STATUSES);
                if (!statusIds.length) return null;
                const result = await countPendenciasProjects({ statusIds });
                return result.error ? null : result.count;
            }
            case 'gestor-comercial:aprovar-conferencia': {
                const { error, projects, conferenceByProjectId } = await fetchPendenciasAprovarConferenciaProjects();
                if (error) return null;
                return groupPendenciasConsultorConferenciaByConference(projects, conferenceByProjectId).length;
            }
            case 'gestor-comercial:aguardando-entrega-tecnica': {
                const { error, count } = await countPendenciasProjectsByStatusName(PENDENCIAS_STATUS_AGUARDANDO_ENTREGA_TECNICA);
                return error ? null : count;
            }
            case 'gestor-projetos:carga-por-projetista': {
                if (typeof countPendenciasProjetistaWorkload !== 'function') return null;
                const { error, count } = await countPendenciasProjetistaWorkload();
                return error ? null : count;
            }
            case 'gestor-projetos:projetos-sem-projetistas': {
                const statusId = await getPendenciasStatusIdByName(PENDENCIAS_STATUS_AGUARDANDO_PT);
                if (!statusId) return null;
                const result = await countPendenciasProjects({ statusId, unassignedOnly: true });
                return result.error ? null : result.count;
            }
            case 'gestor-projetos:revisao-tecnica-revisor-gestor': {
                if (typeof fetchPendenciasGestorRevisaoTecnicaRevisorProjects !== 'function') return null;
                const { error, projects } = await fetchPendenciasGestorRevisaoTecnicaRevisorProjects();
                return error ? null : projects.length;
            }
            case 'gestor-projetos:terceiros-sem-projetistas': {
                const { count, error } = await supabaseClient
                    .from('ThirdPartyProject')
                    .select('id', { count: 'exact', head: true })
                    .is('designerId', null)
                    .neq('status', THIRD_PARTY_PROJECT_STATUS_APPROVED)
                    .neq('status', THIRD_PARTY_PROJECT_STATUS_CANCELED);
                if (error?.message?.includes('ThirdPartyProject')) return 0;
                if (error) return null;
                return count ?? 0;
            }
            case 'gestor-projetos:aguardando-detalhamento': {
                const { error, records } = await fetchPendenciasDetalhamentosSemProjetista();
                return error ? null : records.length;
            }
            case 'gestor-fabrica:aguardando-montagem-interna':
            case 'gestor-fabrica:em-montagem':
            case 'gestor-fabrica:expedicao':
            case 'gestor-fabrica:montagem-externa': {
                const statusByItem = {
                    'aguardando-montagem-interna': PENDENCIAS_STATUS_EM_PRODUCAO,
                    'em-montagem': PENDENCIAS_STATUS_MONTAGEM_INTERNA,
                    expedicao: PENDENCIAS_STATUS_EXPEDICAO,
                    'montagem-externa': PENDENCIAS_STATUS_MONTAGEM_EXTERNA
                };
                const statusName = statusByItem[itemId];
                if (!statusName) return null;
                if (typeof getPendenciasGestorFabricaOverviewCountsByStatusName !== 'function') {
                    const { error, count } = await countPendenciasProjectsByStatusName(statusName);
                    return error ? null : count;
                }
                const { error, byName } = await getPendenciasGestorFabricaOverviewCountsByStatusName();
                if (error) return null;
                return byName?.[statusName] ?? 0;
            }
            case 'gestor-fabrica:rota': {
                if (typeof fetchExpeditionEntitiesForFabricaRotaPreview !== 'function') return null;
                const { items, errors } = await fetchExpeditionEntitiesForFabricaRotaPreview();
                if (errors.length && !items.length) return null;
                return items.length;
            }
            case 'gestor-fabrica:ag-lib-medicao': {
                if (typeof canSeePendenciasFabricaAgLibMedicaoMenu === 'function'
                    && !canSeePendenciasFabricaAgLibMedicaoMenu()) {
                    return 0;
                }
                if (typeof fetchPendenciasFabricaAgLibMedicao === 'function') {
                    const { error, items } = await fetchPendenciasFabricaAgLibMedicao();
                    return error ? null : (items || []).length;
                }
                if (typeof fetchPendenciasComprasByStatuses === 'function'
                    && typeof getCompraAguardandoLibMedicaoStatusNames === 'function') {
                    const { error, items } = await fetchPendenciasComprasByStatuses(
                        getCompraAguardandoLibMedicaoStatusNames()
                    );
                    return error ? null : (items || []).length;
                }
                return null;
            }
            case 'compras:enviados-compras': {
                const { error, items } = await fetchPendenciasEnviadosCompras();
                return error ? null : items.length;
            }
            case 'compras:wps-item-registration': {
                if (typeof canActWpsItemRegistrationBuyer === 'function' && !canActWpsItemRegistrationBuyer()) {
                    return 0;
                }
                if (typeof fetchWpsItemRegistrationRequests !== 'function') return null;
                const sentStatus = typeof WPS_ITEM_REGISTRATION_STATUS_SENT !== 'undefined'
                    ? WPS_ITEM_REGISTRATION_STATUS_SENT
                    : 'Sent';
                const inBudgetStatus = typeof WPS_ITEM_REGISTRATION_STATUS_IN_BUDGET !== 'undefined'
                    ? WPS_ITEM_REGISTRATION_STATUS_IN_BUDGET
                    : 'InBudget';
                const { data, error } = await fetchWpsItemRegistrationRequests({
                    statusIn: [sentStatus, inBudgetStatus]
                });
                if (error?.message?.includes('WpsItemRegistrationRequest')) return 0;
                return error ? null : (data || []).length;
            }
            case 'compras:assistencias': {
                if (typeof canSeePendenciasComprasMenu === 'function' && !canSeePendenciasComprasMenu()) {
                    return 0;
                }
                if (typeof fetchPendenciasAssistencias === 'function') {
                    const { error, records } = await fetchPendenciasAssistencias();
                    if (error?.message?.includes('AssistanceRequest')) return 0;
                    return error ? null : (records || []).length;
                }
                const { count, error } = await supabaseClient
                    .from('AssistanceRequest')
                    .select('id', { count: 'exact', head: true })
                    .in('status', ['Quote', 'Separation']);
                if (error?.message?.includes('AssistanceRequest')) return 0;
                return error ? null : (count ?? 0);
            }
            default:
                return null;
        }
    } catch (error) {
        console.error('fetchPendenciasOverviewItemCount:', sectionId, itemId, error);
        return null;
    }
}

function getPendenciasOverviewItemDescription(sectionId, itemId) {
    return PENDENCIAS_OVERVIEW_DESCRIPTIONS[sectionId]?.[itemId] || '';
}

function formatPendenciasOverviewCount(count) {
    if (count === null || count === undefined) return '—';
    return String(count);
}

function getPendenciasOverviewCardAccentClass(count) {
    if (count === null || count === undefined) return 'border-slate-200 bg-white';
    if (count === 0) return 'border-slate-200 bg-slate-50/80';
    return 'border-violet-200 bg-violet-50/40 hover:border-violet-300 hover:bg-violet-50/70';
}

function getPendenciasOverviewCountClass(count) {
    if (count === null || count === undefined) return 'text-slate-400';
    if (count === 0) return 'text-slate-400';
    return 'text-violet-900';
}

function renderPendenciasSectionOverview(section, cards) {
    const content = document.getElementById('pendencias-content');
    if (!content) return;

    const totalCount = cards.reduce((sum, card) => (
        typeof card.count === 'number' ? sum + card.count : sum
    ), 0);
    const hasError = cards.some(card => card.count === null);

    const cardsHtml = cards.map(card => {
        const accentClass = getPendenciasOverviewCardAccentClass(card.count);
        const countClass = getPendenciasOverviewCountClass(card.count);
        const countLabel = card.count === 1 ? 'pendência' : 'pendências';

        return `
            <button type="button"
                class="pendencias-overview-card group text-left rounded-xl border p-4 shadow-sm transition-colors ${accentClass}"
                data-pendencias-overview-item="${escapeHtml(card.id)}">
                <p class="text-xs font-semibold uppercase tracking-wide text-slate-500 group-hover:text-violet-800">
                    ${escapeHtml(card.label)}
                </p>
                <p class="pendencias-overview-count mt-2 text-3xl font-bold tabular-nums ${countClass}">
                    ${escapeHtml(formatPendenciasOverviewCount(card.count))}
                </p>
                <p class="text-[11px] text-slate-400 mt-1">${escapeHtml(countLabel)}</p>
                ${card.description
                    ? `<p class="text-xs text-slate-500 mt-3 leading-relaxed">${escapeHtml(card.description)}</p>`
                    : ''}
            </button>
        `;
    }).join('');

    content.innerHTML = `
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div class="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap justify-between items-center gap-2">
                <div>
                    <h3 class="font-bold text-sm text-slate-900">${escapeHtml(section.label)}</h3>
                    <p class="text-xs text-slate-400 mt-0.5">
                        Resumo das pendências${hasError ? '' : ` — ${totalCount} no total`}.
                    </p>
                </div>
                <button type="button" id="btn-pendencias-refresh-overview"
                    class="order-tab-action-btn text-xs bg-white border border-violet-200 text-violet-800 px-3 py-1.5 rounded-lg font-medium hover:bg-violet-50">
                    ${renderRefreshButtonInnerHtml()}
                </button>
            </div>
            <div class="p-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    ${cardsHtml || '<p class="text-xs text-slate-400 text-center py-8 col-span-full">Nenhum submenu disponível para o seu perfil.</p>'}
                </div>
                ${hasError
                    ? '<p class="text-xs text-amber-600 mt-4">Alguns totais não puderam ser carregados. Tente atualizar.</p>'
                    : ''}
            </div>
        </div>
    `;

    content.querySelector('#btn-pendencias-refresh-overview')
        ?.addEventListener('click', () => loadPendenciasSectionOverview({ invalidateCountCache: true }));

    content.querySelectorAll('.pendencias-overview-card').forEach(button => {
        button.addEventListener('click', async () => {
            pendenciasActiveItem = button.dataset.pendenciasOverviewItem;
            renderPendenciasSidebar();
            if (typeof persistPendenciasNavState === 'function') persistPendenciasNavState();
            loadPendenciasContent();
        });
    });
}

async function loadPendenciasSectionOverview(options = {}) {
    setPendenciasActionLoading(false);

    if (options.invalidateCountCache && typeof invalidatePendenciasOrderProjectCountCache === 'function') {
        invalidatePendenciasOrderProjectCountCache();
    }

    const content = document.getElementById('pendencias-content');
    if (content) {
        content.innerHTML = '<p class="text-xs text-slate-400 text-center py-10">Carregando resumo...</p>';
    }

    if (typeof loadOrderProjectStatusesCache === 'function') {
        await loadOrderProjectStatusesCache();
    }

    const sections = getPendenciasSidebarSections();
    const section = sections.find(item => item.id === pendenciasActiveSection);

    if (!section) {
        renderPendenciasPlaceholder('Pendências', 'Nenhum menu disponível.');
        return;
    }

    const countResults = await Promise.all(
        section.items.map(async item => {
            const count = await fetchPendenciasOverviewItemCount(section.id, item.id);
            return {
                id: item.id,
                label: item.label,
                count,
                description: getPendenciasOverviewItemDescription(section.id, item.id)
            };
        })
    );

    renderPendenciasSectionOverview(section, countResults);
}

async function refreshPendenciasOverviewCounts() {
    if (typeof invalidatePendenciasOrderProjectCountCache === 'function') {
        invalidatePendenciasOrderProjectCountCache();
    }
    if (typeof scheduleAppDocumentTitlePendenciasCountRefresh === 'function') {
        scheduleAppDocumentTitlePendenciasCountRefresh(100);
    }
    if (!pendenciasActiveItem && pendenciasActiveSection) {
        await loadPendenciasSectionOverview();
    }
}

const APP_DOCUMENT_TITLE_BRAND = 'FGP';
const APP_DOCUMENT_TITLE_SUFFIX = 'Formighieri Gestão de Processos';

function getAppDocumentTitleBase() {
    return `${APP_DOCUMENT_TITLE_BRAND} - ${APP_DOCUMENT_TITLE_SUFFIX}`;
}

function applyAppDocumentTitle(pendingCount) {
    const base = getAppDocumentTitleBase();
    if (!currentUser?.id) {
        document.title = base;
        return;
    }
    if (typeof canAccessPendencias === 'function' && !canAccessPendencias()) {
        document.title = base;
        return;
    }

    const count = Number(pendingCount);
    if (!Number.isFinite(count) || count <= 0) {
        document.title = base;
        return;
    }

    document.title = `${APP_DOCUMENT_TITLE_BRAND} (${count}) - ${APP_DOCUMENT_TITLE_SUFFIX}`;
}

function resetAppDocumentTitle() {
    document.title = getAppDocumentTitleBase();
}

async function fetchPendenciasUserTotalCount() {
    if (!currentUser?.id) {
        return 0;
    }
    if (typeof canAccessPendencias !== 'function' || !canAccessPendencias()) {
        return 0;
    }
    if (typeof getPendenciasSidebarSections !== 'function') {
        return 0;
    }

    if (typeof loadOrderProjectStatusesCache === 'function') {
        await loadOrderProjectStatusesCache();
    }

    const sections = getPendenciasSidebarSections();
    const countTasks = [];

    sections.forEach(section => {
        (section.items || []).forEach(item => {
            countTasks.push(fetchPendenciasOverviewItemCount(section.id, item.id));
        });
    });

    if (!countTasks.length) {
        return 0;
    }

    const counts = await Promise.all(countTasks);
    return counts.reduce((sum, count) => (
        typeof count === 'number' && count > 0 ? sum + count : sum
    ), 0);
}

let appDocumentTitleRefreshTimer = null;
let appDocumentTitleRefreshInFlight = null;

async function refreshAppDocumentTitlePendenciasCount() {
    if (appDocumentTitleRefreshInFlight) {
        return appDocumentTitleRefreshInFlight;
    }

    appDocumentTitleRefreshInFlight = (async () => {
        try {
            const total = await fetchPendenciasUserTotalCount();
            applyAppDocumentTitle(total);
            if (typeof handlePendenciasUserTotalCountForBrowserNotification === 'function') {
                handlePendenciasUserTotalCountForBrowserNotification(total);
            }
        } catch (error) {
            console.warn('refreshAppDocumentTitlePendenciasCount:', error);
        } finally {
            appDocumentTitleRefreshInFlight = null;
        }
    })();

    return appDocumentTitleRefreshInFlight;
}

function scheduleAppDocumentTitlePendenciasCountRefresh(delayMs = 400) {
    if (appDocumentTitleRefreshTimer) {
        clearTimeout(appDocumentTitleRefreshTimer);
    }
    appDocumentTitleRefreshTimer = window.setTimeout(() => {
        appDocumentTitleRefreshTimer = null;
        refreshAppDocumentTitlePendenciasCount();
    }, delayMs);
}

window.resetAppDocumentTitle = resetAppDocumentTitle;
window.scheduleAppDocumentTitlePendenciasCountRefresh = scheduleAppDocumentTitlePendenciasCountRefresh;
window.refreshAppDocumentTitlePendenciasCount = refreshAppDocumentTitlePendenciasCount;
