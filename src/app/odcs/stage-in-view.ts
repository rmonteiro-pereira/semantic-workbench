/** Keeps a lineage stage wholly in view on a phone, in a page and in full screen. */
import { useEffect, type RefObject } from 'react';
import { PHONE_LAYOUT } from '../components/phone-layout';

// Whether part of an element shows on the screen; a stage the reader has scrolled away from is left alone.
function partlyOnScreen(element: Element) {
  const box = element.getBoundingClientRect();
  return box.bottom > 0 && box.top < innerHeight;
}

/**
 * The touch-size bars above a lineage stage push it below the bottom of the screen and change height as the
 * lineage changes state. Each time the view or its bars change size, the nearest scrolling area moves just
 * enough to show the whole stage, so the centre card and its direct neighbours show without a scroll. It
 * watches only while the window has the phone layout, and starts or stops when the window crosses it.
 */
export function useStageInView(view: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = view.current;
    if (!element) return;
    const phone = matchMedia(PHONE_LAYOUT);
    const revealStage = () => {
      const stage = element.querySelector('.lineage-stage');
      if (stage && partlyOnScreen(stage)) stage.scrollIntoView({ block: 'nearest' });
    };
    const observer = new ResizeObserver(revealStage);
    const follow = () => {
      observer.disconnect();
      if (!phone.matches) return;
      observer.observe(element);
      for (const bar of element.querySelectorAll(':scope > .lineage-toolbar, :scope > .lineage-subbar')) observer.observe(bar);
    };
    follow();
    phone.addEventListener('change', follow);
    return () => {
      phone.removeEventListener('change', follow);
      observer.disconnect();
    };
  }, [view]);
}
