import type { Match, Score } from "../shared/state";

export type Side = "home" | "away";

export type { Score };

/**
 * A match of the game plan. Once it has been played, it carries its result. Its teams may be
 * references to other matches' outcomes, e.g. "Sieger Halbfinale 1" (see `parseRef`).
 */
export interface PlannedMatch extends Match {
  /** The group the match belongs to, e.g. "A". Optional: most plans have no groups. */
  group?: string;
  /**
   * What the match is called, e.g. "Finale". Optional. A named match is a knockout match: it
   * counts for no table, and other matches can refer to its winner and loser by its name. After
   * a draw the operator decides how it goes on: overtime or penalties.
   */
  name?: string;
  result?: Score;
  /**
   * The penalty shootout, in any match the operator sends to penalties. It decides the winner only
   * when the goals are level, and counts for no table.
   */
  penalties?: Score;
  /**
   * When the match kicked off, in milliseconds since the epoch. Matches are not always played
   * in plan order, so this is how the table knows which one was played last. Results from
   * before it was recorded have none.
   */
  playedAt?: number;
}

/** Marks the match as played, the first time only: it gets a result and its kickoff time. */
export function markPlayed(match: PlannedMatch): Score {
  if (!match.result) {
    match.result = { home: 0, away: 0 };
    match.playedAt = Date.now();
  }
  return match.result;
}
