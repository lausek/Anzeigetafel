import { createSignal, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { color, radius } from "./theme";

/**
 * A short hint below its child, shown on hover and on keyboard focus, in place of the browser's
 * slow `title`. It lines up with the child's right edge, for icons in a panel's corner. The hint is
 * for the eye only: give the child an `aria-label` that says the same.
 */
export function Tooltip(props: { text: string; children: JSX.Element }) {
  const [open, setOpen] = createSignal(false);
  return (
    <span
      style={{ position: "relative", display: "inline-flex" }}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocusIn={(e) => setOpen((e.target as Element).matches(":focus-visible"))}
      onFocusOut={() => setOpen(false)}
      onClick={() => setOpen(false)}
    >
      {props.children}
      <Show when={open()}>
        <span
          role="presentation"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: "-6px",
            "z-index": 10,
            padding: "6px 10px",
            background: color.panel2,
            border: `1px solid ${color.line}`,
            "border-radius": radius.small,
            color: color.fg,
            "font-size": "13px",
            "font-weight": 500,
            "white-space": "nowrap",
            "box-shadow": "0 4px 12px rgb(0 0 0 / 0.35)",
            "pointer-events": "none",
          }}
        >
          {props.text}
        </span>
      </Show>
    </span>
  );
}
