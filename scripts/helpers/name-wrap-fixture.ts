import type { IsolatedApi } from './isolated-api';
import { LOCAL_READER } from '../../src/server/projects/reader';

/** Frozen long names shared by layout assertions and before/after captures. */
export const LONG_FILE_NAME = 'quarterly.revenue.'.repeat(4) + 'monthly.final.yaml';
/** A project display name long enough to wrap in a sidebar and a picker. */
export const LONG_PROJECT_NAME = 'Quarterly revenue planning and semantic governance for global commerce';

/** Imports the same definition bytes and display name for every layout run. */
export async function seedNameWrapFixture(api: IsolatedApi) {
  const project = await api.ws.importBatch(
    {
      name: LONG_PROJECT_NAME,
      files: [{ path: LONG_FILE_NAME, source: 'name: Revenue\nontology:\n  - concept: Revenue\n' }],
    },
    LOCAL_READER,
  );
  await api.ws.importBatch({ name: 'Notes', files: [{ path: 'note.yaml', source: 'name: Notes\nontology: [{concept: Note}]\n' }] }, LOCAL_READER);
  return project;
}
