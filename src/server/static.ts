// Serves the built frontend with a same-origin policy and a bounded SPA fallback.
import { realpath, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { serveBrand } from './brand/route';

// Browsers apply form-action to the redirects a form submission follows, so the sign-out form
// needs the provider's origin: the workbench answers it with a redirect to the provider's
// end-session page.
function contentSecurityPolicy(providerOrigin?: string, frameAncestors = "'none'") {
  const formAction = providerOrigin ? `'self' ${providerOrigin}` : "'self'";
  // Precompiled schema validators let scripts run without dynamic code evaluation.
  return (
    "default-src 'self'; script-src 'self'; worker-src 'self' blob:; " +
    "img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; " +
    `object-src 'none'; base-uri 'self'; form-action ${formAction}; frame-ancestors ${frameAncestors}`
  );
}

async function staticFile(root: string, path: string) {
  try {
    const file = await realpath(resolve(root, `.${path}`));
    const base = await realpath(root);
    if (!file.startsWith(base + sep)) return null;
    if (!(await stat(file)).isFile()) return null;
    return Bun.file(file);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null;
    throw error;
  }
}

/** Serves non-API files with security headers; HTTPS deployments alone receive HSTS. */
export async function serveStatic(request: Request, root = 'dist', publicUrl?: string, mode: 'local' | 'server' = 'local') {
  let path: string;
  try {
    path = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    path = '\0';
  }
  if (/^\/(api|auth|oauth|\.well-known)(\/|$)/.test(path)) return null;
  const headers = securityHeaders(publicUrl);
  if (mode === 'server') headers.set('Cache-Control', 'no-store');
  if (path.includes('\\') || path.includes('\0') || path.split('/').includes('..')) {
    return new Response('Forbidden', { status: 403, headers });
  }
  const brandResponse = serveBrand(request, path, headers);
  if (brandResponse) return brandResponse;
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response('Method not allowed', { status: 405, headers });
  }
  let file = await staticFile(root, path);
  if (!file && !extname(path) && !path.startsWith('/assets/')) {
    file = await staticFile(root, '/index.html');
  }
  if (!file) return new Response('Not found', { status: 404, headers });
  headers.set('Content-Type', file.type);
  if (path.startsWith('/assets/')) headers.set('Cache-Control', `${mode === 'server' ? 'private' : 'public'}, max-age=31536000, immutable`);
  return new Response(request.method === 'HEAD' ? null : file, { headers });
}

/** The one Strict-Transport-Security policy: browsers use only HTTPS for this host for a year. */
export const HSTS_HEADER = { name: 'Strict-Transport-Security', value: 'max-age=31536000' } as const;

/** Supplies the shared browser policy for HTML, API and static responses. */
export function securityHeaders(publicUrl?: string, providerOrigin?: string, frameAncestors?: string): Headers {
  const headers = new Headers({
    'Content-Security-Policy': contentSecurityPolicy(providerOrigin, frameAncestors),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Cache-Control': 'no-cache',
  });
  if (publicUrl?.startsWith('https://')) {
    headers.set(HSTS_HEADER.name, HSTS_HEADER.value);
  }
  return headers;
}
