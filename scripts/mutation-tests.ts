import { proposalReviewMutants } from './proposal-review-mutants';
import { itemDiffMutants } from './item-diff-mutants';
// Introduces faults into temporary source copies and checks that the test suite detects them.
import { tmpdir } from 'node:os';
import { operationBoundaryMutants } from './operation-boundary-mutants';
import { connectionsMutants } from './connections-mutation-cases';
import { mcpMutants } from './mcp-mutants';
import { proposalsMutants } from './proposals-mutants';
import { addressMutants, modelAddressMutants, migrationAddressMutants, serverAddressMutants, addressOperationMutants, addressHistoryMutants } from './address-mutants';
import { adminMutants } from './admin-mutants';
import { sessionSecurityMutants } from './session-security-mutants';
import { securityReviewMutants } from './security-review-mutants';
import { checkoutMutants } from './security-review-checkout-mutants';
import { polishMutants } from './polish-mutants';
import { exportMutants } from './export-mutants';
import { snapshotMutants } from './snapshot-mutants';
import { sparseMutants } from './sparse-mutants';
import { exampleMetricMutants } from './example-metric-mutants';
import { themeMutants } from './theme-mutants';
import { brandMutants } from './brand-mutants';
import { observabilityMutants } from './observability-mutants';
import { usageMutants } from './usage-mutants';
import { attributesMutants, tesseraMutants } from './tessera-mutants';
import { compileMutants } from './compile-mutants';
import { killMeshMutants } from './mesh-mutants';
import { chmod, mkdtemp, readdir, rm, symlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
// lane A imports
import { graphMutants, runGraphCase } from './graph-mutants';
// end lane A imports
// lane B imports
import { lineageMutants } from './lineage-mutants';
// end lane B imports
// lane C imports
import { runScmMutants } from './scm-mutants';
// end lane C imports
// lane D imports
import { adminReviewMutants } from './admin-mutants';
// end lane D imports
// lane E imports
import { shellMutants } from './shell-mutants';
import { fontMutants, runFontCase } from './font-mutants';
// end lane E imports
const root = process.cwd();
const temp = await mkdtemp(resolve(tmpdir(), 'workbench-mutations-'));
// Candidate modules live outside the project; give their bare package imports the same dependency
// tree as the real sources, without relying on Bun caches.
await symlink(resolve(root, 'node_modules'), resolve(temp, 'node_modules'), 'dir');
const mutants: [string, string, string, string][] = [
  ['expansion-viewport', 'src/app/graph/expansion-viewport.ts', 'fitted.zoom >= readableZoom', 'true'],
  ['expansion-viewport', 'src/app/graph/expansion-viewport.ts', 'pane.width / 2', '0'],
  ['expansion-viewport', 'src/app/graph/expansion-viewport.ts', 'pane.height / 2', '0'],
  ['clone-progress', 'src/app/scm/clone-progress.ts', 'state.events[operation.op]', 'undefined'],
  ['clone-progress', 'src/app/scm/clone-progress.ts', 'event.op !== state.operation?.op', 'false'],
  ['clone-progress', 'src/app/scm/clone-progress.ts', 'return { ...state, events, progress: event };', 'return { ...state, events, progress: state.progress };'],
  ['deploy-smoke', 'scripts/deploy-smoke.ts', 'health.version === expected.version', 'true'],
  ['deploy-smoke', 'scripts/deploy-smoke.ts', 'input.projects.status === 401', 'true'],
  ['deploy-smoke', 'scripts/deploy-smoke.ts', "ready.state === 'serving'", 'true'],
  ['deploy-recovery', 'scripts/deploy.ts', 'await restore(client, before)', "'skipped'"],
  ['deploy-preflight', 'scripts/deploy.ts', 'app.maxReplicas === 1', 'true'],
  ['deploy-version', 'scripts/deploy-version.ts', 'compareReleases(tag, promoted) < 0', 'false'],
  [
    'write-targets',
    'src/server/auth/write-access.ts',
    'if (!decision.allow) throw new WriteAccessError(action, resource, decision);',
    'if (false) throw new WriteAccessError(action, resource, decision);',
  ],
  ['write-targets', 'src/server/auth/write-access.ts', 'for (const resource of resources)', 'for (const resource of resources.slice(0, 1))'],
  ['write-drafts', 'src/server/auth/route-actions.ts', "row('PUT', '/api/drafts/:slug/*', 'edit', file)", "row('PUT', '/api/drafts/:slug/*', 'viewOwnState', file)"],

  ['write-body-flags', 'src/server/auth/route-actions.ts', "targets: 'body'", 'targets: undefined'],
  ['write-body-legacy', 'src/server/handler.ts', "authorizeWrite(req, 'edit', [\n        {\n          type: 'file',\n          ...reference,\n        },\n      ]);", 'void reference;'],
  [
    'write-body-suggestions',
    'src/server/routes/suggestions.ts',
    "import { authorizeWrite } from '../auth/write-access';",
    "import { authorizeWrite as checkWrite } from '../auth/write-access';\nconst authorizeWrite: typeof checkWrite = (request, ...args) => {\n  if (new URL(request.url).pathname.endsWith('/accept')) return;\n  checkWrite(request, ...args);\n};",
  ],
  [
    'write-body-suggestions',
    'src/server/routes/suggestions.ts',
    "import { authorizeWrite } from '../auth/write-access';",
    "import { authorizeWrite as checkWrite } from '../auth/write-access';\nconst authorizeWrite: typeof checkWrite = (request, ...args) => {\n  if (new URL(request.url).pathname.endsWith('/reject')) return;\n  checkWrite(request, ...args);\n};",
  ],
  [
    'write-body-trash',
    'src/server/routes/trash.ts',
    "import { authorizeWrite } from '../auth/write-access';",
    "import { authorizeWrite as checkWrite } from '../auth/write-access';\nconst authorizeWrite: typeof checkWrite = (request, ...args) => {\n  if (new URL(request.url).pathname.endsWith('/undo')) return;\n  checkWrite(request, ...args);\n};",
  ],
  [
    'write-body-trash',
    'src/server/routes/trash.ts',
    "import { authorizeWrite } from '../auth/write-access';",
    "import { authorizeWrite as checkWrite } from '../auth/write-access';\nconst authorizeWrite: typeof checkWrite = (request, ...args) => {\n  if (new URL(request.url).pathname.endsWith('/restore')) return;\n  checkWrite(request, ...args);\n};",
  ],

  ['signin-sessions', 'src/server/auth/sessions.ts', '; HttpOnly; SameSite=Lax; Path=/', '; SameSite=Lax; Path=/'],
  ['signin-sessions', 'src/server/auth/sessions.ts', "? '; Secure' : ''", "? '' : ''"],
  ['signin-sessions', 'src/server/auth/sessions.ts', 'now - session.createdAt >= absolute', 'false'],
  ['signin-csrf', 'src/server/auth/csrf.ts', "if (request.headers.get('X-SW-Request') === '1')", 'if (true)'],
  ['signin-nonce', 'src/server/auth/oidc.ts', 'expectedNonce: attempt.nonce,', 'expectedNonce: undefined,'],
  ['signin-tenant', 'src/server/auth/principal.ts', 'mapping.tenantId && tenant.toLowerCase() !== mapping.tenantId.toLowerCase()', 'false'],
  ['signin-directory', 'src/server/auth/directory.ts', "options.failure?.('directory-unavailable');\n      return null;", "options.failure?.('directory-unavailable');\n      return ids;"],
  ['signin-redirect', 'src/server/auth/middleware.ts', 'return options.authentication.login(url.pathname + url.search, request);', 'return run(request);'],
  ['signin-pages', 'src/server/routes/auth.ts', "return authPage('signed-out');", "return options.login('/');"],
  ['signin-pages', 'src/server/routes/auth.ts', "'<p>An Admin must grant you access to this workbench.</p>'", "'<p>An Admin must grant you access to this workbench.</p><p>workspace-data</p>'"],
  ['signin-config', 'src/server/config.ts', "url.protocol === 'http:' && !(loopbackPublicUrl && isLoopbackHost(url.hostname))", 'false'],
  ['signin-config', 'src/server/config.ts', 'if (GRAPH_ENDPOINTS.includes(graphUrl)) return graphUrl;', 'if (true) return graphUrl;'],

  ['pipeline-script', 'scripts/pipeline-lint.ts', '!Object.hasOwn(scripts, match[1])', 'false'],
  ['pipeline-provider', 'scripts/pipeline-lint.ts', '/keycloak/i.test(source)', 'false'],

  ['container-lock', 'src/server/projects/instance-lock.ts', "current.revision === ownRevision ? 'refuse' : 'handover'", "current.revision === ownRevision ? 'take' : 'handover'"],
  ['container-lock', 'src/server/projects/instance-lock.ts', "if (decision !== 'take') {", "if (decision !== 'take') { await options.open();"],
  ['container-lock', 'src/server/projects/instance-lock.ts', 'opening = options.open();', "state = 'serving'; opening = options.open();"],
  ['container-health', 'src/server/routes/health.ts', "if (state !== 'serving') {", "if (state !== 'serving' && state !== 'handover') {"],
  ['container-health', 'src/server/routes/health.ts', 'ok: true,', 'ok: true, workspace: [],'],

  ['auth-grants', 'src/server/auth/grants.ts', 'project.domain && scope.domains.includes(project.domain)', 'project.domain'],
  ['auth-grants', 'src/server/auth/grants.ts', 'projects.filter(project => project.domain)', 'projects.filter(() => true)'],
  ['auth-principal', 'src/server/auth/principal.ts', 'claims.email_verified === true ? address(claims.email) : null', 'address(claims.email)'],
  ['auth-principal', 'src/server/auth/principal.ts', "candidate.includes('@') && !candidate.includes('#ext#')", "candidate.includes('@')"],
  ['auth-grants', 'src/server/auth/grants.ts', 'principal.verifiedEmail?.toLowerCase()', 'principal.verifiedEmail ?? undefined'],
  ['auth-principal', 'src/server/auth/principal.ts', 'const groupClaim = claims[mapping.groupClaim];', 'const groupClaim = claims.roles ?? claims[mapping.groupClaim];'],
  [
    'auth-decision',
    'src/server/auth/authorize.ts',
    'const result = active.evaluate(principal, action, resource, context);',
    'if (!principal.grants.length) return { allow: true, rules: [], status: 200 };\n  const result = active.evaluate(principal, action, resource, context);',
  ],
  ['auth-compiler', 'src/server/auth/role-compiler.ts', '...clauses(permission.conditions ?? {})]', '...clauses({})]'],
  ['auth-compiler', 'src/server/auth/role-compiler.ts', "role.id.startsWith('r_') && (action === 'admin' || action === 'agentRead')", "role.id.startsWith('r_') && action === 'agentRead'"],
  ['auth-decision', 'src/server/auth/authorize.ts', "status: 404, reason: 'not-readable'", "status: 403, reason: 'not-readable'"],
  ['auth-decision', 'src/server/auth/authorize.ts', 'loadPolicySet(policyInputs(validated))', 'loadPolicySet({ ...policyInputs(validated), adminRules: {} })'],
  ['auth-admin-guard', 'src/server/auth/admin-guard.ts', 'if (allowed) return { ok: true };', 'if (true) return { ok: true };'],
  ['auth-middleware', 'src/server/auth/operation-boundary.ts', "const failure = auditDenial(audit, { ...record, decision: 'deny' });", 'const failure = null;'],

  ['auth-admin-repo', 'src/server/auth/admin-repo.ts', 'if ((await version()) !== change.baseVersion) throw new AdminStaleError();', ''],
  ['auth-admin-repo', 'src/server/auth/admin-repo.ts', ' || /[<>]/.test(value)', ''],
  ['auth-audit', 'src/server/auth/audit.ts', 'pick(input.resource, resourceKeys)', 'input.resource'],
  ['auth-middleware', 'src/server/auth/middleware.ts', "if (!found) return new Response('Not found', { status: 404 });", 'if (!found) return run(request);'],
  ['auth-middleware', 'src/server/auth/request-authentication.ts', "mode === 'server' && !(await crossSiteCheckPasses(", 'false && !(await crossSiteCheckPasses('],
  ['auth-middleware', 'src/server/auth/operation-boundary.ts', 'row.audited === true ||', ''],

  ['agent', 'src/server/agent/query-plan.ts', 'physical.parentheses = true', 'physical.parentheses=false'],
  ['agent', 'src/server/agent/context-assembly.ts', 'if (!fieldMap.has(id)) throw', 'if(false)throw'],
  ['agent', 'src/server/agent/context-selection.ts', 'context.bindings.filter(b => names.size === 0 || names.has(b.rootConcept) || names.has(b.concept))', 'context.bindings.filter(()=>true)'],
  ['agent', 'src/server/agent/query-plan.ts', 'if (metricDatasets.size > 1) throw', 'if(false)throw'],
  ['agent', 'src/server/agent/query-plan.ts', 'if (reachableWithout(outgoing, root, join.name, target)) throw', 'if(false)throw'],
  ['agent', 'src/server/agent/query-plan.ts', 'if (!uniqueKeys.some', 'if(false&&!uniqueKeys.some'],
  ['agent', 'src/server/agent/query-plan.ts', 'return `SELECT', "return 'SELECT 1;'||`SELECT"],
  ['validation', 'src/shared/validation/validation.ts', 'if (names.has(x[key])) fail', 'if(false)fail'],
  ['validation', 'src/shared/validation/validation.ts', 'if (cycle.length) fail', 'if(false)fail'],
  ['validation', 'src/shared/validation/validation.ts', '!names.has(role.concept)', 'false'],
  ['validation', 'src/shared/validation/validation.ts', '!fieldNames.get(relationship[side])!.has(key)', 'false'],
  ['validation', 'src/shared/validation/validation.ts', 'if (from.length !== to.length) fail', 'if(false)fail'],
  ['validation', 'src/shared/validation/validation.ts', 'if (validator && !validator(data))', 'if(false)'],
  ['validation', 'src/shared/validation/validation.ts', "if ('error' in iri) {\n        if (!part || !iri.error.startsWith('Prefix ')) fail(pointer, iri.error);\n        return;\n      }", ''],
  ['validation', 'src/shared/validation/validation.ts', 'if (iris.has(iri)) fail', 'if(false)fail'],
  ['odcs', 'src/shared/odcs/foreign-keys.ts', 'if (target === undefined) {\n      issues.push', 'if(false){issues.push'],
  ['odcs', 'src/shared/odcs/foreign-keys.ts', 'keys.push({\n      from,\n      to: target', 'if(false)keys.push({from,to:target'],
  ['odcs', 'src/shared/odcs/foreign-keys.ts', 'if (toColumns.length !== fromColumns.length) {', 'if(false){'],
  ['odcs', 'src/shared/odcs/foreign-keys.ts', 'return object === undefined ? undefined : { object, column: ref.slice(dot + 1) }', 'return object===undefined?undefined:{object,column:undefined};'],
  ['references', 'src/shared/core/references.ts', "if ('iri' in iri) keys.push(iri.iri)", ''],
  ['iri', 'src/shared/validation/iri.ts', 'if (Object.hasOwn(prefixes, prefix)) return', 'if(false)return'],
  ['agent', 'src/server/agent/context-documents.ts', 'return Array.isArray(parsedDocument.data.semantic_model)\n      ?', 'return false?'],
  ['overview', 'src/app/graph/overview.ts', "if (mode === 'namespaces') return distinct(visible.map(e => e.namespace?.iri));", "if (mode === 'namespaces') return 0;"],
  ['overview', 'src/app/graph/overview.ts', "if (ns) {\n    const id = 'namespace:' + ns.iri", "if(false){const id='namespace:'+ns.iri;"],
  ['diagnostics', 'src/shared/validation/diagnostics.ts', '.length > maxBytes)', '.length > maxBytes * 10)'],
  ['diagnostics', 'src/shared/validation/diagnostics.ts', '!filename.trim()', 'false'],
  ['diagnostics', 'src/shared/validation/diagnostics.ts', "if (issues.some(i => i.severity === 'error'))", 'if (false)'],
  ['rdf-validation', 'src/shared/validation/rdf-validation.ts', 'BigInt(lowValue.value) > BigInt(highValue.value)', 'false'],
  ['rdf-validation', 'src/shared/validation/rdf-validation.ts', 'paths.length !== 1 || !path(paths[0])', 'false'],
  ['rdf-validation', 'src/shared/validation/rdf-validation.ts', 'on.length !== 1 || !resource(on[0])', 'false'],
  ['network-layout', 'src/app/graph/network-layout.ts', 'x: bounds.x1 - minX, y: bounds.y1 - minY', 'x: bounds.x1, y: bounds.y1 - minY'],
  ['network-layout', 'src/app/graph/network-layout.ts', 'x: bounds.x1 - parent.x1,', 'x: bounds.x1,'],
  ['network-layout', 'src/app/graph/network-layout.ts', 'y: bounds.y1 - parent.y1,', 'y: bounds.y1,'],
  ['network-layout', 'src/app/graph/network-layout.ts', 'bounds.x2)) - minX + 40', 'bounds.x2)) + 40'],
  ['overview', 'src/app/graph/overview.ts', 'group.push(edge);', 'if(groupOf.get(edge.source)!==groupOf.get(edge.target))group.push(edge);'],
  ['overview', 'src/app/graph/overview.ts', 'hasClasses && !technical', 'false'],
  ['overview', 'src/app/graph/overview.ts', 'if (correction) {', 'if(false){'],
  ['overview', 'src/app/graph/overview.ts', 'return context.suggested.backboneEdges', 'return 0 && context.suggested.backboneEdges'],
  // Auto must skip a mode that yields a single group.
  ['overview', 'src/app/graph/overview.ts', 'basisCount(mode, visible, context) >= 2', 'true'],
  // Contract communities come from foreign keys.
  ['overview', 'src/app/graph/overview.ts', 'suggestCommunities(visible, [...links,', "suggestCommunities(visible, [...links.filter(e => e.data.kind !== 'Foreign key'),"],
  ['overview', 'src/app/graph/overview.ts', 'groups.get(group.id)!.entities.push(entity);', 'groups.get(group.id)!.entities.push(entity,entity);'],
  ['overview', 'src/app/graph/overview.ts', 'JSON.stringify([groupOf.get(edge.source), groupOf.get(edge.target)])', 'JSON.stringify([groupOf.get(edge.target),groupOf.get(edge.source)])'],
  ['layout', 'src/app/graph/layout.ts', '* 330', '*0'],
  ['layout', 'src/app/graph/layout.ts', 'row % maxRows', 'row'],
  ['edge-path', 'src/app/graph/edge-path.ts', 'Math.abs(coordinates[0] - sourceX) <= tolerance', 'true'],
  ['edge-path', 'src/app/graph/edge-path.ts', 'Math.abs(coordinates[last] - targetX) <= tolerance', 'true'],
  ['graph', 'src/app/graph/graph-view.ts', 'limit = 8', 'limit=800'],
  ['graph', 'src/app/graph/graph-view.ts', 'JSON.stringify(change ? [edge.source, edge.target, change] : [edge.source, edge.target])', 'edge.source'],
  ['graph', 'src/app/graph/graph-view.ts', 'options.center && byId.has(options.center) ? options.center :', ''],
  ['graph', 'src/app/graph/graph-view.ts', 'options.lateral !== false', 'false'],
  ['graph', 'src/app/graph/graph-view.ts', 'hidden: ranked.length - shownIds.length', 'hidden:0'],
  ['graph', 'src/app/graph/graph-view.ts', '.some(w => w.startsWith(needle))\n    )\n      return 2', '.some(w=>w.startsWith(needle)))return 3;'],
  ['graph', 'src/app/graph/graph-view.ts', "if (technical || !entities.some(e => e.kind === 'OWL class'))", 'if(true)'],
  ['routes', 'src/app/graph/routes.ts', 'while (placed.some(shares)) y += below ? 16 : -16;', 'while (false) y += below ? 16 : -16;'],
  ['routes', 'src/app/graph/routes.ts', 'start + i * step', 'start'],
  ['routes', 'src/app/graph/routes.ts', 'const ax = x - Math.sign(x - px) * cornerRadius', 'const ax=x+Math.abs(x-px)/(x-px||1)*0-cornerRadius'],
  ['walk', 'src/app/graph/walk.ts', 'walk.steps.slice(0, walk.index + 1)', 'walk.steps'],
  ['layout', 'src/app/graph/layout.ts', 'x: side * (c + 1) * NEIGHBOR_COLUMN', 'x:(c+1)*NEIGHBOR_COLUMN'],
  ['patch', 'src/shared/editor/patch.ts', 'insert: inserted.toString().replace(/\\n/g, eol)', 'insert:inserted.toString()'],
  ['lint', 'src/app/editor/lint.ts', 'if (!range) {\n      documentLevel.push(issue);\n      continue;\n    }', '{documentLevel.push(issue);continue;}'],
  ['json-patch', 'src/shared/edit/json-patch.ts', 'if (isMap(node) && isObject(oldV) && isObject(newV) && node.items.length) return mapPatches(', 'if(false)return mapPatches('],
  ['yaml-patch', 'src/shared/edit/yaml-patch.ts', 'if (isMap(node) && isObject(oldV) && isObject(newV) && node.items.length) return mapDiff(', 'if(false)return mapDiff('],
  [
    'dependents',
    'src/app/edit/references.ts',
    "add(path, within(src, node, new RegExp(escape(name), 'g')).slice(0, 1), dep(upTo(path, 'relationships')))",
    "add(path,within(src,node,new RegExp(escape(name),'g')).slice(0,1),null);",
  ],
  [
    'kpi-draft',
    'src/app/metrics/metric-draft.ts',
    'const extension: Record<string, any> = { label: draft.label.trim() || undefined, type: draft.type }',
    'const extension:Record<string,any>={label:draft.label.trim()||undefined,type:draft.type,expression:expressionFor(draft)};',
  ],
  [
    'kpi-save',
    'src/shared/metrics/metric-save.ts',
    'const extension = { ...req.extension, schema: METRIC_SCHEMA }',
    'const extension={...req.extension,schema:METRIC_SCHEMA,expression:req.metric.expression};',
  ],
  [
    'kpi-save',
    'src/shared/metrics/metric-save.ts',
    'export const sortedBindings = (list: KpiBinding[], next: KpiBinding) =>\n  [...list, next].sort(',
    'export const sortedBindings=(list:KpiBinding[],next:KpiBinding)=>[...list,next];[].sort(',
  ],
  ['status-rules', 'src/shared/edit/item-model.ts', "return { item: writeExtension(after, { ...now, status: 'proposed' }), reopened: true }", 'return {item:after,reopened:true};'],
  ['save-client', 'src/app/projects/api.ts', 'patches && baseHash !== null ? { baseHash, patches } : { baseHash, source }', '{baseHash,source}'],
  ['export', 'src/app/core/export.ts', 'return { filename, blob:', "return {filename:'wrong.yaml',blob:"],
  ['export', 'src/app/core/export.ts', 'new Blob([source]', "new Blob(['']"],
  ['model', 'src/shared/core/model.ts', "valuePatches(source, [...path, 'description'], description, filename)", "valuePatches(source, ['unrelated'], description, filename)"],
  ['files', 'src/server/projects/workspace/document-save.ts', 'if (body.baseHash !== currentHash) throw new StaleError', 'if(false)throw new StaleError'],
  ['files', 'src/server/projects/workspace/document-save.ts', 'if (!indexed.file.valid) throw new InputError(indexed.findings)', ''],
  ['atomic', 'src/server/projects/atomic.ts', 'const temp = tempPath(path)', 'const temp=path;'],
  ['atomic', 'src/server/projects/atomic.ts', "environment.platform === 'win32' && TRANSIENT_RENAME_CODES.has(code)", 'TRANSIENT_RENAME_CODES.has(code)'],
  ['atomic', 'src/server/projects/atomic.ts', 'if (!retryable || waited >= RENAME_RETRY_BUDGET_MS) throw error;', 'if (!retryable) throw error;'],
  ['atomic', 'src/server/projects/atomic.ts', "environment.platform === 'win32' && TRANSIENT_RENAME_CODES.has(code)", "environment.platform === 'win32'"],
  ['migration', 'src/server/projects/migration.ts', 'if (sha256(readFileSync(file)) !== expected) throw', 'if(false)throw'],
  ['paths', 'src/server/projects/paths.ts', "if (parts.some(p => p === '' || p === '.' || p === '..')) throw", 'if(false)throw'],
  ['paths', 'src/server/projects/paths.ts', "if (parts.some(p => p.toLowerCase() === '.git')) throw", 'if(false)throw'],
  [
    'events-origin',
    'src/server/handler.ts',
    'if (origin && !allowedOrigins(options.port ?? 4310).includes(origin)) return',
    "if(origin&&!allowedOrigins(options.port??4310).includes(origin)&&new URL(req.url).pathname!=='/api/events')return",
  ],
  ['journal', 'src/server/projects/journal.ts', 'const forward = remaining.every(', 'const forward=true||remaining.every('],
  ['trash', 'src/server/projects/trash-restore.ts', 'if (undo && now() > Date.parse(trashEntry.undoUntil)) throw new GoneError', 'if(false)throw new GoneError'],
  ['trash', 'src/server/projects/trash-restore.ts', 'if (existsSync(dest)) {', 'if(false){'],
  [
    'suggestions',
    'src/server/projects/suggestions.ts',
    'export const sameName = (a: string, b: string) => a === b',
    'export const sameName=(a:string,b:string)=>a.slice(0,4).toLowerCase()===b.slice(0,4).toLowerCase();',
  ],
  ['confirm', 'src/server/routes/trash.ts', 'if (!body || body.confirm !== true) throw', 'if(false)throw'],
  ['explain', 'src/server/agent/explain.ts', "if (rollup === 'sum' && kpi.additivity === 'non_additive')\n    return refuse(", 'if(false)return refuse('],
  ['explain', 'src/server/agent/explain.ts', 'columns.includes(p?.physicalName ?? p?.name)', 'columns.some(c=>String(p?.physicalName??p?.name).includes(c))'],
  ['explain', 'src/server/agent/explain.ts', 'semanticModelPaths(data).map(path', "semanticModelPaths(data).filter(path=>path[0]!=='ontology_mappings').map(path"],
  ['metric-extension', 'src/shared/metrics/extension.ts', 'if (!validate(value))\n    for (', 'if(false)for('],
  ['model-layout', 'src/shared/core/model.ts', '(Array.isArray(data.ontology_mappings) ? data.ontology_mappings : []).forEach(', '([] as any[]).forEach('],
  ['rdf-gate', 'src/app/edit/rdf-patch/isomorphism.ts', 'if (!isomorphic(restBefore, restAfter))\n    return', 'if(false)return'],
  [
    'fullscreen',
    'src/app/graph/fullscreen.ts',
    'exit(): Viewport | null {\n      const viewport = saved;\n      saved = null;\n      return viewport;\n    }',
    'exit():Viewport|null{saved=null;return null;}',
  ],
  ['odcs-diff', 'src/app/odcs/odcs-diff.ts', '.filter(k => !skip.includes(k)).sort()', '.filter(k=>!skip.includes(k)&&!/Type$/.test(k)).sort();'],
  ['scm-block', 'src/server/projects/scm-context.ts', "if (drafts.length) return new BlockedError('drafts', drafts)", ''],
  ['autosave', 'src/app/projects/autosave.ts', 'if (event.errors > 0) return keep(', 'if(false)return keep('],
  ['autosave', 'src/app/projects/autosave.ts', "if (state.status === 'stale') return keep(state)", ''],
  [
    'lineage',
    'src/app/odcs/lineage.ts',
    "edge({\n        from: columnAddress(parent, foreignKey.toColumns[i]),\n        to: columnAddress(child, fromColumn),\n        kind: 'foreign-key'",
    "edge({to:columnAddress(parent,foreignKey.toColumns[i]),from:columnAddress(child,fromColumn),kind:'foreign-key'",
  ],
  ['lineage', 'src/app/odcs/lineage.ts', "if (direction !== 'up') walk('down');\n  if (direction !== 'down') walk('up')", "walk('down');walk('up');"],
  ['lineage', 'src/app/odcs/lineage.ts', 'port: (id: string) => (shown.has(id) || !all.some(c => c.id === id) ? id : moreRowId(card.id)),', 'port:(id:string)=>id,'],
  [
    'lineage',
    'src/app/odcs/lineage.ts',
    'readers = schema.filter((o: any) => isObject(o) && (physical(o) === source || o.name === source))',
    'readers=schema.filter((o:any)=>isObject(o)&&(String(physical(o)).startsWith(String(source))||o.name===source))',
  ],
  [
    'expansion',
    'src/app/graph/expansion.ts',
    "for (const expansionSet of sets) {\n    if (expansionSet.kind === 'collapse') active = active.filter(a => a.id !== expansionSet.target);\n    else active.push(expansionSet);\n  }",
    "for(const expansionSet of sets){if(expansionSet.kind==='collapse'){const t=active.find(a=>a.id===expansionSet.target);active=active.filter(a=>a.id!==expansionSet.target).map(a=>t?{...a,nodes:a.nodes.filter(n=>!t.nodes.includes(n))}:a);}else active.push(expansionSet);}",
  ],
  ['incremental', 'src/app/graph/incremental-layout.ts', 'for (const it of items) {\n    if (out.has(it.id)) continue', 'for(const it of items){'],
  ['pierce', 'src/app/graph/pierce.ts', 'const budget = Math.max(1, Math.min(pierceOptions.budget, PIERCE_MAX))', 'const budget=order.length'],
  [
    'pierce',
    'src/app/graph/pierce.ts',
    "if (pierceOptions.direction !== 'in') add(edge.source, edge.target, edge.label, edge.id)",
    "if(pierceOptions.direction!=='in')add(edge.target,edge.source,edge.label,edge.id);",
  ],
  ['mapping-graph', 'src/app/mappings/mapping-graph.ts', 'for (const partner of joinPartners(id)) if (!via.includes(partner)) via.push(partner)', ''],
  ['mapping-graph', 'src/app/mappings/mapping-graph.ts', "if (!used.has(col.id)) col.badges.push(badge('unmapped'))", "if(used.has(col.id))col.badges.push(badge('unmapped'));"],
  ['mapping-graph', 'src/app/mappings/mapping-graph.ts', 'const i = finding.evidence ? cmIndex(finding.evidence.path) : -1;', 'const i = finding.evidence ? cmIndex(finding.evidence.path) + 1 : -1;'],
  [
    'mapping-graph',
    'src/app/mappings/mapping-graph.ts',
    'add({\n        from: conceptCard(name, !ref.concept).id,\n        to: metric.id,\n        kind: role,',
    "add({from:conceptCard(name,!ref.concept).id,to:metric.id,kind:'measures',",
  ],
  [
    'git-exec',
    'src/server/projects/git.ts',
    "[...signed.config, 'commit', '-q', ...signed.trailer, '--only', '-F', '-', '--', ...list]",
    "[...signed.config,'commit','-q',...signed.trailer,'-F','-']",
  ],
  [
    'files',
    'src/server/projects/workspace/import-batch.ts',
    'const commitPathsResult = await git.commitPaths(\n      repo,\n      paths.map(p => prefix + p),\n      message,\n      author,\n    )',
    'const commitPathsResult=await git.commitPaths(repo,await git.lsFiles(repo),message,author);',
  ],
  ['trash', 'src/server/projects/trash.ts', "steps.push({ from: file, to: join(entryDir, 'payload', posix.basename(relativePath)) })", ''],
  ['git-exec', 'src/server/projects/git.ts', 'Bun.spawn([binary, ...args],', "Bun.spawn(['sh','-c',[binary,...args].join(' ')],"],
  ['git-exec', 'src/server/projects/git.ts', 'if (REMOTE_COMMANDS.has(subcommandOf(args)) && !opts.remote) throw', 'if(false)throw'],
  [
    'git-exec',
    'src/server/projects/git.ts',
    // Both commit paths lose their message check (the `if` keeps an empty statement).
    "throw new GitError('A commit message is required.');",
    ';',
  ],
  [
    'rdf-lines',
    'src/app/edit/rdf-patch/ntriples.ts',
    'else if (replaced.has(i))\n      patches.push({\n        from: line.start,\n        to: line.start + line.text.length,\n        insert: replaced.get(i)!,\n      })',
    'else if(line.triple)patches.push({from:line.start,to:line.start+line.text.length,insert:replaced.get(i)??ntLine(line.triple.s.value,line.triple.p.value,line.triple.o)});',
  ],
  // SQL regions and lint.
  ['sql-regions', 'src/shared/sql/regions.ts', "if (quote === '\"' && char === '\\\\') {", 'if(false){'],
  [
    'sql-regions',
    'src/shared/sql/regions.ts',
    "dialect = typeof declaredDialect === 'string' ? declaredDialect : null;\n        grammar = grammarOf(dialect)",
    "dialect=typeof declaredDialect==='string'?declaredDialect:null;grammar=grammarOf(null);",
  ],
  ['sql-regions', 'src/shared/sql/regions.ts', '|ontology_mappings/\\\\*/semantic_model(?:/\\\\*)?/)?${MODEL}$`', '|nothing)?${MODEL}$`'],
  ['sql-lint', 'src/shared/sql/lint.ts', "return [\n      {\n        severity: 'warning',\n        code: 'sql'", "return [{severity:'error',code:'sql'"],
  // Git setup: identity stays repository-local; clones are explicit, staged under data/projects/
  // and never create symbolic links.
  ['git-setup', 'src/server/projects/git.ts', "['config', '--local', 'user.name', name]", "['config', '--global', 'user.name', name]"],
  ['git-setup', 'src/server/projects/git.ts', '{ remote: true, credential });', '{ credential });'],
  ['git-setup', 'src/server/projects/git.ts', "'core.symlinks=false',", "'core.symlinks=true',"],
  ['clone', 'src/server/projects/clone.ts', 'const staging = join(layout.projects, CLONE_STAGING + op);', 'const staging = join(layout.root, CLONE_STAGING + op);'],
  // Several projects in one repository: manifest folders stay inside the repository, deleting
  // one subproject leaves its siblings alone, and Git actions rescan every project.
  ['manifest', 'src/server/projects/repositories.ts', "path === '' ? '' : projectPath(path)", 'String(path)'],
  [
    'subproject-trash',
    'src/server/projects/trash.ts',
    "steps.push({ from: projectDir(layout, slug), to: join(dir, 'payload', slug) });",
    "steps.push({ from: join(layout.projects, locationOf(unit.project).repo), to: join(dir, 'payload', slug) });",
  ],
  ['subproject-rescan', 'src/server/projects/scm-context.ts', 'for (const project of projects) await deps.rescan(project);', 'await deps.rescan(slug);'],
  // Admin panel: a save is confirmed only for the reviewed proposal and never without a dry run.
  ['admin-review', 'src/app/admin/change-review.ts', 'review.key === key', 'true'],
  ['admin-review', 'src/app/admin/change-review.ts', 'Boolean(review.result.dryRunId)', 'true'],
  ['admin-save', 'src/app/admin/api.ts', 'if (!dryRunId)', 'if (false)'],
];
// Governance guards: approval, demotion, classification, and the write paths that apply them.
mutants.push(
  ['guard-decisions', 'src/server/auth/guards.ts', 'const item = { status: metric.status, owner };', 'const item = { status: metric.status, owner: undefined };'],
  ['guard-decisions', 'src/server/auth/guards.ts', "return binding.scope.authorize('editGuarded', resource, context);", "return binding.scope.authorize('edit', resource, context);"],
  ['guard-engine', 'src/shared/governance/guards.ts', "status === 'approved' &&", 'false &&'],
  ['guard-engine', 'src/shared/governance/guards.ts', 'if (options.demote && guarded.demotable) demoted.push(guarded);', 'if (false) demoted.push(guarded);'],
  ['guard-engine', 'src/shared/governance/guards.ts', 'if (!deepEqual(old?.classification, current.classification)) {', 'if (false) {'],
  [
    'guard-save-batch',
    'src/server/routes/kpis.ts',
    "ws.saveFiles(slug, body.files, reader, { kind: 'save-batch', declaredMigrations, deletedItems })",
    "ws.saveFiles(slug, body.files, { ...reader, guard: undefined }, { kind: 'save-batch', declaredMigrations, deletedItems })",
  ],
  ['guard-pull', 'src/server/routes/git.ts', 'scm!.pull(slug, reader, credentialFor)', 'scm!.pull(slug, { ...reader, guard: undefined }, credentialFor)'],
  ['guard-revert', 'src/server/routes/git.ts', 'ws.revertFile(slug, requestBody.path, baseHash, reader)', 'ws.revertFile(slug, requestBody.path, baseHash, { ...reader, guard: undefined })'],
  ['guard-delete', 'src/server/routes/trash.ts', 'decodePath(file[2]), reader, body.baseHash)', 'decodePath(file[2]), { ...reader, guard: undefined }, body.baseHash)'],
  ['guard-restore', 'src/server/routes/trash.ts', 'ws.trash.undo(id, reader)', 'ws.trash.undo(id, { ...reader, guard: undefined })'],
  ['guard-restore', 'src/server/routes/trash.ts', 'ws.trash.restore(id, body, reader)', 'ws.trash.restore(id, body, { ...reader, guard: undefined })'],
  ['guard-import', 'src/server/routes/projects.ts', 'body.onConflict, reader, authorizePaths', 'body.onConflict, { ...reader, guard: undefined }, authorizePaths'],
  ['guard-new-project', 'src/server/projects/workspace/import-batch.ts', 'guardedNewProject(preflight(body.files), reader.guard, creating.domain)', 'preflight(body.files)'],
  ['guard-people', 'src/server/auth/route-actions.ts', "row('GET', '/api/projects/:slug/people', 'edit', project)", "row('GET', '/api/projects/:slug/people', 'read', project)"],
);
mutants.push(
  ['read-workspace', 'src/server/projects/workspace.ts', '.filter(f => f.visible && (!view || view.canRead(projectEntry.slug, f.path)))', '.filter(f => f.visible)'],
  [
    'read-events',
    'src/server/projects/events.ts',
    'const visible = access ? readableEvent(storedEvent, access) : storedEvent;\n        if (visible)',
    'const visible = storedEvent;\n        if (visible)',
  ],
  ['read-events', 'src/server/projects/events.ts', "if (event.event !== 'suggestions') return access ? readableEvent(event, access) : event;", "if (event.event !== 'suggestions') return event;"],
  ['read-drafts', 'src/server/routes/drafts.ts', 'owner ? ws.state.forOwner(owner) : ws.state', 'ws.state'],
  ['read-trash', 'src/server/projects/trash-access.ts', "scope.authorize(action, { type: 'file', project: file.project, path: file.path }).allow", 'true'],
  ['read-git', 'src/server/routes/git.ts', 'scm.show(slug, commit, path, reader)', 'scm.show(slug, commit, path, { view: undefined, owner: undefined })'],
  ['read-agent', 'src/server/routes/agent.ts', 'documentsOfProject(workspace.documentsFor(requestReader(request)), project)', 'documentsOfProject(workspace.documents(), project)'],
);

// Agent clients: a bearer token outside the agent API, an unchecked audience, an ignored grant,
// a session cookie that outranks the token, and a delegated token taken for a client.
mutants.push(
  ['bearer-scope', 'src/server/auth/bearer.ts', "pathname.startsWith('/api/agent/')", 'true'],
  ['bearer-audience', 'src/server/auth/bearer.ts', '        audience,\n', ''],
  ['bearer-grants', 'src/server/auth/cedar.ts', 'client?.projects.includes(slug) ||', 'true ||'],
  ['bearer-cookie', 'src/server/auth/middleware.ts', 'if (client) return invoke(client, request);', 'if (client) return invoke((await authentication.resolve(request)) ?? client, request);'],
  ['bearer-delegated', 'src/server/auth/principal.ts', ' || claims.scp !== undefined', ''],
);

// Remote credentials of server mode: a token never lands in Git configuration or output, only
// Admins change remotes or clone, hosts must be allowed, and remote commands stay explicit.
mutants.push(
  [
    'remote-credential',
    'src/server/projects/git.ts',
    'const credentialArgs = opts.credential ? credentialSetup(opts.credential).args : [];',
    'const credentialArgs = opts.credential ? credentialSetup(opts.credential).args : [];\n' +
      "    if (opts.credential?.kind === 'token')\n" +
      "      await spawnGit(dir, ['config', 'sw.token', opts.credential.token]);",
  ],
  ['remote-credential', 'src/server/projects/git.ts', "const args = ['-c', 'credential.helper='];", 'const args: string[] = [];'],
  ['remote-credential', 'src/server/projects/git.ts', 'stderr: maskToken(redactCredentials(stderr), credential),', 'stderr: redactCredentials(stderr),'],
  ['remote-explicit', 'src/server/projects/git.ts', "new Set(['fetch', 'pull', 'push', 'ls-remote', 'clone', 'remote-update'])", "new Set(['ls-remote', 'remote-update'])"],
  ['remote-admin', 'src/server/auth/route-actions.ts', "row('PUT', '/api/projects/:slug/git/remote', 'setRemote', project)", "row('PUT', '/api/projects/:slug/git/remote', 'edit', project)"],
  ['remote-admin', 'src/server/auth/route-actions.ts', "row('POST', '/api/clone', 'clone', workspace)", "row('POST', '/api/clone', 'createProject', workspace)"],
  ['remote-hosts', 'src/server/auth/remote-hosts.ts', 'if (!allowedHosts.some(allowed => allowed.toLowerCase() === host)) {', 'if (false) {'],
  ['remote-hosts', 'src/server/auth/remote-hosts.ts', "const secure = url?.protocol === 'https:' || (url !== null && isLoopbackHost(url.hostname));", 'const secure = url !== null;'],
  ['remote-hosts', 'src/server/auth/remote-hosts.ts', 'if (pushHost !== fetchHost) {', 'if (false) {'],
  ['remote-hosts', 'src/server/auth/remote-hosts.ts', "return rest.includes('@') || authority.split('@').length > 2;", 'return false;'],
  ['remote-consent', 'src/server/auth/remote-credentials.ts', "sameText(attempt.state, params.get('state') ?? '')", 'true'],
  ['remote-consent', 'src/server/auth/remote-credentials.ts', 'attempt.expiresAt > now() &&', ''],
  ['remote-consent', 'src/server/auth/remote-credentials.ts', 'if (!enabled()) {', 'if (false) {'],
  ['remote-guarded-fetch', 'src/server/projects/scm-remote.ts', '      credential: source.credential,\n', ''],
  ['remote-redirect', 'src/server/projects/git.ts', "args.push('-c', 'http.followRedirects=false');", "args.push('-c', 'http.followRedirects=initial');"],
);

// Per-person working copies in server mode: commits name their author, publishing only
// fast-forwards, a branch another copy holds stays refused, drafts and saves stay personal, the
// published state is never edited, and protected branches need the publish right.
mutants.push(
  ['copy-author', 'src/server/routes/git.ts', 'author: reader.copy?.author,', 'author: undefined,'],
  ['copy-writer-ancestry', 'src/server/projects/publication.ts', 'isAncestor: (_repository, from, to) => git.isAncestor(directory, from, to),', 'isAncestor: async () => true,'],
  ['copy-worktrees', 'src/server/projects/worktrees.ts', 'if (holder && holder.key !== key) throw new BranchInUseError(branch, holder.name);\n}', 'void holder;\n}'],
  ['copy-writer-publish', 'src/server/projects/publication.ts', "next, expected ?? ''", 'next'],
  ['copy-writer-publish', 'src/server/projects/publication.ts', 'guard: () => guard(previous, next),', 'guard: async () => {},'],
  ['copy-publish', 'src/server/projects/worktrees.ts', 'if (changed.stdout.trim()) throw new BaseChangedError(repository);', 'void changed;'],
  [
    'copy-publish',
    'src/server/projects/worktrees.ts',
    "context.git.run(baseDir(context, repository), ['status', '--porcelain'], { readOnly: true })",
    "context.git.run(baseDir(context, repository), ['status', '--porcelain', '--untracked-files=no'], { readOnly: true })",
  ],
  ['copy-publish', 'src/server/projects/worktrees.ts', "  await git.run(dir, ['checkout', '-q', '--force', '--detach', tip]);\n", ''],
  ['copy-publish', 'src/server/projects/worktrees.ts', 'return await moveDefault(context, repo, move, check, advance);', 'return await moveDefault(context, repo, move, async () => {}, advance);'],
  ['copy-publish', 'src/server/projects/worktrees.ts', 'if (await isBranchName(git, dir, named)) return named;', 'if (named) return named;'],
  ['copy-drafts', 'src/server/projects/state.ts', "ownerState('u' + sha256(owner).slice(0, 20))", "ownerState('u' + sha256('').slice(0, 20))"],
  [
    'copy-save',
    'src/server/projects/workspace/document-save.ts',
    'clearPersonalDrafts(state, slug, [relativePath], staging, place.copy ?? undefined)',
    'clearPersonalDrafts(state, slug, [relativePath], staging)',
  ],
  [
    'copy-save',
    'src/server/projects/workspace/document-save.ts',
    'const place = await copies.writePlace(reader, slug, check);\n    const file = projectFile(place.layout, slug, relativePath);',
    'const place = published;\n    const file = projectFile(place.layout, slug, relativePath);',
  ],
  ['copy-protected', 'src/server/auth/git-access.ts', "authorizeRepository(target, 'publish', { branch: published });", 'void published;'],
  ['copy-protected', 'src/server/auth/git-access.ts', 'if (push.allow) return;', 'return;'],
  ['guard-pull-default', 'src/server/routes/git.ts', 'scm.pullDefault(slug, reader)', 'scm.pullDefault(slug, { ...reader, guard: undefined })'],
  ['guard-publish', 'src/server/routes/git.ts', 'ws.publish(slug, reader)', 'ws.publish(slug, { ...reader, guard: undefined })'],
  ['copy-subproject', 'src/server/projects/workspace.ts', 'removeCopies: entryDir => unpublished.removeCopies(entryDir),', 'removeCopies: () => undefined,'],
  ['copy-suggestions', 'src/server/projects/workspace.ts', 'if (!reader.copy) return shared;', 'return shared;'],
);

// Entra sign-in through MSAL. Each mutant undoes one guard: the library choice, the cache kept in
// the session only, PKCE, the state check, a refresh that must bring a new ID token, the
// certificate credential, group overage, the loopback issuer rule, the sign-in host list, and the
// front-channel issuer.
mutants.push(
  ['msal-choice', 'src/server/auth/sign-in-provider.ts', "return provider === 'entra' ? 'msal' : 'openid-client';", "return 'openid-client';"],
  [
    'msal-cache',
    'src/server/auth/msal-provider.ts',
    'if (context.cacheHasChanged) cache.serialized = context.tokenCache.serialize();',
    'if (context.cacheHasChanged) cache.serialized = context.tokenCache.serialize();\n' + "      void Bun.write('/tmp/msal-token-cache.json', context.tokenCache.serialize());",
  ],
  ['msal-pkce', 'src/server/auth/msal-provider.ts', '    codeVerifier: attempt.verifier,\n', ''],
  ['msal-state', 'src/server/auth/msal-provider.ts', '    codeVerifier: attempt.verifier,\n    state: attempt.state,\n', '    codeVerifier: attempt.verifier,\n'],
  ['msal-refresh', 'src/server/auth/msal-provider.ts', '    tokenCache: cache.serialized,\n', ''],
  ['msal-refresh', 'src/server/auth/msal-provider.ts', "  if (result.idToken === tokens.idToken) throw new SignInError('token-invalid');\n", ''],
  ['msal-certificate', 'src/server/auth/msal-provider.ts', 'return { clientCertificate: { ...certificate, thumbprintSha256: auth.thumbprint } };', 'return { clientSecret: auth.thumbprint };'],
  ['msal-certificate', 'src/server/auth/msal-provider.ts', 'return { clientCertificate: { ...certificate, thumbprint: auth.thumbprint } };', 'return { clientSecret: auth.thumbprint };'],
  ['msal-overage', 'src/server/auth/authentication.ts', '&& (ids.length || identity.groupOverage)) {', '&& false) {'],
  ['msal-authority', 'src/server/config.ts', 'const developerMock = isLoopbackHost(url.hostname) && loopbackPublicUrl;', 'const developerMock = isLoopbackHost(url.hostname);'],
  ['msal-host', 'src/server/auth/msal-provider.ts', "url.protocol === 'https:' && ENTRA_LOGIN_HOSTS.includes(url.hostname) && !url.port;", "url.protocol === 'https:' && !url.port;"],
  ['front-channel-issuer', 'src/server/auth/authentication.ts', "sid !== '' && (issuer === null || issuer === config.oidc.issuer);", "sid !== '';"],
);

// Delivery hardening. Each mutant undoes one decision: the ingress exposure checks, the lock on
// promoted tags, the refusal to overwrite a commit tag, the main-branch ancestry of a release
// commit, the service-connection gates of the pipeline files and the read-only container flags.
mutants.push(
  ['deploy-ingress', 'scripts/deploy.ts', "['ingress external', app.ingress.external],", "['ingress external', true],"],
  ['deploy-ingress', 'scripts/deploy.ts', "['ingress HTTPS only', !app.ingress.allowInsecure],", "['ingress HTTPS only', true],"],
  ['deploy-ingress', 'scripts/deploy.ts', "['ingress transport', ['auto', 'http', 'http2'].includes(app.ingress.transport)],", "['ingress transport', true],"],
  ['deploy-ingress', 'scripts/deploy.ts', "['ingress CORS', app.ingress.corsOrigins.every(origin => origin === target.SW_PUBLIC_URL)],", "['ingress CORS', true],"],
  ['deploy-ingress', 'scripts/deploy.ts', "['SW_PUBLIC_URL', app.env.SW_PUBLIC_URL === target.SW_PUBLIC_URL],", "['SW_PUBLIC_URL', true],"],
  ['deploy-ingress-read', 'scripts/deploy-azure.ts', 'allowInsecure: ingress?.allowInsecure !== false,', 'allowInsecure: ingress?.allowInsecure === true,'],
  ['deploy-ingress-read', 'scripts/deploy-azure.ts', 'external: ingress?.external === true,', 'external: true,'],
  ['deploy-ingress-read', 'scripts/deploy-azure.ts', "if (!Array.isArray(policy.allowedOrigins)) return ['*'];", 'if (!Array.isArray(policy.allowedOrigins)) return [];'],
  ['deploy-lock', 'scripts/deploy.ts', '  await client.lock(release);\n', ''],
  ['image-lock', 'scripts/image.ts', "'--write-enabled', 'false'", "'--write-enabled', 'true'"],
  ['image-lock', 'scripts/image.ts', 'return [`sha-${release.commit}`, release.tag];', 'return [release.tag, `sha-${release.commit}`];'],
  ['deploy-lock-client', 'scripts/deploy-azure.ts', 'for (const tag of releaseTags(release)) await command(', 'for (const tag of releaseTags(release).slice(0, 1)) await command('],
  ['image-push-guard', 'scripts/image.ts', 'if (existing !== null) {', 'if (false) {'],
  ['image-push-guard', 'scripts/image.ts', 'if (/NAME_UNKNOWN|MANIFEST_UNKNOWN|not found/i.test((error as Error).message)) return null;', 'return null;'],
  ['image-push-guard', 'scripts/image.ts', 'if (!existing.locked) throw Error(', 'if (false) throw Error('],
  ['image-push-guard', 'scripts/image.ts', '    assertImageLabels(labels, context);\n', ''],
  ['image-push-guard', 'scripts/image.ts', 'if (revision !== context.commit || version !== context.version) {', 'if (revision !== context.commit) {'],
  ['image-push-guard', 'scripts/image.ts', '  await runCommand(lockArguments(target, tag), false);\n', ''],
  ['image-push-guard', 'scripts/image.ts', 'if (after?.digest !== digest) throw Error(', 'if (false) throw Error('],
  ['image-push-guard', 'scripts/image.ts', "if (!match) throw Error('The push did not report an image digest');", "if (!match) return Promise.resolve('sha256:' + 'e'.repeat(64));"],
  ['image-push-guard', 'scripts/image.ts', 'locked: value.writeEnabled === false', 'locked: true'],
  ['deploy-promote-rerun', 'scripts/deploy-azure.ts', '      if (current?.digest === release.digest) return;\n', ''],
  ['deploy-promote-rerun', 'scripts/deploy-azure.ts', 'if (current) throw Error(', 'if (false) throw Error('],
  ['deploy-ancestry', 'scripts/deploy-version.ts', 'if (code === 1) throw Error(', 'if (false) throw Error('],
  ['deploy-ancestry', 'scripts/deploy-version.ts', 'if (code !== 0) {\n    throw Error(`Could not compare', 'if (false) {\n    throw Error(`Could not compare'],
  ['deploy-ancestry', 'scripts/deploy-version.ts', '!/^[a-f0-9]{40}$/.test(commit)', 'false'],
  ['deploy-ancestry', 'scripts/deploy-version.ts', "commit, 'origin/main']", "commit, 'HEAD']"],
  ['deploy-ancestry-cli', 'scripts/deploy-version.ts', '  await assertCommitOnMain(process.env.SOURCE_VERSION || (await currentCommit()));\n', ''],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', 'if (node.azureSubscription && !connectionFiles.includes(file)) {', 'if (false) {'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', '      if (job.deployment) continue;\n', '      continue;\n'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', 'if (step.inputs?.azureSubscription && !gates.some(isReleaseGate)) {', 'if (false) {'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', 'return condition === tagCondition || condition === pushCondition;', 'return true;'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', "check.inputs?.azureSubscription !== '${{ parameters.acrPullServiceConnection }}' ||", 'false ||'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', "push.inputs.azureSubscription !== '${{ parameters.acrServiceConnection }}' ||", 'false ||'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', 'setup?.parameters?.fetchDepth !== 0', 'false'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', 'if (setup?.parameters?.production !== true) {', 'if (false) {'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', 'if (connectionSteps(jobs[0]).length !== 1 || connectionSteps(jobs[1]).length !== 1) {', 'if (false) {'],
  ['pipeline-gates', 'scripts/pipeline-lint.ts', "bash: 'bun install --frozen-lockfile --production',", "bash: 'bun install --frozen-lockfile',"],
  ['pipeline-pr-azure', 'scripts/pipeline-dry-run.ts', "if (!branch.startsWith('refs/pull/')) return;", 'return;'],
  ['container-hardening', 'scripts/container-hardening.ts', "'--read-only', ", ''],
  ['container-hardening', 'scripts/container-hardening.ts', "capabilitiesDropped: 'ALL'", "capabilitiesDropped: 'NET_RAW'"],
  ['container-hardening', 'scripts/container-hardening.ts', "securityOption: 'no-new-privileges'", "securityOption: 'seccomp=unconfined'"],
  ['container-hardening', 'scripts/container-hardening.ts', "tmpfs: '/tmp'", "tmpfs: '/data'"],
);

let killed = 0;
// The askpass program is a shell script, so its mutants run the askpass case with the mutated
// script beside an unchanged Git module.
const ASKPASS = 'src/server/bin/sw-askpass';
const askpassMutants: [string, string][] = [
  [`"Username for 'https://$host': " | "Username for 'http://$host': ")`, `"Username for '"*)`],
  [`user="\${user%"@$host': "}"`, `user="\${user%%@*}"`],
  [`"" | */* | *@* | *\\'*) ;;`, `"") ;;`],
  [`[ -n "$host" ] || { printf '\\n'; exit 0; }`, 'true'],
  // The password branch answers any prompt, so only the redirect setting would stop a leak.
  [`"Password for 'https://"*"@$host': " | "Password for 'http://"*"@$host': ")`, `"Password for "*)\n    printf '%s\\n' "\${SW_GIT_TOKEN-}"\n    exit 0\n    ;;\n  "never")`],
];
// Administration cases extend the existing inventory without changing its categories.
mutants.push(...adminMutants, ...addressMutants, ...modelAddressMutants, ...migrationAddressMutants, ...serverAddressMutants, ...addressOperationMutants);
// Authentication, session and HTTP boundary cases extend the inventory the same way.
mutants.push(...sessionSecurityMutants);
// Data access, files and Git cases extend the inventory the same way.
mutants.push(...securityReviewMutants, ...checkoutMutants);
// Wording of refusals shown to people.
mutants.push(...polishMutants);
// Project export: the files an archive holds, its size limit, its history rules and its bytes.
mutants.push(...exportMutants);
// The folder a project lives in, and the Git arguments that check out only that folder.
mutants.push(...sparseMutants);
mutants.push(...snapshotMutants);
// Example sets that lose a metric, its binding or its contract.
mutants.push(...exampleMetricMutants);
// Colour literals: the scanner, the theme check and the codemod.
mutants.push(...themeMutants);
// The brand bundle: file checks, cleaners, schema, size caps, headers and the hard-coded scan.
mutants.push(...brandMutants);
// Logging, telemetry and browser report faults.
mutants.push(...observabilityMutants);

mutants.push(...operationBoundaryMutants);
// lane A mutants
mutants.push(...graphMutants);
// end lane A mutants
// lane B mutants
mutants.push(...lineageMutants);
// end lane B mutants
// lane C mutants
await runScmMutants(root, temp);
// end lane C mutants
// lane D mutants
mutants.push(...adminReviewMutants);
// end lane D mutants
// lane E mutants
mutants.push(...shellMutants);
mutants.push(...fontMutants);
// end lane E mutants
// The local agent endpoint: access checks, cursors, receipts, tool twins, the commit tool and the audit fields.
mutants.push(...mcpMutants);
mutants.push(...(await import('./acp-mutants')).acpMutants);
mutants.push(...connectionsMutants);
// Shared proposals: scope, authority, the publication path and the push rule.
mutants.push(...proposalsMutants, ...proposalReviewMutants);
// Usage counters: what is counted, what is stored, who reads it, how it moves and when it expires.
mutants.push(...usageMutants);
// The Tessera format, its compiler and its command line.
mutants.push(...tesseraMutants, ...attributesMutants);
// Check, compile and convert: acceptance, published-only reading, unit completeness, conversion preconditions and part paging.
mutants.push(...compileMutants);
// Committed address history and the unpublished item comparison.
mutants.push(...addressHistoryMutants, ...itemDiffMutants);
// `--only <prefix>` runs the mutants of the categories that start with the prefix and nothing else,
// for example `--only item-diff`, `--only address-history` or `--only attributes`.
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : undefined;
if (only) mutants.splice(0, mutants.length, ...mutants.filter(mutant => mutant[0].startsWith(only)));

// Split modules import their siblings, so a mutant runs inside a copy of the whole folder: only
// imports that leave the folder point back at the real sources.
const SPLIT_PROJECT_MODULES = /^src\/server\/projects\/(workspace\.ts|workspace\/|scm|trash)/;
function copiedFolderOf(category: string, file: string) {
  if (category === 'connections-domain') return 'src/server/connections';
  if (category === 'connections-gate') return 'src/server/mcp';
  if (category === 'access-index') return 'src/server/auth';
  if (category === 'agent') return 'src/server/agent';
  if (['mcp-gate', 'mcp-state', 'mcp-tools'].includes(category)) return 'src/server/mcp';
  if (['auth-middleware', 'sec-request-limits', 'signin-redirect', 'bearer-cookie', 'observability-unaudited', 'operation-boundary', 'mcp-audit', 'mcp-rows'].includes(category))
    return 'src/server/auth';
  return SPLIT_PROJECT_MODULES.test(file) ? 'src/server/projects' : undefined;
}
async function writeFolderCopy(folder: string, file: string, mutatedSource: string, index: string) {
  const folderRoot = resolve(root, folder);
  const copyRoot = resolve(temp, index + '-tree');
  const mutatedPath = resolve(root, file);
  const keepInside = (originalDir: string) => (_all: string, quote: string, path: string) => {
    const absolute = resolve(originalDir, path);
    const inside = absolute === folderRoot || absolute.startsWith(folderRoot + '/');
    return `${quote}${inside ? path : absolute}${quote}`;
  };
  async function copyDirectory(directory: string) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const entryPath = resolve(directory, entry.name);
      if (entry.isDirectory()) {
        await copyDirectory(entryPath);
        continue;
      }
      if (!entry.name.endsWith('.ts')) continue;
      const text = entryPath === mutatedPath ? mutatedSource : await Bun.file(entryPath).text();
      const rewritten = text
        .replace(/new URL\('(?:\.\.\/)+policies\//g, `new URL('${root}/policies/`)
        .replace(/\bfrom\s*(['"])(\.[^'"]+)\1/g, (all, quote, path) => `from ${keepInside(directory)(all, quote, path)}`)
        .replace(/\bimport\(\s*(['"])(\.[^'"]+)\1\s*\)/g, (all, quote, path) => `import(${keepInside(directory)(all, quote, path)})`);
      await Bun.write(resolve(copyRoot, entryPath.slice(folderRoot.length + 1)), rewritten);
    }
  }
  await copyDirectory(folderRoot);
  return resolve(copyRoot, mutatedPath.slice(folderRoot.length + 1));
}
async function run(category: string, file: string, source: string, index: string, env: Record<string, string> = {}) {
  if (category === 'graph-capacity' || category === 'graph-opening') return runGraphCase(root, temp, file, source, index, category);
  if (category === 'fonts') return runFontCase(root, temp, file, source, index);
  if (category.startsWith('admin-')) {
    source = source.replace(/new URL\('(?:\.\.\/)+policies\//g, `new URL('${root}/policies/`);
  }
  const absolute = (path: string) => resolve(dirname(resolve(root, file)), path);
  const rewritten = source
    .replace(/\bfrom\s*(['"])(\.[^'"]+)\1/g, (_all, q, path) => `from ${q}${absolute(path)}${q}`)
    .replace(/\bimport\(\s*(['"])(\.[^'"]+)\1\s*\)/g, (_all, q, path) => `import(${q}${absolute(path)}${q})`);
  const copiedFolder = copiedFolderOf(category, file);
  const target = copiedFolder ? await writeFolderCopy(copiedFolder, file, source, index) : resolve(temp, index + '.ts');
  if (!copiedFolder) await Bun.write(target, rewritten);
  const startedAt = performance.now();
  const child = Bun.spawn([process.execPath, resolve(root, 'scripts/mutation-case.ts'), target, category], { stdout: 'pipe', stderr: 'pipe', env: { ...process.env, ...env } });
  const timeoutMs = category === 'example-registry' ? 180000 : 60000;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill();
  }, timeoutMs);
  const code = await child.exited;
  clearTimeout(timer);
  if (timedOut) throw Error(`Mutation case timed out (${category}, ${index}).`);
  const error = await new Response(child.stderr).text();
  return { code, error, durationMs: Math.round(performance.now() - startedAt) };
}
// Runs the askpass case with the script as it is, then with each mutant, which must fail it.
async function askpassCases() {
  const gitSource = await Bun.file('src/server/projects/git.ts').text();
  const script = await Bun.file(ASKPASS).text();
  const variants: [string, string][] = [['baseline', script]];
  for (const [i, [before, after]] of askpassMutants.entries()) {
    if (!script.includes(before)) throw Error(`Mutation anchor missing: ${before}`);
    variants.push([`mutant-${i}`, script.replaceAll(before, after)]);
  }
  for (const [label, text] of variants) {
    const path = resolve(temp, `askpass-${label}`);
    await Bun.write(path, text);
    await chmod(path, 0o755);
    const env = { ASKPASS_UNDER_TEST: path };
    const result = await run('askpass', 'src/server/projects/git.ts', gitSource, 'askpass-git', env);
    if (label === 'baseline') {
      if (result.code !== 0) throw Error(`Baseline failed (askpass): ${result.error}`);
      continue;
    }
    if (result.code === 0) throw Error(`Surviving askpass ${label}`);
    killed++;
    console.log(`KILLED askpass: ${label}`);
  }
}
// The baseline includes formatting and lint: unformatted or lint-failing code fails the gate.
for (const script of ['fmt:check', 'lint']) {
  const child = Bun.spawn([process.execPath, 'run', script], { stdout: 'pipe', stderr: 'pipe' });
  if ((await child.exited) !== 0) throw Error(`Baseline failed (${script}): ${await new Response(child.stdout).text()}`);
}
// Every anchor is checked before the slow runs, so one pass lists all mutants a refactor orphaned.
async function assertAnchorsPresent() {
  const missing: string[] = [];
  for (const [category, file, before] of mutants) {
    const source = await Bun.file(file).text();
    if (!source.includes(before)) missing.push(`${category} ${file}: ${before}`);
  }
  if (missing.length) throw Error(`Mutation anchors missing:\n${missing.join('\n')}`);
}
try {
  await assertAnchorsPresent();
  for (const category of new Set(mutants.map(m => m[0]))) {
    const file = mutants.find(m => m[0] === category)![1];
    const result = await run(category, file, await Bun.file(file).text(), 'baseline-' + category);
    if (result.code !== 0) throw Error(`Baseline failed (${category}): ${result.error}`);
    console.log(`BASELINE ${category}: ${result.durationMs}ms`);
  }
  for (const [i, [category, file, before, after]] of mutants.entries()) {
    const source = await Bun.file(file).text();
    if (!source.includes(before)) throw Error(`Mutation anchor missing: ${before}`);
    const result = await run(category, file, source.replaceAll(before, after), 'mutant-' + i);
    if (result.code === 0) throw Error(`Surviving mutant ${i}: ${before} → ${after}`);
    if (/Cannot find|SyntaxError|ModuleNotFound/.test(result.error)) throw Error(`Invalid mutation ${i}: ${result.error}`);
    killed++;
    console.log(`KILLED ${category}: ${before} → ${after}`);
  }
  if (only) {
    await rm(temp, { recursive: true, force: true });
    console.log(`${killed}/${mutants.length} ${only} mutants killed; their baselines passed.`);
    process.exit(0);
  }
  await askpassCases();
  const meshMutantCount = await killMeshMutants();
  killed += meshMutantCount;
  const ui = Bun.spawn([process.execPath, resolve(root, 'scripts/ui-tests.ts')], {
    env: { ...process.env, UI_MUTATION: 'clear-nodes' },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const code = await ui.exited;
  const output = await new Response(ui.stdout).text();
  const error = await new Response(ui.stderr).text();
  if (code === 0) throw Error('Surviving UI mutant: empty neighborhood node projection');
  if (!output.includes('INJECTED_CLEAR_NODES_MUTATION') || !error.includes('react-flow__node')) throw Error('Invalid UI mutant: ' + output + error);
  killed++;
  console.log('KILLED UI: empty neighborhood node projection');
  // Layout mutants: each must fail the responsive checks that guard it.
  const layoutMutationMarkers = {
    overlay: 'INJECTED_OVERLAY_MUTATION',
    'status-stays': 'INJECTED_STATUS_MUTATION',
    'small-text': 'INJECTED_SMALL_TEXT_MUTATION',
    'save-state-cut': 'INJECTED_SAVE_STATE_MUTATION',
    'catalog-description-clip': 'INJECTED_CATALOG_DESCRIPTION_CLIP',
    'far-details-hidden': 'INJECTED_FAR_DETAILS_MUTATION',
    'graph-column-small': 'INJECTED_GRAPH_COLUMN_MUTATION',
    'graph-names-small': 'INJECTED_GRAPH_NAMES_MUTATION',
  };
  // The empty neighborhood projection counts with them.
  const layoutMutantCount = 1 + Object.keys(layoutMutationMarkers).length;
  for (const [mutation, only, label, suite = 'responsive-ui-tests.ts'] of [
    ['overlay', 'overlaps: the graph bundle', 'status line drawn over the mini-map and zoom controls'],
    ['status-stays', 'status messages', 'status messages never dismiss'],
    ['small-text', 'screens', 'sidebar label drawn below the minimum text size'],
    ['save-state-cut', 'shell:', 'save state cut with an ellipsis in a wide header'],
    ['far-details-hidden', '1280×720: zoomed far', 'card types hidden when zoomed far out'],
    ['graph-column-small', 'ODCS graph: 1280×720', 'ODCS graph column names drawn at 8 px'],
    ['graph-names-small', 'graph canvases: 1280×720', 'whole-model graph names drawn at 6 px'],
    ['catalog-description-clip', '', 'a catalog card description is clipped', 'clipping-browser-check.ts'],
  ] as const) {
    const child = Bun.spawn([process.execPath, resolve(root, 'scripts', suite)], {
      env: { ...process.env, RESPONSIVE_MUTATION: mutation, RESPONSIVE_ONLY: only },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const code = await child.exited;
    const output = await new Response(child.stdout).text();
    const error = await new Response(child.stderr).text();
    if (code === 0) throw Error('Surviving UI mutant: ' + label);
    const assertionMatched = mutation === 'catalog-description-clip' ? error.includes(label) : /expect|Expected|toHaveCount/.test(error);
    if (!output.includes(layoutMutationMarkers[mutation]) || !assertionMatched) throw Error('Invalid UI mutant: ' + label + '\n' + output + error);
    killed++;
    console.log('KILLED UI: ' + label);
  }
  const total = mutants.length + askpassMutants.length + layoutMutantCount + meshMutantCount;
  console.log(`${killed}/${total} targeted mutants killed; all unmodified module baselines passed. ` + 'Run test:ui for the full browser baseline.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
