import { ItemDiffProvider } from './item-diff/ItemDiffContext';
/** Application entry point and composition of the workspace views. */
import { Capabilities } from './auth/Capabilities';
import { BrandProvider } from './brand/BrandContext';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PersonMenu } from './auth/PersonMenu';
import { ActionHistoryProvider } from './workspace/ActionHistoryContext';
import { AdminHost } from './admin/AdminHost';
import { AppDialogs } from './workspace/AppDialogs';
import { DetailsPanel } from './workspace/DetailsPanel';
import { SidebarResizeHandle } from './workspace/SidebarResizeHandle';
import { StatusFooter } from './workspace/StatusFooter';
import { useStableHandler } from './workspace/hooks/useStableHandler';
import { clampSidebarWidth } from './workspace/hooks/useSidebar';
import { useWorkbench } from './workspace/hooks/useWorkbench';
import { WorkspaceCanvas } from './workspace/WorkspaceCanvas';
import { WorkspaceHeader } from './workspace/WorkspaceHeader';
import { WorkspaceSidebar } from './workspace/WorkspaceSidebar';
import { WorkspaceToolbar } from './workspace/WorkspaceToolbar';
import { GitBanner } from './projects/GitBanner';
import { GLOSSARY_HEADING, GlossaryPage } from './glossary/GlossaryPage';
import { useGlossaryOpen } from './glossary/use-glossary-open';
import { GitSetupProvider } from './scm/GitSetup';
import { startBrowserReporting } from './observability/page-reporting';
import { startUiProfiling, UiProfiler } from './observability/ui-profiling';
// Stylesheet order matters: React Flow's base styles must come after the component styles and
// before the app's own overrides, as they always have.
import '@xyflow/react/dist/style.css';
import '../shared/fonts/fonts.css';
import '../shared/theme/theme.css';
import './style.css';
function App() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const {
    sample,
    sidebar,
    stale,
    current,
    source,
    setStale,
    saving,
    docsRef,
    setCurrent,
    setSource,
    deleteTarget,
    projects,
    selectedProject,
    selectProject,
    setDeleteTarget,
    sourceRef,
    setDeleted,
    workspaceEvents,
    trashOpen,
    trashVersion,
    setTrashOpen,
    renaming,
    setRenaming,
    exporting,
    setExporting,
    moving,
    setMoving,
    currentRef,
    importConflict,
    setImportConflict,
    projectActions,
    deleted,
    itemEditing,
    setSelected,
    setSelectedEdge,
    metrics,
    docs,
    setTab,
    setTrashVersion,
    showValidation,
    setShowValidation,
    validationState,
    sourceEditor,
    definition,
    setDefinition,
    importing,
    setImporting,
    creatingFile,
    setCreatingFile,
    importInto,
    importInput,
    pendingImport,
    setPendingImport,
    imports,
    tab,
    fileNavigation,
    suggestions,
    examples,
    busy,
    status,
    creationMenu,
    download,
    lineageState,
    setSearch,
    walkNavigation,
    neighborhoodFocus,
    selected,
    references,
    groupingOverview,
    grouping,
    search,
    inspector,
    selectEntity,
    selectedEdge,
    walk,
    dispatchWalk,
    entity,
  } = useWorkbench({ setMessage });
  const closeWorkspace = useStableHandler(sidebar.closeWorkspace);
  const treeAction = useStableHandler(projectActions.treeAction);
  const openDocument = useStableHandler(fileNavigation.openDocument);
  const refresh = useStableHandler(workspaceEvents.refresh);
  const loadExample = useStableHandler(examples.loadExample);
  const importIntoProject = useStableHandler(projectActions.importIntoProject);
  const createFile = useStableHandler(projectActions.createFile);
  const importFiles = useStableHandler(imports.importFiles);
  const showNeighborhood = useStableHandler(walkNavigation.showNeighborhood);
  const exportSource = useStableHandler(download);
  const flushSave = useStableHandler(saving.autosave.flush);
  const openStale = useStableHandler(saving.openStale);
  const glossaryShown = tab === 'glossary';
  const openGlossaryTerm = useGlossaryOpen({ docs, current, entities: validationState.model?.entities, openDocument, setTab, selectEntity });
  const shellClassName = ['shell', sidebar.sidebarOpen ? 'workspace-open' : 'workspace-closed', sidebar.resizingSidebar && 'sidebar-resizing'].filter(Boolean).join(' ');
  const canvasClassName = [
    'canvas-row',
    inspector.inspectorVisible && 'has-inspector',
    inspector.pageDetails && 'page-details',
    inspector.fullscreen.active && 'is-fullscreen',
    inspector.fullscreen.fallback && 'window-fill',
  ]
    .filter(Boolean)
    .join(' ');
  const emptyProject = current ? undefined : projects.find(item => item.slug === fileNavigation.emptyProjectSlug && !docs.some(d => d.project === item.slug));
  // After a clone or a change to a repository's projects, show the project's first file, or its
  // empty state.
  async function openProject(slug: string) {
    await workspaceEvents.refresh();
    fileNavigation.selectProject(slug);
  }

  function refreshComparisonBranch() {
    workspaceEvents.setGitVersion(value => value + 1);
    void refresh().catch(error => setMessage(error instanceof Error ? error.message : 'Could not reload the branch.'));
  }

  const content = (
    <GitSetupProvider onOpenProject={slug => void openProject(slug)}>
      <div className={shellClassName} style={{ '--sidebar-width': `${sidebar.sidebarWidth}px` } as React.CSSProperties}>
        {imports.domainDialog}
        {examples.domainDialog}
        <UiProfiler area="dialogs">
          <AppDialogs
            onSelectProject={selectProject}
            stale={stale}
            current={current}
            source={source}
            setStale={setStale}
            autosave={saving.autosave}
            docsRef={docsRef}
            setCurrent={setCurrent}
            setSource={setSource}
            setMessage={setMessage}
            deleteTarget={deleteTarget}
            projects={projects}
            setDeleteTarget={setDeleteTarget}
            sourceRef={sourceRef}
            setDeleted={setDeleted}
            refresh={refresh}
            trashOpen={trashOpen}
            trashVersion={trashVersion}
            setTrashOpen={setTrashOpen}
            renaming={renaming}
            setRenaming={setRenaming}
            exporting={exporting}
            setExporting={setExporting}
            moving={moving}
            setMoving={setMoving}
            currentRef={currentRef}
            importConflict={importConflict}
            setImportConflict={setImportConflict}
            importIntoProject={importIntoProject}
            deleted={deleted}
            undoDelete={projectActions.undoDelete}
            editing={itemEditing.editing}
            docText={itemEditing.docText}
            projectDocsOf={itemEditing.projectDocsOf}
            choicesFor={itemEditing.choicesFor}
            setEditing={itemEditing.setEditing}
            itemHints={saving.itemHints}
            applySaved={itemEditing.applySaved}
            setAdding={itemEditing.setAdding}
            setDeleting={itemEditing.setDeleting}
            openSourceAt={itemEditing.openSourceAt}
            adding={itemEditing.adding}
            documentOf={itemEditing.documentOf}
            setSelected={setSelected}
            setSelectedEdge={setSelectedEdge}
            deleting={itemEditing.deleting}
            rdfEditing={itemEditing.rdfEditing}
            setRdfEditing={itemEditing.setRdfEditing}
            setRdfDeleting={itemEditing.setRdfDeleting}
            rdfAdding={itemEditing.rdfAdding}
            setRdfAdding={itemEditing.setRdfAdding}
            rdfDeleting={itemEditing.rdfDeleting}
            wizard={itemEditing.wizard}
            kpiProject={metrics.kpiProject}
            selectedProject={selectedProject}
            docs={docs}
            kpis={metrics.kpis}
            setWizard={itemEditing.setWizard}
            setSelectedKpi={metrics.setSelectedKpi}
            setTab={setTab}
            committing={saving.committing}
            setCommitting={saving.setCommitting}
            setGitVersion={workspaceEvents.setGitVersion}
            setTrashVersion={setTrashVersion}
            showValidation={showValidation}
            setShowValidation={setShowValidation}
            validation={validationState.validation}
            validateAsShippedVersion={validationState.validateAsShippedVersion}
            sourceEditor={sourceEditor}
            definition={definition}
            setDefinition={setDefinition}
            importing={importing}
            setImporting={setImporting}
            creatingFile={creatingFile}
            setCreatingFile={setCreatingFile}
            createFile={createFile}
            importInto={importInto}
            importInput={importInput}
            pendingImport={pendingImport}
            setPendingImport={setPendingImport}
            commitImports={imports.commitImports}
          />
        </UiProfiler>
        <UiProfiler area="sidebar">
          <WorkspaceSidebar
            compact={sidebar.compact}
            sidebarOpen={sidebar.sidebarOpen}
            closeWorkspace={closeWorkspace}
            sidebarRef={sidebar.sidebarRef}
            tab={tab}
            setTab={setTab}
            setHistoryPath={itemEditing.setHistoryPath}
            projects={projects}
            selectedProject={selectedProject}
            selectProject={selectProject}
            current={current}
            treeAction={treeAction}
            docs={docs}
            openDocument={openDocument}
            setDeleteTarget={setDeleteTarget}
            setTrashOpen={setTrashOpen}
            suggestions={suggestions}
            setMessage={setMessage}
            refresh={refresh}
            loadExample={loadExample}
            busy={busy}
            setImporting={setImporting}
            importInput={importInput}
            importInto={importInto}
            importIntoProject={importIntoProject}
            importFiles={importFiles}
          />
        </UiProfiler>
        <SidebarResizeHandle
          compact={sidebar.compact}
          sidebarOpen={sidebar.sidebarOpen}
          sidebarWidth={sidebar.sidebarWidth}
          sidebarDrag={sidebar.sidebarDrag}
          setResizingSidebar={sidebar.setResizingSidebar}
          setSidebarWidth={sidebar.setSidebarWidth}
          clampSidebarWidth={clampSidebarWidth}
        />
        <main inert={sidebar.compact && sidebar.sidebarOpen}>
          <GitBanner status={status} />
          <WorkspaceHeader
            personMenu={<PersonMenu />}
            workspaceToggle={sidebar.workspaceToggle}
            compact={sidebar.compact}
            sidebarOpen={sidebar.sidebarOpen}
            setSidebarOpen={sidebar.setSidebarOpen}
            setSidebarHidden={sidebar.setSidebarHidden}
            model={validationState.model}
            current={current}
            projects={projects}
            newItems={creationMenu.newItems}
            download={exportSource}
            hasSource={!!source}
            saveStatus={saving.autosave.state.status}
            flush={flushSave}
            saveState={saving.saveState}
            saveStateShort={saving.saveStateShort}
            error={validationState.result.error}
            setShowValidation={setShowValidation}
            openStale={openStale}
            setCommitting={saving.setCommitting}
            status={status}
            page={glossaryShown ? GLOSSARY_HEADING : undefined}
          />
          {!glossaryShown && (!!current || !!source) && (
            <WorkspaceToolbar
              tab={tab}
              isContract={lineageState.isContract}
              setTab={setTab}
              setSearch={setSearch}
              showNeighborhood={showNeighborhood}
              neighborhoodFocus={neighborhoodFocus}
              selected={selected}
              relationship={references.relationship}
              compact={sidebar.compact}
              closeWorkspace={closeWorkspace}
              kpis={metrics.kpis}
              lineageShown={lineageState.lineageShown}
              search={search}
            />
          )}
          {glossaryShown ? (
            <GlossaryPage projects={projects} onOpen={openGlossaryTerm} />
          ) : (
            <>
              <div ref={inspector.canvasRow} className={canvasClassName}>
                <UiProfiler area="canvas">
                  <WorkspaceCanvas
                    loadExample={loadExample}
                    pageDetails={inspector.pageDetails}
                    tab={tab}
                    isContract={lineageState.isContract}
                    current={current}
                    contractObject={lineageState.contractObject}
                    model={validationState.model}
                    docs={docs}
                    setContractObject={lineageState.setContractObject}
                    openInLineage={lineageState.openInLineage}
                    continueInNeighborhood={lineageState.continueInNeighborhood}
                    gitVersion={workspaceEvents.gitVersion}
                    docText={itemEditing.docText}
                    applySaved={itemEditing.applySaved}
                    setMessage={setMessage}
                    project={selectedProject}
                    setGitBusy={saving.setGitBusy}
                    autosave={saving.autosave}
                    setCommitting={saving.setCommitting}
                    projects={projects}
                    source={source}
                    historyPath={itemEditing.historyPath}
                    refresh={refresh}
                    docsRef={docsRef}
                    openDocument={openDocument}
                    setTab={setTab}
                    kpiProject={metrics.kpiProject}
                    kpis={metrics.kpis}
                    kpiError={metrics.kpiError}
                    kpiLoading={metrics.kpiLoading}
                    selectedKpi={metrics.selectedKpi}
                    setSelectedKpi={metrics.setSelectedKpi}
                    kpiFilter={metrics.kpiFilter}
                    setWizard={itemEditing.setWizard}
                    editKpi={itemEditing.editKpi}
                    editMappingItem={itemEditing.editMappingItem}
                    commitImports={imports.commitImports}
                    sample={sample}
                    sourceEditor={sourceEditor}
                    setSource={setSource}
                    setEditorIssues={validationState.setEditorIssues}
                    plainText={validationState.plainText}
                    assumeOssieVersion={validationState.assumeOssieVersion}
                    validateAsShippedVersion={validationState.validateAsShippedVersion}
                    result={validationState.result}
                    search={search}
                    selectEntity={selectEntity}
                    kpiBadges={metrics.kpiBadges}
                    entityTarget={itemEditing.entityTarget}
                    rdfTarget={itemEditing.rdfTarget}
                    setEditing={itemEditing.setEditing}
                    setRdfEditing={itemEditing.setRdfEditing}
                    mappingId={lineageState.mappingId}
                    mappingView={lineageState.mappingView}
                    fullscreen={inspector.fullscreen}
                    graphViewSwitch={lineageState.graphViewSwitch}
                    lineage={lineageState.lineage}
                    lineageCenterId={lineageState.lineageCenterId}
                    lineageCenterChanged={lineageState.lineageCenterChanged}
                    groupingOverview={groupingOverview}
                    grouping={grouping}
                    selected={selected}
                    selectedEdge={selectedEdge}
                    setSelectedEdge={setSelectedEdge}
                    setSelected={setSelected}
                    setSearch={setSearch}
                    showNeighborhood={showNeighborhood}
                    walk={walk}
                    dispatchWalk={dispatchWalk}
                    walkTo={walkNavigation.walkTo}
                    setKpiFilter={metrics.setKpiFilter}
                    crossFile={references.crossFile}
                    crossTo={walkNavigation.crossTo}
                    emptyProject={emptyProject}
                    onImportInto={slug => setImporting({ project: slug })}
                    onNewFileInto={setCreatingFile}
                  />
                </UiProfiler>
                <UiProfiler area="details">
                  <DetailsPanel
                    inspectorVisible={inspector.inspectorVisible}
                    pageDetails={inspector.pageDetails}
                    entity={entity}
                    relationship={references.relationship}
                    setSelected={setSelected}
                    setSelectedEdge={setSelectedEdge}
                    activeGroup={references.activeGroup}
                    selectedEdge={selectedEdge}
                    relationshipTarget={itemEditing.relationshipTarget}
                    rdfEdgeTarget={itemEditing.rdfEdgeTarget}
                    setRdfEditing={itemEditing.setRdfEditing}
                    source={source}
                    setEditing={itemEditing.setEditing}
                    setDeleting={itemEditing.setDeleting}
                    model={validationState.model}
                    setSource={setSource}
                    current={current}
                    setDefinition={setDefinition}
                    showNeighborhood={showNeighborhood}
                    rdfTarget={itemEditing.rdfTarget}
                    setRdfDeleting={itemEditing.setRdfDeleting}
                    entityTarget={itemEditing.entityTarget}
                    setAdding={itemEditing.setAdding}
                    relatedDocuments={references.relatedDocuments}
                    openDocument={openDocument}
                    sections={{ documentOf: itemEditing.documentOf, projectDocsOf: itemEditing.projectDocsOf, applySaved: itemEditing.applySaved }}
                  />
                </UiProfiler>
              </div>
              <StatusFooter
                error={validationState.result.error}
                hasSource={!!source}
                hasDocument={!!current}
                dirty={!!current && source !== current.source}
                setShowValidation={setShowValidation}
                issueCount={validationState.validation.issues.length}
                validated={validationState.validated}
                kind={validationState.model?.kind}
                entityCount={validationState.model?.entities.length ?? 0}
                relationshipCount={validationState.model?.edges.length ?? 0}
                message={message}
                tab={tab}
              />
            </>
          )}
        </main>
      </div>
    </GitSetupProvider>
  );
  return (
    <Capabilities projects={projects}>
      <ItemDiffProvider project={projects.find(item => item.slug === selectedProject)} docs={docs} revision={workspaceEvents.gitVersion} refreshBranch={refreshComparisonBranch}>
        <AdminHost>{content}</AdminHost>
      </ItemDiffProvider>
    </Capabilities>
  );
}
startBrowserReporting();
startUiProfiling();
createRoot(document.getElementById('root')!).render(
  <UiProfiler area="app">
    <BrandProvider>
      <ActionHistoryProvider>
        <App />
      </ActionHistoryProvider>
    </BrandProvider>
  </UiProfiler>,
);
