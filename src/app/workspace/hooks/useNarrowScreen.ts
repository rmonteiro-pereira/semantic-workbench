/** Says whether the browser window is narrower than the width where the sidebar becomes a drawer. */
import { useEffect, useState } from 'react';

/** Windows narrower than this many pixels get the drawer layout. */
export const NARROW_SCREEN_PX = 1100;

/**
 * Windows narrower than this many pixels get the phone header: the file name, a save-state dot,
 * Commit and More actions. WorkspaceHeader.css names the same width in its short-window rule;
 * change both together.
 */
export const PHONE_SCREEN_PX = 651;

function useScreenQuery(condition: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(condition).matches);
  useEffect(() => {
    const query = window.matchMedia(condition);
    const update = () => setMatches(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [condition]);
  return matches;
}

/** Tracks the window width against NARROW_SCREEN_PX. */
export function useNarrowScreen() {
  return useScreenQuery(`(max-width: ${NARROW_SCREEN_PX - 1}px)`);
}

/** Tracks the window width against PHONE_SCREEN_PX. */
export function usePhoneScreen() {
  return useScreenQuery(`(max-width: ${PHONE_SCREEN_PX - 1}px)`);
}

/** Tracks the media query that enables the touch target token in style.css. */
export function useTouchTargets() {
  return useScreenQuery('(max-width: 760px), (pointer: coarse)');
}
