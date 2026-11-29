// Wraps the listener in server mode: requests without the edge credential are refused before any
// routing, and every response, refusals and errors included, carries the HSTS policy.
import { timingSafeEqual } from 'node:crypto';
import { edgeDigest, type EdgeSettings } from './edge-settings';
import { HSTS_HEADER } from './static';

type Handler = (request: Request) => Response | Promise<Response>;

/** What the wrapper needs: whether the server runs in server mode, and the edge credential if one is set. */
export type EdgeAdmissionSettings = { serverMode: boolean; edge: EdgeSettings | null };

/** Local mode passes requests through unchanged. Only `/healthz` skips the edge check, so the platform can probe the app. */
export function edgeAdmission(settings: EdgeAdmissionSettings, next: Handler): Handler {
  if (!settings.serverMode) return next;
  return async request => {
    const admitted = isHealthProbe(request) || hasEdgeCredential(request, settings.edge);
    const response = admitted ? await next(request) : new Response(null, { status: 403 });
    const secured = new Response(response.body, response);
    secured.headers.set(HSTS_HEADER.name, HSTS_HEADER.value);
    return secured;
  };
}

function isHealthProbe(request: Request): boolean {
  return new URL(request.url).pathname === '/healthz';
}

function hasEdgeCredential(request: Request, edge: EdgeSettings | null): boolean {
  if (!edge) return true;
  const supplied = request.headers.get(edge.header);
  return supplied !== null && timingSafeEqual(edgeDigest(supplied), edge.digest);
}
