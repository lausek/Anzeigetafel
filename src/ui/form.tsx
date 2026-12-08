import { For, omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { TextButton } from "./Button";
import { color, radius } from "./theme";

/** A labelled control: the label above, the control below. */
export function Field(props: { label: string; children: JSX.Element; as?: "label" | "div" }) {
  const style: JSX.CSSProperties = {
    display: "flex",
    "flex-direction": "column",
    gap: "6px",
    "font-size": "13px",
    color: color.muted,
  };
  // A group of buttons is no single control, so it must not sit in a <label>.
  return props.as === "div" ? (
    <div style={style}>
      {props.label}
      {props.children}
    </div>
  ) : (
    <label style={style}>
      {props.label}
      {props.children}
    </label>
  );
}

/**
 * A text or number input. `bare` hides the frame until it is hovered or focused, for a value
 * that is mostly read and only sometimes edited.
 */
export function TextInput(
  props: Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "style"> & {
    bare?: boolean;
    style?: JSX.CSSProperties;
  },
) {
  const rest = omit(props, "bare", "style");
  return <input {...rest} class="ui-input" style={{ ...inputStyle(props.bare), ...props.style }} />;
}

/** A dropdown that looks like a `TextInput`, for picking one of many options. */
export function Select(
  props: Omit<JSX.SelectHTMLAttributes<HTMLSelectElement>, "style"> & {
    style?: JSX.CSSProperties;
  },
) {
  const rest = omit(props, "style");
  return <select {...rest} class="ui-input" style={{ ...inputStyle(false), ...props.style }} />;
}

function inputStyle(bare = false): JSX.CSSProperties {
  return {
    "--ui-border": bare ? "transparent" : color.line,
    "--ui-border-hover": color.line,
    "--ui-bg": bare ? "transparent" : color.bg,
    "--ui-bg-hover": color.bg,
    padding: "8px 10px",
    "border-width": "1px",
    "border-style": "solid",
    "border-radius": radius.control,
    "font-size": "15px",
    color: color.fg,
    ...(bare && { outline: "none" }),
  };
}

export function Slider(
  props: Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "type" | "style"> & {
    style?: JSX.CSSProperties;
  },
) {
  const rest = omit(props, "style");
  return <input {...rest} type="range" style={{ "accent-color": color.accent, ...props.style }} />;
}

/** Picks one of a few options, all of them in view. */
export function Segmented<T>(props: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      style={{
        display: "grid",
        "grid-auto-columns": "1fr",
        "grid-auto-flow": "column",
        padding: "3px",
        border: `1px solid ${color.line}`,
        "border-radius": radius.control,
        background: color.bg,
      }}
    >
      <For each={props.options}>
        {(option) => (
          <TextButton
            active={option.value === props.value}
            aria-pressed={option.value === props.value ? "true" : "false"}
            onClick={() => props.onChange(option.value)}
            style={{
              padding: "8px",
              "border-radius": radius.small,
              background: option.value === props.value ? color.panel2 : "transparent",
            }}
          >
            {option.label}
          </TextButton>
        )}
      </For>
    </div>
  );
}

/** Turns something on or off: a checkbox announced as a switch, with its label to the right. */
export function Switch(props: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const cursor = () => (props.disabled ? "default" : "pointer");
  return (
    <label
      style={{
        display: "inline-flex",
        "align-items": "center",
        gap: "6px",
        "font-size": "14px",
        color: color.muted,
        cursor: cursor(),
        opacity: props.disabled ? 0.5 : 1,
      }}
    >
      <input
        type="checkbox"
        role="switch"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.currentTarget.checked)}
        style={{ "accent-color": color.accent, margin: 0, cursor: cursor() }}
      />
      {props.label}
    </label>
  );
}
