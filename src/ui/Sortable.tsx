import { createSignal, onCleanup, Show } from "solid-js";
import { color, radius } from "./theme";

/** How close to the scroll area's edge the pointer has to be for it to scroll while dragging. */
const EDGE_PX = 48;
/** How far the scroll area scrolls per frame at its very edge. */
const SCROLL_PX = 14;

interface Drag {
  from: number;
  /** The gap the row would be dropped into: 0 before the first row, the row count after the last. */
  slot: number;
  pointerY: number;
}

/**
 * Lets the rows of a list be reordered: drag a row by its handle, or focus the handle and press
 * the up and down arrow keys. Only long-supported browser APIs: pointer events with pointer
 * capture, so mouse, pen and touch work alike.
 *
 * Mark the list with `ref` and position it relatively, mark each row with `rowAttribute`, put a
 * `Handle` in each row and render `Indicator` and `Announcer` inside the list.
 */
export function createSortable(options: {
  /** Moves the row at `from` to `to`, its index after the move. */
  onMove: (from: number, to: number) => void;
  /** What the row at the index is called, for screen readers, e.g. "Spiel 3". */
  label: (index: number) => string;
}) {
  let list: HTMLElement | undefined;
  const [drag, setDrag] = createSignal<Drag | null>(null);
  const [announcement, setAnnouncement] = createSignal("");
  let frame = 0;
  onCleanup(() => cancelAnimationFrame(frame));

  const rows = () => (list ? [...list.querySelectorAll<HTMLElement>("[data-sortable-row]")] : []);

  /** The gap nearest to the pointer: the number of rows whose middle is above it. */
  const slotAt = (y: number) =>
    rows().filter((row) => {
      const box = row.getBoundingClientRect();
      return box.top + box.height / 2 < y;
    }).length;

  /** The index the dragged row ends up at, if it is dropped into the slot. */
  const targetOf = ({ from, slot }: Drag) => (slot > from ? slot - 1 : slot);

  const move = (from: number, to: number, focus: boolean) => {
    if (from === to) return;
    options.onMove(from, to);
    setAnnouncement(`${options.label(to)}, Position ${to + 1} von ${rows().length}`);
    // The rows render again for the new order, so the handle to focus is the one now at `to`.
    if (focus) {
      requestAnimationFrame(() =>
        list?.querySelector<HTMLElement>(`[data-sortable-handle="${to}"]`)?.focus(),
      );
    }
  };

  /** Scrolls the list's scroll area while the pointer is near its edge, and follows it. */
  const autoScroll = () => {
    const current = drag();
    const area = list && scrollParent(list);
    if (!current || !area) return;
    // The document's box spans all of it, so where it scrolls its edges are the window's.
    const box =
      area === document.scrollingElement
        ? { top: 0, bottom: window.innerHeight }
        : area.getBoundingClientRect();
    const above = box.top + EDGE_PX - current.pointerY;
    const below = current.pointerY - (box.bottom - EDGE_PX);
    const by = above > 0 ? -above : below > 0 ? below : 0;
    if (by !== 0) {
      area.scrollTop += Math.sign(by) * Math.min(SCROLL_PX, Math.abs(by) / 2);
      setDrag({ ...current, slot: slotAt(current.pointerY) });
    }
    frame = requestAnimationFrame(autoScroll);
  };

  const end = (drop: boolean) => {
    const current = drag();
    cancelAnimationFrame(frame);
    setDrag(null);
    if (drop && current) move(current.from, targetOf(current), false);
  };

  /** The grip a row is dragged by. Takes the row's index in the list. */
  function Handle(props: { index: number }) {
    return (
      <button
        type="button"
        class="ui-text-button"
        data-sortable-handle={props.index}
        aria-label={`${options.label(props.index)} verschieben`}
        title="Ziehen oder mit den Pfeiltasten verschieben"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.focus();
          setDrag({ from: props.index, slot: props.index, pointerY: e.clientY });
          frame = requestAnimationFrame(autoScroll);
        }}
        onPointerMove={(e) => {
          const current = drag();
          if (!current) return;
          setDrag({ ...current, slot: slotAt(e.clientY), pointerY: e.clientY });
        }}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && drag()) {
            end(false);
            return;
          }
          const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
          if (by === 0) return;
          e.preventDefault();
          const to = props.index + by;
          if (to >= 0 && to < rows().length) move(props.index, to, true);
        }}
        style={{
          "--ui-fg": color.muted,
          "--ui-fg-hover": color.fg,
          "--ui-focus": color.accent,
          padding: "4px 2px",
          border: 0,
          background: "none",
          "border-radius": radius.small,
          "font-size": "16px",
          "line-height": 1,
          cursor: drag() ? "grabbing" : "grab",
          // Touch drags the row instead of scrolling the page.
          "touch-action": "none",
        }}
      >
        ⠿
      </button>
    );
  }

  /** A line where the dragged row would land. */
  function Indicator() {
    const top = () => {
      const current = drag();
      if (!current || !list || targetOf(current) === current.from) return null;
      const all = rows();
      const base = list.getBoundingClientRect().top;
      const before = all[current.slot - 1]?.getBoundingClientRect();
      const after = all[current.slot]?.getBoundingClientRect();
      if (before && after) return (before.bottom + after.top) / 2 - base;
      if (after) return after.top - base - 3;
      return before ? before.bottom - base + 3 : null;
    };
    return (
      <Show when={top()}>
        {(y) => (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${y() - 1}px`,
              height: "2px",
              background: color.accent,
              "border-radius": "1px",
              "pointer-events": "none",
            }}
          />
        )}
      </Show>
    );
  }

  /** Tells screen readers where a row was moved to. */
  function Announcer() {
    return (
      <div
        aria-live="polite"
        style={{
          position: "absolute",
          width: "1px",
          height: "1px",
          overflow: "hidden",
          "clip-path": "inset(50%)",
          "white-space": "nowrap",
        }}
      >
        {announcement()}
      </div>
    );
  }

  return {
    ref: (element: HTMLElement) => {
      list = element;
    },
    /** Spread onto each row. */
    rowAttribute: { "data-sortable-row": "" } as const,
    /** Whether the row at the index is being dragged, to dim it. */
    isDragged: (index: number) => drag()?.from === index,
    Handle,
    Indicator,
    Announcer,
  };
}

/** The nearest ancestor that scrolls vertically, else the document, which scrolls the window. */
function scrollParent(element: HTMLElement): Element | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return document.scrollingElement;
}

export type Sortable = ReturnType<typeof createSortable>;
