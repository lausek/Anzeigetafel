/**
 * PROTOTYPE (branch prototype/display-modes): what the board shows, in the Anzeigetafel tile:
 * the switch between match, pause and winners, and the pause's slides.
 */
import { For, Show } from "solid-js";
import { slideIndex, slideProgress } from "../../shared/state";
import type { Game } from "../game";
import { slideLabel, type DisplayMode, type PrototypeDisplay } from "../prototypeDisplay";
import { color, Field, radius, Segmented, Stack, Switch, TextButton } from "../../ui";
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

/** Match, pause or winners. Leaving a running match asks first. */
export function DisplayModeSwitch(props: { display: PrototypeDisplay; game: Game }) {
  const show = async (mode: DisplayMode) => {
    if (mode === props.display.mode()) return;
    if (mode !== "match" && !(await mayLeaveMatch(props.game, props.display))) return;
    props.display.show(mode);
  };
  return (
    <Segmented options={MODES} value={props.display.mode()} onChange={(mode) => void show(mode)} />
  );
}

/** The pause's slides, each a button that shows it, and whether they rotate. */
export function PauseFields(props: { display: PrototypeDisplay; now: number }) {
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
  return (
    <>
      <Field label="Folien" as="div">
        <Stack gap={2}>
          <For each={d().slides()}>
            {(slide, i) => (
              <TextButton
                active={i() === current()}
                onClick={() => d().jump(i())}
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
    </>
  );
}
