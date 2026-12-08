import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { color, radius } from "./theme";

type ButtonAttributes = Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, "style"> & {
  style?: JSX.CSSProperties;
};

const VARIANTS = {
  default: { bg: color.panel2, hover: color.panel2Hover, border: color.line, fg: undefined },
  ghost: { bg: "transparent", hover: color.panel2Hover, border: color.line, fg: undefined },
  start: { bg: color.accent, hover: color.accentHover, border: color.accent, fg: color.accentFg },
  pause: { bg: color.pause, hover: color.pauseHover, border: color.pause, fg: color.pauseFg },
  danger: { bg: color.ending, hover: color.endingHover, border: color.ending, fg: color.white },
  goal: { bg: color.fg, hover: color.white, border: color.fg, fg: color.bg },
} as const;

const SIZES = {
  /**
   * For a panel's header: it takes no more height than the title (18px), so the header is no
   * taller than one without buttons. The button itself is 26px tall and reaches 4px into the
   * panel's padding above and below.
   */
  inline: {
    padding: "3px 12px",
    margin: "-4px 0",
    "font-size": "14px",
    "line-height": "18px",
    "font-weight": 500,
  },
  small: { padding: "5px 12px", "font-size": "14px", "font-weight": 500 },
  medium: { padding: "9px 16px", "font-weight": 600 },
  big: { padding: "14px 26px", "font-size": "18px", "font-weight": 600 },
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

/** The Regie's button. `style` is laid over the variant's look, e.g. for a wider button. */
export function Button(
  props: ButtonAttributes & { variant?: ButtonVariant; size?: keyof typeof SIZES },
) {
  const rest = omit(props, "variant", "size", "style");
  const variant = () => VARIANTS[props.variant ?? "default"];
  return (
    <button
      {...rest}
      class="ui-button"
      style={{
        "--ui-bg": variant().bg,
        "--ui-bg-hover": variant().hover,
        "--ui-focus": color.accent,
        border: `1px solid ${variant().border}`,
        "border-radius": radius.control,
        color: variant().fg,
        transition: "background 0.15s, transform 0.05s",
        ...SIZES[props.size ?? "medium"],
        ...props.style,
      }}
    />
  );
}

/**
 * A button that looks like text: muted, and bright on hover or when `active`.
 * `underline` makes it a link, as in tables and lists.
 */
export function TextButton(props: ButtonAttributes & { active?: boolean; underline?: boolean }) {
  const rest = omit(props, "active", "underline", "style");
  return (
    <button
      {...rest}
      class="ui-text-button"
      style={{
        "--ui-fg": props.active ? color.fg : color.muted,
        "--ui-fg-hover": color.fg,
        "--ui-focus": color.accent,
        padding: 0,
        border: 0,
        background: "none",
        ...(props.underline && {
          "font-size": "14px",
          "text-decoration": "underline",
          "text-underline-offset": "3px",
        }),
        ...props.style,
      }}
    />
  );
}

/**
 * A ✕ that removes the thing in its row, the same everywhere in the Regie. `label` says what it
 * removes, for screen readers and on hover; `title` replaces the hover text, e.g. to say why the
 * button is disabled.
 */
export function RemoveButton(props: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  style?: JSX.CSSProperties;
}) {
  return (
    <TextButton
      aria-label={props.label}
      title={props.title ?? props.label}
      disabled={props.disabled}
      onClick={() => props.onClick()}
      style={{ padding: "4px 6px", ...props.style }}
    >
      ✕
    </TextButton>
  );
}
