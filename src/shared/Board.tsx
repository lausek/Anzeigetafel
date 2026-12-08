import { createMemo, For, Show } from "solid-js";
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

  /** What the clock is at, beside it: over, in overtime, or paused. */
  const badge = (): string[] => {
    if (phase() === "over") return ["Ende"];
    const labels = phase() === "paused" ? ["Pause"] : [];
    if (props.state.clock.overtime) labels.push("Verlängerung");
    return labels;
  };

  /** The big numbers: the penalties during a shootout, the goals otherwise. */
  const score = () => {
    const penalties = props.state.penalties;
    if (penalties) return penalties;
    return { home: props.state.home.goals, away: props.state.away.goals };
  };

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
            // During a shootout, the big numbers are the penalties and a note under them keeps
            // the match's score.
            "grid-template-areas": `"title title title" "home-name . away-name" "home-goals colon away-goals" "note note note"`,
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
          <div style={goals("home-goals")}>{score().home}</div>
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
          <div style={goals("away-goals")}>{score().away}</div>
          <Show when={props.state.penalties}>
            <div
              style={{
                "grid-area": "note",
                "margin-top": "1cqmin",
                "text-align": "center",
                "font-size": team(3.6),
                "font-weight": 700,
                "letter-spacing": "0.06em",
                color: palette().muted,
              }}
            >
              <span style={{ "text-transform": "uppercase" }}>Elfmeterschießen</span>
              {" · "}nach {props.state.home.goals} : {props.state.away.goals}
            </div>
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
          <Show when={badge().length > 0}>
            <Badge labels={badge()} />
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
 * The labels on the clock, like "Pause" or "Ende", out of the flow so showing them never moves
 * the time. They sit beside the time, outside the box, stacked when there are more than one.
 */
function Badge(props: { labels: string[] }) {
  return (
    <span
      style={{
        position: "absolute",
        // More than one label, like "Pause" during overtime, stack, the first on top.
        display: "flex",
        "flex-direction": "column",
        "line-height": 1.15,
        "font-size": "0.2em",
        "font-weight": 700,
        "letter-spacing": "0.04em",
        "white-space": "nowrap",
        left: "calc(100% + 1cqmin)",
        top: "50%",
        transform: "translateY(-50%)",
      }}
    >
      <For each={props.labels}>{(label) => <span>{label}</span>}</For>
    </span>
  );
}
