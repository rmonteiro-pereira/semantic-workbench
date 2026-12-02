/** Keeps a lineage stage wholly in view on a phone, in a page and in full screen. */
import { useEffect, type RefObject } from 'react';
import { PHONE_LAYOUT } from '../components/phone-layout';

// Whether part of an element shows on the screen.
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
    // A stage the reader scrolled away from is left alone. Only a scroll can take it away: a bar that grows pushes
    // the stage down without a scroll event, and the stage is then brought back.
    let scrolledAway = false;
    const noteScroll = () => {
      const stage = element.querySelector('.lineage-stage');
      scrolledAway = !!stage && !partlyOnScreen(stage);
    };
    const revealStage = () => {
      const stage = element.querySelector('.lineage-stage');
      if (stage && !scrolledAway) stage.scrollIntoView({ block: 'nearest' });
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
    // Scroll events do not bubble, so the capture phase hears the page and every panel that scrolls.
    document.addEventListener('scroll', noteScroll, { capture: true, passive: true });
    return () => {
      phone.removeEventListener('change', follow);
      document.removeEventListener('scroll', noteScroll, { capture: true });
      observer.disconnect();
    };
  }, [view]);
}
