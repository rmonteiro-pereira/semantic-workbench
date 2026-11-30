// A list of people named in a setting by verified e-mail address or stable identity id. The recovery
// Admins (SW_BOOTSTRAP_ADMINS) and the sign-in allow-list (SW_ALLOWED_PRINCIPALS) share this format,
// so one entry means the same thing in both settings.
import type { NormalizedPrincipal } from './principal';

/** Addresses are kept in lower case; ids are kept exactly as written. */
export type PrincipalList = { emails: string[]; ids: string[] };

type Problem = { variable: string; message: string };

/**
 * Parses a comma-separated list. An empty list, an empty entry or an entry with spaces is a
 * configuration problem, so a typo stops the start instead of silently admitting fewer people.
 */
export function readPrincipalList(variable: string, value: string, problems: Problem[]): PrincipalList {
  const entries = value.split(',').map(entry => entry.trim());
  const malformed = entries.some(entry => !entry || /\s/.test(entry) || (isEmailEntry(entry) && !/^[^@]+@[^@]+$/.test(entry)));
  if (malformed) {
    problems.push({ variable, message: 'must be comma-separated verified e-mail addresses or stable identity ids, without empty entries.' });
  }
  return {
    emails: entries.filter(isEmailEntry).map(entry => entry.toLowerCase()),
    ids: entries.filter(entry => entry && !isEmailEntry(entry)),
  };
}

/** Matches a stable id exactly, or a provider-verified address without regard to case. An unverified address never matches. */
export function matchesPrincipalList(principal: Pick<NormalizedPrincipal, 'id' | 'verifiedEmail'>, list: PrincipalList): boolean {
  if (list.ids.includes(principal.id)) return true;
  const address = principal.verifiedEmail?.toLowerCase();
  return Boolean(address && list.emails.some(email => email.toLowerCase() === address));
}

// Stable ids may contain "@" (an OIDC subject that is an address), but they are written with the
// issuer and a "|" or ":" separator, which an e-mail address never contains.
function isEmailEntry(entry: string): boolean {
  return entry.includes('@') && !entry.includes('|') && !entry.includes(':');
}
