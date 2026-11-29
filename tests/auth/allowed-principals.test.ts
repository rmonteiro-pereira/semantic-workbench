import { beforeAll, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServerAuthentication } from '../../src/server/auth/authentication';
import { createOidcClient } from '../../src/server/auth/oidc';
import { createHandler } from '../../src/server/handler';
import { authWorkspace } from '../helpers/auth-workspace';
import { useDefaultBrand } from '../helpers/brand-fixture';
import { oidcTransport } from '../helpers/oidc-transport';

beforeAll(useDefaultBrand);

for (const providerKind of ['entra', 'keycloak', 'generic'] as const) {
  const shape = providerKind === 'entra' ? 'entra' : 'keycloak';
  for (const scenario of ['email', 'id', 'unlisted', 'unverified', 'unset'] as const) {
    test(`${providerKind} sign-in admission: ${scenario}`, async () => {
      using fixture = await authWorkspace({ keycloak: shape === 'keycloak' });
      const transport = await oidcTransport(shape);
      transport.config.directory.overage = 'off';
      transport.config.oidc.provider = providerKind;
      const client = await createOidcClient(transport.config, { fetch: transport.fetch });
      // Claims are validated by the real provider adapter before admission is decided.
      const started = await client.login('/');
      const signed = await client.callback(transport.authorize(started.url), started.attempt);
      const email = signed.principal.verifiedEmail!;
      const allowed = { emails: [] as string[], ids: [] as string[] };
      if (scenario === 'email' || scenario === 'unverified') allowed.emails = [email.toLowerCase()];
      if (scenario === 'id') allowed.ids = [signed.principal.id];
      transport.config.allowedPrincipals = scenario === 'unset' ? null : allowed;
      if (scenario === 'unverified') transport.changeClaims({ email_verified: false, xms_edov: false, upn: 'guest#EXT#', preferred_username: 'guest#EXT#' });
      const auth = await createServerAuthentication(fixture.ws, transport.config, client);
      const handler = createHandler(fixture.ws, auth);
      try {
        const login = await handler(new Request('http://127.0.0.1:4310/auth/login'));
        const cookie = login.headers.getSetCookie()[0].split(';')[0];
        const callback = transport.authorize(login.headers.get('location')!);
        const response = await handler(new Request(callback, { headers: { Cookie: cookie } }));
        const refused = scenario === 'unlisted' || scenario === 'unverified';
        expect(response.status).toBe(refused ? 403 : 302);
        const sessionCookies = response.headers.getSetCookie().filter(value => value.startsWith('sw-session=') && !value.startsWith('sw-session=;'));
        expect(sessionCookies.length).toBe(refused ? 0 : 1);
        if (refused) {
          expect(await response.text()).toContain('This account is not allowed');
          const sessionDir = join(fixture.root, 'state/sessions');
          expect(existsSync(sessionDir) ? readdirSync(sessionDir).filter(name => name.endsWith('.json')) : []).toHaveLength(0);
        }
        const directory = join(fixture.root, 'state/audit');
        const records = readdirSync(directory).flatMap(file =>
          readFileSync(join(directory, file), 'utf8')
            .trim()
            .split('\n')
            .map(line => JSON.parse(line)),
        );
        const events = records.filter(record => record.action === 'signIn');
        expect(events).toHaveLength(1);
        expect(events[0].principal.id).toBe(signed.principal.id);
        expect(events[0].outcome).toBe(refused ? 'refused' : 'ok');
        if (refused) expect(events[0].reason).toBe('principal-not-allowed');
      } finally {
        auth.close();
      }
      // Each case builds a workspace, a provider transport and a server; the first one also pays module start-up.
    }, 30_000);
  }
}
