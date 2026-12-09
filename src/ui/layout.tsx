import { Show, useContext } from "solid-js";
import { dynamic, type JSX } from "@solidjs/web";
import { color, radius } from "./theme";
import { NarrowLayout } from "./viewport";

type Box = { style?: JSX.CSSProperties; children?: JSX.Element };

/** A length: a number counts as pixels. */
type Length = number | string;

const length = (value: Length) => (typeof value === "number" ? `${value}px` : value);

/** Children below each other, `gap` apart. */
export function Stack(props: Box & { gap?: Length }) {
  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: length(props.gap ?? 16),
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}

/** Children side by side, wrapping onto the next line when they do not fit. */
export function Row(props: Box & { gap?: Length }) {
  return (
    <div
      style={{
        display: "flex",
        "flex-wrap": "wrap",
        "align-items": "center",
        gap: length(props.gap ?? 8),
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}

/**
 * A card on the page. With a `title`, it gets a heading, and `actions` sit to its right.
 * `heading` takes the title's place for anything other than text, e.g. tabs.
 * Its content is a column, `gap` apart.
 */
export function Panel(
  props: Box & {
    title?: string;
    heading?: JSX.Element;
    /** A smaller heading, for a section inside a panel. */
    sub?: boolean;
    actions?: JSX.Element;
    gap?: Length;
    /** Only the frame, for a section inside another panel. */
    plain?: boolean;
  },
) {
  return (
    <section
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: length(props.gap ?? 12),
        ...(!props.plain && {
          padding: "16px",
          background: color.panel,
          border: `1px solid ${color.line}`,
          "border-radius": radius.panel,
        }),
        ...props.style,
      }}
    >
      <Show when={props.title !== undefined || props.heading || props.actions}>
        <div
          style={{
            display: "flex",
            "align-items": "center",
            "align-self": "stretch",
            "justify-content": "space-between",
            gap: "12px",
          }}
        >
          <Show
            when={props.heading}
            fallback={
              <Heading as={props.sub ? "h3" : "h2"} size={props.sub ? "small" : "panel"}>
                {props.title}
              </Heading>
            }
          >
            {props.heading}
          </Show>
          {props.actions}
        </div>
      </Show>
      {props.children}
    </section>
  );
}

/**
 * What lays out a part of a page: its actions and its content. `Panel` is one, a page can bring
 * its own, e.g. to put the actions next to a heading of its own.
 */
export type Frame = (props: { actions?: JSX.Element; children?: JSX.Element }) => JSX.Element;

const HEADING_SIZES = {
  large: { "font-size": "24px", "font-weight": 700 },
  medium: { "font-size": "20px", "font-weight": 700 },
  panel: { "font-size": "15px", "font-weight": 600 },
  small: { "font-size": "14px", "font-weight": 600 },
} as const;

/** A heading of any level `as`, in one of the Regie's sizes. */
export function Heading(
  props: Box & { as?: "h1" | "h2" | "h3"; size?: keyof typeof HEADING_SIZES; id?: string },
) {
  const Tag = dynamic(() => props.as ?? "h2");
  return (
    <Tag
      id={props.id}
      style={{ margin: 0, ...HEADING_SIZES[props.size ?? "panel"], ...props.style }}
    >
      {props.children}
    </Tag>
  );
}

/** Secondary text: explanations, hints and notes. */
export function Muted(props: Box) {
  return (
    <p
      style={{
        margin: 0,
        color: color.muted,
        "font-size": "14px",
        "line-height": 1.5,
        ...props.style,
      }}
    >
      {props.children}
    </p>
  );
}

/** A problem the user should notice. `framed` draws a box around it, for a standing warning. */
export function Warning(props: Box & { framed?: boolean }) {
  return (
    <p
      role={props.framed ? "alert" : undefined}
      style={{
        margin: 0,
        color: color.ending,
        "font-size": "14px",
        ...(props.framed && {
          padding: "10px 14px",
          border: `1px solid ${color.ending}`,
          "border-radius": radius.control,
        }),
        ...props.style,
      }}
    >
      {props.children}
    </p>
  );
}

/**
 * The whole page: a `header` row on top, the content filling the rest and a `footer` below.
 * It fits the window, so its tiles scroll on their own, but grows with its content in a
 * `NarrowLayout`, so the page scrolls as a whole.
 */
export function Page(props: Box & { header?: JSX.Element; footer?: JSX.Element }) {
  const narrow = useContext(NarrowLayout);
  return (
    <div
      style={{
        ...(narrow() ? { "min-height": "100%" } : { height: "100%" }),
        display: "grid",
        "grid-template-rows": narrow() ? "auto 1fr auto" : "auto minmax(0, 1fr) auto",
        gap: "16px",
        padding: narrow() ? "12px" : "16px",
        background: color.bg,
        color: color.fg,
        ...props.style,
      }}
    >
      <header
        style={{
          display: "flex",
          "flex-wrap": "wrap",
          "align-items": "center",
          gap: narrow() ? "8px 16px" : "20px",
        }}
      >
        {props.header}
      </header>
      {props.children}
      <footer style={{ color: color.muted, "font-size": "13px", "text-align": "center" }}>
        {props.footer}
      </footer>
    </div>
  );
}

/**
 * Columns side by side, sized by `template`, as in CSS `grid-template-columns`. In a
 * `NarrowLayout` they go below each other, unless they `keep` side by side.
 */
export function Columns(props: Box & { template: string; gap?: Length; keep?: boolean }) {
  const narrow = useContext(NarrowLayout);
  return (
    <div
      style={{
        display: "grid",
        "grid-template-columns": narrow() && !props.keep ? "minmax(0, 1fr)" : props.template,
        gap: length(props.gap ?? 16),
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}
