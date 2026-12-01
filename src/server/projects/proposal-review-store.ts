import { join } from 'node:path';
import type { ReviewEntry } from '../../shared/proposals/review';
import { atomicWriteJson, readJsonFile } from './atomic';
import type { DataLayout } from './paths';
import { ProposalStateError } from './proposal-store';

/** Stores review threads separately from Git content and proposal references. */
export function createProposalReviewStore(layout: DataLayout) {
  function fileOf(repository: string) {
    if (!repository || repository.startsWith('.') || /[\\/]/.test(repository)) throw new ProposalStateError('Invalid review repository.');
    return join(layout.proposals, 'reviews', `${repository}.json`);
  }

  function read(repository: string): ReviewEntry[] {
    const value = readJsonFile<{ formatVersion: number; entries: ReviewEntry[] }>(fileOf(repository));
    if (value === null) return [];
    if (value.formatVersion !== 1 || !Array.isArray(value.entries)) throw new ProposalStateError('Unsupported proposal review format.');
    return value.entries;
  }

  return {
    read,
    append(repository: string, entry: ReviewEntry) {
      atomicWriteJson(fileOf(repository), { formatVersion: 1, entries: [...read(repository), entry] });
    },
  };
}

/** Durable review storage, written under the repository queue. */
export type ProposalReviewStore = ReturnType<typeof createProposalReviewStore>;
