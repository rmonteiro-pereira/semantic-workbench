// Checks the Glossary page in the running app against an isolated workspace.
// It first runs a real search over a real project file, and Open brings that file up in the Catalog.
// The glossary routes are then answered from a fixed set of terms, the ones the approved mock draws.
// With them it checks that a late "Show more terms" answer never replaces a newer filter.
// It checks that a term whose file is gone shows an alert.
// It checks that nothing is cut or scrolls sideways in the search, A to Z and no-results states, at 1440, 768 and 390 px, light and dark.
// Screenshots go to the folder this script prints.
import { chromium, expect, type Page, type Route } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GlossaryEntry } from '../src/app/glossary/api';
import { THEME_STORAGE_KEY } from '../src/app/theme/theme-preference';
import { foldText } from '../src/shared/glossary/fold';
import { appUrl } from './helpers/base-url';
import { clippedTextProblems, sidewaysOverflowProblems } from './helpers/clipped-text';
import { routeApi, startIsolatedApi } from './helpers/isolated-api';
import { showSidebar } from './helpers/screen-tour';
import { screenshotPath } from './helpers/screenshots';

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];
const WIDTHS = [1440, 768, 390];
const SEARCH_TEXT = 'receita liquida';
const NOTHING_TEXT = 'receita diferida';
const folder = process.env.SW_SCREENSHOT_DIR ?? mkdtempSync(join(tmpdir(), 'glossary-screens-'));
console.log(`Screenshots: ${folder}`);

const FINANCE_ONTOLOGY = [
  'name: Finance',
  'ontology:',
  '  - concept: Receita líquida',
  '    type: EntityType',
  '    description: Receita bruta menos devoluções, descontos comerciais e impostos sobre vendas.',
  '',
].join('\n');

const api = await startIsolatedApi();
const finance = await api.ws.createProject('finance');
await api.ws.createProject('sales');
await api.ws.createProject('units');
writeFileSync(join(api.root, 'projects', finance.slug, 'finance.ontology.yaml'), FINANCE_ONTOLOGY);
await api.ws.rescan(finance.slug);

/** A term as the glossary routes return it, with the defaults the fixed set shares. */
function term(fields: Partial<GlossaryEntry> & Pick<GlossaryEntry, 'name' | 'kind' | 'project' | 'file' | 'definition'>): GlossaryEntry {
  return { status: null, labels: [], synonyms: [], address: `sw1:${fields.name}`, ...fields };
}

// The same terms the approved mock draws, so its screenshots and these pair up.
const TERMS: GlossaryEntry[] = [
  term({
    name: 'Receita líquida',
    kind: 'Metric',
    status: 'approved',
    project: 'finance',
    file: 'finance.semantic.yaml',
    definition: 'Receita bruta menos devoluções, descontos comerciais e impostos sobre vendas.',
    synonyms: ['net revenue', 'receita operacional líquida'],
  }),
  term({
    name: 'Receita bruta',
    kind: 'Metric',
    status: 'approved',
    project: 'finance',
    file: 'finance.semantic.yaml',
    definition: 'Total faturado nas notas fiscais de venda, antes de qualquer dedução.',
    synonyms: ['gross revenue'],
  }),
  term({
    name: 'Revenue',
    kind: 'OWL class',
    project: 'units',
    file: 'units.skos.ttl',
    definition: 'Income from the sale of goods and services in the normal course of business.',
    synonyms: ['turnover'],
    labels: ['Receita'],
  }),
  term({
    name: 'Margem líquida',
    kind: 'Metric',
    status: 'proposed',
    project: 'finance',
    file: 'finance.semantic.yaml',
    definition: 'Lucro líquido dividido pela receita líquida do mesmo período.',
    synonyms: ['net margin'],
  }),
  term({ name: 'net_amount', kind: 'Property', project: 'sales', file: 'orders.odcs.yaml', definition: 'Valor do pedido depois dos descontos, base do cálculo da receita líquida.' }),
  term({
    name: 'Devolução',
    kind: 'Concept',
    status: 'proposed',
    project: 'finance',
    file: 'finance.ontology.yaml',
    definition: 'Mercadoria vendida que o cliente devolve, total ou parcialmente, com estorno do valor.',
    synonyms: ['return', 'estorno de venda'],
  }),
  term({
    name: 'Desconto comercial',
    kind: 'Concept',
    status: 'approved',
    project: 'finance',
    file: 'finance.ontology.yaml',
    definition: 'Redução de preço concedida na negociação e destacada na nota fiscal.',
    synonyms: ['trade discount'],
  }),
  term({
    name: 'Cliente',
    kind: 'Concept',
    status: 'approved',
    project: 'sales',
    file: 'sales.ontology.yaml',
    definition: 'Pessoa ou empresa que compra da organização e tem cadastro ativo.',
    synonyms: ['customer', 'comprador'],
  }),
  term({ name: 'orders', kind: 'Dataset', project: 'sales', file: 'sales.semantic.yaml', definition: 'Um registro por pedido confirmado, com cliente, data e valores.' }),
  term({
    name: 'Imposto sobre vendas',
    kind: 'Concept',
    status: 'deprecated',
    project: 'finance',
    file: 'finance.ontology.yaml',
    definition: 'Tributos que incidem sobre a venda. Substituído por Tributo sobre receita.',
    synonyms: ['sales tax'],
  }),
  term({
    name: 'Tributo sobre receita',
    kind: 'Concept',
    status: 'approved',
    project: 'finance',
    file: 'finance.ontology.yaml',
    definition: 'Tributos calculados sobre a receita bruta, como PIS e COFINS, deduzidos para chegar à receita líquida.',
    synonyms: ['tax on revenue'],
  }),
  term({ name: 'Quilograma', kind: 'Concept', project: 'units', file: 'units.skos.ttl', definition: 'Unidade de massa do Sistema Internacional.', synonyms: ['kg'], labels: ['Kilogram'] }),
];
const UNITS_PROVIDER = { project: 'units', name: 'Units', ontology: 'units.skos.ttl', version: 'a'.repeat(40), concepts: ['Revenue'] };

