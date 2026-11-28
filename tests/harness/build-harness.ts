/**
 * Bundles a browser harness for a test, with the diff view replaced by a stub.
 * Usage: bun tests/harness/build-harness.ts <entry> <outdir>
 */
import { resolve } from 'node:path';

const [entry, outdir] = process.argv.slice(2);
const stub = resolve(import.meta.dir, 'diff-view-stub.tsx');
const result = await Bun.build({
  entrypoints: [entry],
  outdir,
  target: 'browser',
  define: { 'process.env.NODE_ENV': '"development"' },
  plugins: [
    {
      name: 'diff-view-stub',
      setup(build) {
        build.onResolve({ filter: /\/scm\/DiffView$/ }, () => ({ path: stub }));
      },
    },
  ],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
