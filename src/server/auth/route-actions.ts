// Maps HTTP entry points to the access boundary before any route can run.
import type { Action } from '../../shared/auth/actions';
import type { ResourceRef } from './resource';
import { decodeSegment, decodePath } from '../request';

/** One HTTP route and the resource its initial decision protects. */
export type RouteAction = {
  method: string;
  methods?: string[];
  serverOnly?: true;
  /** Served in local mode only; server mode answers the path like any unknown route. */
  localOnly?: true;
  path: string;
  pattern: RegExp;
  action: Action;
  resource: (match: RegExpMatchArray, url: URL) => ResourceRef;
  public?: true;
  audited?: true;
  targets?: 'body';
  /** Inventory of definition sources; owning route handlers select and enforce the actual source. */
  readSource?: 'published' | 'editing' | 'by-surface' | 'by-query';
  /** The action an agent client is decided by on this row; a row without one refuses clients. */
  clientAction?: 'agentRead';
  /** Allowed requests leave no audit record: operational telemetry is not a security event. */
  unaudited?: true;
};
const workspace = (): ResourceRef => ({ type: 'workspace' });
const project = (match: RegExpMatchArray): ResourceRef => ({
  type: 'project',
  project: decodeSegment(match[1]),
});
const file = (match: RegExpMatchArray): ResourceRef => ({
  type: 'file',
  project: decodeSegment(match[1]),
  path: decodePath(match[2]),
});
function row(method: string, path: string, action: Action, resource: RouteAction['resource']): RouteAction {
  const pattern = new RegExp('^' + path.replace(/:[a-z]+/g, '([^/]+)').replace(/\*/g, '(.+)') + '$');
  return {
    method,
    path: `${method} ${path}`,
    pattern,
    action,
    resource,
  };
}
// Sign-in, sign-out and health endpoints answer before anyone is signed in.
const publicRow = (method: string, path: string): RouteAction => ({
  ...row(method, path, 'read', workspace),
  public: true,
});
/** Protects server pages and static assets with workspace read access. */
export const pageRow: RouteAction = {
  method: 'GET',
  methods: ['GET', 'HEAD'],
  serverOnly: true,
  path: 'GET/HEAD pages',
  pattern: /^(?!\/(?:api|auth)(?:\/|$)).*$/,
  action: 'read',
  resource: workspace,
};
// Proposal operations are initially decided on the project named in the path.
function proposalRows(): RouteAction[] {
  const proposal = (method: string, path: string, action: Action): RouteAction => row(method, '/api/projects/:slug/proposals' + path, action, project);
  return [
    proposal('GET', '', 'read'),
    proposal('GET', '/:id', 'read'),
    proposal('GET', '/:id/diff', 'history'),
    proposal('GET', '/:id/thread', 'read'),
    proposal('GET', '/:id/review-anchors', 'read'),
    proposal('POST', '/:id/comments', 'read'),
    proposal('POST', '/:id/verdicts', 'approveProposal'),
    proposal('POST', '', 'branch'),
    proposal('POST', '/:id/work', 'branch'),
    proposal('POST', '/:id/synchronize', 'pull'),
    proposal('POST', '/:id/contribute', 'commit'),
    proposal('GET', '/:id/promotion-check', 'publish'),
    proposal('POST', '/:id/promote', 'publish'),
    proposal('POST', '/:id/close', 'publish'),
    proposal('POST', '/:id/restore', 'publish'),
  ];
}
/** Ordered route inventory; explanations precede generic file reads. */
export const ROUTE_ACTIONS: RouteAction[] = [
  row('GET', '/api/me', 'read', workspace),
  publicRow('GET', '/auth/style.css'),
  row('GET', '/api/events', 'read', workspace),
  // Any signed-in person may send the error and timing reports of their own browser.
  { ...row('POST', '/api/telemetry/browser', 'viewOwnState', workspace), unaudited: true },
  row('GET', '/api/status', 'read', workspace),
  row('GET', '/api/projects', 'read', workspace),
  row('GET', '/api/trash', 'read', workspace),
  row('GET', '/api/suggestions', 'read', workspace),
  { ...row('GET', '/api/documents', 'read', workspace), readSource: 'editing' },
  { ...row('GET', '/api/glossary/search', 'read', workspace), readSource: 'editing' },
  { ...row('GET', '/api/glossary/terms', 'read', workspace), readSource: 'editing' },
  row('POST', '/api/projects', 'createProject', workspace),
  row('POST', '/api/import', 'createProject', workspace),
  row('POST', '/api/clear', 'clear', workspace),
  row('POST', '/api/clone', 'clone', workspace),
  { ...row('POST', '/api/documents', 'edit', workspace), targets: 'body', readSource: 'editing' },
  row('POST', '/api/examples/:name', 'createProject', workspace),
  row('PATCH', '/api/projects/:slug', 'renameProject', project),
  row('DELETE', '/api/projects/:slug', 'deleteProject', project),
  row('POST', '/api/projects/:slug/move', 'move', project),
  row('POST', '/api/projects/:slug/import', 'import', project),
  // Reads are audited only when asked; an export leaves the server, so each one is recorded.
  { ...row('GET', '/api/projects/:slug/export', 'export', project), audited: true, readSource: 'by-query' },
  { ...row('GET', '/api/projects/:slug/item-diff', 'history', project), audited: true, readSource: 'editing' },
  row('POST', '/api/projects/:slug/save-batch', 'edit', project),
  { ...row('GET', '/api/mesh', 'read', workspace), readSource: 'published' },
  { ...row('GET', '/api/mesh/providers', 'edit', workspace), targets: 'body', readSource: 'published' },
  { ...row('GET', '/api/projects/:slug/dependencies', 'read', project), readSource: 'editing' },
  row('POST', '/api/projects/:slug/dependencies/update', 'edit', project),
  { ...row('GET', '/api/projects/:slug/dependents', 'read', workspace), targets: 'body', readSource: 'published' },
  // Standard Ossie: a check reads, a compile and its download leave the server so each is recorded, and each conversion saves one file.
  { ...row('POST', '/api/projects/:slug/compile/check', 'read', project), readSource: 'by-query' },
  { ...row('POST', '/api/projects/:slug/compile', 'export', project), audited: true, readSource: 'published' },
  { ...row('GET', '/api/projects/:slug/compile/bundle', 'export', project), audited: true, readSource: 'published' },
  row('POST', '/api/projects/:slug/compile/convert', 'edit', project),
  row('POST', '/api/projects/:slug/compile/convert-base', 'edit', project),
  { ...row('POST', '/api/projects/:slug/item-addresses/resolve', 'read', project), audited: true },
  row('POST', '/api/projects/:slug/item-addresses/reconcile/*', 'edit', file),
  row('POST', '/api/projects/:slug/gitignore', 'edit', project),
  { ...row('GET', '/api/projects/:slug/metrics', 'read', project), readSource: 'by-surface' },
  row('GET', '/api/projects/:slug/delete-impact', 'read', project),
  row('GET', '/api/projects/:slug/usage', 'read', project),
  { ...row('POST', '/api/projects/:slug/metrics', 'edit', project), readSource: 'editing' },
  // Owner choices list people's addresses, so only those who may save metrics here see them.
  row('GET', '/api/projects/:slug/people', 'edit', project),
  { ...row('POST', '/api/projects/:slug/metrics/preview', 'read', project), readSource: 'editing' },
  row('POST', '/api/projects/:slug/kpis', 'edit', project),
  { ...row('POST', '/api/projects/:slug/kpis/preview', 'read', project), readSource: 'editing' },
  { ...row('GET', '/api/projects/:slug/files/*/explain/:metric', 'read', file), readSource: 'by-surface' },
  { ...row('GET', '/api/projects/:slug/files/*', 'read', file), readSource: 'editing' },
  { ...row('PUT', '/api/projects/:slug/files/*', 'edit', file), readSource: 'editing' },
  // Checks proposed text with the save pipeline's rules and writes nothing, so it needs the right to edit the file.
  { ...row('POST', '/api/projects/:slug/files/*/validate', 'edit', file), readSource: 'editing' },
  { ...row('DELETE', '/api/projects/:slug/files/*', 'delete', file), readSource: 'editing' },
  { ...row('GET', '/api/drafts', 'viewOwnState', workspace), readSource: 'editing' },
  { ...row('GET', '/api/drafts/:slug/*', 'viewOwnState', file), readSource: 'editing' },
  { ...row('PUT', '/api/drafts/:slug/*', 'edit', file), readSource: 'editing' },
  { ...row('DELETE', '/api/drafts/:slug/*', 'edit', file), readSource: 'editing' },
  row('DELETE', '/api/trash', 'purge', workspace),
  row('DELETE', '/api/trash/:entry', 'purge', workspace),
  { ...row('POST', '/api/trash/:entry/undo', 'restoreOwn', workspace), targets: 'body' },
  { ...row('POST', '/api/trash/:entry/restore', 'restoreOwn', workspace), targets: 'body' },
  { ...row('POST', '/api/suggestions/:id/accept', 'move', workspace), targets: 'body' },
  { ...row('POST', '/api/suggestions/:id/reject', 'edit', workspace), targets: 'body' },
  row('GET', '/api/git/credential-helper', 'setIdentity', workspace),
  row('GET', '/api/projects/:slug/git/status', 'history', project),
  { ...row('GET', '/api/projects/:slug/git/diff', 'history', project), readSource: 'editing' },
  row('GET', '/api/projects/:slug/git/branches', 'history', project),
  row('GET', '/api/projects/:slug/git/folder', 'history', project),
  row('GET', '/api/projects/:slug/git/log', 'history', project),
  { ...row('GET', '/api/projects/:slug/git/versions', 'history', project), readSource: 'editing' },
  { ...row('GET', '/api/projects/:slug/git/show', 'history', project), readSource: 'editing' },
  row('GET', '/api/projects/:slug/git/identity', 'setIdentity', project),
  row('PUT', '/api/projects/:slug/git/identity', 'setIdentity', project),
  row('POST', '/api/projects/:slug/git/stage', 'stage', project),
  row('POST', '/api/projects/:slug/git/unstage', 'stage', project),
  row('POST', '/api/projects/:slug/git/commit', 'commit', project),
  row('POST', '/api/projects/:slug/git/revert', 'revert', project),
  row('POST', '/api/projects/:slug/git/switch', 'branch', project),
  row('POST', '/api/projects/:slug/git/fetch', 'fetch', project),
  row('POST', '/api/projects/:slug/git/pull', 'pull', project),
  row('POST', '/api/projects/:slug/git/sync', 'pull', project),
  row('POST', '/api/projects/:slug/git/push', 'push', project),
  row('POST', '/api/projects/:slug/git/cancel', 'cancelOwn', project),
  // Publishing and pulling the default branch work on server-mode working copies.
  row('POST', '/api/projects/:slug/git/adopt', 'publish', project),
  row('POST', '/api/projects/:slug/git/publish', 'publish', project),
  { ...row('POST', '/api/projects/:slug/git/acknowledge-publication', 'viewOwnState', project), unaudited: true },
  row('POST', '/api/projects/:slug/git/pull-default', 'pull', project),
  row('POST', '/api/projects/:slug/git/push-default', 'publish', project),
  row('PUT', '/api/projects/:slug/git/remote', 'setRemote', project),
  row('DELETE', '/api/projects/:slug/git/remote', 'setRemote', project),
  row('PUT', '/api/projects/:slug/git/folder', 'setRemote', project),
  // Shared proposals exist in server mode only; their routes answer 404 in local mode.
  ...proposalRows(),
  row('POST', '/api/clone/:operation/cancel', 'clone', workspace),
  row('GET', '/api/repos/:repo/project-candidates', 'registerProjects', workspace),
  row('PUT', '/api/repos/:repo/projects', 'registerProjects', workspace),
  {
    ...row('GET', '/api/agent/projects', 'read', workspace),
    audited: true,
    clientAction: 'agentRead',
  },
  {
    ...row('GET', '/api/agent/catalog', 'read', workspace),
    readSource: 'published',
    audited: true,
    clientAction: 'agentRead',
  },
  {
    ...row('GET', '/api/agent/context', 'read', workspace),
    readSource: 'published',
    audited: true,
    clientAction: 'agentRead',
  },
  {
    ...row('POST', '/api/agent/plan', 'read', workspace),
    readSource: 'published',
    audited: true,
    clientAction: 'agentRead',
  },
  { ...row('GET', '/api/preview/catalog', 'read', workspace), readSource: 'editing', audited: true },
  { ...row('GET', '/api/preview/context', 'read', workspace), readSource: 'editing', audited: true },
  { ...row('POST', '/api/preview/plan', 'read', workspace), readSource: 'editing', audited: true },
  row('GET', '/api/documents/:id/grouping', 'viewOwnState', workspace),
  // Grouping views are personal; the route resolves the document and refuses a hidden one.
  { ...row('PUT', '/api/documents/:id/grouping', 'viewOwnState', workspace), targets: 'body' },
  // Administration entries remain explicit so unknown paths continue to fail closed.
  row('GET', '/api/admin/users', 'admin', workspace),
  row('GET', '/api/admin/roles', 'admin', workspace),
  row('GET', '/api/admin/grants', 'admin', workspace),
  row('GET', '/api/admin/projects', 'admin', workspace),
  row('GET', '/api/admin/agents', 'admin', workspace),
  row('GET', '/api/admin/settings', 'admin', workspace),
  row('GET', '/api/admin/policies', 'admin', workspace),
  row('GET', '/api/admin/versions', 'admin', workspace),
  row('GET', '/api/admin/sessions', 'admin', workspace),
  row('GET', '/api/admin/provider', 'admin', workspace),
  row('GET', '/api/admin/who-can', 'admin', workspace),
  row('GET', '/api/admin/groups/:id', 'admin', workspace),
  row('GET', '/api/admin/versions/:v/diff', 'admin', workspace),
  row('PUT', '/api/admin/roles', 'admin', workspace),
  row('PUT', '/api/admin/grants', 'admin', workspace),
  row('PUT', '/api/admin/projects', 'admin', workspace),
  row('PUT', '/api/admin/agents', 'admin', workspace),
  row('PUT', '/api/admin/settings', 'admin', workspace),
  row('PUT', '/api/admin/policies', 'admin', workspace),
  row('POST', '/api/admin/users/:id/deactivate', 'admin', workspace),
  row('POST', '/api/admin/users/:id/reactivate', 'admin', workspace),
  row('POST', '/api/admin/policies/validate', 'admin', workspace),
  row('POST', '/api/admin/policies/template', 'admin', workspace),
  row('POST', '/api/admin/policies/dry-run', 'admin', workspace),
  row('POST', '/api/admin/check', 'admin', workspace),
  row('POST', '/api/admin/versions/:v/rollback', 'admin', workspace),
  row('DELETE', '/api/admin/sessions/:principal', 'admin', workspace),
  row('GET', '/api/audit', 'readAudit', workspace),
  row('GET', '/api/audit/export', 'readAudit', workspace),
  publicRow('GET', '/auth/login'),
  publicRow('GET', '/auth/callback'),
  publicRow('POST', '/auth/logout'),
  publicRow('GET', '/auth/no-access'),
  publicRow('GET', '/auth/signed-out'),
  // The provider calls it without the session cookie; the issuer and its session id decide.
  publicRow('GET', '/auth/front-channel-logout'),
  publicRow('GET', '/auth/github/start'),
  publicRow('GET', '/auth/github/callback'),
  publicRow('GET', '/healthz'),
  publicRow('GET', '/readyz'),
  {
    ...publicRow('GET', '/brand/:file'),
    methods: ['GET', 'HEAD'],
    serverOnly: true,
  },
  // Agent connections, server mode only. The first four rows are the only new answers given without a sign-in: two discovery
  // documents (one of them under two addresses), the token endpoint and, below, the endpoint's own bearer challenge. The
  // pages and lists need the person's session, and the Admin rows need the admin action.
  { ...publicRow('GET', '/.well-known/oauth-protected-resource/api/mcp'), serverOnly: true },
  { ...publicRow('GET', '/.well-known/oauth-protected-resource'), serverOnly: true },
  { ...publicRow('GET', '/.well-known/oauth-authorization-server'), serverOnly: true },
  { ...publicRow('POST', '/oauth/token'), serverOnly: true },
  { ...row('GET', '/oauth/authorize', 'viewOwnState', workspace), serverOnly: true, unaudited: true },
  { ...row('POST', '/oauth/consent', 'viewOwnState', workspace), serverOnly: true, unaudited: true },
  { ...row('GET', '/oauth/setup', 'viewOwnState', workspace), serverOnly: true, unaudited: true },
  { ...row('POST', '/oauth/setup', 'viewOwnState', workspace), serverOnly: true, unaudited: true },
  { ...row('GET', '/api/connections', 'viewOwnState', workspace), serverOnly: true, unaudited: true },
  { ...row('DELETE', '/api/connections/:id', 'viewOwnState', workspace), serverOnly: true, unaudited: true },
  { ...row('GET', '/api/admin/connections', 'admin', workspace), serverOnly: true },
  { ...row('DELETE', '/api/admin/connections/:id', 'admin', workspace), serverOnly: true },
  { ...row('GET', '/api/admin/programs', 'admin', workspace), serverOnly: true },
  { ...row('PUT', '/api/admin/programs', 'admin', workspace), serverOnly: true },
  { ...row('POST', '/api/admin/programs/preview', 'admin', workspace), serverOnly: true },
  // The agent transport authenticates its credential separately. Each tool is decided and audited as a route twin, so this
  // row grants nothing beyond reaching the transport and leaves no record of its own.
  { ...publicRow('POST', '/api/mcp'), methods: ['POST', 'GET', 'DELETE', 'PUT', 'PATCH'], unaudited: true },
  // The agent panel. The browser routes act for the signed-in person. The relay routes answer without a sign-in because the relay
  // authenticates by its own credential inside the handler. Neither grants anything: the agent's file requests are decided and
  // audited as twins of ordinary routes, and the panel writes its own start and end records.
  { ...row('POST', '/api/acp/sessions', 'read', workspace), unaudited: true },
  { ...row('GET', '/api/acp/sessions/:id/events', 'read', workspace), unaudited: true },
  { ...row('POST', '/api/acp/sessions/:id/prompt', 'read', workspace), unaudited: true },
  { ...row('POST', '/api/acp/sessions/:id/cancel', 'read', workspace), unaudited: true },
  { ...row('POST', '/api/acp/sessions/:id/questions/:question', 'read', workspace), unaudited: true },
  { ...row('DELETE', '/api/acp/sessions/:id', 'read', workspace), unaudited: true },
  publicRow('POST', '/api/acp/relay/:session/hello'),
  publicRow('POST', '/api/acp/relay/:session/frames'),
  publicRow('GET', '/api/acp/relay/:session/stream'),
  publicRow('POST', '/api/acp/relay/:session/bye'),
  pageRow,
];
/** Finds the first matching method and path, or refuses an unmapped entry point. */
export function routeFor(method: string, pathname: string, mode: 'local' | 'server' = 'local') {
  for (const row of ROUTE_ACTIONS) {
    if (row.serverOnly && mode !== 'server') continue;
    if (row.localOnly && mode !== 'local') continue;
    if (!(row.methods ?? [row.method]).includes(method)) continue;
    const match = pathname.match(row.pattern);
    if (match) return { row, match };
  }
  return null;
}

/**
 * The route a request matched, as logs and metrics name it: the row's path without its method
 * (`/api/projects/:slug/files/*`), `pages` for server pages, or `unmatched`. The inventory is a
 * fixed list, so the number of distinct templates is bounded.
 */
export function routeTemplate(method: string, pathname: string, mode: 'local' | 'server'): string {
  const found = routeFor(method, pathname, mode);
  if (!found) return 'unmatched';
  return found.row.path.replace(/^[A-Z/]+ /, '');
}

/** The initial resource kind owned by a route, before body or handler target resolution. */
export function routeResourceKind(row: RouteAction): ResourceRef['type'] {
  const template = row.path.replace(/^[A-Z/]+ /, '');
  const path = template.startsWith('/') ? template.replace(/:[a-z]+/g, 'example').replace('*', 'example.yaml') : '/';
  const url = new URL(path, 'http://operation.internal');
  const match = url.pathname.match(row.pattern);
  if (!match) throw new Error(`Route ${row.path} has no representative path.`);
  return row.resource(match, url).type;
}
