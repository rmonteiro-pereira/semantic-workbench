import { expect, test } from 'bun:test';
import { matchesPrincipalList, readPrincipalList } from '../../src/server/auth/principal-list';
import { oidcConfig } from '../helpers/server-auth';

function config(extra: Record<string, string> = {}) {
  return oidcConfig('http://127.0.0.1:5442/issuer', 'http://127.0.0.1:5442/graph', 'keycloak', extra);
}

const INVALID_LISTS = ['', ' ', ',', 'alice@example.org,', 'bad address', 'a@@b'];

test('allow-list is optional, normalizes only addresses, and rejects invalid entries', () => {
  expect(config().allowedPrincipals).toBeNull();
  expect(config({ SW_ALLOWED_PRINCIPALS: ' Alice@Example.org , Issuer|Subject, https://issuer.example|Subject@example.org' }).allowedPrincipals).toEqual({
    emails: ['alice@example.org'],
    ids: ['Issuer|Subject', 'https://issuer.example|Subject@example.org'],
  });
  for (const value of INVALID_LISTS) {
    expect(() => config({ SW_ALLOWED_PRINCIPALS: value })).toThrow('SW_ALLOWED_PRINCIPALS');
  }
});

test('recovery Admins and the allow-list read one entry the same way', () => {
  const value = 'Dave@Example.org, issuer|sub@example.org';
  const settings = config({ SW_BOOTSTRAP_ADMINS: value, SW_ALLOWED_PRINCIPALS: value });
  expect(settings.bootstrapAdmins).toEqual(settings.allowedPrincipals!);
  for (const invalid of INVALID_LISTS.filter(Boolean)) {
    expect(() => config({ SW_BOOTSTRAP_ADMINS: invalid })).toThrow('SW_BOOTSTRAP_ADMINS');
  }
});

test('matching needs an exact id or a verified address, in any case', () => {
  const problems: { variable: string; message: string }[] = [];
  const list = readPrincipalList('TEST_LIST', 'Alice@Example.org,issuer|bob', problems);
  expect(problems).toEqual([]);
  expect(matchesPrincipalList({ id: 'x', verifiedEmail: 'ALICE@example.org' }, list)).toBe(true);
  expect(matchesPrincipalList({ id: 'issuer|bob', verifiedEmail: null }, list)).toBe(true);
  expect(matchesPrincipalList({ id: 'issuer|BOB', verifiedEmail: null }, list)).toBe(false);
  expect(matchesPrincipalList({ id: 'x', verifiedEmail: null }, list)).toBe(false);
  // An uppercase entry built outside the reader still matches.
  expect(matchesPrincipalList({ id: 'x', verifiedEmail: 'carol@example.org' }, { emails: ['Carol@Example.org'], ids: [] })).toBe(true);
});
