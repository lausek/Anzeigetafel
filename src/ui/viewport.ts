import { createSignal } from "solid-js";

/**
 * Below this width, e.g. on a phone, the Regie lays its columns below each other and lets the
 * whole page scroll instead of each tile on its own.
 */
const NARROW = "(max-width: 760px)";

const query = window.matchMedia(NARROW);
const [isNarrow, setNarrow] = createSignal(query.matches);
// `addEventListener` on a media query list is long supported; `addListener` is only older.
query.addEventListener("change", (event) => setNarrow(event.matches));

/** Whether the window is narrow, e.g. a phone. Follows the window as it is resized. */
export const narrow = isNarrow;
