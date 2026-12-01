import { GitError } from './git-types';
/** Reads the non-overlapping blob payloads returned by Git in request order. */
export function parseBlobBatch(bytes: Uint8Array, ids: string[]): Map<string, Uint8Array> {
  const blobs = new Map<string, Uint8Array>();
  let offset = 0;
  for (const id of ids) {
    const newline = bytes.indexOf(10, offset);
    if (newline < 0) throw new GitError('Incomplete Git blob header.');
    const [actual, kind, length] = new TextDecoder().decode(bytes.subarray(offset, newline)).split(' ');
    const size = Number(length);
    const start = newline + 1;
    const end = start + size;
    if (actual !== id || kind !== 'blob' || !Number.isSafeInteger(size) || size < 0 || bytes[end] !== 10) {
      throw new GitError(`Incomplete Git blob ${id}.`);
    }
    blobs.set(id, bytes.slice(start, end));
    offset = end + 1;
  }
  if (offset !== bytes.length) throw new GitError('Unexpected trailing Git blob data.');
  return blobs;
}
/** A repository's user.name and user.email and the configuration that sets them. */
/** A selected-path commit result or the reason no commit was made. */
export type CommitPathsResult = { committed: true; commit: string } | { committed: false; reason: 'no-identity' | 'merging' | 'nothing' };
/** Workspace status of a file relative to Git’s index and working tree. */
export type FileGitState = 'clean' | 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' | 'conflicted';
/** A changed path with Git index and worktree codes, including rename and conflict details. */
export type StatusEntry = {
  path: string;
  orig?: string;
  index: string;
  worktree: string;
  conflicted: boolean;
  untracked: boolean;
};
// Rename records include the original path as a separate NUL-terminated element.
/** Parses NUL-delimited porcelain status into branch metadata and changed paths. */
export function parseStatus(output: string) {
  const parts = output.split('\0');
  let branch = '';
  let head: string | null = null;
  let upstream = '';
  let hasCommits = true;
  let ahead = 0;
  let behind = 0;
  const files = new Map<string, FileGitState>();
  const entries: StatusEntry[] = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (!entry) continue;
    if (entry.startsWith('# branch.oid ')) {
      hasCommits = entry.slice(13) !== '(initial)';
      head = hasCommits ? entry.slice(13) : null;
    } else if (entry.startsWith('# branch.head ')) branch = entry.slice(14);
    else if (entry.startsWith('# branch.upstream ')) upstream = entry.slice(18);
    else if (entry.startsWith('# branch.ab ')) {
      const match = entry.match(/\+(\d+) -(\d+)/);
      if (match) {
        ahead = +match[1];
        behind = +match[2];
      }
    } else if (entry.startsWith('? ')) {
      const path = entry.slice(2);
      files.set(path, 'untracked');
      entries.push({ path, index: '?', worktree: '?', conflicted: false, untracked: true });
    } else if (entry.startsWith('1 ')) {
      const fields = entry.split(' ');
      const xy = fields[1];
      const path = fields.slice(8).join(' ');
      let fileState: FileGitState;
      if (xy[0] === 'A') {
        fileState = 'added';
      } else if (xy.includes('D')) {
        fileState = 'deleted';
      } else {
        fileState = 'modified';
      }
      files.set(path, fileState);
      entries.push({ path, index: xy[0], worktree: xy[1], conflicted: false, untracked: false });
    } else if (entry.startsWith('2 ')) {
      const fields = entry.split(' ');
      const path = fields.slice(9).join(' ');
      files.set(path, 'renamed');
      entries.push({
        path,
        orig: parts[i + 1],
        index: fields[1][0],
        worktree: fields[1][1],
        conflicted: false,
        untracked: false,
      });
      i++;
    } else if (entry.startsWith('u ')) {
      const fields = entry.split(' ');
      const path = fields.slice(10).join(' ');
      files.set(path, 'conflicted');
      entries.push({
        path,
        index: fields[1][0],
        worktree: fields[1][1],
        conflicted: true,
        untracked: false,
      });
    }
  }
  return { branch, head, upstream, hasCommits, ahead, behind, changes: files.size, files, entries };
}
