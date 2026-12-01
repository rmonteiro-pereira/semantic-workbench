/** Presentation and event handling for workspace sidebar. */
import './WorkspaceSidebar.css';
import { supportedImportFile } from './hooks/useImport';
import { useCapabilities } from '../auth/Capabilities';
import { useMe } from '../auth/useMe';
import { useGitSetup } from '../scm/GitSetup';
import { BookOpenText, FileCode, GitBranch, Network, Trash2, Waypoints, X } from 'lucide-react';
import { BrandLogo } from '../brand/BrandContext';
import React from 'react';
import type { Doc, ProjectInfo, Suggestion } from '../projects/api';
import { api } from '../projects/api';
import type { DeleteTarget } from '../projects/DeleteDialog';
import type { TreeAction } from '../projects/Sidebar';
import { ProjectTree } from '../projects/Sidebar';
import { Suggestions } from '../projects/Suggestions';
import { AddProjectMenu } from './AddProjectMenu';
import { MeshView } from '../mesh/MeshView';
import { SettingsPanel } from './SettingsPanel';
import { prepareDraftChecks } from '../../shared/validation/draft-validators';

type Props = {
  compact: boolean;
  sidebarOpen: boolean;
  closeWorkspace: () => void;
  sidebarRef: React.RefObject<HTMLElement | null>;
  tab: string;
  setTab: (next: string) => void;
  setHistoryPath: (path: string | undefined) => void;
  projects: ProjectInfo[];
  selectedProject: string;
  selectProject: (project: string) => boolean;
  current: Doc | null;
  treeAction: (treeAction: TreeAction) => void;
  docs: Doc[];
  openDocument: (doc: Doc) => boolean;
  setDeleteTarget: React.Dispatch<React.SetStateAction<DeleteTarget | null>>;
  setTrashOpen: React.Dispatch<React.SetStateAction<boolean>>;
  suggestions: Suggestion[];
  setMessage: React.Dispatch<React.SetStateAction<string>>;
  refresh: () => Promise<Doc[]>;
  loadExample: (id: string) => Promise<void>;
  busy: boolean;
  setImporting: React.Dispatch<React.SetStateAction<{ project?: string | undefined } | null>>;
  importInput: React.RefObject<HTMLInputElement | null>;
  importInto: React.RefObject<string>;
  importIntoProject: (files: { path: string; source: string }[], onConflict?: 'replace' | 'keep-both' | undefined, slug?: string | undefined) => Promise<void>;
  importFiles: (files: File[]) => Promise<void>;
};
/** Where the project folders live, and where an edit goes, for the person signed in. */
type FolderPlace = 'local' | 'published' | 'own-copy';

/** Says where the project folders live: on this machine, or on the shared server. */
function WorkspaceLocation({ place }: { place: FolderPlace }) {
  if (place === 'local') {
    return (
      <div className="local">
        <span className="dot" /> Project folders · on your machine
        <small>Your definitions stay local.</small>
      </div>
    );
  }
  const note = place === 'own-copy' ? 'Your changes stay in your own working copy until published.' : 'You see the published definitions.';
  return (
    <div className="local">
      <span className="dot" /> Project folders · on the server
      <small>{note}</small>
    </div>
  );
}

/** Says why the workspace cannot be cleared, or false when it can. */
function clearWorkspaceBlocker(hasProjects: boolean, allowed: boolean, roleNeeded?: string) {
  if (!hasProjects) return 'There are no projects to clear';
  if (!allowed) return roleNeeded ?? 'Your role cannot clear the workspace';
  return false;
}

/** Viewers read the published state; anyone who can edit works in their own copy. */
function folderPlace(mode: string, canEdit: boolean): FolderPlace {
  if (mode !== 'server') return 'local';
  return canEdit ? 'own-copy' : 'published';
}

