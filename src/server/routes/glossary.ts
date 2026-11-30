import { requestReader } from '../auth/request-scope';
import { BadRequestError } from '../projects/errors';
import { createGlossary, type GlossaryCursor } from '../projects/glossary';
import { assertSlug } from '../projects/paths';
import type { Route } from './http';

const SEARCH = '/api/glossary/search';
const TERMS = '/api/glossary/terms';
const PAGE_SIZE = 50;

function readLimit(value: string | null): number {
  if (value === null) return PAGE_SIZE;
  if (!/^[1-9][0-9]{0,2}$/.test(value) || Number(value) > 100) throw new BadRequestError('Glossary limit must be an integer from 1 to 100.');
  return Number(value);
}

function readCursor(value: string | null): GlossaryCursor | undefined {
  if (value === null) return undefined;
  const invalid = () => new BadRequestError('Invalid or expired glossary cursor.');
  if (value.length > 8192 || !/^[\w-]+$/.test(value)) throw invalid();
  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw invalid();
    throw error;
  }
  if (!Array.isArray(data) || data.length !== 4) throw invalid();
  const [project, file, hash, ordinal] = data;
  if (typeof project !== 'string' || typeof file !== 'string' || typeof hash !== 'string' || typeof ordinal !== 'number' || !Number.isSafeInteger(ordinal) || ordinal < 0) throw invalid();
  return [project, file, hash, ordinal];
}

/** Serves search and alphabetical pages from the caller's file index. */
export const glossaryRoutes: Route = (workspace, request, url) => {
  if (request.method !== 'GET' || (url.pathname !== SEARCH && url.pathname !== TERMS)) return null;
  const parameters = url.searchParams;
  const project = parameters.has('project') ? assertSlug(parameters.get('project')) : undefined;
  const reader = requestReader(request);
  const headers = { 'Cache-Control': 'no-store' };
  if (url.pathname === SEARCH) {
    const query = parameters.get('q')?.trim();
    if (!query || query.length > 256) throw new BadRequestError('Glossary query must contain 1 to 256 characters.');
    const limit = readLimit(parameters.get('limit'));
    return Response.json(createGlossary(workspace, reader, project).search(query, limit), { headers });
  }

  const cursor = readCursor(parameters.get('cursor'));
  const { terms, next } = createGlossary(workspace, reader, project).list(PAGE_SIZE, cursor);
  return Response.json({ terms, cursor: next && Buffer.from(JSON.stringify(next)).toString('base64url') }, { headers });
};
