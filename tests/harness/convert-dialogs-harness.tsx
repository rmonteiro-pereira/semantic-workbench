/**
 * Renders the workbench's two conversion dialogs, as the workspace opens them, with clients whose save
 * answers only when the page says so. The page can move the selection to another file while a dialog
 * is open, to check which file the dialog reports as converted.
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BaseConvertDialog, ConvertDialog } from '../../src/app/compile/ConvertDialog';
import type { BaseConvertClient, ConvertClient, ConvertedFile, ConvertTarget } from '../../src/app/compile/use-convert';
import type { ProjectInfo } from '../../src/app/projects/api';

/** What the test hands the page before this script runs: which dialog, the file it opens on, and the check answer for the standard conversion. */
type Setup = { kind: 'base' | 'standard'; target: ConvertTarget; check?: Awaited<ReturnType<ConvertClient['check']>> };
const setup = (window as unknown as { setup: Setup }).setup;

const project = (slug: string) => ({ slug, name: slug, origin: '', repo: slug, folder: '', branch: 'main', ahead: 0, behind: 0, changes: 0, files: [], published: null }) as unknown as ProjectInfo;
const otherFile: ConvertTarget = { path: 'other.yaml', source: 'other', hash: 'f'.repeat(64) };

let finishSave: () => void = () => {};
function heldSave<T>(answer: T): Promise<T> {
  return new Promise(resolve => {
    finishSave = () => resolve(answer);
  });
}
const baseClient: BaseConvertClient = { convertBase: (_project, body) => heldSave({ path: body.path, version: 'b'.repeat(64), converted: body.converted }), file: async () => setup.target };
const standardClient: ConvertClient = { check: async () => setup.check!, convert: (_project, body) => heldSave({ path: body.path, version: 'b'.repeat(64), lossDigest: 'd' }) };

let moveSelection: () => void = () => {};
Object.assign(window, { finishSave: () => finishSave(), moveSelection: () => moveSelection() });

function App() {
  const [open, setOpen] = useState(true);
  const [closed, setClosed] = useState(0);
  const [selection, setSelection] = useState({ project: project('billing'), target: setup.target });
  const [converted, setConverted] = useState<ConvertedFile | null>(null);
  moveSelection = () => setSelection({ project: project('retail'), target: otherFile });

  function close() {
    setClosed(count => count + 1);
    setOpen(false);
  }

  const props = { project: selection.project, target: selection.target, gitState: 'clean', unsaved: false, onClose: close, onConverted: setConverted };
  return (
    <>
      <output aria-label="Closed">{closed}</output>
      <output aria-label="Converted">{converted ? `${converted.project}/${converted.path}` : ''}</output>
      {open && setup.kind === 'base' && <BaseConvertDialog {...props} client={baseClient} />}
      {open && setup.kind === 'standard' && <ConvertDialog {...props} client={standardClient} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
