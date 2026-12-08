import { createSignal, onSettled, Show } from "solid-js";
import { render } from "@solidjs/web";
import { Board } from "../shared/Board";
import { createNow } from "../shared/now";
import type { GameState } from "../shared/state";
import { createBroadcastChannelTransport } from "../shared/transport";
import "../shared/base.css";
import "./tafel.css";

/** How often the Tafel tells the Regie it is still there. */
const ANNOUNCE_INTERVAL_MS = 2000;

function Tafel() {
  const [state, setState] = createSignal<GameState | null>(null);
  const [cursorIdle, setCursorIdle] = createSignal(false);
  const now = createNow();

  onSettled(() => {
    const transport = createBroadcastChannelTransport();
    const unsubscribe = transport.subscribe(setState);
    transport.announce();
    const announcer = setInterval(() => transport.announce(), ANNOUNCE_INTERVAL_MS);

    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const onPointerMove = () => {
      setCursorIdle(false);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setCursorIdle(true), 2500);
    };
    window.addEventListener("pointermove", onPointerMove);
    onPointerMove();

    return () => {
      clearInterval(announcer);
      clearTimeout(idleTimer);
      window.removeEventListener("pointermove", onPointerMove);
      unsubscribe();
      transport.close();
    };
  });

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };

  return (
    <main class={["tafel", { "tafel--idle": cursorIdle() }]} onDblClick={toggleFullscreen}>
      <Show
        when={state()}
        fallback={
          <div class="tafel__waiting">
            <div class="tafel__waiting-title">Anzeigetafel</div>
            <div class="tafel__waiting-text">Warte auf die Regie …</div>
          </div>
        }
      >
        {(current) => <Board state={current()} now={now()} />}
      </Show>
      <div class="tafel__hint">Doppelklick für Vollbild</div>
    </main>
  );
}

render(() => <Tafel />, document.getElementById("root")!);
