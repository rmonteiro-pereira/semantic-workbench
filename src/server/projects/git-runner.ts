import { AsyncLocalStorage } from 'node:async_hooks';
import { relative, resolve, sep } from 'node:path';
import { observeGitCommand } from '../observability/git-command';
import { credentialSetup, gitEnv, maskToken, redactCredentials } from './git-credentials';
import { GitError, LOCAL_TIMEOUT_MS, REMOTE_TIMEOUT_MS, type GitOptions, type GitResult, type RunOptions, type RemoteCredential } from './git-types';
// Remote commands require explicit opt-in with `remote: true` to prevent incidental network access.
const REMOTE_COMMANDS = new Set(['fetch', 'pull', 'push', 'ls-remote', 'clone', 'remote-update']);
/** Finds the Git subcommand after global options, recognizing remote update separately. */
export function subcommandOf(args: string[]) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-c' || arg === '-C') {
      i++;
      continue;
    }
    if (arg.startsWith('-')) continue;
    return arg === 'remote' && args[i + 1] === 'update' ? 'remote-update' : arg;
  }
  return '';
}
/** Creates the confined process runner and repository mutation queue. */
export function createGitRunner(options: GitOptions) {
  const root = resolve(options.projectsRoot);
  const copiesRoot = options.worktreesRoot ? resolve(options.worktreesRoot) : null;
  const binary = options.binary ?? 'git';
  const timeoutMs = options.timeoutMs ?? LOCAL_TIMEOUT_MS;
  const remoteTimeoutMs = options.remoteTimeoutMs ?? REMOTE_TIMEOUT_MS;
  const queues = new Map<string, Promise<unknown>>();
  const cancels = new Map<string, () => void>();
  // The turn the running code holds. Async work started inside a turn keeps this object after the turn ends, so the turn says whether it is still open.
  const holding = new AsyncLocalStorage<{ key: string; open: boolean }>();
  function insideProjects(cwd: string) {
    const dir = resolve(cwd);
    if (dir.startsWith(root + sep)) return dir;
    if (copiesRoot && dir.startsWith(copiesRoot + sep)) return dir;
    throw new GitError('Git may only run inside data/projects/ or data/worktrees/.');
  }
  // Every working copy of a repository shares its refs and objects, so the copies queue behind
  // the base repository: `worktrees/<userKey>/<repo>` waits with `projects/<repo>`.
  function queueKey(dir: string) {
    if (!copiesRoot || !dir.startsWith(copiesRoot + sep)) return dir;
    const [, ...repository] = relative(copiesRoot, dir).split(sep);
    return repository.length ? resolve(root, ...repository) : dir;
  }
  // Every Git process starts here, so every command is traced and timed once. A cancellable
  // command is a remote one.
  function spawnGit(cwd: string, args: string[], stdin?: string, timeout = timeoutMs, cancellable = false, credential?: RemoteCredential, extraEnv: Record<string, string> = {}): Promise<GitResult> {
    return observeGitCommand(subcommandOf(args) || 'unknown', args, cancellable, () => spawnGitProcess(cwd, args, stdin, timeout, cancellable, credential, extraEnv));
  }
  async function spawnGitProcess(
    cwd: string,
    args: string[],
    stdin?: string,
    timeout = timeoutMs,
    cancellable = false,
    credential?: RemoteCredential,
    extraEnv: Record<string, string> = {},
  ): Promise<GitResult> {
    if (!Array.isArray(args) || args.some(a => typeof a !== 'string')) throw new GitError('Git arguments must be an array of strings.');
    let proc;
    try {
      proc = Bun.spawn([binary, ...args], {
        cwd,
        env: {
          ...gitEnv(options.env),
          ...extraEnv,
          ...(credential ? credentialSetup(credential).env : {}),
        },
        stdin: stdin === undefined ? 'ignore' : new TextEncoder().encode(stdin),
        stdout: 'pipe',
        stderr: 'pipe',
      });
    } catch (error) {
      throw new GitError(`Git is not available: ${(error as Error).message}`);
    }
    // On timeout or Cancel, kill Git and stop waiting: a child process (hook, credential helper)
    // may keep the pipes open.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stopped = new Promise<'timeout' | 'cancelled'>(res => {
      timer = setTimeout(() => {
        proc.kill('SIGKILL');
        res('timeout');
      }, timeout);
      if (cancellable)
        cancels.set(cwd, () => {
          proc.kill('SIGKILL');
          res('cancelled');
        });
    });
    const done = Promise.all([new Response(proc.stdout).arrayBuffer(), new Response(proc.stderr).text(), proc.exited]);
    const result = await Promise.race([done, stopped]);
    clearTimeout(timer);
    if (cancellable) cancels.delete(cwd);
    if (result === 'cancelled') throw new GitError(`git ${subcommandOf(args)} was cancelled.`, undefined, true);
    if (result === 'timeout') throw new GitError(`git ${subcommandOf(args)} timed out after ${Math.round(timeout / 1000)} s.`);
    const [out, stderr, code] = result;
    const bytes = new Uint8Array(out);
    return {
      code,
      stdout: new TextDecoder().decode(bytes),
      stderr: maskToken(redactCredentials(stderr), credential),
      bytes,
    };
  }
  // Serialize per repository so two operations never interleave on one index. Read-only commands
  // skip the queue, so status stays live while a push waits for a credential window.
  async function run(cwd: string, args: string[], opts: RunOptions = {}): Promise<GitResult> {
    const dir = insideProjects(cwd);
    if (!Array.isArray(args) || args.some(a => typeof a !== 'string')) throw new GitError('Git arguments must be an array of strings.');
    if (REMOTE_COMMANDS.has(subcommandOf(args)) && !opts.remote) throw new GitError('Remote Git commands run only from an explicit fetch, pull, push or sync.');
    if (opts.credential && !opts.remote) throw new GitError('A credential is passed only to a remote command.');
    // Remote commands never run transport helpers that execute programs (`ext::`).
    const credentialArgs = opts.credential ? credentialSetup(opts.credential).args : [];
    const argv = opts.remote ? ['-c', 'protocol.ext.allow=never', ...credentialArgs, ...args] : args;
    const exec = async () => {
      const gitResult = await spawnGit(dir, argv, opts.stdin, opts.timeout ?? (opts.remote ? remoteTimeoutMs : timeoutMs), !!opts.remote, opts.credential, opts.env);
      if (gitResult.code !== 0 && !opts.allowFailure) throw new GitError(gitResult.stderr.trim() || `git ${subcommandOf(args)} failed with exit code ${gitResult.code}.`, gitResult);
      return gitResult;
    };
    if (opts.readOnly) return exec();
    return inTurn(dir, exec);
  }
  /** Runs a task in the repository's queue; work that already holds the repository's turn runs it inside that turn. */
  function inTurn<T>(directory: string, task: () => Promise<T>): Promise<T> {
    const key = queueKey(directory);
    const turn = holding.getStore();
    if (turn?.open && turn.key === key) return task();
    return enqueue(key, task);
  }
  function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = queues.get(key) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    queues.set(key, next);
    next
      .catch(() => {})
      .finally(() => {
        if (queues.get(key) === next) queues.delete(key);
      });
    return next;
  }
  /** Runs several commands as one turn of the repository's queue, so no other command interleaves with them. */
  function exclusive<T>(cwd: string, work: () => Promise<T>): Promise<T> {
    const key = queueKey(insideProjects(cwd));
    return enqueue(key, async () => {
      const turn = { key, open: true };
      try {
        return await holding.run(turn, work);
      } finally {
        turn.open = false;
      }
    });
  }
  return { root, run, spawnGit, insideProjects, inTurn, exclusive, cancels };
}
