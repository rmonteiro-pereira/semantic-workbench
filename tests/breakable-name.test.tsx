import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { BreakableName } from '../src/shared/projects/BreakableName';

test('name separators offer breaks without splitting words or camel case', () => {
  expect(renderToStaticMarkup(<BreakableName name="QuarterlyReport.final-version_part/fiscal year.yaml" />)).toBe('QuarterlyReport.<wbr/>final-<wbr/>version_<wbr/>part/<wbr/>fiscal year.<wbr/>yaml');
});
