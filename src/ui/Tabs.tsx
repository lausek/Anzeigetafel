import { For } from "solid-js";
import { TextButton } from "./Button";

/**
 * Switches between views of the same place, e.g. as the heading of a panel. The active tab is
 * bright and underlined, the others muted.
 */
export function Tabs<T extends string>(props: {
  /** What the tabs switch between, for screen readers. */
  label: string;
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="tablist" aria-label={props.label} style={{ display: "flex", gap: "16px" }}>
      <For each={props.tabs}>
        {(tab) => {
          const active = () => tab.value === props.value;
          return (
            <TextButton
              role="tab"
              aria-selected={active() ? "true" : "false"}
              active={active()}
              onClick={() => props.onChange(tab.value)}
              style={{
                "font-size": "15px",
                "font-weight": 600,
                ...(active() && {
                  "text-decoration": "underline",
                  "text-underline-offset": "6px",
                }),
              }}
            >
              {tab.label}
            </TextButton>
          );
        }}
      </For>
    </div>
  );
}
