async function loadPendenciasMontagemExterna() {
    const content = document.getElementById('pendencias-content');
    if (content) {
        content.innerHTML = '<p class="text-xs text-slate-400 text-center py-10">Carregando projetos...</p>';
    }

    if (!canSeePendenciasExpedicaoMontagemExternaItems()) {
        renderPendenciasPlaceholder('Montagem Externa', 'Sem permissão para visualizar esta pendência.');
        return;
    }

    const { error, projects } = await fetchPendenciasProjectsByStatusName(PENDENCIAS_STATUS_MONTAGEM_EXTERNA);

    if (error) {
        renderPendenciasPlaceholder('Montagem Externa', `Erro ao carregar: ${error.message}`);
        return;
    }

    if (typeof attachOpenOrderProjectSubstatuses === 'function') {
        await attachOpenOrderProjectSubstatuses(projects);
    }

    renderPendenciasMontagemExternaList(projects);
}

function renderPendenciasMontagemExternaList(projects) {
    const content = document.getElementById('pendencias-content');
    if (!content) return;

    const canAct = canActPendenciasGestorProjetosMontagemExterna();
    const rows = (projects || []).map(project => mapPendenciasInteractiveIdentity(project, {
        statusName: getPendenciasProjectStatusName(project),
        externalAssemblySubstatusOpen: project.externalAssemblySubstatusOpen || [],
        externalAssemblySubstatusOpenCount: Number(project.externalAssemblySubstatusOpenCount) || 0,
        canManageMontagemExternaSubstatus: typeof canManageOrderProjectExternalAssemblySubstatus === 'function'
            && canManageOrderProjectExternalAssemblySubstatus(project)
    }));

    renderPendenciasInteractiveTableScreen(content, {
        title: 'Montagem Externa',
        subtitle: 'Projetos em montagem externa aguardando finalização.',
        refreshButtonId: 'pendencias-montagem-externa-refresh-btn',
        onRefresh: loadPendenciasMontagemExterna,
        tableId: 'pendencias-montagem-externa',
        rows,
        emptyMessage: 'Nenhum projeto em montagem externa.',
        minWidth: '880px',
        columns: [
            ...getPendenciasInteractiveIdentityColumns(),
            {
                key: 'externalAssemblySubstatusOpenCount',
                label: 'Substatus',
                cellClass: 'p-3 whitespace-normal max-w-[200px]',
                render: (row) => (row.externalAssemblySubstatusOpenCount
                    && typeof renderOrderProjectExternalAssemblySubstatusFlagsHtml === 'function'
                    ? renderOrderProjectExternalAssemblySubstatusFlagsHtml(row.externalAssemblySubstatusOpen)
                    : '—')
            },
            getPendenciasInteractiveStatusColumn(),
            getPendenciasInteractiveActionColumn({
                thClass: 'w-40',
                render: (row) => {
                    const substatusBtn = row.canManageMontagemExternaSubstatus
                        ? `<button type="button"
                            class="pendencias-montagem-externa-substatus-btn text-xs bg-amber-600 text-white hover:bg-amber-700 px-2.5 py-1 rounded-lg font-medium whitespace-nowrap"
                            data-project-id="${row.id}"
                            data-project-label="${escapeHtml(row.projectName || '')}">
                            Substatus
                        </button>`
                        : '';
                    const finalizeBtn = canAct
                        ? `<button type="button"
                            class="pendencias-montagem-externa-finalizar-btn text-xs px-2.5 py-1 rounded-lg font-medium bg-emerald-100 text-emerald-800 hover:bg-emerald-200 whitespace-nowrap"
                            data-project-id="${row.id}">
                            Finalizar
                        </button>`
                        : '';
                    if (!substatusBtn && !finalizeBtn) {
                        return '<span class="text-xs text-slate-300">—</span>';
                    }
                    return `<div class="flex flex-col gap-1 items-end">${substatusBtn}${finalizeBtn}</div>`;
                }
            })
        ],
        onBind(tbody) {
            tbody?.querySelectorAll('.pendencias-montagem-externa-finalizar-btn').forEach(button => {
                button.addEventListener('click', async () => {
                    await finalizePendenciasMontagemExterna(Number(button.dataset.projectId));
                });
            });
            tbody?.querySelectorAll('.pendencias-montagem-externa-substatus-btn').forEach(button => {
                button.addEventListener('click', async () => {
                    if (typeof openOrderProjectMontagemExternaSubstatusModal !== 'function') return;
                    const projectId = Number(button.dataset.projectId);
                    const projectHint = (projects || []).find(item => Number(item.id) === projectId) || null;
                    await openOrderProjectMontagemExternaSubstatusModal(
                        projectId,
                        button.dataset.projectLabel || '',
                        projectHint
                    );
                });
            });
        }
    });
}

async function finalizePendenciasMontagemExterna(projectId) {
    if (typeof finalizeMontagemExternaForProject !== 'function') return;

    await finalizeMontagemExternaForProject(projectId, {
        onSuccess: loadPendenciasMontagemExterna
    });
}