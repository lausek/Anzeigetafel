/**
 * PROTOTYPE (branch prototype/display-modes): the Regie's control of what the board shows.
 */
import { For, Show } from "solid-js";
import { slideIndex, slideProgress } from "../../shared/state";
import type { Game } from "../game";
import { slideLabel, type DisplayMode, type PrototypeDisplay } from "../prototypeDisplay";
import { color, Field, Panel, radius, Segmented, Stack, Switch, TextButton } from "../../ui";
import { confirmDialog } from "./Dialog";

const MODES: { value: DisplayMode; label: string }[] = [
  { value: "match", label: "Spiel" },
  { value: "pause", label: "Pause" },
  { value: "winners", label: "Sieger" },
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
      {/*
       * The pause's settings, faded while the board shows something else. They still work: a
       * click on a slide shows the pause with it.
       */}
      <Stack gap={14} style={{ opacity: pause() ? 1 : 0.4, transition: "opacity 0.2s" }}>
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
                  <Show when={i() === current() && d().rotating()}>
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
        <Switch
          label="Folien alle 10 Sekunden wechseln"
          checked={d().rotating()}
          onChange={(on) => d().setRotating(on)}
        />
      </Stack>
    </Panel>
  );
}
