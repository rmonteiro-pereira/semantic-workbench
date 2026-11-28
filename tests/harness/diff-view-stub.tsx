/** Stands in for the diff view in browser harnesses: the test bundler cannot load CodeMirror's highlighting. */
export function DiffView({ label }: { label: string }) {
  return <section aria-label={label} />;
}
