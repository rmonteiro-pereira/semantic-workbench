// Composes repository operations over the confined Git runner.
import { resolve, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { hasControlCharacters } from './git-credentials';
import { createGitRunner } from './git-runner';
import { parseBlobBatch, parseStatus, type CommitPathsResult } from './git-status';
import { GitError, type GitOptions, type GitIdentity, type GitTreeEntry, type GitObjectLimits, type RemoteCredential, type RemoteAddresses, type CommitAuthor } from './git-types';
export * from './git-types';
export * from './git-credentials';
export * from './git-status';
export { subcommandOf } from './git-runner';
const OBJECT_LIMITS: GitObjectLimits = { documentBytes: 2_000_000, totalBytes: 64_000_000 };
/** The committer of every server-mode commit: the workbench service itself. */
export const SERVICE_COMMITTER = { name: 'Semantic Workbench', email: 'workbench@localhost' };
/** The trailer naming the stable id of the person a server-mode commit was written for. */
export const SIGNED_IN_TRAILER = 'Signed-in-user';
// Names and addresses come from the identity provider; a line break would forge a header line.
const oneLine = (text: string) => [...text].filter(char => !hasControlCharacters(char)).join('');
/**
 * The configuration, environment and trailer that make a commit authored by the person and
 * committed by the service. Without a person the repository's own identity is used, as in local
 * mode.
 */
export function authorship(author?: CommitAuthor): {
  config: string[];
  env: Record<string, string>;
  trailer: string[];
} {
  if (!author) return { config: [], env: {}, trailer: [] };
  return {
    config: ['-c', `user.name=${SERVICE_COMMITTER.name}`, '-c', `user.email=${SERVICE_COMMITTER.email}`],
    env: { GIT_AUTHOR_NAME: oneLine(author.name), GIT_AUTHOR_EMAIL: oneLine(author.email) },
    trailer: ['--trailer', `${SIGNED_IN_TRAILER}: ${oneLine(author.id)}`],
  };
}
// A line of `git remote -v`: name, address and direction. A partial clone adds its filter after
// the direction, such as `[blob:none]`.
const REMOTE_LINE = /^(\S+)\t(.*) \((fetch|push)\)(?: \[[^\]]*\])?$/;
/** Creates a Git runner restricted to project repositories with serialized mutations. */
export function createGit(options: GitOptions) {
  const { root, run, spawnGit, insideProjects, inTurn, exclusive, cancels } = createGitRunner(options);
  const read = (cwd: string, args: string[], allowFailure = false) =>
    run(cwd, ['--no-optional-locks', '-c', 'core.quotepath=off', ...args], {
      readOnly: true,
      allowFailure,
    });
  // One configuration value as Git sees it here; `scope` limits the lookup to one file.
  async function configValue(cwd: string, key: string, scope?: 'local' | 'global') {
    try {
      const gitResult = await spawnGit(cwd, ['config', ...(scope ? [`--${scope}`] : []), '--get', key]);
      const value = gitResult.stdout.trim();
      return gitResult.code === 0 && value ? value : null;
    } catch {
      return null;
    }
  }
  // The identity a commit in this repository would use, and which configuration file sets it.
  async function identityOf(cwd: string): Promise<GitIdentity> {
    const name = await configValue(cwd, 'user.name');
    const email = await configValue(cwd, 'user.email');
    if (!name || !email) return { name, email, scope: 'none' };
    const local = (await configValue(cwd, 'user.name', 'local')) && (await configValue(cwd, 'user.email', 'local'));
    return { name, email, scope: local ? 'local' : 'global' };
  }
  // Whether commits here have an author, read each time so an identity set meanwhile counts.
  const identity = async (cwd = root) => (await identityOf(cwd)).scope !== 'none';
  // Writes the identity into this repository's own configuration, never the user's global one,
  // so every write stays inside the data folder.
  async function setIdentity(cwd: string, name: string, email: string) {
    await run(cwd, ['config', '--local', 'user.name', name]);
    await run(cwd, ['config', '--local', 'user.email', email]);
  }
  const merging = async (cwd: string) => (await read(cwd, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], true)).code === 0;
  async function commitWithBlobs(cwd: string, paths: string[], blobs: ReadonlyMap<string, string>, message: string, author?: CommitAuthor) {
    return inTurn(insideProjects(cwd), () => commitIsolatedIndex(cwd, paths, blobs, message, author));
  }
  async function commitIsolatedIndex(cwd: string, paths: string[], blobs: ReadonlyMap<string, string>, message: string, author?: CommitAuthor, staged = false) {
    const temporary = mkdtempSync(join(tmpdir(), 'sw-git-index-'));
    const env = { GIT_INDEX_FILE: join(temporary, 'index') };
    try {
      const base = staged ? await run(cwd, ['write-tree'], { readOnly: true }) : await read(cwd, ['rev-parse', '--verify', 'HEAD'], true);
      await run(cwd, ['read-tree', base.code === 0 ? base.stdout.trim() : '--empty'], { env, readOnly: true });
      for (const chunk of chunks(paths)) await run(cwd, ['add', '-A', '--', ...chunk], { env, readOnly: true });
      for (const [path, source] of blobs) {
        const object = await run(cwd, ['hash-object', '-w', '--stdin'], { stdin: source, readOnly: true });
        await run(cwd, ['update-index', '--add', '--cacheinfo', '100644', object.stdout.trim(), path], { env, readOnly: true });
      }
      const signed = authorship(author);
      await run(cwd, [...signed.config, 'commit', '-q', ...signed.trailer, '-F', '-'], { stdin: message, env: { ...signed.env, ...env }, readOnly: true });
      for (const chunk of chunks([...paths, ...blobs.keys()])) await run(cwd, ['reset', '-q', 'HEAD', '--', ...chunk], { readOnly: true });
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  }

  // Commit only these paths from the working tree to preserve unrelated staged and unstaged
  // changes. Skip ignored or unchanged paths; report missing identity, active merges, or no changes
  // as outcomes.
  async function commitPaths(cwd: string, paths: string[], message: string, author?: CommitAuthor, blobs: ReadonlyMap<string, string> = new Map()): Promise<CommitPathsResult> {
    if (typeof message !== 'string' || !message.trim()) throw new GitError('A commit message is required.');
    if (!Array.isArray(paths) || !paths.length) throw new GitError('Name the files to commit.');
    // A server-mode commit is authored by the signed-in person, so no repository identity is needed.
    if (!author && !(await identity(cwd))) return { committed: false, reason: 'no-identity' };
    if (await merging(cwd)) return { committed: false, reason: 'merging' };
    const changed = new Set<string>();
    for (const chunk of chunks(paths)) {
      const gitResult = await read(cwd, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', ...chunk]);
      for (const statusLine of gitResult.stdout.split('\0')) if (statusLine.length > 3) changed.add(statusLine.slice(3));
    }
    const list = paths.filter(p => changed.has(p));
    if (!list.length) return { committed: false, reason: 'nothing' };
    if (blobs.size) await commitWithBlobs(cwd, list, blobs, message, author);
    else await commitWorkingPaths(cwd, list, message, author);
    const head = await read(cwd, ['rev-parse', '-q', '--verify', 'HEAD']);
    return { committed: true, commit: head.stdout.trim() };
  }
  async function commitWorkingPaths(cwd: string, list: string[], message: string, author?: CommitAuthor) {
    const untracked: string[] = [];
    for (const chunk of chunks(list)) {
      const gitResult = await read(cwd, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...chunk]);
      untracked.push(...gitResult.stdout.split('\0').filter(Boolean));
    }
    for (const chunk of chunks(untracked)) await run(cwd, ['add', '--', ...chunk]);
    const signed = authorship(author);
    await run(cwd, [...signed.config, 'commit', '-q', ...signed.trailer, '--only', '-F', '-', '--', ...list], { stdin: message, env: signed.env });
  }
  async function lsTree(cwd: string, revision: string, prefix = '', sizes = true): Promise<GitTreeEntry[]> {
    const result = await run(cwd, ['ls-tree', '-r', ...(sizes ? ['-l'] : []), '-z', revision, '--', ...(prefix ? [prefix] : [])], {
      env: { GIT_NO_LAZY_FETCH: '1' },
    });
    return result.stdout
      .split('\0')
      .filter(Boolean)
      .flatMap(entry => {
        const tab = entry.indexOf('\t');
        const fields = entry.slice(0, tab).trim().split(/\s+/);
        if (fields[1] !== 'blob') return [];
        return [{ path: entry.slice(tab + 1), id: fields[2], size: sizes ? Number(fields[3]) : 0, ...(fields[0] === '120000' ? { link: true as const } : {}) }];
      });
  }
  async function catFileBatch(cwd: string, ids: string[], limits = OBJECT_LIMITS) {
    const unique = [...new Set(ids)];
    if (unique.some(id => !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id))) {
      throw new GitError('Blob reads require full object identifiers.');
    }
    if (!unique.length) return new Map<string, Uint8Array>();
    const stdin = unique.join('\n') + '\n';
    const options = { stdin, env: { GIT_NO_LAZY_FETCH: '1' } };
    const checked = await run(cwd, ['cat-file', '--batch-check'], options);
    let total = 0;
    for (const line of checked.stdout.trim().split('\n')) {
      const [id, kind, length] = line.split(' ');
      const size = Number(length);
      if (kind !== 'blob' || !Number.isSafeInteger(size) || size < 0) {
        throw new GitError(`Blob ${id} is unavailable.`);
      }
      total += size;
      if (size > limits.documentBytes || total > limits.totalBytes) {
        throw new GitError('Git objects exceed the snapshot byte limits.');
      }
    }
    const result = await run(cwd, ['cat-file', '--batch'], options);
    return parseBlobBatch(result.bytes, unique);
  }
  const chunks = <T>(list: T[], n = 200) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
  return {
    run,
    lsTree,
    catFileBatch,
    /** Tests commit ancestry without accepting other command failures as a negative answer. */
    async isAncestor(cwd: string, ancestor: string, descendant: string) {
      const result = await run(cwd, ['merge-base', '--is-ancestor', ancestor, descendant], { allowFailure: true, env: { GIT_NO_LAZY_FETCH: '1' } });
      if (result.code > 1) throw new GitError('Cannot determine Git ancestry.', result);
      return result.code === 0;
    },
    /** Resolves a revision to a full object id, or null when it does not exist. */
    async revParse(cwd: string, ref: string) {
      const result = await run(cwd, ['rev-parse', '--verify', '--end-of-options', ref], { allowFailure: true, env: { GIT_NO_LAZY_FETCH: '1' } });
      return result.code === 0 ? result.stdout.trim() : null;
    },
    /** Resolves only a tag, peeling annotated tags to their commit. */
    async peelTag(cwd: string, name: string) {
      const ref = name.startsWith('refs/tags/') ? name : `refs/tags/${name}`;
      const result = await run(cwd, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`], { allowFailure: true, env: { GIT_NO_LAZY_FETCH: '1' } });
      return result.code === 0 ? result.stdout.trim() : null;
    },
    // Kill the running remote operation of this repository (the UI's Cancel).
    cancel(cwd: string) {
      const kill = cancels.get(insideProjects(cwd));
      if (kill) kill();
      return !!kill;
    },
    // Global facts, checked without a repository.
    async available() {
      try {
        const gitResult = await spawnGit(root, ['--version']);
        const match = gitResult.stdout.match(/(\d+)\.(\d+)/);
        return gitResult.code === 0 && !!match && (+match[1] > 2 || (+match[1] === 2 && +match[2] >= 40));
      } catch {
        return false;
      }
    },
    identity,
    identityOf,
    setIdentity,
    configValue,
    // Clones into `folder` inside `parent` (a staging folder under data/projects/). Line endings are kept as committed, symbolic links arrive as plain files and submodules are not fetched. A partial
    // clone leaves out file contents and the checkout, so a sparse checkout can fetch only the folder it needs.
    async clone(parent: string, url: string, folder: string, credential?: RemoteCredential, options: { partial?: boolean } = {}) {
      const partial = options.partial ? ['--filter=blob:none', '--no-checkout'] : [];
      await run(parent, ['-c', 'core.autocrlf=false', '-c', 'core.symlinks=false', 'clone', '-q', '--no-recurse-submodules', ...partial, '--', url, folder], { remote: true, credential });
      const dir = resolve(parent, folder);
      await run(dir, ['config', 'core.autocrlf', 'false']);
      await run(dir, ['config', 'core.safecrlf', 'false']);
      await run(dir, ['config', 'core.symlinks', 'false']);
    },
    async init(cwd: string) {
      await run(cwd, ['init', '-q', '-b', 'main']);
      // Managed repositories keep committed bytes equal to saved bytes.
      await run(cwd, ['config', 'core.autocrlf', 'false']);
      await run(cwd, ['config', 'core.safecrlf', 'false']);
    },
    addAll: (cwd: string) => run(cwd, ['add', '-A', '--', '.']),
    commit: async (cwd: string, message: string, allowEmpty = false, author?: CommitAuthor) => {
      if (typeof message !== 'string' || !message.trim()) throw new GitError('A commit message is required.');
      const signed = authorship(author);
      const empty = allowEmpty ? ['--allow-empty'] : [];
      return run(cwd, [...signed.config, 'commit', '-q', ...empty, ...signed.trailer, '-F', '-'], {
        stdin: message,
        env: signed.env,
      });
    },
    /** Commits the staged definitions with their corresponding history blobs. */
    commitIndexWithBlobs(cwd: string, paths: string[], blobs: ReadonlyMap<string, string>, message: string, author?: CommitAuthor) {
      return inTurn(insideProjects(cwd), () => commitIsolatedIndex(cwd, paths, blobs, message, author, true));
    },
    // Tracked and untracked files, with .gitignore applied by Git itself.
    async lsFiles(cwd: string) {
      const gitResult = await read(cwd, ['ls-files', '-co', '--exclude-standard', '-z']);
      return [...new Set(gitResult.stdout.split('\0').filter(Boolean))];
    },
    // The full name of the checked-out branch, or null when HEAD points at a commit directly.
    async currentRef(cwd: string) {
      const gitResult = await read(cwd, ['symbolic-ref', '-q', 'HEAD'], true);
      return gitResult.code === 0 ? gitResult.stdout.trim() : null;
    },
    // Every path any commit reachable from the revision ever touched, in repository spelling.
    async historyPaths(cwd: string, rev: string) {
      const gitResult = await read(cwd, ['log', '--format=', '--name-only', '--no-renames', '-z', rev]);
      return [...new Set(gitResult.stdout.split('\0').filter(Boolean))];
    },
    // Writes the revisions and their history into a bundle file that `git clone` can read.
    async bundle(cwd: string, file: string, revs: string[]) {
      await run(cwd, ['bundle', 'create', '-q', file, ...revs]);
    },
    async status(cwd: string) {
      const gitResult = await read(cwd, ['status', '--porcelain=v2', '-z', '--branch', '--untracked-files=all']);
      return parseStatus(gitResult.stdout);
    },
    async stage(cwd: string, paths: string[]) {
      for (const chunk of chunks(paths)) await run(cwd, ['add', '-A', '--', ...chunk]);
    },
    async unstage(cwd: string, paths: string[]) {
      const head = (await read(cwd, ['rev-parse', '-q', '--verify', 'HEAD'], true)).code === 0;
      for (const chunk of chunks(paths)) await run(cwd, head ? ['restore', '--staged', '--', ...chunk] : ['rm', '-q', '-r', '--cached', '--', ...chunk]);
    },
    // A file's bytes at a revision (`HEAD`, a commit, or '' for the index); null when it is absent.
    async blob(cwd: string, rev: string, path: string) {
      const gitResult = await read(cwd, ['cat-file', 'blob', `${rev}:${path}`], true);
      return gitResult.code === 0 ? gitResult.bytes : null;
    },
    async head(cwd: string) {
      const gitResult = await read(cwd, ['rev-parse', '-q', '--verify', 'HEAD'], true);
      return gitResult.code === 0 ? gitResult.stdout.trim() : null;
    },
    merging,
    commitPaths,
    exclusive,
    async branches(cwd: string) {
      const gitResult = await read(cwd, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes']);
      const refs = gitResult.stdout.split('\n').filter(Boolean);
      return {
        local: refs.filter(x => x.startsWith('refs/heads/')).map(x => x.slice(11)),
        remote: refs.filter(x => x.startsWith('refs/remotes/') && !x.endsWith('/HEAD')).map(x => x.slice(13)),
      };
    },
    // Every remote with the fetch and push addresses Git resolves (`insteadOf`, `pushurl`).
    async remoteAddresses(cwd: string) {
      const gitResult = await read(cwd, ['remote', '-v']);
      const out = new Map<string, RemoteAddresses>();
      for (const line of gitResult.stdout.split('\n')) {
        const match = line.match(REMOTE_LINE);
        if (!match) continue;
        const entry = out.get(match[1]) ?? { name: match[1], fetchUrl: '', pushUrl: '' };
        if (match[3] === 'fetch') entry.fetchUrl = match[2];
        else entry.pushUrl = match[2];
        out.set(match[1], entry);
      }
      return [...out.values()];
    },
    async remotes(cwd: string) {
      const gitResult = await read(cwd, ['remote', '-v']);
      const out = new Map<string, string>();
      for (const remoteLine of gitResult.stdout.split('\n')) {
        const match = remoteLine.match(REMOTE_LINE);
        if (match && match[3] === 'fetch') out.set(match[1], match[2]);
      }
      return out;
    },
    // Raw blob ids of working-tree files (no filters applied) and of a revision's tree entries.
    async worktreeIds(cwd: string, paths: string[]) {
      const out = new Map<string, string>();
      for (const chunk of chunks(paths)) {
        if (!chunk.length) continue;
        const gitResult = await read(cwd, ['hash-object', '--no-filters', '--', ...chunk]);
        gitResult.stdout
          .split('\n')
          .filter(Boolean)
          .forEach((id, i) => out.set(chunk[i], id));
      }
      return out;
    },
    async treeIds(cwd: string, rev: string, paths: string[]) {
      const out = new Map<string, string>();
      for (const chunk of chunks(paths)) {
        if (!chunk.length) continue;
        const gitResult = await read(cwd, ['ls-tree', '-r', '-z', rev, '--', ...chunk], true);
        for (const treeEntry of gitResult.stdout.split('\0').filter(Boolean)) {
          const tab = treeEntry.indexOf('\t');
          out.set(treeEntry.slice(tab + 1), treeEntry.slice(0, tab).split(' ')[2]);
        }
      }
      return out;
    },
    async changedBetween(cwd: string, from: string | null, to: string) {
      const gitResult = from ? await read(cwd, ['diff', '--no-ext-diff', '--name-only', '-z', from, to]) : await read(cwd, ['ls-tree', '-r', '-z', '--name-only', to]);
      return gitResult.stdout.split('\0').filter(Boolean);
    },
    async log(cwd: string, path?: string, limit = 50) {
      const gitResult = await read(
        cwd,
        ['log', '-z', '--name-only', `-n${Math.max(1, Math.min(500, limit))}`, '--format=%x1e%H%x1f%an%x1f%aI%x1f%s%x00', ...(path ? [...(path.endsWith('/') ? [] : ['--follow']), '--', path] : [])],
        true,
      );
      if (gitResult.code !== 0) return [];
      return gitResult.stdout
        .split('\x1e')
        .filter(Boolean)
        .map(record => {
          const [header, ...names] = record.split('\0');
          const [commit, author, date, message] = header.split('\x1f');
          const paths = names.map(name => name.replace(/^\n/, '')).filter(Boolean);
          return { commit, author, date, message, paths };
        });
    },
  };
}
/** Repository operations exposed by the Git service. */
export type Git = ReturnType<typeof createGit>;

/** The branch HEAD names, also before its first commit; null when HEAD is detached. */
export async function symbolicBranch(git: Git, dir: string) {
  const result = await git.run(dir, ['symbolic-ref', '-q', '--short', 'HEAD'], {
    readOnly: true,
    allowFailure: true,
  });
  return result.code === 0 ? result.stdout.trim() : null;
}

/** The commit a revision names in a folder, or null when it names none. */
export async function commitOf(git: Git, dir: string, rev: string) {
  const result = await git.run(dir, ['rev-parse', '-q', '--verify', rev + '^{commit}'], {
    readOnly: true,
    allowFailure: true,
  });
  return result.code === 0 ? result.stdout.trim() : null;
}

/**
 * Whether a name is a branch name Git accepts that cannot be read as an option or as a reference
 * to an earlier checkout such as `@{-1}`.
 */
export async function isBranchName(git: Git, dir: string, name: string) {
  if (name.startsWith('-') || name.includes('@{')) return false;
  const checked = await git.run(dir, ['check-ref-format', '--branch', name], {
    readOnly: true,
    allowFailure: true,
  });
  return checked.code === 0;
}
