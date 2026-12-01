// Carries the resolved identity and policy snapshot from the access boundary to route handlers.
import type { AuditInput } from './audit';
import type { ReviewSettings } from '../../shared/proposals/promotion-readiness';
import type { Action } from '../../shared/auth/actions';
import type { AccessScope } from './authorize';
import type { RemoteCredentials } from './remote-credentials';
import { LOCAL_READER, type CopyAccess, type Reader } from '../projects/reader';
import { requestAuditId, requestSourceIp } from '../request';
import { guardFor } from './guards';
import { attachRequestSurface } from './request-surface';
import type { Caller } from './caller';
import type { Session } from './sessions';

/** Effects allowed by this connection, independent of the caller's policy grants. */
export const requestConnectionScope = Symbol('requestConnectionScope');

/** Delegated-credential session supplied by the caller, including an explicit absence. */
export const requestSession = Symbol('requestSession');

/** The transport that authenticated the request's caller. */
export const requestCallerOrigin = Symbol('requestCallerOrigin');
/** The transport that authenticated a request, which is `http` for a request that was not attached to a caller. */
export function callerOriginOf(request: Request): Caller['origin'] {
  return (request as AccessRequest)[requestCallerOrigin] ?? 'http';
}

/** Request scope attached after identity resolution, so routes never resolve identity again. */
export const requestAccess = Symbol('requestAccess');
/** Server mode's per-person remote Git credentials, or `local`, attached before routes run. */
export const requestRemote = Symbol('requestRemote');
/** A request carrying its already resolved access scope. */
export type AccessRequest = Request & {
  [requestAuditId]?: string;
  [requestSourceIp]?: string;
  [requestAccess]?: AccessScope;
  [requestAuditProjects]?: Set<string> | null;
  [requestRemote]?: RemoteCredentials | 'local';
  [requestSession]?: Session | null;
  [requestConnectionScope]?: Caller['scope'];
  [requestCallerOrigin]?: Caller['origin'];
  [requestDisclosureShown]?: true;
  [requestPublicationRefusal]?: string;
  [requestPublication]?: { previous: string | null; commit: string | null };
  [requestProposal]?: ProposalAuditFacts;
  [requestReviewAuditInput]?: AuditInput;
  [requestReviewSettings]?: (projects: string[], reviewers: string[]) => ReviewSettings;
};
/** Marks a publication whose browser confirmation included the mesh disclosure. */
export const requestDisclosureShown = Symbol('requestDisclosureShown');

/** Current review policy supplied by the operation boundary for every publication route. */
export const requestReviewSettings = Symbol('requestReviewSettings');

/** The completed publication attached by its route for the one request audit record. */
export const requestPublication = Symbol('requestPublication');
/** The proposal, its declared projects and the commits a proposal operation touched. */
export const requestProposal = Symbol('requestProposal');
/** What an audit record says about a proposal operation; never the proposal's free-text name. */
export type ProposalAuditFacts = { proposal: string; projects: string[]; commits: string[]; review?: string; verdict?: 'approve' | 'request-changes'; previousVerdict?: 'approve' | 'request-changes' };
/** A bounded refusal reason attached by the adoption route for its audit outcome. */
export const requestPublicationRefusal = Symbol('requestPublicationRefusal');

/** Records a domain refusal without copying definition content into the audit log. */
export function recordPublicationRefusal(request: Request, reason: 'nothing-pending' | 'diverged' | 'changed' | 'unreadable') {
  (request as AccessRequest)[requestPublicationRefusal] = reason;
}

/** Records the commits actually observed inside a serialized adoption attempt. */
export function recordPublicationAttempt(request: Request, previous: string | null, commit: string | null) {
  (request as AccessRequest)[requestPublication] = { previous, commit };
}

