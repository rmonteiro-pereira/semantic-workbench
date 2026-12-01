import { Fragment } from 'react';

/** Writes a dotted, dashed or snake_case name with a line-break chance after each `.`, `-` and `_`,
    so a long name wraps at its seams instead of mid-word; the text itself is unchanged. */
export function BreakableName({ text }: { text: string }) {
  const parts = text.split(/(?<=[._-])/u);
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part}
          {/[._-]$/u.test(part) && <wbr />}
        </Fragment>
      ))}
    </>
  );
}
