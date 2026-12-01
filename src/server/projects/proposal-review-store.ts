import type { AuditInput, AuditLog } from '../auth/audit';
import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import type { ReviewEntry } from '../../shared/proposals/review';
import { atomicWriteJson, readJsonFile } from './atomic';
import type { DataLayout } from './paths';
import { ProposalStateError } from './proposal-store';

type ReviewFile = { formatVersion: number; entries: ReviewEntry[]; pendingAudit?: AuditInput[] };

/** Stores review threads separately from Git content and proposal references. */
export function createProposalReviewStore(layout: DataLayout) {
  function fileOf(repository: string) {
    if (!repository || repository.startsWith('.') || /[\\/]/.test(repository)) throw new ProposalStateError('Invalid review repository.');
    return join(layout.proposals, 'reviews', `${repository}.json`);
  }

  function readFile(repository: string): ReviewFile {
    const value = readJsonFile<ReviewFile>(fileOf(repository));
    if (value === null) return { formatVersion: 1, entries: [] };
    if (value.formatVersion !== 1 || !Array.isArray(value.entries)) throw new ProposalStateError('Unsupported proposal review format.');
    return value;
  }

  const pendingRepositories = new Set<string>();
  const directory = join(layout.proposals, 'reviews');
  if (existsSync(directory)) {
    for (const file of readdirSync(directory, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith('.json')) continue;
      const repository = file.name.slice(0, -5);
      if (readFile(repository).pendingAudit?.length) pendingRepositories.add(repository);
    }
  }

  return {
    /** Lists only repositories whose durable intents still need acknowledgement. */
    pendingRepositories: () => [...pendingRepositories],
    read: (repository: string) => readFile(repository).entries,
    /** Persists the entry and its recoverable audit intent in the same atomic replacement. */
    append(repository: string, entry: ReviewEntry, audit?: AuditInput) {
      const file = readFile(repository);
      const pendingAudit = [...(file.pendingAudit ?? []), ...(audit ? [audit] : [])];
      atomicWriteJson(fileOf(repository), { ...file, entries: [...file.entries, entry], pendingAudit });
      if (pendingAudit.length) pendingRepositories.add(repository);
    },
    /** Returns audit intents that have not yet been acknowledged. */
    pendingAudit: (repository: string) => readFile(repository).pendingAudit ?? [],
    /** Replays durable intents without duplicating a record appended before an interrupted acknowledgement. */
    recoverAudit(repository: string, audit: AuditLog) {
      for (const input of readFile(repository).pendingAudit ?? []) {
        const review = input.proposal?.review;
        if (!review) throw new ProposalStateError('Review audit intent has no entry identifier.');
        const recorded = audit.recent(1, entry => entry.requestId === input.requestId && entry.proposal?.review === review);
        if (!recorded.length) audit.append(input);
        const file = readFile(repository);
        atomicWriteJson(fileOf(repository), { ...file, pendingAudit: (file.pendingAudit ?? []).filter(candidate => candidate.proposal?.review !== review) });
      }
      pendingRepositories.delete(repository);
    },
  };
}

/** Durable review storage, written under the repository queue. */
export type ProposalReviewStore = ReturnType<typeof createProposalReviewStore>;