/** Records immutable publication identifiers after the ref and durable pointer have settled. */
export function recordPublication(request: Request, publication: { previous: string | null; commit: string }) {
  (request as AccessRequest)[requestPublication] = { previous: publication.previous, commit: publication.commit };
}
/** Records the proposal operation's facts for the one request audit record. */
export function recordProposal(request: Request, facts: ProposalAuditFacts) {
  (request as AccessRequest)[requestProposal] = facts;
}
/**
 * The projects whose audit records an audit request may read, decided once by the access
 * boundary: null for an Admin, who reads every project's records.
 */
export const requestAuditProjects = Symbol('requestAuditProjects');

/** Attaches the identity context shared by HTTP requests and in-process twins. */
export function attachIdentity(
  request: Request,
  caller: Caller,
  context: {
    scope: AccessScope;
    requestId: string;
    remote: RemoteCredentials | 'local';
    auditProjects?: Set<string> | null;
    reviewSettings?: (projects: string[], reviewers: string[]) => ReviewSettings;
  },
): void {
  attachRequestSurface(request, caller);
  const attached = request as AccessRequest;
  attached[requestAccess] = context.scope;
  attached[requestReviewSettings] = context.reviewSettings;
  attached[requestAuditId] = context.requestId;
  attached[requestSourceIp] ??= caller.sourceIp;
  attached[requestRemote] = context.remote;
  attached[requestAuditProjects] = context.auditProjects;
  attached[requestSession] = caller.session ?? null;
  attached[requestConnectionScope] = caller.scope;
  attached[requestCallerOrigin] = caller.origin;
  // A reused request must not carry a previous operation's publication outcome.
  attached[requestPublication] = undefined;
  attached[requestPublicationRefusal] = undefined;
  attached[requestProposal] = undefined;
  attached[requestDisclosureShown] = undefined;
}

/**
 * Makes the server's credential service reachable from the routes of this request; `local` says
 * Git keeps using the machine's own credential configuration.
 */
export function attachRemoteCredentials(request: Request, remote: RemoteCredentials | 'local') {
  (request as AccessRequest)[requestRemote] = remote;
}

/** The request's access scope; an unattached request is a programming error. */
export function requestScope(request: Request): AccessScope {
  const scope = (request as AccessRequest)[requestAccess];
  if (!scope) throw Error('Request has no access scope.');
  return scope;
}

// Holding any of these on a project means the person changes it, so they read their own copy.
const COPY_ACTIONS: Action[] = ['edit', 'import', 'move', 'delete', 'revert', 'stage', 'commit'];

/**
 * Resolves the read boundary once, with the governance guard of the person's content writes; an
 * unattached request is a programming error.
 */
export function requestReader(request: Request): Reader {
  const scope = requestScope(request);
  const { principal } = scope;
  if (principal.kind === 'local') return LOCAL_READER;
  const reader = { view: scope.view(), owner: principal.id, verifiedEmail: principal.verifiedEmail, reviewSettings: (request as AccessRequest)[requestReviewSettings], guard: guardFor(scope) };
  if (principal.kind !== 'person') return reader;
  // Only a person who may edit a project works in a copy of it; everyone else reads the
  // published state.
  const copy: CopyAccess = {
    key: principal.key,
    author: {
      name: principal.name,
      email: principal.verifiedEmail ?? principal.username,
      id: principal.id,
    },
    editable: project => COPY_ACTIONS.some(action => scope.authorize(action, { type: 'project', project }).allow),
  };
  return { ...reader, copy };
}

/** The audit projects the boundary decided; a request it did not decide is a programming error. */
export function auditProjects(request: Request): Set<string> | null {
  const projects = (request as AccessRequest)[requestAuditProjects];
  if (projects === undefined) throw Error('Request has no audit scope.');
  return projects;
}

/** The admitted review operation's audit facts, captured before its durable write. */
export const requestReviewAuditInput = Symbol('requestReviewAuditInput');

/** Adds immutable review identifiers to the operation's already admitted audit envelope. */
export function reviewAuditInput(request: Request, proposal: ProposalAuditFacts): AuditInput {
  const input = (request as AccessRequest)[requestReviewAuditInput];
  if (!input) throw new Error('Review request has no audit envelope.');
  return { ...input, proposal };
}
