/** Provides horizontal overflow cues and scrolls selected tabs into view. */
import './ScrollStrip.css';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

// Room the selected tab keeps from the edges of the strip when it is scrolled into view.
const EDGE_CLEARANCE_PX = 8;
// How much of the visible width one click on a cue moves the strip.
const CUE_SCROLL_SHARE = 0.6;
// Strips whose partly shown tabs are hidden: a cue explains them, and a cut label adds nothing readable.
const CLIPPABLE_STRIPS = '.tabs, .odcs-tabs, .admin-nav-list';
// A tab counts as whole when it shows within one pixel of each strip edge, so a rounding sliver does not hide it.
const EDGE_SLACK = '0px 1px';
const WHOLE_TAB_SHARE = 0.999;

// A strip that is not laid out, such as the workspace tabs behind the Admin page, reports every tab as unseen;
// only a tab that has a box in a laid-out strip can be cut by its edge.
function markClippedTabs(entries: IntersectionObserverEntry[]) {
  for (const entry of entries) {
    if (!(entry.target instanceof HTMLElement)) continue;
    const laidOut = entry.rootBounds !== null && entry.boundingClientRect.width > 0;
    entry.target.dataset.scrollClipped = String(laidOut && entry.intersectionRatio < WHOLE_TAB_SHARE);
  }
}

/**
 * A cue is as wide as its touch target; when the room between the strip and the screen edge is narrower, the cue
 * is told how far to reach over the strip so that all of it stays on the screen.
 */
function setCueOverlap(cue: HTMLElement, room: number) {
  const target = Number.parseFloat(getComputedStyle(cue).width) || 0;
  cue.style.setProperty('--scroll-cue-overlap', `${Math.max(0, target - room)}px`);
}

// Native focus may leave a control partly visible; reserve the same clearance as selection.
function revealControl(strip: HTMLElement, control: HTMLElement) {
  const outer = strip.getBoundingClientRect();
  const inner = control.getBoundingClientRect();
  if (inner.left < outer.left + EDGE_CLEARANCE_PX) {
    strip.scrollLeft -= outer.left + EDGE_CLEARANCE_PX - inner.left;
  } else if (inner.right > outer.right - EDGE_CLEARANCE_PX) {
    strip.scrollLeft += inner.right - outer.right + EDGE_CLEARANCE_PX;
  }
}

/** Scroll cues follow the actual overflow; tab selection only scrolls this strip. */
export function ScrollStrip({
  className,
  selection,
  role,
  label,
  children,
}: {
  className: string;
  selection?: string;
  /** The ARIA role of the strip, for a strip that is a tab list. */
  role?: string;
  /** The accessible name of the strip, for a strip with a role. */
  label?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The cues sit beside the strip, not on top of it, so they never cover a half-shown item. Each
  // strip names itself as an anchor and its cues position themselves against that name.
  const anchorName = `--strip-${useId().replace(/\W/g, '')}`;
  const startCue = useRef<HTMLSpanElement>(null);
  const endCue = useRef<HTMLSpanElement>(null);
  const update = () => {
    const strip = ref.current;
    if (!strip || !startCue.current || !endCue.current) return;
    // Both margins are reserved while the strip scrolls at all, so a cue appearing or going away
    // does not move the items.
    strip.classList.toggle('scroll-strip-cued', strip.scrollWidth > strip.clientWidth + 1);
    startCue.current.hidden = strip.scrollLeft <= 1;
    endCue.current.hidden = strip.scrollWidth - strip.clientWidth - strip.scrollLeft <= 1;
    const frame = strip.getBoundingClientRect();
    setCueOverlap(startCue.current, frame.left);
    setCueOverlap(endCue.current, document.documentElement.clientWidth - frame.right);
  };
  const reveal = () => {
    const strip = ref.current;
    if (!strip) return;
    update();
    const selected = selection === undefined ? null : strip.querySelector<HTMLElement>('.selected');
    if (selected && strip.scrollWidth > strip.clientWidth) {
      revealControl(strip, selected);
    }
    update();
  };
  const scrollTowards = (direction: -1 | 1) => () => {
    const strip = ref.current;
    if (!strip) return;
    strip.scrollBy({ left: direction * strip.clientWidth * CUE_SCROLL_SHARE, behavior: 'smooth' });
  };
  // Observers are attached once: size changes and added or removed controls refresh the cues.
  useLayoutEffect(() => {
    const strip = ref.current!;
    let resizeFrame = 0;
    const scheduleReveal = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(reveal);
    };
    // Changing cue margins during resize delivery can resize an ancestor already measured.
    const resize = new ResizeObserver(scheduleReveal);
    // A tab can change width while the strip keeps its size, for example when the web font
    // arrives or a touch screen pads it, so each tab's outer box is watched too and the cues follow.
    // Whether a tab is cut by the strip edge comes from the browser, which reports every change in how much
    // of a tab shows, whatever moved it: a scroll, a focus, a resize or a late font.
    const visibility = new IntersectionObserver(markClippedTabs, { root: strip, rootMargin: EDGE_SLACK, threshold: [0, WHOLE_TAB_SHARE] });
    const observeTabs = () => {
      for (const tab of strip.children) resize.observe(tab, { box: 'border-box' });
      if (!strip.matches(CLIPPABLE_STRIPS)) return;
      for (const tab of strip.querySelectorAll(':scope > button, :scope > a')) visibility.observe(tab);
    };
    const mutate = new MutationObserver(() => {
      observeTabs();
      reveal();
    });
    resize.observe(strip);
    observeTabs();
    mutate.observe(strip, { childList: true, subtree: true, characterData: true });
    function revealFocused(event: FocusEvent) {
      if (!(event.target instanceof HTMLElement)) return;
      const control = event.target.closest<HTMLElement>('button, a');
      if (!control || control.parentElement !== strip) return;
      requestAnimationFrame(() => {
        revealControl(strip, control);
        update();
      });
    }
    strip.addEventListener('focusin', revealFocused);
    strip.addEventListener('scroll', update, { passive: true });
    return () => {
      resize.disconnect();
      visibility.disconnect();
      cancelAnimationFrame(resizeFrame);
      mutate.disconnect();
      strip.removeEventListener('focusin', revealFocused);
      strip.removeEventListener('scroll', update);
    };
  }, []);
  // A newly selected tab is scrolled into view.
  useLayoutEffect(reveal, [selection]);
  // The cues are for pointer users only: keyboard users reach every control by tabbing, which
  // scrolls the strip by itself.
  const strip = { anchorName } as CSSProperties;
  const cue = { positionAnchor: anchorName } as CSSProperties;
  return (
    <>
      <span ref={startCue} className="scroll-cue scroll-cue-start" style={cue} aria-hidden="true" title="Show earlier items" hidden onClick={scrollTowards(-1)}>
        <ChevronLeft size={16} />
      </span>
      <div ref={ref} className={className} style={strip} role={role} aria-label={label}>
        {children}
      </div>
      <span ref={endCue} className="scroll-cue scroll-cue-end" style={cue} aria-hidden="true" title="Show more items" hidden onClick={scrollTowards(1)}>
        <ChevronRight size={16} />
      </span>
    </>
  );
}
