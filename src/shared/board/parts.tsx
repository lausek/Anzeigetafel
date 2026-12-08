import { createMemo, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { boardPalette } from "../../ui";
import { formatClock, isEndingSoon, remainingMs, type GameState } from "../state";

export interface BoardProps {
  state: GameState;
  now: number;
}

/** What every layout derives from the state the same way. */
export function createBoardModel(props: BoardProps) {
  const left = createMemo(() => remainingMs(props.state.clock, props.now));
  const endingSoon = createMemo(() => isEndingSoon(props.state.clock, props.now));
  const palette = () => boardPalette[props.state.look.theme];
  const phase = () => props.state.clock.phase;
  return {
    left,
    endingSoon,
    palette,
    phase,
    /** Scales a size in container units by the team setting. */
    team: (cqmin: number) => `calc(${cqmin}cqmin * ${props.state.look.teamScale})`,
    /** Scales a size in container units by the clock setting. */
    clock: (cqmin: number) => `calc(${cqmin}cqmin * ${props.state.look.clockScale})`,
    // Paused and over win over "ending soon": the clock stands still, so it must not pulse.
    clockColor: () =>
      phase() === "paused"
        ? palette().paused
        : phase() === "over" || endingSoon()
          ? palette().ending
          : undefined,
    /** What the clock is at: over, in overtime, or paused. */
    badge: (): string[] => {
      if (phase() === "over") return ["Ende"];
      const labels = phase() === "paused" ? ["Pause"] : [];
      if (props.state.clock.overtime) labels.push("Verlängerung");
      return labels;
    },
    /** The big numbers: the penalties during a shootout, the goals otherwise. */
    score: () =>
      props.state.penalties ?? { home: props.state.home.goals, away: props.state.away.goals },
  };
}

export type BoardModel = ReturnType<typeof createBoardModel>;

/** What the match is called, like "Finale", small above it. Nothing for an ordinary match. */
export function Title(props: { state: GameState; m: BoardModel; size?: number }) {
  return (
    <Show when={props.state.title}>
      {(title) => (
        <div
          style={{
            "text-align": "center",
            "font-size": props.m.team(props.size ?? 4),
            "font-weight": 700,
            "letter-spacing": "0.08em",
            "text-transform": "uppercase",
            color: props.m.palette().muted,
          }}
        >
          {title()}
        </div>
      )}
    </Show>
  );
}

/**
 * The time left, pulsing when the match is ending soon, with its labels like "Pause". Beside
 * the time the labels stay out of the flow, so showing them never moves the time; below it they
 * sit in one line.
 */
export function ClockFace(props: {
  m: BoardModel;
  size: number;
  labels: "beside" | "below";
  style?: JSX.CSSProperties;
}) {
  return (
    <div
      style={{
        position: "relative",
        "text-align": "center",
        color: props.m.clockColor(),
        transition: "color 0.3s, opacity 0.3s",
        ...props.style,
      }}
    >
      <div
        style={{
          "font-size": props.m.clock(props.size),
          "font-weight": 700,
          "line-height": 1.15,
          animation:
            props.m.endingSoon() && props.m.phase() === "running"
              ? "pulse 1s ease-in-out infinite"
              : undefined,
        }}
      >
        {formatClock(props.m.left())}
        <Show when={props.labels === "beside" && props.m.badge().length > 0}>
          <Badge labels={props.m.badge()} />
        </Show>
      </div>
      <Show when={props.labels === "below" && props.m.badge().length > 0}>
        <div
          style={{
            "font-size": props.m.clock(props.size * 0.2),
            "font-weight": 700,
            "letter-spacing": "0.04em",
            "white-space": "nowrap",
          }}
        >
          {props.m.badge().join(" · ")}
        </div>
      </Show>
    </div>
  );
}

/**
 * The labels beside the clock, outside its box, stacked when there are more than one, like
 * "Pause" during overtime, the first on top. They never wrap.
 */
function Badge(props: { labels: string[] }) {
  return (
    <span
      style={{
        position: "absolute",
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

/** The match after this one, at the board's foot. */
export function NextMatch(props: { state: GameState; m: BoardModel }) {
  return (
    // Keeps its line without a next match, so the board does not jump after the last one.
    <div
      style={{
        "font-size": "2.8cqmin",
        "line-height": 1.3,
        "text-align": "center",
        color: props.m.palette().muted,
      }}
    >
      <Show when={props.state.next} fallback={" "}>
        {(next) => (
          <>
            Nächstes Spiel: {next().home} vs. {next().away}
          </>
        )}
      </Show>
    </div>
  );
}

/**
 * During a shootout, under its numbers: the match's score before it. In one line, or `stacked`
 * in two, where the room is narrow, like under the clock in the halves.
 */
export function PenaltyNote(props: {
  state: GameState;
  m: BoardModel;
  size?: number;
  stacked?: boolean;
}) {
  return (
    <Show when={props.state.penalties}>
      <div
        style={{
          "text-align": "center",
          "font-size": props.m.team(props.size ?? 3.6),
          "font-weight": 700,
          "letter-spacing": "0.06em",
          "white-space": "nowrap",
          "line-height": 1.25,
          color: props.m.palette().muted,
        }}
      >
        <span style={{ "text-transform": "uppercase" }}>Elfmeterschießen</span>
        {props.stacked ? <br /> : " · "}
        nach {props.state.home.goals} : {props.state.away.goals}
      </div>
    </Show>
  );
}

/**
 * A club crest, fit into a square so crests of any shape take the same room. With `outline`, a
 * thin line in that color runs around the crest's shape, so it stands out from a fill of its own
 * color, like Marseille's blue crest on Marseille's blue card.
 */
export function Crest(props: { url: string | null; size: string; outline?: string }) {
  return (
    <Show when={props.url}>
      {(url) => (
        <img
          src={url()}
          alt=""
          style={{
            width: props.size,
            height: props.size,
            "object-fit": "contain",
            "flex-shrink": 0,
            filter: props.outline && outlineFilter(props.outline),
          }}
        />
      )}
    </Show>
  );
}

/** How far each of the outline's shadows reaches. Four of them make a rim about twice this. */
const OUTLINE = "0.14cqmin";

/**
 * A thin, round rim around the image's opaque shape: the crests' backgrounds are cut away, so it
 * follows the crest, not its box. Filters stack, each shadow cast by the image with the shadows
 * before it, so sharp shadows in a few directions would add up to a polygon with straight edges.
 * Blurred ones grow the shape evenly in every direction, and four of them make the rim solid.
 */
function outlineFilter(color: string): string {
  return Array.from({ length: 4 }, () => `drop-shadow(0 0 ${OUTLINE} ${color})`).join(" ");
}

/**
 * A size for a team's name that shrinks until its longest word fits `columnCqw`, a column's width
 * in container units of the width, so words stay whole. A bold letter is about 0.6em wide.
 */
export function nameSize(name: string, size: string, columnCqw: number): string {
  const longest = Math.max(1, ...name.split(/[\s-]+/).map((word) => word.length));
  return `min(${size}, calc(${columnCqw / 0.6}cqw / ${longest}))`;
}

/** Text in a name breaks between syllables where the browser can, and anywhere else. */
export const breakName = {
  "text-wrap": "balance",
  hyphens: "auto",
  "overflow-wrap": "anywhere",
} as const;

/**
 * The fill for a team in its club color, and the text color on it. A team without a known color
 * takes a quiet one that suits the board's colors.
 *
 * The text is white wherever white reads well enough, like on Bayern's red, and dark only on
 * light colors, like Dortmund's yellow. What is written on a fill is large, the codes and the
 * names, for which a contrast of 3:1 is enough. By contrast alone, a red like Bayern's would get
 * black text, which reads a hair better but looks wrong on a club's color.
 */
export function clubFill(color: string | null, theme: GameState["look"]["theme"]) {
  const fill = color ?? (theme === "dark" ? "#2a2f37" : "#d9d7cf");
  return { fill, ink: contrastToWhite(fill) >= 3 ? "#f5f4ef" : "#0d0f12" };
}

/** The contrast of white text on the color, from 1 to 21 (WCAG). */
function contrastToWhite(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05);
}
