import { createSignal, onSettled, Show } from "solid-js";
import { render } from "@solidjs/web";
import { Board } from "../shared/Board";
import { createNow } from "../shared/now";
import type { GameState } from "../shared/state";
import { createBroadcastChannelTransport } from "../shared/transport";
import { boardPalette, Stack } from "../ui";

/** How often the Anzeigetafel tells the Regie it is still there. */
const ANNOUNCE_INTERVAL_MS = 2000;

/** Before the Regie publishes, the page wears the board's dark look. */
const palette = boardPalette.dark;

function Anzeigetafel() {
  const [state, setState] = createSignal<GameState | null>(null);
  const [cursorIdle, setCursorIdle] = createSignal(false);
  const [fullscreen, setFullscreen] = createSignal(false);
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

    const onFullscreenChange = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    return () => {
      clearInterval(announcer);
      clearTimeout(idleTimer);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      unsubscribe();
      transport.close();
    };
  });

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };

  return (
    <main
      onDblClick={toggleFullscreen}
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        background: palette.bg,
        "user-select": "none",
        cursor: cursorIdle() ? "none" : undefined,
      }}
    >
      <Show
        when={state()}
        fallback={
          <Stack
            gap="1.5vmin"
            style={{
              height: "100%",
              "justify-content": "center",
              "align-items": "center",
              "text-align": "center",
              color: palette.muted,
            }}
          >
            <div style={{ "font-size": "6vmin", "font-weight": 800, color: palette.fg }}>
              Anzeigetafel
            </div>
            <div style={{ "font-size": "2.5vmin" }}>Warte auf die Regie …</div>
          </Stack>
        }
      >
        {(current) => <Board state={current()} now={now()} />}
      </Show>
      <div
        style={{
          position: "absolute",
          right: "1.5vmin",
          bottom: "1.5vmin",
          color: "#5d636c",
          "font-size": "1.4vmin",
          opacity: cursorIdle() || fullscreen() ? 0 : 1,
          transition: "opacity 0.4s",
        }}
      >
        Doppelklick für Vollbild
      </div>
    </main>
  );
}

render(() => <Anzeigetafel />, document.getElementById("root")!);
