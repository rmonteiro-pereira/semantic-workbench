// Renders identity-only pages and routes the browser's authentication lifecycle.
import type { Principal } from '../auth/principal';
import { sessionCookie, type Session } from '../auth/sessions';
import { safeReturnTo } from '../auth/attempts';
import { SignInError, type SignInReason } from '../auth/sign-in-error';
import type { RemoteCredentials } from '../auth/remote-credentials';
import type { Route } from './http';
import { securityHeaders } from '../static';
import { authStylesheet } from './auth-stylesheet';
import { activeBrand } from '../brand/bundle';

/** Escapes text for an HTML body or a quoted attribute. */
export function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

type AuthPageOptions = {
  principal?: Principal;
  csrf?: string;
  reason?: string;
  returnTo?: string;
};

type AuthPageKind = 'no-access' | 'signed-out' | 'error' | 'connect-failed';

// The compact logo and product name of the active brand. The mark is a separate request, so the
// pages stay free of inline images and scripts.
function brandMarkup(): string {
  return '<div class="brand"><img src="/brand/logo-mark.svg" width="28" height="28" alt=""><span>' + escapeHtml(activeBrand().manifest.productName) + '</span></div>';
}

function pageContent(page: AuthPageKind, options: AuthPageOptions) {
  let title = 'Signed out';
  let content = '<p>You are signed out.</p><a class="button primary" href="/auth/login">Sign in again</a>';
  if (page === 'no-access') {
    title = 'No access';
    const person = options.principal!;
    content =
      '<p>You are signed in as ' +
      escapeHtml(person.name) +
      ' (' +
      escapeHtml(person.verifiedEmail ?? person.username) +
      ').</p>' +
      '<p>An Admin must grant you access to this workbench.</p>' +
      (person.groupsResolved === 'failed' ? '<p>Group membership could not be resolved.</p>' : '') +
      '<form method="post" action="/auth/logout">' +
      '<input type="hidden" name="csrf" value="' +
      escapeHtml(options.csrf ?? '') +
      '">' +
      '<button class="button primary" type="submit">Sign out</button></form>';
  }
  if (page === 'error') {
    title = 'Sign-in error';
    content =
      '<p>' +
      escapeHtml(options.reason ?? 'The sign-in service is unavailable. Try again shortly.') +
      '</p><a class="button primary" href="/auth/login?returnTo=' +
      escapeHtml(encodeURIComponent(safeReturnTo(options.returnTo))) +
      '">Try again</a>';
  }
  if (page === 'connect-failed') {
    title = 'GitHub not connected';
    content = '<p>Your GitHub account could not be connected. Nothing was changed.</p><a class="button primary" href="' + escapeHtml(safeReturnTo(options.returnTo)) + '">Back to the workbench</a>';
  }
  const supportUrl = activeBrand().manifest.supportUrl;
  const support = supportUrl ? '<a href="' + escapeHtml(supportUrl) + '">Ask an administrator for access</a>' : 'Ask an administrator for access';
  content += '<p class="support">' + support + '</p>';
  return { title, content };
}

/** Wraps a title and body in the sign-in pages' document: the same head, stylesheet and card, no script. */
export function authDocument(title: string, content: string, status = 200, extraHeaders: Record<string, string> = {}) {
  const headers = securityHeaders();
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  for (const [name, value] of Object.entries(extraHeaders)) headers.set(name, value);
  return new Response(
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="color-scheme" content="light dark">' +
      '<link rel="icon" href="/brand/favicon.svg" type="image/svg+xml">' +
      '<link rel="stylesheet" href="/auth/style.css">' +
      '<link rel="stylesheet" href="/brand/brand.css"><title>' +
      title +
      ' · ' +
      escapeHtml(activeBrand().manifest.productName) +
      '</title></head><body><main>' +
      brandMarkup() +
      '<h1>' +
      title +
      '</h1>' +
      content +
      '</main></body></html>',
    { headers, status },
  );
}

/** Renders minimal authentication pages without scripts or workspace information. */
export function authPage(page: AuthPageKind, options: AuthPageOptions = {}, status = 200) {
  const { title, content } = pageContent(page, options);
  return authDocument(title, content, status);
}

/** Where the identity provider ends a workbench session after signing the person out. */
export const FRONT_CHANNEL_LOGOUT_PATH = '/auth/front-channel-logout';

/** Dependencies needed by public authentication routes. */
export type AuthRouteOptions = {
  session: (request: Request) => Promise<Session | null>;
  login: (returnTo: string, request?: Request) => Promise<Response>;
  callback: (request: Request) => Promise<Response>;
  logout: (request: Request, session: Session | null) => Promise<Response>;
  /** Ends the sessions of the provider session the request names; carries no cookie. */
  frontChannelLogout: (request: Request) => Promise<Response>;
};

