import { createMemo, Show } from "solid-js";
import { formatClock, isEndingSoon, remainingMs, type GameState } from "./state";
import "./board.css";

/**
 * The scoreboard itself. The Anzeigetafel renders it fullscreen, the Regie renders it as a
 * live preview. It sizes itself in container units, so it fits any box it is put in.
 */
export function Board(props: { state: GameState; now: number }) {
  const left = createMemo(() => remainingMs(props.state.clock, props.now));
  const endingSoon = createMemo(() => isEndingSoon(props.state.clock, props.now));

  return (
    <div class="board-frame">
      <div
        class={["board", `board--${props.state.look.theme}`]}
        style={{
          "--team-scale": props.state.look.teamScale,
          "--clock-scale": props.state.look.clockScale,
        }}
      >
        <div class="board__score">
          <div class="board__name board__name--home">{props.state.home.name}</div>
          <div class="board__goals board__goals--home">{props.state.home.goals}</div>
          <div class="board__colon">:</div>
          <div class="board__goals board__goals--away">{props.state.away.goals}</div>
          <div class="board__name board__name--away">{props.state.away.name}</div>
        </div>

        <div
          class={[
            "board__clock",
            {
              "board__clock--ending": endingSoon(),
              "board__clock--paused": props.state.clock.phase === "paused",
              "board__clock--over": props.state.clock.phase === "over",
            },
          ]}
        >
          <span class="board__time">{formatClock(left())}</span>
          <Show when={props.state.clock.phase === "paused"}>
            <span class="board__badge">Pause</span>
          </Show>
          <Show when={props.state.clock.phase === "over"}>
            <span class="board__badge">Spielende</span>
          </Show>
        </div>

        <Show when={props.state.next}>
          {(next) => (
            <div class="board__next">
              Nächstes Spiel: {next().home} vs. {next().away}
            </div>
          )}
        </Show>
      </div>
    </div>
  );
}
