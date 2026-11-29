import { createHash, timingSafeEqual } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import type { Config, ConfigProblem } from './config';

/** Optional server admission settings, validated before the listener starts. */
export type IngressSettings = {
  allowedPrincipals: { emails: string[]; ids: string[] } | null;
  edge: { header: string; digest: Buffer } | null;
};

/** Parses the sign-in list and loads a private edge credential without reporting its value. */
export function readIngressSettings(env: Record<string, string | undefined>, problems: ConfigProblem[]): IngressSettings {
  const value = env.SW_ALLOWED_PRINCIPALS;
  const entries = value?.split(',').map(entry => entry.trim()) ?? [];
  if (value !== undefined && (!entries.length || entries.some(entry => !entry || /\s/.test(entry) || (isEmailEntry(entry) && !/^[^@]+@[^@]+$/.test(entry))))) {
    problems.push({ variable: 'SW_ALLOWED_PRINCIPALS', message: 'must be comma-separated verified addresses or stable identity ids, without empty entries.' });
  }
  const allowedPrincipals =
    value === undefined
      ? null
      : {
          emails: entries.filter(isEmailEntry).map(entry => entry.toLowerCase()),
          ids: entries.filter(entry => !isEmailEntry(entry)),
        };
  const header = env.SW_EDGE_HEADER;
  const file = env.SW_EDGE_SECRET_FILE;
  let edge: IngressSettings['edge'] = null;
  if (header !== undefined || file !== undefined) {
    if (!header || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(header)) {
      problems.push({ variable: 'SW_EDGE_HEADER', message: 'must be an HTTP header name, paired with SW_EDGE_SECRET_FILE.' });
    }
    if (!file) problems.push({ variable: 'SW_EDGE_SECRET_FILE', message: 'is required with SW_EDGE_HEADER.' });
    else edge = readEdgeFile(file, header ?? '', problems);
  }
  return { allowedPrincipals, edge };
}

function isEmailEntry(entry: string): boolean {
  return entry.includes('@') && !entry.includes('|') && !entry.includes(':');
}

function readEdgeFile(file: string, header: string, problems: ConfigProblem[]): IngressSettings['edge'] {
  let descriptor: number | undefined;
  try {
    descriptor = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = fstatSync(descriptor);
    if (!stat.isFile() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) throw Error('unsafe file');
    const secret = readFileSync(descriptor, 'utf8');
    if (!secret || secret.trim() !== secret || /[^\x21-\x7e]/.test(secret)) throw Error('invalid header value');
    return { header, digest: digest(secret) };
  } catch {
    problems.push({ variable: 'SW_EDGE_SECRET_FILE', message: 'must be a readable, owner-only regular file owned by this user, containing one nonempty header value without whitespace.' });
    return null;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** Checks edge admission before routing and attaches HSTS to every server response. */
export function ingressHandler(config: Config, next: (request: Request) => Response | Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    if (config.mode !== 'server') return next(request);
    const edge = config.ingress.edge;
    const health = new URL(request.url).pathname === '/healthz';
    const supplied = edge ? request.headers.get(edge.header) : null;
    const accepted = !edge || (supplied !== null && timingSafeEqual(digest(supplied), edge.digest));
    const response = !health && !accepted ? new Response(null, { status: 403 }) : await next(request);
    const secured = new Response(response.body, response);
    secured.headers.set('Strict-Transport-Security', 'max-age=31536000');
    return secured;
  };
}
