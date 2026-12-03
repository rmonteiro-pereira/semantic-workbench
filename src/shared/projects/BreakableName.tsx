import { Fragment } from 'react';

/** Offers line breaks after name separators while preserving words and source text. */
export function BreakableName({ name }: { name: string }) {
  return name.split(/(?<=[.\-_/])/u).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}
