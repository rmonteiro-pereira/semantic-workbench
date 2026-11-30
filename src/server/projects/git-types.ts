/** Default time limit for local Git commands. */
export const LOCAL_TIMEOUT_MS = 30_000;
/** Default time limit for remote Git commands. */
export const REMOTE_TIMEOUT_MS = 600_000;
/** A blob entry listed from an immutable Git tree. */
export type GitTreeEntry = { path: string; id: string; size: number; link?: true };
/** Maximum bytes accepted when reading immutable definition objects. */
export type GitObjectLimits = { documentBytes: number; totalBytes: number };
/** Git exit status, decoded output, and raw stdout bytes. */
export type GitResult = { code: number; stdout: string; stderr: string; bytes: Uint8Array };
/** Reports Git failure or cancellation with optional command output. */
export class GitError extends Error {
  constructor(
    message: string,
    public result?: GitResult,
    public cancelled = false,
  ) {
    super(message);
    this.name = 'GitError';
  }
}
/** A refusal a person can act on, such as nothing to commit, rather than a failure of Git. */
export class GitRefusalError extends GitError {
  constructor(message: string) {
    super(message);
    this.name = 'GitRefusalError';
  }
}
/** Configures the allowed repository root, Git binary, environment, and timeouts. */
export type GitOptions = {
  projectsRoot: string;
  /** Root of the per-person working copies; Git may also run there in server mode. */
  worktreesRoot?: string;
  binary?: string;
  timeoutMs?: number;
  remoteTimeoutMs?: number;
  env?: Record<string, string | undefined>;
};
/** Options for one Git command. */
export type RunOptions = {
  stdin?: string;
  timeout?: number;
  allowFailure?: boolean;
  readOnly?: boolean;
  remote?: boolean;
  /** Server mode only: the credential this one remote command may use. */
  credential?: RemoteCredential;
  /** Extra variables for this one command, such as the commit author. */
  env?: Record<string, string>;
};
/**
 * A server-mode credential for one remote command: a person's token, or none for a public
 * remote. Local mode passes no credential, so Git's own helpers answer as before.
 */
export type RemoteCredential = { kind: 'token'; username: string; token: string; host: string } | { kind: 'none' };
/** The fetch and push addresses of one remote, as Git resolves them. */
export type RemoteAddresses = { name: string; fetchUrl: string; pushUrl: string };
/** The signed-in person a server-mode commit is written for. */
export type CommitAuthor = { name: string; email: string; id: string };
/** The identity available to a repository and its configuration scope. */
export type GitIdentity = {
  name: string | null;
  email: string | null;
  scope: 'local' | 'global' | 'none';
};