/** How the fixed glossary answers: which terms, and whether a "Show more" page arrives late. */
type FixedGlossary = { terms: GlossaryEntry[]; pageSize: number; moreDelayMs: number };

const searchable = (entry: GlossaryEntry) => foldText([entry.name, entry.definition, ...entry.labels, ...entry.synonyms].join(' '));

function searchAnswer(terms: GlossaryEntry[], text: string): GlossaryEntry[] {
  const words = foldText(text).split(/\s+/).filter(Boolean);
  const hits = terms.filter(entry => words.every(word => searchable(entry).includes(word)));
  const exact = (entry: GlossaryEntry) => Number(foldText(entry.name) === foldText(text));
  return hits.sort((first, second) => exact(second) - exact(first));
}

function pageAnswer(terms: GlossaryEntry[], url: URL, pageSize: number) {
  const kind = url.searchParams.get('kind');
  const sorted = terms.filter(entry => !kind || entry.kind === kind).sort((first, second) => foldText(first.name).localeCompare(foldText(second.name)));
  const start = Number(url.searchParams.get('cursor') ?? 0);
  const end = start + pageSize;
  return {
    terms: sorted.slice(start, end),
    cursor: end < sorted.length ? String(end) : null,
    total: sorted.length,
    letters: [...new Set(sorted.map(entry => foldText(entry.name)[0]))],
    kinds: [...new Set(terms.map(entry => entry.kind))].sort(),
    statuses: [...new Set(terms.flatMap(entry => (entry.status ? [entry.status] : [])))].sort(),
  };
}

/** Answers the glossary and provider routes from the fixed set; everything else goes to the isolated API. */
async function answerFixed(route: Route, fixed: FixedGlossary): Promise<boolean> {
  const url = new URL(route.request().url());
  if (url.pathname === '/api/mesh/providers') {
    await route.fulfill({ json: { providers: [UNITS_PROVIDER], cursor: null } });
    return true;
  }
  if (url.pathname === '/api/glossary/search') {
    await route.fulfill({ json: { terms: searchAnswer(fixed.terms, url.searchParams.get('q') ?? '') } });
    return true;
  }
  if (url.pathname !== '/api/glossary/terms') return false;
  if (url.searchParams.has('cursor')) await new Promise(resolve => setTimeout(resolve, fixed.moreDelayMs));
  await route.fulfill({ json: pageAnswer(fixed.terms, url, fixed.pageSize) }).catch(() => undefined);
  return true;
}

const browser = await chromium.launch();
const errors: string[] = [];
let passed = 0;

async function check(name: string, run: () => Promise<void>) {
  await run();
  passed++;
  console.log('PASS', name);
}

async function openGlossaryPage(width: number, height: number, theme: Theme, fixed?: FixedGlossary): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme });
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [THEME_STORAGE_KEY, theme]);
  await routeApi(page, api, fixed ? route => answerFixed(route, fixed) : undefined);
  await page.goto(appUrl());
  await showSidebar(page);
  await page.locator('.workspace-sidebar').getByRole('button', { name: 'Glossary', exact: true }).click();
  await expect(page.locator('.glossary-page')).toBeVisible();
  return page;
}