/** The GitHub consent steps of the delegated-credential service. */
export type GitHubConsent = Pick<RemoteCredentials, 'startGitHub' | 'finishGitHub'>;

const gitHubConsentStep = (request: Request, url: URL) => request.method === 'GET' && /^\/auth\/github\/(start|callback)$/.test(url.pathname);

// Connect GitHub: the session that starts the consent is the only one that can complete it.
async function githubRoute(request: Request, url: URL, options: AuthRouteOptions, consent?: GitHubConsent) {
  const session = await options.session(request);
  if (!session) return options.login(url.pathname + url.search, request);
  if (url.pathname === '/auth/github/start') {
    const location = await consent?.startGitHub(session, url.searchParams.get('returnTo'));
    if (!location) return Response.json({ error: 'GitHub is not configured.' }, { status: 404 });
    return new Response(null, { status: 302, headers: { Location: location } });
  }
  const finished = await consent?.finishGitHub(session, url.searchParams);
  if (!finished) return Response.json({ error: 'GitHub is not configured.' }, { status: 404 });
  if (!finished.connected) return authPage('connect-failed', { returnTo: finished.returnTo });
  return new Response(null, { status: 302, headers: { Location: finished.returnTo } });
}

/** Routes the public pages without exposing any workspace service to their renderers. */
export function createAuthRoutes(options: AuthRouteOptions, consent?: GitHubConsent) {
  return async (request: Request): Promise<Response | null> => {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/auth/login') {
      return options.login(safeReturnTo(url.searchParams.get('returnTo')), request);
    }
    if (request.method === 'GET' && url.pathname === '/auth/callback') {
      return options.callback(request);
    }
    if (gitHubConsentStep(request, url)) return githubRoute(request, url, options, consent);
    if (request.method === 'GET' && url.pathname === '/auth/signed-out') {
      return authPage('signed-out');
    }
    if (request.method === 'GET' && url.pathname === '/auth/no-access') {
      const session = await options.session(request);
      if (!session) return options.login('/', request);
      if (!session.principal.deactivated && session.principal.grants.length) {
        return new Response(null, { status: 302, headers: { Location: '/' } });
      }
      return authPage('no-access', { principal: session.principal, csrf: session.csrf });
    }
    if (request.method === 'GET' && url.pathname === FRONT_CHANNEL_LOGOUT_PATH) {
      return options.frontChannelLogout(request);
    }
    if (request.method === 'POST' && url.pathname === '/auth/logout') {
      return options.logout(request, await options.session(request));
    }
    if (request.method === 'GET' && url.pathname === '/auth/style.css') {
      return new Response(authStylesheet(), {
        headers: { 'Content-Type': 'text/css', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    return null;
  };
}

/** Adapts authentication services to the ordinary HTTP route list. */
export function authRoutes(options: AuthRouteOptions, consent?: GitHubConsent): Route {
  const route = createAuthRoutes(options, consent);
  return (_workspace, request) => route(request);
}

/** The HTTP status of each sign-in failure page; the other reasons keep a plain page. */
const SIGN_IN_FAILURE_STATUS: Partial<Record<SignInReason, number>> = {
  'principal-not-allowed': 403,
  'attempt-invalid': 400,
  'token-invalid': 400,
  'tenant-mismatch': 400,
  'provider-unreachable': 503,
};

/** Renders only safe sign-in reasons, including failures starting from a protected page. */
export function signInErrorResponse(error: SignInError, publicUrl?: string) {
  const reasons: Record<SignInReason, string> = {
    'principal-not-allowed': 'This account is not allowed to sign in to this workbench.',
    'tenant-mismatch': 'This account belongs to a different organization. Sign in with your workbench account.',
    'attempt-invalid': 'This sign-in link expired or was already used. Sign in again.',
    'token-invalid': 'Your sign-in could not be verified. Sign in again.',
    'provider-unreachable': 'The sign-in service is unavailable. Try again shortly.',
    'provider-unsupported': 'Your sign-in service does not support this action.',
    'session-upgraded': 'Signed out after an update; sign in again.',
  };
  const response = authPage('error', { reason: reasons[error.reason], returnTo: error.returnTo }, SIGN_IN_FAILURE_STATUS[error.reason]);
  if (publicUrl) response.headers.append('Set-Cookie', sessionCookie('', publicUrl, 'auth', 0));
  return response;
}
