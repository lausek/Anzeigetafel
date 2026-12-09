import type { JSX } from "@solidjs/web";
import { color } from "../../ui";

export const TABLE = {
  width: "100%",
  "border-collapse": "collapse",
  "font-size": "15px",
} as const satisfies JSX.CSSProperties;

export const CELL = { padding: "10px 16px" } as const satisfies JSX.CSSProperties;

export const STAT = {
  "padding-left": "4px",
  "padding-right": "4px",
  "text-align": "center",
  "font-variant-numeric": "tabular-nums",
} as const satisfies JSX.CSSProperties;

export const COLUMN = {
  number: {
    width: "2.5em",
    color: color.muted,
    "text-align": "right",
    "font-variant-numeric": "tabular-nums",
  },
  trend: { width: "1.5em", "padding-left": 0, "padding-right": 0 },
  time: { width: "4.5em", "font-variant-numeric": "tabular-nums" },
  score: {
    // A minimum: the column grows to fit a result with its penalties, which never wraps.
    width: "6em",
    "white-space": "nowrap",
    "text-align": "center",
    "font-weight": 700,
    "font-variant-numeric": "tabular-nums",
  },
  status: { width: "8em", color: color.muted, "white-space": "nowrap" },
  versus: { width: "1px", "padding-left": 0, "padding-right": 0, "text-align": "center" },
  action: { width: "5em", "text-align": "right" },
} as const satisfies Record<string, JSX.CSSProperties>;

/** A column heading that stays in view while the table scrolls. */
export function Th(props: { style?: JSX.CSSProperties; title?: string; children?: string }) {
  return (
    <th
      title={props.title}
      style={{
        position: "sticky",
        top: 0,
        padding: "8px 16px",
        background: color.panel,
        "border-bottom": `1px solid ${color.line}`,
        color: color.muted,
        "font-size": "13px",
        "font-weight": 500,
        "text-align": "left",
        ...props.style,
      }}
    >
      {props.children}
    </th>
  );
}
