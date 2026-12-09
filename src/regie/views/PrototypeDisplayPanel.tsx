/**
 * PROTOTYPE (branch prototype/display-modes): the Regie's control of what the board shows, and
 * the floating bar that switches between the pause designs (`?variant=A|B|C`).
 */
import { For, onSettled, Show } from "solid-js";
import { slideIndex, slideProgress } from "../../shared/state";
import type { Game } from "../game";
import {
  PROTOTYPE_VARIANTS,
  slideLabel,
  type DisplayMode,
  type PrototypeDisplay,
} from "../prototypeDisplay";
import { color, Field, Panel, radius, Segmented, Stack, TextButton } from "../../ui";
import { confirmDialog } from "./Dialog";

const MODES: { value: DisplayMode; label: string }[] = [
  { value: "match", label: "Spiel" },
  { value: "pause", label: "Pause" },
  { value: "winners", label: "Sieger" },
];

const INTERVALS = [
  { value: 6_000, label: "6 s" },
  { value: 10_000, label: "10 s" },
  { value: 15_000, label: "15 s" },
];

/** Asks first when the board would leave a running match. */
async function mayLeaveMatch(game: Game, display: PrototypeDisplay): Promise<boolean> {
  if (display.mode() !== "match" || game.clock().phase !== "running") return true;
  return confirmDialog({
    title: "Das Spiel läuft noch",
    message: "Die Anzeigetafel zeigt dann nicht mehr Spielstand und Uhr. Die Uhr läuft weiter.",
    confirmLabel: "Trotzdem umschalten",
  });
}

export function PrototypeDisplayPanel(props: {
  display: PrototypeDisplay;
  game: Game;
  now: number;
}) {
  const d = () => props.display;
  const pause = () => {
    const shown = d().display();
    return shown.mode === "pause" ? shown : undefined;
  };
  const current = () => {
    const shown = pause();
    return shown ? slideIndex(shown, props.now) : -1;
  };
  const progress = () => {
    const shown = pause();
    return shown ? slideProgress(shown, props.now) : 0;
  };

  const show = async (mode: DisplayMode) => {
    if (mode === d().mode()) return;
    if (mode !== "match" && !(await mayLeaveMatch(props.game, d()))) return;
    d().show(mode);
  };
  const jump = async (index: number) => {
    if (!(await mayLeaveMatch(props.game, d()))) return;
    d().jump(index);
  };

  return (
    <Panel title="Anzeige" gap={14}>
      <Segmented options={MODES} value={d().mode()} onChange={(mode) => void show(mode)} />
      {/* The slides are always listed: a click on one jumps straight to it, from any mode. */}
      <Field label="Folien in der Pause" as="div">
        <Stack gap={2}>
          <For each={d().slides()}>
            {(slide, i) => (
              <TextButton
                active={i() === current()}
                onClick={() => void jump(i())}
                style={{
                  position: "relative",
                  overflow: "hidden",
                  "text-align": "left",
                  padding: "8px 10px",
                  "border-radius": radius.small,
                  background: i() === current() ? color.panel2 : "transparent",
                }}
              >
                <Show when={i() === current()}>
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      bottom: 0,
                      height: "2px",
                      width: `${progress() * 100}%`,
                      background: color.muted,
                    }}
                  />
                </Show>
                {slideLabel(slide)}
              </TextButton>
            )}
          </For>
        </Stack>
      </Field>
      <Field label="Wechsel alle" as="div">
        <Segmented
          options={INTERVALS}
          value={d().intervalMs()}
          onChange={(ms) => d().setIntervalMs(ms)}
        />
      </Field>
    </Panel>
  );
}

/** The prototype's bar at the foot of the page: ← A (Folien) →. Dev server only. */
export function PrototypeSwitcher(props: { display: PrototypeDisplay }) {
  const keys = PROTOTYPE_VARIANTS.map((v) => v.key);
  const step = (delta: number) => {
    const at = keys.indexOf(props.display.variant());
    props.display.setVariant(keys[(at + delta + keys.length) % keys.length]!);
  };
  onSettled(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      )
        return;
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const name = () => PROTOTYPE_VARIANTS.find((v) => v.key === props.display.variant())?.name;
  const arrow = {
    background: "transparent",
    border: "none",
    color: "#111",
    "font-size": "18px",
    cursor: "pointer",
    padding: "0 6px",
  } as const;
  return (
    <Show when={import.meta.env.DEV}>
      <div
        style={{
          position: "fixed",
          left: "50%",
          bottom: "16px",
          transform: "translateX(-50%)",
          "z-index": 1000,
          display: "flex",
          "align-items": "center",
          gap: "8px",
          padding: "6px 10px",
          background: "#ffe14d",
          color: "#111",
          "border-radius": "999px",
          "box-shadow": "0 4px 16px rgb(0 0 0 / 0.4)",
          "font-size": "14px",
          "font-weight": 600,
        }}
      >
        <button style={arrow} onClick={() => step(-1)}>
          ←
        </button>
        <span>
          Pause-Design {props.display.variant()} ({name()})
        </span>
        <button style={arrow} onClick={() => step(1)}>
          →
        </button>
      </div>
    </Show>
  );
}
