import { fileURLToPath } from 'node:url';
import { BadRequestError } from './errors';
import type { RemoteCredential } from './git-types';
/** The program Git runs to ask for a username and password; it reads them from its environment. */
export const ASKPASS_PROGRAM = fileURLToPath(new URL('../bin/sw-askpass', import.meta.url));
/**
 * Global options and environment that hand one command its credential. The empty helper list
 * keeps every configured credential helper from answering or storing anything, and the askpass
 * program answers from variables that exist only in this child process, and only for the host
 * the credential belongs to. Redirects and submodules could lead Git to another host, so they
 * are not followed.
 */
export function credentialSetup(credential: RemoteCredential) {
  const env: Record<string, string> = { GIT_ASKPASS: ASKPASS_PROGRAM };
  if (credential.kind === 'token') {
    env.SW_GIT_USERNAME = credential.username;
    env.SW_GIT_TOKEN = credential.token;
    env.SW_GIT_HOST = credential.host;
  }
  const args = ['-c', 'credential.helper='];
  args.push('-c', 'http.followRedirects=false');
  args.push('-c', 'submodule.recurse=false', '-c', 'fetch.recurseSubmodules=false');
  // The prompt then names only the host, which is what the askpass program checks.
  args.push('-c', 'credential.useHttpPath=false');
  // Hooks would inherit the token from this command's environment.
  args.push('-c', 'core.hooksPath=/dev/null');
  return { args, env };
}
/** Replaces a credential's token wherever Git's output repeats it. */
export function maskToken(text: string, credential?: RemoteCredential) {
  if (credential?.kind !== 'token' || !credential.token) return text;
  return text.replaceAll(credential.token, '***');
}
/** Removes repository overrides and injected Git configuration, then disables terminal prompts. */
export function gitEnv(base: Record<string, string | undefined> = process.env) {
  const env: Record<string, string> = {};
  // Variables that redirect the repository, inject configuration or swap Git's helper programs.
  for (const [key, value] of Object.entries(base))
    if (
      value !== undefined &&
      !['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_EXEC_PATH'].includes(key) &&
      !/^GIT_CONFIG_(KEY|VALUE)_/.test(key)
    )
      env[key] = value;
  return { ...env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' };
}
/** Masks credentials embedded in URLs before output is shown to users. */
export function redactCredentials(text: string) {
  return text.replace(/([A-Za-z][A-Za-z0-9+.-]*:\/\/)[^@/\s]+@/g, '$1***@');
}
/** Tells whether text holds a control character (a newline, a tab, NUL, DEL and the like). */
export const hasControlCharacters = (text: string) => [...text].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
/** Checks a remote's name: letters, digits, dot, dash or underscore. */
export function remoteName(name: unknown) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name)) throw new BadRequestError('A remote name uses letters, digits, dot, dash or underscore.');
  return name;
}
/** Checks a remote URL or path and returns it trimmed. Helper addresses (`transport::address`)
 * are refused because they run a program; so are values Git could read as an option, and the
 * masked form the app shows, which would replace a working address with one that cannot sign in. */
export function remoteAddress(url: unknown) {
  if (typeof url !== 'string' || !url.trim() || url.trim().startsWith('-') || hasControlCharacters(url) || url.length > 2000) throw new BadRequestError('Give the remote URL or path.');
  if (/^[A-Za-z][A-Za-z0-9+.-]*::/.test(url.trim())) throw new BadRequestError('Remote helper addresses (transport::address) are not accepted.');
  if (url.includes('://***@')) throw new BadRequestError('This address shows *** in place of credentials; give the full address.');
  return url.trim();
}