async function expectWhole(page: Page, label: string) {
  for (const scope of ['.glossary-page', 'header.workspace-header']) {
    expect(await clippedTextProblems(page, scope), `${label}: cut text in ${scope}`).toEqual([]);
    expect(await sidewaysOverflowProblems(page, scope), `${label}: sideways overflow in ${scope}`).toEqual([]);
  }
}

/** Grows the window until the page's own scroll box holds everything, so one screenshot shows the whole list. */
async function fitWholeList(page: Page, width: number) {
  const extra = await page.locator('.glossary-body').evaluate(body => body.scrollHeight - body.clientHeight);
  if (extra > 0) await page.setViewportSize({ width, height: (page.viewportSize()?.height ?? 0) + extra });
}

async function captureWhole(page: Page, name: string, width: number) {
  await fitWholeList(page, width);
  await expectWhole(page, name);
  await page.screenshot({ path: screenshotPath(join(folder, `${name}.png`)) });
}

const fixedSet = (): FixedGlossary => ({ terms: TERMS, pageSize: 50, moreDelayMs: 0 });

try {
  await check('a real search finds a term in a project file, and Open shows that file in the Catalog', async () => {
    const page = await openGlossaryPage(1440, 860, 'light');
    await page.getByLabel('Search the glossary').fill(SEARCH_TEXT);
    const row = page.locator('.glossary-term').filter({ hasText: 'Receita líquida' });
    await expect(row).toBeVisible();
    await expect(row.locator('.glossary-chip.exact')).toHaveText('Exact name');
    await row.getByRole('button', { name: 'Open Receita líquida in finance.ontology.yaml' }).click();
    await expect(page.locator('.glossary-page')).toBeHidden();
    await expect(page.locator('header.workspace-header')).toContainText('finance.ontology.yaml');
    await page.close();
  });

  await check('a late "Show more terms" answer never replaces the list of a newer filter', async () => {
    const page = await openGlossaryPage(1440, 860, 'light', { terms: TERMS, pageSize: 3, moreDelayMs: 1500 });
    await page.getByRole('button', { name: 'Show more terms' }).click();
    await expect(page.getByRole('button', { name: 'Loading more terms' })).toBeDisabled();
    await page.getByLabel('Kind').selectOption('Dataset');
    await expect(page.locator('.glossary-term')).toHaveCount(1);
    await page.waitForTimeout(2000);
    await expect(page.locator('.glossary-term')).toHaveCount(1);
    await expect(page.locator('.glossary-term-name')).toHaveText(['orders']);
    await page.close();
  });

  await check('Open on a term whose file is gone explains it in an alert', async () => {
    const gone = term({ name: 'Ativo', kind: 'Concept', project: 'finance', file: 'gone.ontology.yaml', definition: 'A term whose file was deleted.' });
    const page = await openGlossaryPage(1440, 860, 'light', { terms: [gone], pageSize: 50, moreDelayMs: 0 });
    await page.getByRole('button', { name: 'Open Ativo in gone.ontology.yaml' }).click();
    await expect(page.locator('.glossary-page').getByRole('alert')).toHaveText('gone.ontology.yaml is no longer in finance. The glossary will catch up on its next read.');
    await expect(page.locator('.glossary-page')).toBeVisible();
    await page.close();
  });

  for (const width of WIDTHS) {
    for (const theme of THEMES) {
      await check(`${width} px ${theme}: search, A to Z and no results show every text whole`, async () => {
        const page = await openGlossaryPage(width, 860, theme, fixedSet());
        await expect(page.locator('.glossary-count')).toHaveText('12 terms, A to Z');
        await captureWhole(page, `az-${theme}-${width}`, width);
        await page.setViewportSize({ width, height: 860 });
        await page.getByLabel('Search the glossary').fill(SEARCH_TEXT);
        await expect(page.locator('.glossary-count')).toHaveText('4 terms match');
        await captureWhole(page, `search-${theme}-${width}`, width);
        await page.setViewportSize({ width, height: 860 });
        await page.getByLabel('Search the glossary').fill(NOTHING_TEXT);
        await expect(page.getByText(`No term matches “${NOTHING_TEXT}”`)).toBeVisible();
        await captureWhole(page, `none-${theme}-${width}`, width);
        await page.close();
      });
    }
  }
  expect(errors, 'page errors').toEqual([]);
  console.log(`Glossary browser check passed: ${passed} checks.`);
} finally {
  await browser.close();
  await api.stop();
}
