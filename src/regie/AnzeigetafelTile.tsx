import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Board } from "../shared/Board";
import type { GameState, Look } from "../shared/state";
import type { Game } from "./game";
import { DEMO_GROUPS, DEMO_TEAMS, generatePlan } from "./tournament";
import { color, Field, Panel, radius, Segmented, Slider } from "../ui";

/**
 * The Anzeigetafel as one tile: a preview of the board and how it looks. On the Live page it
 * previews the running match, in the Einstellungen a match from the demo.
 */
export function AnzeigetafelTile(props: {
  game: Game;
  /** What the preview shows. */
  state: GameState;
  now: number;
  /** A short note next to the title, e.g. whether the Anzeigetafel is open. */
  status?: string;
  /** Laid over the preview, e.g. a button to open the Anzeigetafel. */
  overlay?: JSX.Element;
}) {
  const look = () => props.game.state().look;
  return (
    <Panel
      title="Anzeigetafel"
      gap={14}
      actions={
        <Show when={props.status}>
          <span style={{ color: color.muted, "font-size": "14px" }}>{props.status}</span>
        </Show>
      }
    >
      <div
        style={{
          position: "relative",
          "aspect-ratio": "16 / 9",
          border: `1px solid ${color.line}`,
          "border-radius": radius.small,
          overflow: "hidden",
        }}
      >
        <Board state={props.state} now={props.now} />
        <Show when={props.overlay}>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              "place-items": "center",
              background: "rgb(15 18 23 / 0.7)",
            }}
          >
            {props.overlay}
          </div>
        </Show>
      </div>

      <Field label="Farben" as="div">
        <Segmented
          options={THEMES}
          value={look().theme}
          onChange={(theme) => props.game.setLook({ theme })}
        />
      </Field>
      <Field label="Größe Teams und Tore">
        <Slider
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().teamScale}
          onInput={(e) => props.game.setLook({ teamScale: e.currentTarget.valueAsNumber })}
        />
      </Field>
      <Field label="Größe Uhr">
        <Slider
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().clockScale}
          onInput={(e) => props.game.setLook({ clockScale: e.currentTarget.valueAsNumber })}
        />
      </Field>
    </Panel>
  );
}

const THEMES = [
  { value: "dark", label: "Weiß auf Schwarz" },
  { value: "light", label: "Schwarz auf Weiß" },
] as const satisfies readonly { value: Look["theme"]; label: string }[];

/**
 * A match from the demo, so the look can be judged before the project has a plan.
 * The clock stands still at the full match time.
 */
export function demoState(look: Look, durationMs: number): GameState {
  const [match, next] = generatePlan(DEMO_TEAMS, DEMO_GROUPS);
  return {
    title: null,
    home: { name: match!.home, goals: 2, crest: null },
    away: { name: match!.away, goals: 1, crest: null },
    penalties: null,
    clock: {
      phase: "ready",
      durationMs,
      endsAt: null,
      remainingMs: durationMs,
      endingSoonMs: 0,
      overtime: false,
    },
    next: { home: next!.home, away: next!.away },
    look,
  };
}