/** Renders workspace sidebar. */
export const WorkspaceSidebar = React.memo(function WorkspaceSidebar({
  compact,
  sidebarOpen,
  closeWorkspace,
  sidebarRef,
  tab,
  setTab,
  setHistoryPath,
  projects,
  selectedProject,
  selectProject,
  current,
  treeAction,
  docs,
  openDocument,
  setDeleteTarget,
  setTrashOpen,
  suggestions,
  setMessage,
  refresh,
  loadExample,
  busy,
  setImporting,
  importInput,
  importInto,
  importIntoProject,
  importFiles,
}: Props) {
  const { me } = useMe();
  const access = useCapabilities();
  const openGitSetup = useGitSetup();
  const [meshOpen, setMeshOpen] = React.useState(false);
  const modelExplorerShown = tab !== 'scm' && tab !== 'source' && tab !== 'glossary';
  function handleButtonClick() {
    setTab('fullgraph');
    if (compact) closeWorkspace();
  }

  function handleButtonClick2() {
    setTab('source');
    if (compact) closeWorkspace();
  }

  function handleButtonClick3() {
    setHistoryPath(undefined);
    setTab('scm');
    if (compact) closeWorkspace();
  }

  // The glossary searches every readable project, so like Source control it is a page of the workspace, not a view of one file.
  function openGlossary() {
    setTab('glossary');
    if (compact) closeWorkspace();
  }

  // The mesh shows every readable project and how they import each other, so it opens from the
  // workspace navigation rather than from one file's view tabs.
  function openMesh() {
    setMeshOpen(true);
    if (compact) closeWorkspace();
  }

  // The Remote dialog belongs to the Git setup dialogs; every other action goes to the workbench.
  function handleTreeAction(action: TreeAction) {
    const repo = projects.find(project => project.slug === action.project)?.repo;
    if (action.action === 'remote') openGitSetup({ kind: 'remote', project: action.project });
    else if (action.action === 'repository-projects' && repo) openGitSetup({ kind: 'repository-projects', repo });
    else treeAction(action);
  }

  function handleProjectTreeOpen(project: string, path: string) {
    const document = docs.find(x => x.project === project && x.path === path);
    if (document) openDocument(document);
  }

  function handleSuggestionsAccept(id: string) {
    return void api
      .acceptSuggestion(id)
      .then(r => {
        setMessage(`Moved ${r.path} into ${projects.find(p => p.slug === r.project)?.name}.`);
        return refresh();
      })
      .catch(e => setMessage(e.message));
  }

  function handleSuggestionsReject(id: string) {
    return void api
      .rejectSuggestion(id)
      .then(() => refresh())
      .catch(e => setMessage(e.message));
  }

  function handleImportInputChange(event: React.ChangeEvent<HTMLInputElement, HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    const files = selectedFiles.filter(file => supportedImportFile(file.name));
    if (files.length !== selectedFiles.length) setMessage('Unsupported files were skipped. Choose YAML, JSON or RDF definitions.');
    const into = importInto.current;
    importInto.current = '';
    event.target.value = '';
    if (into)
      void Promise.all(files.map(async f => ({ path: f.name, source: await f.text() }))).then(async list => {
        await Promise.all(list.map(file => prepareDraftChecks(file.source)));
        if (list.length) void importIntoProject(list, undefined, into);
      });
    else void importFiles(files);
  }

  return (
    <>
      {meshOpen && <MeshView onClose={() => setMeshOpen(false)} />}
      {compact && sidebarOpen && <button className="workspace-scrim" aria-label="Dismiss workspace drawer" tabIndex={-1} onClick={closeWorkspace} />}
      <aside
        id="workspace-sidebar"
        className="sidebar workspace-sidebar"
        ref={sidebarRef}
        inert={!sidebarOpen}
        role={compact && sidebarOpen ? 'dialog' : undefined}
        aria-modal={compact && sidebarOpen ? true : undefined}
        aria-label="Workspace documents"
      >
        {compact && (
          <button className="workspace-close" aria-label="Close workspace drawer" onClick={closeWorkspace}>
            <X size={18} />
          </button>
        )}
        <div className="brand">
          <BrandLogo className="brand-logo" />
        </div>
        <div className="workspace-project-actions">
          {access.can('createProject') && <AddProjectMenu onImport={() => setImporting({})} onClone={() => openGitSetup({ kind: 'clone' })} loadExample={loadExample} busy={busy} />}
        </div>
        <div className="workspace-label" title={me?.mode === 'server' ? 'Project folders live on the shared server.' : 'Project folders live on this machine.'}>
          {me?.mode === 'server' ? 'SHARED WORKSPACE' : 'LOCAL WORKSPACE'}
        </div>
        <button className={`nav${modelExplorerShown ? ' active' : ''}`} aria-current={modelExplorerShown ? 'page' : undefined} onClick={handleButtonClick}>
          <Network size={18} /> Model explorer
        </button>
        <button className={`nav${tab === 'source' ? ' active' : ''}`} aria-current={tab === 'source' ? 'page' : undefined} onClick={handleButtonClick2}>
          <FileCode size={18} /> Source editor
        </button>
        <button className={`nav${tab === 'scm' ? ' active' : ''}`} aria-current={tab === 'scm' ? 'page' : undefined} onClick={handleButtonClick3}>
          <GitBranch size={18} /> Source control
          {(() => {
            const count = projects.find(p => p.slug === selectedProject)?.changes ?? 0;
            return (
              count > 0 && (
                <span className="nav-count" aria-label={`${count} changed files`}>
                  {count}
                </span>
              )
            );
          })()}
        </button>
        <button className="nav" aria-haspopup="dialog" onClick={openMesh}>
          <Waypoints size={18} /> Mesh
        </button>
        <button className={`nav${tab === 'glossary' ? ' active' : ''}`} aria-current={tab === 'glossary' ? 'page' : undefined} onClick={openGlossary}>
          <BookOpenText size={18} /> Glossary
        </button>
        <div className="section-label">
          PROJECTS <span>{projects.length}</span>
        </div>
        <div className="documents">
          <ProjectTree
            projects={projects}
            currentId={current?.id}
            selectedProject={selectedProject}
            onSelectProject={selectProject}
            shown={sidebarOpen}
            onAction={handleTreeAction}
            onOpen={handleProjectTreeOpen}
          />
        </div>
        <div className="sidebar-footer">
          <Suggestions items={suggestions} projects={projects} onAccept={handleSuggestionsAccept} onReject={handleSuggestionsReject} />
          <button className="nav sidebar-row" onClick={() => setTrashOpen(true)}>
            <Trash2 size={18} /> Trash
          </button>
          <SettingsPanel
            sidebar={sidebarRef}
            onClearWorkspace={() => setDeleteTarget({ kind: 'clear' })}
            clearDisabled={clearWorkspaceBlocker(projects.length > 0, access.can('clear'), access.control('clear').title)}
          />
          {/* The one file field: the Import dialog opens it for a new or an existing project. */}
          <input
            ref={importInput}
            className="import-input"
            type="file"
            multiple
            tabIndex={-1}
            aria-hidden="true"
            accept=".yaml,.yml,.json,.odcs,.ossie,.ttl,.nt,.rdf,.owl,.xml,.shacl,.n3"
            onChange={handleImportInputChange}
          />
          {me && <WorkspaceLocation place={folderPlace(me.mode, access.can('edit'))} />}
        </div>
      </aside>
    </>
  );
});
