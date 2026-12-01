// Every group of screens the responsive suite measures and the capture tools photograph, so a new
// tour is added in one place.
import { expect, type Page } from '@playwright/test';
import { graphScreens } from './graph-tour';
import { adminScreens } from './admin-tour';
import { revealGraphControls } from './graph-options';
import { graphControlsProblems } from './graph-paint-geometry';
import { fileTab, showSidebar } from './screen-tour';
import { editScreens } from './edit-tour';
import { dialogsTourScreens } from './dialogs-tour';
import { exportScreens } from './export-tour';
import { odcsScreens } from './odcs-tour';
import { projectDialogScreens } from './project-dialog-tour';
import { sparseScreens } from './sparse-tour';
import { tourScreens, type Screen } from './screen-tour';
// lane A imports
// end lane A imports
// lane B imports
// end lane B imports
// lane C imports
import { scmThemeScreens } from './scm-theme-tour';
// end lane C imports
// lane D imports
// end lane D imports
// lane E imports
// end lane E imports

/** Files the tours open. */
export type AllTourFiles = {
  ontology: string;
  contract: string;
  metricsModel: string;
  /** A file whose project has a mapping document; the metrics model's project by default. */
  mappedFile?: string;
  serverMode?: boolean;
};

/** A named group of screens and what the suite says about it in its check names. */
export type TourGroup = { title: string; summary: string; screens: Screen[] };

/** Lists every tour: the main tabs, edit drawers, ODCS pages and the project dialogs. */
export function tourGroups(files: AllTourFiles): TourGroup[] {
  return [
    {
      title: 'screens',
      summary: 'readable text and no overlaps',
      screens: tourScreens({ ontology: files.ontology, contract: files.contract }),
    },
    {
      title: 'edit screens',
      summary: 'readable text and no overlaps',
      screens: editScreens({
        ontology: files.ontology,
        metricsModel: files.metricsModel,
        mappedFile: files.mappedFile ?? files.metricsModel,
      }),
    },
    {
      title: 'ODCS screens',
      summary: 'readable, no overlaps, tables fit',
      screens: odcsScreens(files.contract),
    },
    {
      title: 'project dialogs',
      summary: 'readable text and no overlaps',
      screens: projectDialogScreens(files.ontology),
    },
    {
      title: 'export dialog',
      summary: 'readable text, no overlaps, contained in the window',
      screens: exportScreens(files.ontology),
    },
    {
      title: 'file dialogs',
      summary: 'readable text and no overlaps',
      screens: dialogsTourScreens(files.ontology),
    },
    {
      title: 'folder dialogs',
      summary: 'readable text and no overlaps',
      screens: sparseScreens(files.serverMode),
    },
    // lane A tours
    // end lane A tours
    // lane B tours
    // end lane B tours
    // lane C tours
    { title: 'source comparisons', summary: 'themed comparison surfaces', screens: scmThemeScreens(files.ontology) },
    // end lane C tours
    // lane D tours
    // end lane D tours
    // lane E tours
    // end lane E tours
  ];
}

/** Files for complete visual captures, including a document with real concept mappings. */
export type CaptureFiles = AllTourFiles & { mapping: string };

/** Opens the mapping graph, loading its shipped example when the tour did not seed it. */
async function showMappingGraph(page: Page, mapping: string) {
  await showSidebar(page);
  const mappedCommerce = page.getByRole('treeitem', { name: 'Mapped commerce', exact: true });
  if (mapping === 'commerce.mapping.yaml' && (await mappedCommerce.count()) === 0) {
    await page.getByRole('button', { name: 'Add project', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Load an example' }).click();
    await page.getByRole('menuitem', { name: /^Mapped commerce/ }).click();
    await expect(page.getByRole('heading', { name: mapping, exact: true })).toBeVisible();
  }
  await fileTab(mapping, 'Graph')(page);
}

/** Adds administration, mapping and full-screen views to the shared screen tours. */
export function captureScreens(files: CaptureFiles): Screen[] {
  const screens = tourGroups(files).flatMap(group => group.screens);
  const showCaptureSidebar: Screen['show'] = async page => {
    await fileTab(files.ontology, 'Overview')(page);
    await showSidebar(page);
  };
  const sidebar = screens.find(screen => screen.name === 'sidebar-projects');
  if (!sidebar) throw new Error('The capture tour has no sidebar screen.');
  sidebar.show = showCaptureSidebar;
  const fullscreen = (tab: string): Screen => ({
    name: `ontology-${tab.toLowerCase()}-fullscreen`,
    show: async page => {
      await fileTab(files.ontology, tab)(page);
      await revealGraphControls(page);
      await page.getByRole('button', { name: 'Enter full screen', exact: true }).click();
      await expect(page.locator('.canvas-row.is-fullscreen')).toBeVisible();
      await revealGraphControls(page);
      expect(await graphControlsProblems(page)).toEqual([]);
      const controls = page.getByRole('button', { name: 'Controls', exact: true });
      if (await controls.isVisible()) await controls.click();
    },
  });
  return [
    ...screens,
    { name: 'mapping-graph', show: page => showMappingGraph(page, files.mapping) },
    ...graphScreens(files.ontology).filter(screen => ['graph-model-all-areas', 'graph-model-options', 'graph-neighborhood-more'].includes(screen.name)),
    {
      ...graphScreens(files.ontology).find(screen => screen.name === 'graph-neighborhood-hover-label')!,
      name: 'ontology-neighborhood-hover-label',
    },
    {
      ...graphScreens(files.ontology).find(screen => screen.name === 'graph-neighborhood-labels')!,
      name: 'ontology-neighborhood-labels-zoomed',
    },
    fullscreen('Graph'),
    fullscreen('Neighborhood'),
    ...adminScreens(),
  ];
}
