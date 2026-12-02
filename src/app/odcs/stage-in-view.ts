/** Keeps a lineage stage wholly in view on a phone, in a page and in full screen. */
import { useEffect, type RefObject } from 'react';

// The phone breakpoint of style.css and odcs.css, where a lineage stage keeps main's height and its page scrolls.
const PHONE_LAYOUT = '(max-width: 760px)';

/**
 * The touch-size bars above a lineage stage push it below the bottom of the screen and change height as the
 * lineage changes state. Each time the view or its bars change size, the nearest scrolling area moves just
 * enough to show the whole stage, so the centre card and its direct neighbours show without a scroll.
 */
export function useStageInView(view: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = view.current;
    if (!element || !matchMedia(PHONE_LAYOUT).matches) return;
    const observer = new ResizeObserver(() => element.querySelector('.lineage-stage')?.scrollIntoView({ block: 'nearest' }));
    observer.observe(element);
    for (const bar of element.querySelectorAll(':scope > .lineage-toolbar, :scope > .lineage-subbar')) observer.observe(bar);
    return () => observer.disconnect();
  }, [view]);
}
