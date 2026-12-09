/** Everything the Anzeigetafel needs to render. The Regie always publishes it whole. */
export interface GameState {
  /** What the match is called, e.g. "Finale", or null for an ordinary match. */
  title: string | null;
  home: Team;
  away: Team;
  /** The match's penalty shootout, while it runs and after, or null without one. */
  penalties: Score | null;
  clock: Clock;
  /** The match after the current one, shown small on the Anzeigetafel. */
  next: Match | null;
  look: Look;
  /** PROTOTYPE: what the board shows. Without one, the match. */
  display?: Display;
}

// ---------------------------------------------------------------------------------------------
// PROTOTYPE display modes (branch prototype/display-modes). Throwaway, see PrototypeDisplay.
// ---------------------------------------------------------------------------------------------

/** Which of the prototype's pause designs the board draws. */
export type PrototypeVariant = "A" | "B" | "C";

export type Display =
  | { mode: "match" }
  | {
      mode: "pause";
      variant: PrototypeVariant;
      slides: Slide[];
      /** The next match, for the designs that keep it in view while the rest rotates. */
      upNext: UpNextSlide;
      /** The matches after the next one. */
      after: UpcomingMatch[];
      /** The slide shown at `since`; from then on the board moves on every `intervalMs`. */
      startIndex: number;
      since: number;
      intervalMs: number;
    }
  | { mode: "winners"; podium: (BoardTeam | null)[] };

/** A team as the pause screens show it: without goals. */
export type BoardTeam = Omit<Team, "goals">;

export interface UpcomingMatch {
  home: BoardTeam;
  away: BoardTeam;
  /** "Finale", "Gruppe A" or null. */
  label: string | null;
  /** Planned kickoff as `HH:MM`, or null without a start time. */
  kickoff: string | null;
}

export interface UpNextSlide {
  kind: "upNext";
  match: UpcomingMatch | null;
  /** The match that was just played, small. */
  last: { home: BoardTeam; away: BoardTeam; score: Score } | null;
}

export type Slide =
  | UpNextSlide
  | { kind: "upcoming"; matches: UpcomingMatch[] }
  | { kind: "table"; group: string | null; rows: TableRow[] };

export interface TableRow {
  rank: number;
  team: BoardTeam;
  played: number;
  goals: string;
  diff: number;
  points: number;
  trend: number;
  /** Plays in the next match. */
  next: boolean;
}

/** The slide the board shows now. */
export function slideIndex(display: Extract<Display, { mode: "pause" }>, now: number): number {
  const steps = Math.max(0, Math.floor((now - display.since) / display.intervalMs));
  return (display.startIndex + steps) % Math.max(1, display.slides.length);
}

/** How far the current slide is, from 0 to 1. */
export function slideProgress(display: Extract<Display, { mode: "pause" }>, now: number): number {
  return (Math.max(0, now - display.since) % display.intervalMs) / display.intervalMs;
}

export interface Team {
  name: string;
  goals: number;
  /** The club crest as an image URL, or null for a team without one. */
  crest: string | null;
  /** A short code for the team, e.g. "KIR", unique within the tournament. */
  code: string;
  /** The club's color as `#rrggbb`, or null when it is not known. */
  color: string | null;
}

export type Phase = "ready" | "running" | "paused" | "over";

export interface Clock {
  phase: Phase;
  durationMs: number;
  /** Wall-clock time (`Date.now()`) the match ends at, set while running. */
  endsAt: number | null;
  /** Time left while not running, and at the moment the clock was last started. */
  remainingMs: number;
  /** Whether the clock runs extra time after the play time. */
  overtime: boolean;
  /** From this much time left on, the clock shows "ending soon". */
  endingSoonMs: number;
}

/**
 * How the board arranges the match:
 *
 *     classic  the names above the goals, the clock below
 *     halves   the screen split into the two clubs' colors, the clock on top
 *     row      each team's crest and name beside its goals, in one row
 *     codes    each team as a card in its club color with its code, in one row
 */
export type Layout = "classic" | "halves" | "row" | "codes";

export const LAYOUTS: readonly Layout[] = ["classic", "halves", "row", "codes"];

export interface Look {
  layout: Layout;
  theme: "dark" | "light";
  /** Multipliers on the default font sizes. */
  teamScale: number;
  clockScale: number;
}

export interface Score {
  home: number;
  away: number;
}

export interface Match {
  home: string;
  away: string;
}

export function remainingMs(clock: Clock, now: number): number {
  if (clock.phase === "running" && clock.endsAt !== null) {
    // Clamped, because `now` may lag a moment behind the start: the clock must never
    // show more time than it had when it was started.
    return Math.min(clock.remainingMs, Math.max(0, clock.endsAt - now));
  }
  return clock.remainingMs;
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function isEndingSoon(clock: Clock, now: number): boolean {
  const left = remainingMs(clock, now);
  return clock.phase !== "over" && clock.phase !== "ready" && left <= clock.endingSoonMs;
}
