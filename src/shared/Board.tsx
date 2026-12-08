import { createMemo, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { boardPalette } from "../ui";
import { formatClock, isEndingSoon, remainingMs, type GameState } from "./state";

/**
 * The scoreboard itself. The Anzeigetafel renders it fullscreen, the Regie renders it as a
 * live preview. It sizes itself in container units, so it fits any box it is put in.
 */
export function Board(props: { state: GameState; now: number }) {
  const left = createMemo(() => remainingMs(props.state.clock, props.now));
  const endingSoon = createMemo(() => isEndingSoon(props.state.clock, props.now));
  const palette = () => boardPalette[props.state.look.theme];
  const phase = () => props.state.clock.phase;
  /** Scales a size in container units by the team setting. */
  const team = (cqmin: number) => `calc(${cqmin}cqmin * ${props.state.look.teamScale})`;

  // Paused and over win over "ending soon": the clock stands still, so it must not pulse.
  const clockColor = () =>
    phase() === "paused"
      ? palette().paused
      : phase() === "over" || endingSoon()
        ? palette().ending
        : undefined;

  const name = (area: string): JSX.CSSProperties => ({
    "grid-area": area,
    "align-self": "end",
    display: "flex",
    "flex-direction": "column",
    "align-items": "center",
    gap: team(2),
    "font-size": team(6),
    "font-weight": 700,
    "line-height": 1.1,
    "text-align": "center",
    "text-wrap": "balance",
    "overflow-wrap": "anywhere",
  });
  const goals = (area: string): JSX.CSSProperties => ({
    "grid-area": area,
    "font-size": team(30),
    "font-weight": 800,
    "line-height": 1,
    "text-align": "center",
  });

  /** A team's penalties, framed under its goals so they read as a score of their own. */
  const penaltyCount = (area: string): JSX.CSSProperties => ({
    "grid-area": area,
    "justify-self": "center",
    "min-width": "1.6em",
    padding: "0.05em 0.4em",
    border: `0.4cqmin solid ${palette().line}`,
    "border-radius": "0.3em",
    "font-size": team(10),
    "font-weight": 800,
    "line-height": 1.1,
    "text-align": "center",
  });

  return (
    <div style={{ "container-type": "size", width: "100%", height: "100%" }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "grid",
          "grid-template-rows": "1fr auto auto",
          "align-items": "center",
          "justify-items": "center",
          padding: "4cqmin 5cqmin",
          background: palette().bg,
          color: palette().fg,
          "font-variant-numeric": "tabular-nums",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "100%",
            display: "grid",
            "grid-template-columns": "1fr auto 1fr",
            // The shootout sits under the score it extends: each team's penalties under its
            // goals, and what they are under the colon.
            "grid-template-areas": `"title title title" "home-name . away-name" "home-goals colon away-goals" "home-penalties shootout away-penalties"`,
            "align-items": "center",
            "column-gap": "4cqmin",
            "row-gap": "1cqmin",
          }}
        >
          <Show when={props.state.title}>
            {(title) => (
              <div
                style={{
                  "grid-area": "title",
                  "margin-bottom": "2cqmin",
                  "text-align": "center",
                  "font-size": team(4),
                  "font-weight": 700,
                  "letter-spacing": "0.08em",
                  "text-transform": "uppercase",
                  color: palette().muted,
                }}
              >
                {title()}
              </div>
            )}
          </Show>
          <div style={name("home-name")}>
            <Crest url={props.state.home.crest} size={team(16)} />
            {props.state.home.name}
          </div>
          <div style={goals("home-goals")}>{props.state.home.goals}</div>
          <div
            style={{
              "grid-area": "colon",
              "font-size": team(20),
              "font-weight": 700,
              "line-height": 1,
              color: palette().muted,
              transform: "translateY(-0.08em)",
            }}
          >
            :
          </div>
          <div style={goals("away-goals")}>{props.state.away.goals}</div>
          <Show when={props.state.penalties}>
            {(penalties) => (
              <>
                <div style={penaltyCount("home-penalties")}>{penalties().home}</div>
                <div
                  style={{
                    "grid-area": "shootout",
                    // Takes no width of its own and overflows to both sides, so the middle
                    // column keeps the colon's width and the score does not shift.
                    width: 0,
                    "justify-self": "center",
                    display: "flex",
                    "justify-content": "center",
                    "white-space": "nowrap",
                    "font-size": team(3.2),
                    "font-weight": 700,
                    "letter-spacing": "0.08em",
                    "text-transform": "uppercase",
                    color: palette().muted,
                  }}
                >
                  Elfmeterschießen
                </div>
                <div style={penaltyCount("away-penalties")}>{penalties().away}</div>
              </>
            )}
          </Show>
          <div style={name("away-name")}>
            <Crest url={props.state.away.crest} size={team(16)} />
            {props.state.away.name}
          </div>
        </div>

        <div
          style={{
            position: "relative",
            padding: "0.5cqmin 4cqmin",
            "border-top": `0.4cqmin solid ${palette().line}`,
            "font-size": `calc(18cqmin * ${props.state.look.clockScale})`,
            "font-weight": 700,
            "line-height": 1.15,
            color: clockColor(),
            animation:
              endingSoon() && phase() === "running" ? "pulse 1s ease-in-out infinite" : undefined,
            transition: "color 0.3s, opacity 0.3s",
          }}
        >
          {formatClock(left())}
          <Show when={phase() === "paused"}>
            <Badge beside>Pause</Badge>
          </Show>
          <Show when={phase() === "over"}>
            <Badge>Spielende</Badge>
          </Show>
        </div>

        {/* Keeps its line without a next match, so the board does not jump after the last one. */}
        <div style={{ "margin-top": "2cqmin", "font-size": "2.8cqmin", color: palette().muted }}>
          <Show when={props.state.next} fallback={" "}>
            {(next) => (
              <>
                Nächstes Spiel: {next().home} vs. {next().away}
              </>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}

/** A club crest, fit into a square so crests of any shape take the same room. */
function Crest(props: { url: string | null; size: string }) {
  return (
    <Show when={props.url}>
      {(url) => (
        <img
          src={url()}
          alt=""
          style={{ width: props.size, height: props.size, "object-fit": "contain" }}
        />
      )}
    </Show>
  );
}

/**
 * A label on the clock, out of the flow so showing it never moves the time. It sits above the
 * time, or `beside` it, outside the box.
 */
function Badge(props: { beside?: boolean; children: string }) {
  return (
    <span
      style={{
        position: "absolute",
        "font-size": "0.2em",
        "font-weight": 700,
        "letter-spacing": "0.04em",
        "white-space": "nowrap",
        ...(props.beside
          ? { left: "calc(100% + 1cqmin)", top: "50%", transform: "translateY(-50%)" }
          : { left: "50%", bottom: "calc(100% + 1cqmin)", transform: "translateX(-50%)" }),
      }}
    >
      {props.children}
    </span>
  );
}
