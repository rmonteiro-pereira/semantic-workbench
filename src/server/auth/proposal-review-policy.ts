import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Workspace } from '../projects/workspace';
import type { HandlerOptions } from './middleware';
import type { ReviewSettings } from '../../shared/proposals/promotion-readiness';
import type { UserRecord } from '../projects/state';
import type { AccessControl } from './authorize';

/** Reads current settings and rechecks every reviewer's project authority at promotion time. */
export function proposalReviewSettings(
  access: AccessControl,
  users: UserRecord[],
  projects: string[],
  reviewers: string[] | { ids: string[]; now?: number; membershipLifetimeHours?: number },
): ReviewSettings {
  const freshness = Array.isArray(reviewers) ? { ids: reviewers } : reviewers;
  const reviewerIds = freshness.ids;
  const configuration = access.snapshot().config.projects.projects;
  const approvalsRequired = Math.max(1, ...projects.map(project => configuration[project]?.approvalsRequired ?? 1));
  const allDisabled = projects.length > 0 && projects.every(project => configuration[project]?.approvalsRequired === 0);
  const now = freshness.now ?? Date.now();
  const lifetime = (freshness.membershipLifetimeHours ?? 24) * 3_600_000;
  const eligibleReviewers = users
    .filter(user => {
      if (user.kind !== 'person' || !reviewerIds.includes(user.id)) return false;
      let membership = user;
      if (user.groupsRefreshedAt !== undefined) {
        const refreshed = Date.parse(user.groupsRefreshedAt);
        if (!Number.isFinite(refreshed) || refreshed > now || now - refreshed > lifetime) membership = { ...user, groups: [], groupsResolved: 'failed' };
      }
      const principal = access.principalFor({ ...membership, groupOverage: false });
      return projects.every(project => access.authorize(principal, 'approveProposal', { type: 'project', project }).allow);
    })
    .map(user => user.id);
  const reviewerEmails = Object.fromEntries(users.filter(user => reviewerIds.includes(user.id) && user.verifiedEmail).map(user => [user.id, user.verifiedEmail!]));
  return { approvalsRequired: allDisabled ? 0 : approvalsRequired, eligibleReviewers, reviewerEmails };
}

/** Resolves reviewer freshness using the same configured session lifetime as server sign-in. */
export function requestProposalReviewSettings(ws: Workspace, access: AccessControl, target: { projects: string[]; reviewers: string[] }, options: HandlerOptions): ReviewSettings {
  const { projects, reviewers } = target;
  const storedSettings = existsSync(join(ws.layout.root, 'admin', 'settings.json'));
  const membershipLifetimeHours = storedSettings ? options.administration?.settings().session.absoluteHours : undefined;
  return proposalReviewSettings(access, ws.state.users().users, projects, { ids: reviewers, now: options.now?.(), membershipLifetimeHours });
}
