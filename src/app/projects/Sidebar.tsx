/** Displays project files and validation status, keeping invalid files available for repair. */
import { BreakableName } from '../../shared/projects/BreakableName';
import { repositoryMember, treeEntries, type RepositoryMembers } from './project-tree';
import { useRecordedState } from '../workspace/hooks/useRecordedState';
import { useCapabilities } from '../auth/Capabilities';
import React, { useLayoutEffect, useRef } from 'react';
import { ChevronDown, ChevronRight, FileCode, Folder, FolderGit2, MoreHorizontal, Trash2 } from 'lucide-react';
import type { ProjectFile, ProjectInfo } from './api';
import { MenuButton } from './Menu';
// Project → files tree. Each file shows its document type and whether it passed validation;
// invalid files stay listed so they can be repaired in Source.
/** Names actions available from a project or file tree row. */
export type TreeAction =
  | {
      action: 'rename' | 'import' | 'new-file' | 'export' | 'delete-project' | 'gitignore' | 'remote' | 'repository-projects';
      project: string;
    }
  | { action: 'move' | 'delete-file' | 'history'; project: string; path: string };
/** The note for files a person cannot open; plural only for more than one file. */
export function hiddenFilesLine(count: number) {
  return count === 1 ? '1 file you cannot open' : `${count} files you cannot open`;
}
// Per-item menu: the shared menu behind a small "more" button.
function ItemMenu({ label, items }: { label: string; items: { label: string; run: () => void }[] }) {
  return <MenuButton ariaLabel={`Actions for ${label}`} icon={<MoreHorizontal size={14} />} className="item-menu" buttonClassName="item-menu-toggle" items={items} />;
}
// Direct delete on every row: same confirmation → undo → trash flow as the menu's Delete.
function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="row-action row-delete" aria-label={label} title={label} onClick={onClick}>
      <Trash2 size={15} aria-hidden="true" />
    </button>
  );
}
const typeLabel = (docType: string) => {
  if (docType === 'unknown') {
    return 'Unrecognized';
  }
  if (docType === 'gitignore') {
    return '.gitignore';
  }
  return docType;
};
type TreeProps = {
  currentId?: string;
  /** The project the app works on; its row is marked, and choosing another switches to it. */
  selectedProject?: string;
  onSelectProject: (project: string) => void;
  onOpen: (project: string, path: string) => void;
  onAction: (action: TreeAction) => void;
  collapsed: Set<string>;
  toggle: (key: string) => void;
};

// Arrow keys fold and unfold a tree row, as in a file explorer.
function foldKeys(open: boolean, toggle: () => void) {
  return (event: React.KeyboardEvent) => {
    const wantsChange = (event.key === 'ArrowLeft' && open) || (event.key === 'ArrowRight' && !open);
    if (!wantsChange) return;
    event.preventDefault();
    toggle();
  };
}

// Only an Admin may change where a project pushes, so Remote… is offered to Admins alone.
function projectMenu(project: ProjectInfo, onAction: (action: TreeAction) => void, access: ReturnType<typeof useCapabilities>) {
  const run = (action: Exclude<TreeAction, { path: string }>['action']) => () => onAction({ action, project: project.slug });
  return [
    { action: 'renameProject', label: 'Rename', run: run('rename') },
    { action: 'import', label: 'New file…', run: run('new-file') },
    { action: 'import', label: 'Import files into this project', run: run('import') },
    { action: 'export', label: 'Export project…', run: run('export') },
    { action: 'edit', label: 'Edit .gitignore', run: run('gitignore') },
    { action: 'setRemote', label: 'Remote…', run: run('remote') },
    {
      action: 'registerProjects',
      label: 'Projects in this repository…',
      run: run('repository-projects'),
    },
    { action: 'deleteProject', label: 'Delete', run: run('delete-project') },
  ].filter(item => access.can(item.action) && (item.action !== 'setRemote' || access.admin));
}

