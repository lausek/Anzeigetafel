import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Board } from "../shared/Board";
import type { GameState, Layout, Look } from "../shared/state";
import type { Game } from "./game";
import { teamCodes } from "./teamCodes";
import { DEMO_GROUPS, DEMO_TEAMS, generatePlan } from "./tournament";
import { color, Field, Panel, radius, Segmented, Slider } from "../ui";

/**
 * The Anzeigetafel as one tile on the Live page: a preview of the running match and how the
 * board looks.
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
      <BoardPreview state={props.state} now={props.now} overlay={props.overlay} />
      <LookFields game={props.game} />
    </Panel>
  );
}

/** The board as the projector shows it, scaled down to the width it is given. */
export function BoardPreview(props: { state: GameState; now: number; overlay?: JSX.Element }) {
  return (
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
  );
}

/** How the board looks: its layout, its colors and the size of the teams and the clock. */
export function LookFields(props: { game: Game }) {
  const look = () => props.game.state().look;
  return (
    <>
      <Field label="Aufbau" as="div">
        <Segmented
          options={LAYOUT_OPTIONS}
          value={look().layout}
          onChange={(layout) => props.game.setLook({ layout })}
        />
      </Field>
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
    </>
  );
}

export const LAYOUT_OPTIONS = [
  { value: "classic", label: "Klassisch" },
  { value: "halves", label: "Hälften" },
  { value: "row", label: "Eine Zeile" },
  { value: "codes", label: "Kürzel" },
] as const satisfies readonly { value: Layout; label: string }[];

export const THEMES = [
  { value: "dark", label: "Weiß auf Schwarz" },
  { value: "light", label: "Schwarz auf Weiß" },
] as const satisfies readonly { value: Look["theme"]; label: string }[];

/**
 * A match from the demo, so the look can be judged before the project has a plan.
 * The clock stands still at the full match time.
 */
export function demoState(look: Look, durationMs: number): GameState {
  const [match, next] = generatePlan(DEMO_TEAMS, DEMO_GROUPS);
  const codes = teamCodes([match!.home, match!.away]);
  return {
    title: null,
    // Club colors of their own, so the layouts that show them can be judged too.
    home: {
      name: match!.home,
      goals: 2,
      crest: null,
      code: codes.get(match!.home)!,
      color: "#1d4f91",
    },
    away: {
      name: match!.away,
      goals: 1,
      crest: null,
      code: codes.get(match!.away)!,
      color: "#a3212b",
    },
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
