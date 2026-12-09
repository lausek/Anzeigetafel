import { createContext, createSignal } from "solid-js";

/**
 * Below this width, e.g. on a phone, the Regie lays its columns below each other and lets the
 * whole page scroll instead of each tile on its own.
 */
const NARROW = "(max-width: 760px)";

/** A finger rather than a mouse, e.g. a phone or a tablet, which usually has no keyboard either. */
const TOUCH = "(pointer: coarse)";

/** Follows the media query as the window and its devices change. */
function matching(media: string) {
  const query = window.matchMedia(media);
  const [matches, setMatches] = createSignal(query.matches);
  // `addEventListener` on a media query list is long supported; `addListener` is only older.
  query.addEventListener("change", (event) => setMatches(event.matches));
  return matches;
}

/** Whether the window is narrow, e.g. a phone. Follows the window as it is resized. */
export const narrow = matching(NARROW);

/** Whether the main pointer is a finger, so there is likely no keyboard for shortcuts. */
export const touch = matching(TOUCH);

/**
 * Whether the layout pieces inside lay out for a narrow window: `Columns` below each other and
 * the `Page` growing with its content. Outside a provider they lay out for a wide one.
 */
export const NarrowLayout = createContext<() => boolean>(() => false);