function FileItem({ project, file, currentId, onOpen, onAction }: { project: ProjectInfo; file: ProjectFile } & Omit<TreeProps, 'collapsed' | 'toggle'>) {
  const access = useCapabilities(project.slug);
  const id = `${project.slug}/${file.path}`;
  const act = (action: 'history' | 'move' | 'delete-file') => () => onAction({ action, project: project.slug, path: file.path });
  return (
    <li role="treeitem" aria-selected={currentId === id} aria-label={file.path} className={`project-file ${file.valid ? '' : 'invalid'}`}>
      <div className="tree-row file-row">
        <button className={`document ${currentId === id ? 'chosen' : ''}`} aria-label={file.path} title={file.path} onClick={() => onOpen(project.slug, file.path)}>
          <FileCode size={15} />
          <span>
            <BreakableName name={file.path} />
          </span>
        </button>
        {access.can('delete') && <DeleteButton label={`Delete ${file.path}`} onClick={act('delete-file')} />}
        <ItemMenu
          label={`${file.path} in ${project.name}`}
          items={[
            { action: 'history', label: 'History', run: act('history') },
            { action: 'move', label: 'Move', run: act('move') },
            { action: 'delete', label: 'Delete', run: act('delete-file') },
          ].filter(item => access.can(item.action))}
        />
      </div>
      <small className="file-meta">
        <span className="file-type-badge">{typeLabel(file.docType)}</span>
        {file.layout === 'embedded (deprecated)' && (
          <span title="Consolidated Ossie file: the ontology embeds its semantic model in ontology_mappings. Apache Ossie deprecates this layout in favour of split files.">
            {' '}
            · consolidated (deprecated upstream)
          </span>
        )}
        {!file.valid && <em className="file-invalid"> · invalid</em>}
        {file.gitState !== 'clean' && file.gitState !== 'unknown' && <> · {file.gitState}</>}
      </small>
    </li>
  );
}

function ProjectItem({ project, ...props }: { project: ProjectInfo } & TreeProps) {
  const access = useCapabilities(project.slug);
  const open = !props.collapsed.has(project.slug);
  const isSelected = props.selectedProject === project.slug;
  // Choosing the row of another project switches to it and shows its files; the selected
  // project's row folds and unfolds.
  const fold = () => props.toggle(project.slug);
  const handleClick = () => {
    if (isSelected) {
      fold();
      return;
    }
    props.onSelectProject(project.slug);
    if (!open) fold();
  };
  // A subfolder project names its folder, since the repository row above already names the
  // repository.
  const where = project.folder ? `${project.name} (${project.folder})` : project.name;
  return (
    <li role="treeitem" aria-expanded={open} aria-label={project.name} className="project">
      <div className="tree-row">
        <button className="project-toggle" aria-current={isSelected ? 'true' : undefined} title={where} aria-label={project.name} onClick={handleClick} onKeyDown={foldKeys(open, fold)}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {project.folder ? <Folder size={15} /> : <FolderGit2 size={15} />}
          <span>
            <BreakableName name={project.name} />
          </span>
          <small>{project.files.length}</small>
        </button>
        {access.can('deleteProject') && <DeleteButton label={`Delete project ${project.name}`} onClick={() => props.onAction({ action: 'delete-project', project: project.slug })} />}
        <ItemMenu label={project.name} items={projectMenu(project, props.onAction, access)} />
      </div>
      {open && (
        <ul role="group">
          {project.hiddenFiles ? <li className="hidden-files">{hiddenFilesLine(project.hiddenFiles)}</li> : null}
          {project.files.map(file => (
            <FileItem key={file.path} project={project} file={file} {...props} />
          ))}
        </ul>
      )}
    </li>
  );
}

