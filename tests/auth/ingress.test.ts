import { expect, spyOn, test } from 'bun:test';
import * as nodeFs from 'node:fs';
import { chmodSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readConfig } from '../../src/server/config';
import { ingressHandler } from '../../src/server/ingress';
import { serveOptions } from '../../src/server/serve-options';
import { oidcConfig } from '../helpers/server-auth';
import { tempDataDir } from '../helpers/temp-data-dir';

function config(extra: Record<string, string> = {}) {
  return oidcConfig('http://127.0.0.1:5442/issuer', 'http://127.0.0.1:5442/graph', 'keycloak', extra);
}

test('allow-list is optional, normalizes only addresses, and rejects invalid entries', () => {
  expect(config().ingress.allowedPrincipals).toBeNull();
  expect(config({ SW_ALLOWED_PRINCIPALS: ' Alice@Example.org , Issuer|Subject, https://issuer.example|Subject@example.org' }).ingress.allowedPrincipals).toEqual({
    emails: ['alice@example.org'],
    ids: ['Issuer|Subject', 'https://issuer.example|Subject@example.org'],
  });
  for (const value of ['', ' ', ',', 'alice@example.org,', 'bad address', 'a@@b']) {
    expect(() => config({ SW_ALLOWED_PRINCIPALS: value })).toThrow('SW_ALLOWED_PRINCIPALS');
  }
});

test('edge settings require a valid pair and a private regular file owned by the process user', () => {
  const directory = tempDataDir();
  try {
    const file = join(directory.root, 'edge');
    writeFileSync(file, 'test-edge-value', { mode: 0o600 });
    expect(config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file }).ingress.edge?.header).toBe('X-Edge');
    expect(() => config({ SW_EDGE_HEADER: 'X-Edge' })).toThrow('SW_EDGE_SECRET_FILE');
    expect(() => config({ SW_EDGE_SECRET_FILE: file })).toThrow('SW_EDGE_HEADER');
    expect(() => config({ SW_EDGE_HEADER: 'Bad Header', SW_EDGE_SECRET_FILE: file })).toThrow('SW_EDGE_HEADER');
    expect(() => config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file + '-missing' })).toThrow('SW_EDGE_SECRET_FILE');
    expect(() => config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: directory.root })).toThrow('SW_EDGE_SECRET_FILE');
    symlinkSync(file, file + '-link');
    expect(() => config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file + '-link' })).toThrow('SW_EDGE_SECRET_FILE');
    chmodSync(file, 0o640);
    expect(() => config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file })).toThrow('SW_EDGE_SECRET_FILE');
    chmodSync(file, 0o600);
    for (const value of ['', 'secret\n', 'secret value']) {
      writeFileSync(file, value);
      expect(() => config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file })).toThrow('SW_EDGE_SECRET_FILE');
    }
  } finally {
    directory.cleanup();
  }
});

test('edge credentials refuse unreadable files and files owned by another user', () => {
  const directory = tempDataDir();
  const file = join(directory.root, 'edge');
  try {
    writeFileSync(file, 'test-edge-value', { mode: 0o600 });
    const settings = { SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file };
    const stat = nodeFs.statSync(file);
    const ownership = spyOn(nodeFs, 'fstatSync').mockReturnValue({ ...stat, uid: stat.uid + 1, isFile: () => true } as ReturnType<typeof nodeFs.fstatSync>);
    try {
      expect(() => config(settings)).toThrow('SW_EDGE_SECRET_FILE');
    } finally {
      ownership.mockRestore();
    }
    const unreadable = spyOn(nodeFs, 'readFileSync').mockImplementation(() => {
      throw Object.assign(new Error('Permission denied'), { code: 'EACCES' });
    });
    try {
      expect(() => config(settings)).toThrow('SW_EDGE_SECRET_FILE');
    } finally {
      unreadable.mockRestore();
    }
  } finally {
    chmodSync(file, 0o600);
    directory.cleanup();
  }
});

test('edge admission precedes routing, exempts only healthz, and HSTS covers refusals', async () => {
  const settings = config();
  const directory = tempDataDir();
  try {
    const file = join(directory.root, 'edge');
    writeFileSync(file, 'test-edge-value', { mode: 0o600 });
    settings.ingress = config({ SW_EDGE_HEADER: 'X-Edge', SW_EDGE_SECRET_FILE: file }).ingress;
    let calls = 0;
    const handler = ingressHandler(settings, () => {
      calls++;
      return new Response('routed', { status: 201 });
    });
    for (const path of ['/api/mcp', '/oauth/token', '/.well-known/oauth-authorization-server', '/', '/readyz', '/healthz/']) {
      for (const value of [undefined, 'wrong', 'test-edge-valu', 'test-edge-value-extra']) {
        const response = await handler(new Request('http://localhost' + path, { headers: value ? { 'x-edge': value } : {} }));
        expect(response.status).toBe(403);
        expect(await response.text()).toBe('');
        expect(response.headers.get('Strict-Transport-Security')).toBe('max-age=31536000');
      }
    }
    expect(calls).toBe(0);
    expect((await handler(new Request('http://localhost/healthz'))).status).toBe(201);
    expect((await handler(new Request('http://localhost/api/mcp', { headers: { 'X-EDGE': 'test-edge-value' } }))).status).toBe(201);
    expect(calls).toBe(2);
  } finally {
    directory.cleanup();
  }
});

for (const mode of ['local', 'server'] as const) {
  test(`${mode} applies its HSTS policy to all responses and listener errors`, async () => {
    const settings = mode === 'local' ? readConfig({}) : config();
    for (const status of [200, 302, 400, 401, 403, 404, 500, 503]) {
      const handler = ingressHandler(settings, () => new Response(null, { status }));
      for (const path of ['/', '/healthz', '/api/mcp', '/oauth/token', '/.well-known/oauth-authorization-server']) {
        const response = await handler(new Request('http://localhost' + path));
        expect(response.status).toBe(status);
        expect(response.headers.get('Strict-Transport-Security')).toBe(mode === 'server' ? 'max-age=31536000' : null);
      }
    }
    const listener = serveOptions({ hostname: '127.0.0.1', port: 5401, serverMode: mode === 'server', fetch: () => new Response() });
    expect(listener.error(new Error('test')).headers.get('Strict-Transport-Security')).toBe(mode === 'server' ? 'max-age=31536000' : null);
  });
}
