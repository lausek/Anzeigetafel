import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Board } from "../shared/Board";
import type { GameState, Look } from "../shared/state";
import type { Game } from "./game";
import { DEMO_PLAN } from "./plan";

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
    <section class="panel settings">
      <div class="panel__head">
        <h2 class="panel__title">Anzeigetafel</h2>
        <Show when={props.status}>
          <span class="muted">{props.status}</span>
        </Show>
      </div>

      <div class="preview">
        <Board state={props.state} now={props.now} />
        <Show when={props.overlay}>
          <div class="preview__overlay">{props.overlay}</div>
        </Show>
      </div>

      <div class="field">
        Farben
        <div class="segmented">
          <button
            class={{ active: look().theme === "dark" }}
            onClick={() => props.game.setLook({ theme: "dark" })}
          >
            Weiß auf Schwarz
          </button>
          <button
            class={{ active: look().theme === "light" }}
            onClick={() => props.game.setLook({ theme: "light" })}
          >
            Schwarz auf Weiß
          </button>
        </div>
      </div>

      <label class="field">
        Größe Teams und Tore
        <input
          type="range"
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().teamScale}
          onInput={(e) => props.game.setLook({ teamScale: e.currentTarget.valueAsNumber })}
        />
      </label>
      <label class="field">
        Größe Uhr
        <input
          type="range"
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().clockScale}
          onInput={(e) => props.game.setLook({ clockScale: e.currentTarget.valueAsNumber })}
        />
      </label>
    </section>
  );
}

/**
 * A match from the demo, so the look can be judged before the project has a plan.
 * The clock stands still at the full match time.
 */
export function demoState(look: Look, durationMs: number): GameState {
  const [match, next] = DEMO_PLAN;
  return {
    home: { name: match!.home, goals: 2 },
    away: { name: match!.away, goals: 1 },
    clock: { phase: "ready", durationMs, endsAt: null, remainingMs: durationMs, endingSoonMs: 0 },
    next: next!,
    look,
  };
}
