// Reads the optional edge credential: a header name and an owner-only file holding the value that
// only the trusted edge proxy sends. The value itself is never kept or reported, only its digest.
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';

type Env = Record<string, string | undefined>;
type Problem = { variable: string; message: string };

/** The header the edge must send and the SHA-256 digest of its expected value. */
export type EdgeSettings = { header: string; digest: Buffer };

/** Returns null when neither setting is given; a half-configured or unsafe pair is a problem. */
export function readEdgeSettings(env: Env, problems: Problem[]): EdgeSettings | null {
  const header = env.SW_EDGE_HEADER;
  const file = env.SW_EDGE_SECRET_FILE;
  if (header === undefined && file === undefined) return null;
  if (!header || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(header)) {
    problems.push({ variable: 'SW_EDGE_HEADER', message: 'must be an HTTP header name, paired with SW_EDGE_SECRET_FILE.' });
  }
  if (!file) {
    problems.push({ variable: 'SW_EDGE_SECRET_FILE', message: 'is required with SW_EDGE_HEADER.' });
    return null;
  }
  return readEdgeFile(file, header ?? '', problems);
}

/** Hashes a header value so comparisons take the same time whatever its length. */
export function edgeDigest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

// The file is opened once without following links, and the same descriptor is checked and read,
// so the file cannot be swapped between the check and the read.
function readEdgeFile(file: string, header: string, problems: Problem[]): EdgeSettings | null {
  let descriptor: number | undefined;
  try {
    descriptor = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = fstatSync(descriptor);
    if (!stat.isFile() || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) throw Error('unsafe file');
    const secret = readFileSync(descriptor, 'utf8');
    if (!secret || secret.trim() !== secret || /[^\x21-\x7e]/.test(secret)) throw Error('invalid header value');
    return { header, digest: edgeDigest(secret) };
  } catch {
    problems.push({
      variable: 'SW_EDGE_SECRET_FILE',
      message: 'must be a readable, owner-only regular file owned by this user, containing one nonempty header value without whitespace.',
    });
    return null;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}
