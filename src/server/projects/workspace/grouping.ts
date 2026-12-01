import { readAddressMigrations, readCommittedAddressMigrations } from '../address-migrations';
import { resolveForCaller, resolvePublishedForCaller } from '../address-resolution';
import { recordReconciliation, type ReconciliationRequest } from '../address-reconciliation';
import { INCLUDES_PROPERTY } from '../../../shared/tessera/additions/includes';
import { PART_PROPERTY } from '../../../shared/tessera/additions/part';
import { completeOntologyUnit } from '../../../shared/tessera/unit-structure';
import { inspect, inspectOntologyUnit } from '../../../shared/core/model';
import { encodeGrouping, decodeGrouping, type GroupingAssignments } from '../../../shared/core/grouping-addresses';
import { InputError } from '../../../shared/validation/diagnostics';
import { posix } from 'node:path';
import { createGit } from '../git';
import { createJournal } from '../journal';
import { PathError, type DataLayout } from '../paths';
import { type ProjectEntry } from '../state';
import { createPublishedSnapshots } from '../published-snapshot';
import { projectLockKey } from '../working-copies';
import { type Reader } from '../reader';
import { HiddenResourceError, SnapshotUnavailableError } from '../errors';
import { NotFoundError } from '../errors';
import type { State } from '../state';
import type { WorkingCopies } from '../working-copies';
import type { createWorkspaceDocuments } from './documents';

/** Services used by the workspace grouping operations. */
type Context = {
  layout: DataLayout;
  git: ReturnType<typeof createGit>;
  journal: ReturnType<typeof createJournal>;
  state: State;
  projects: () => ProjectEntry[];
  copies: () => WorkingCopies;
  lock: <T>(key: string, work: () => Promise<T> | T) => Promise<T>;
  localCommit: (files: DataLayout, project: string) => Promise<string>;
  snapshots: ReturnType<typeof createPublishedSnapshots>;
  readFile: ReturnType<typeof createWorkspaceDocuments>['readFile'];
  resolveId: ReturnType<typeof createWorkspaceDocuments>['resolveId'];
};

/** Creates the workspace grouping operations over the existing services. */
export function createWorkspaceGrouping(context: Context) {
  const { layout, git, journal, state, projects, copies, lock, localCommit, snapshots, readFile, resolveId } = context;
  const addressReads = { projectExists: (project: string) => projects().some(entry => entry.slug === project), readFile, partOntologyName };
  const addressReconciliation = {
    ...addressReads,
    layout,
    journal,
    lock,
    workingLayout: async (project: string, reader: Reader, precheck: () => void) => (await copies().writePlace(reader, project, precheck)).layout,
    head: localCommit,
  };
  function groupingEntities(reference: { project: string; path: string }, reader: Reader) {
    const document = readFile(reference.project, reference.path, reader);
    try {
      const model = inspect(document.source, posix.basename(reference.path));
      if (!('document' in model) || (!model.document[PART_PROPERTY] && !model.document[INCLUDES_PROPERTY]?.length)) return model.entities;
      const files = groupingUnitFiles(reference.project, reader);
      const unit = completeOntologyUnit(files, reference.path);
      return unit ? inspectOntologyUnit(unit, reference.project).entities : model.entities;
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      return [];
    }
  }
  function partOntologyName(project: string, path: string, reader: Reader): string | undefined {
    const unit = completeOntologyUnit(groupingUnitFiles(project, reader), path);
    const data = unit?.root.data;
    if (data && typeof data === 'object' && 'name' in data && typeof data.name === 'string') return data.name;
  }
  function groupingUnitFiles(project: string, reader: Reader) {
    const place = copies().readPlace(reader, project);
    return place.cache.files(project).flatMap(file => {
      if (file.docType !== 'Ossie ontology' || (reader.view && !reader.view.canRead(project, file.path))) return [];
      try {
        const document = readFile(project, file.path, reader);
        const parsed = inspect(document.source, posix.basename(file.path));
        return 'document' in parsed ? [{ path: file.path, data: parsed.document }] : [];
      } catch (error) {
        if (error instanceof InputError || error instanceof NotFoundError || error instanceof PathError) return [];
        throw error;
      }
    });
  }

  return {
    resolveAddress: (address: string, reader: Reader) =>
      resolveForCaller({ ...addressReads, readMigrations: (project, caller) => readAddressMigrations(copies().readPlace(caller, project).layout, project, caller) }, address, reader),
    resolvePublishedAddress: (address: string, reader: Reader) =>
      snapshots.withPin(pin =>
        resolvePublishedForCaller(address, reader, async project => {
          try {
            const { commit, documents } = await snapshots.readableDocuments(pin, project, reader);
            const records = await readCommittedAddressMigrations(git, layout, project, commit, reader);
            return { documents, records };
          } catch (error) {
            if (error instanceof SnapshotUnavailableError) return null;
            throw error;
          }
        }),
      ),
    reconcileAddress: (declaration: ReconciliationRequest, reader: Reader) => recordReconciliation(addressReconciliation, declaration, reader),
    grouping(id: string, reader: Reader) {
      const { view, owner } = reader;
      const personal = owner ? state.forOwner(owner) : state;
      const ref = resolveId(id);
      if (view && !view.canRead(ref.project, ref.path)) throw new HiddenResourceError();
      const value = (personal.view(ref.project).files[ref.path] ?? {}) as GroupingAssignments;
      const entities = value.assignments ? groupingEntities(ref, reader) : [];
      return decodeGrouping(value, entities, { project: ref.project, document: ref.path.split('/') }) as object;
    },
    saveGrouping(id: string, value: unknown, reader: Reader) {
      const { view, owner } = reader;
      const personal = owner ? state.forOwner(owner) : state;
      const ref = resolveId(id);
      if (view && !view.canRead(ref.project, ref.path)) throw new HiddenResourceError();
      const place = copies().readPlace(reader, ref.project);
      const indexed = place.cache.file(ref.project, ref.path);
      if (!indexed) throw new NotFoundError('Document not found.');
      return lock(projectLockKey(ref.project, place.copy), () => {
        const view = personal.view(ref.project);
        const encoded = encodeGrouping(value as GroupingAssignments, groupingEntities(ref, reader), { project: ref.project, document: ref.path.split('/') });
        personal.writeView(ref.project, { ...view.files, [ref.path]: encoded.value });
        return value;
      });
    },
  };
}
