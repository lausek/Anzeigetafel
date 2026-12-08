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