// A repository that holds several projects: one row for the repository, its projects inside.
function RepositoryItem({ repo, projects, ...props }: { repo: string; projects: RepositoryMembers } & TreeProps) {
  const member = repositoryMember(projects, props.selectedProject);
  const access = useCapabilities(member.slug);
  const key = 'repository:' + repo;
  const open = !props.collapsed.has(key);
  const toggle = () => props.toggle(key);
  const label = `Repository ${repo}`;
  return (
    <li role="treeitem" aria-expanded={open} aria-label={label} className="repository">
      <div className="tree-row">
        <button className="project-toggle" title={label} aria-label={label} onClick={toggle} onKeyDown={foldKeys(open, toggle)}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <FolderGit2 size={15} />
          <span title={label}>{repo}</span>
          <small>{projects.length}</small>
        </button>
        <ItemMenu
          label={label}
          items={
            access.can('registerProjects')
              ? [
                  {
                    label: 'Projects in this repository…',
                    run: () => props.onAction({ action: 'repository-projects', project: member.slug }),
                  },
                ]
              : []
          }
        />
      </div>
      {open && (
        <ul role="group">
          {projects.map(project => (
            <ProjectItem key={project.slug} project={project} {...props} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * Brings a hidden row to the top of the tree's container. A row that is already fully visible does
 * not move, so the tree keeps the position the person scrolled to.
 */
function revealRow(scroller: HTMLElement, row: HTMLElement) {
  const frame = scroller.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (box.top >= frame.top && box.bottom <= frame.bottom) return;
  const padding = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
  scroller.scrollTop += box.top - frame.top - padding;
}

function trackTreeOverflow(tree: HTMLUListElement | null) {
  const scroller = tree?.closest<HTMLElement>('.documents');
  if (!tree || !scroller) return;
  const update = () => {
    const { scrollTop, scrollHeight, clientHeight } = scroller;
    scroller.toggleAttribute('data-more-above', scrollTop > 1);
    scroller.toggleAttribute('data-more-below', scrollHeight - clientHeight - scrollTop > 1);
  };
  // A project can expand without changing the outer pane, so observe the tree as well.
  const resize = new ResizeObserver(update);
  resize.observe(tree);
  resize.observe(scroller);
  scroller.addEventListener('scroll', update, { passive: true });
  update();
  return () => {
    resize.disconnect();
    scroller.removeEventListener('scroll', update);
    scroller.removeAttribute('data-more-above');
    scroller.removeAttribute('data-more-below');
  };
}

/** Renders project files with validation status and file actions. */
export function ProjectTree({
  projects,
  currentId,
  selectedProject,
  onSelectProject,
  shown = true,
  onOpen,
  onAction,
}: {
  projects: ProjectInfo[];
  currentId?: string;
  selectedProject?: string;
  onSelectProject: (project: string) => void;
  /** False while the tree cannot be seen, as in a closed phone drawer, so it has no size to fit. */
  shown?: boolean;
  onOpen: (project: string, path: string) => void;
  onAction: (action: TreeAction) => void;
}) {
  const [collapsed, setCollapsed] = useRecordedState<Set<string>>('sidebar.collapsed', () => new Set());
  const tree = useRef<HTMLUListElement>(null);
  const hasProjects = projects.length > 0;
  useLayoutEffect(() => trackTreeOverflow(tree.current), [hasProjects]);
  // Reveal the selected row so keyboard and click selection never leave it out of sight.
  useLayoutEffect(() => {
    const row = tree.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    const scroller = tree.current?.closest<HTMLElement>('.documents');
    if (shown && row && scroller) revealRow(scroller, row);
  }, [currentId, shown]);
  const toggle = (key: string) =>
    setCollapsed(old => {
      const next = new Set(old);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  if (!hasProjects) return <p className="projects-empty">No projects yet. Import definitions or load an example.</p>;
  const props = {
    currentId,
    selectedProject,
    onSelectProject,
    onOpen,
    onAction,
    collapsed,
    toggle,
  };
  return (
    <ul ref={tree} className="project-tree" role="tree" aria-label="Projects">
      {treeEntries(projects).map(entry =>
        'project' in entry ? <ProjectItem key={entry.project.slug} project={entry.project} {...props} /> : <RepositoryItem key={'repository:' + entry.repo} {...entry} {...props} />,
      )}
    </ul>
  );
}
