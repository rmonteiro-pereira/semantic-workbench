import type { ReviewSettings } from '../../shared/proposals/promotion-readiness';
import type { UserRecord } from '../projects/state';
import type { AccessControl } from './authorize';

/** Reads current settings and rechecks every reviewer's project authority at promotion time. */
export function proposalReviewSettings(access: AccessControl, users: UserRecord[], projects: string[], reviewerIds: string[]): ReviewSettings {
  const configuration = access.snapshot().config.projects.projects;
  const approvalsRequired = Math.max(1, ...projects.map(project => configuration[project]?.approvalsRequired ?? 1));
  const allDisabled = projects.length > 0 && projects.every(project => configuration[project]?.approvalsRequired === 0);
  const eligibleReviewers = users
    .filter(user => {
      if (user.kind !== 'person' || !reviewerIds.includes(user.id)) return false;
      const principal = access.principalFor({ ...user, groupOverage: false });
      return projects.every(project => access.authorize(principal, 'approveProposal', { type: 'project', project }).allow);
    })
    .map(user => user.id);
  const reviewerEmails = Object.fromEntries(users.filter(user => reviewerIds.includes(user.id) && user.verifiedEmail).map(user => [user.id, user.verifiedEmail!]));
  return { approvalsRequired: allDisabled ? 0 : approvalsRequired, eligibleReviewers, reviewerEmails };
}
