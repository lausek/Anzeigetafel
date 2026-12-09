import type { PlannedMatch, Side } from "./match";
import { computeTables, type GroupTable } from "./standings";

/**
 * A team of a match that other matches decide, e.g. in the finals. It is written in the plan
 * as readable text in place of a team's name, so it can be typed in and survives the CSV:
 *
 *     1. Gruppe A             the first of group A's table
 *     2. Platz                the second of the table of a tournament without groups
 *     Sieger Halbfinale 1     the winner of the match named "Halbfinale 1"
 *     Verlierer Halbfinale 1  its loser
 */
export type TeamRef =
  | { kind: "place"; place: number; group: string | null }
  | { kind: "winner" | "loser"; match: string };

const PLACE_IN_GROUP = /^(\d{1,2})\.\s*Gruppe\s+(\S.*)$/i;
const PLACE = /^(\d{1,2})\.\s*Platz$/i;
const OUTCOME = /^(Sieger|Verlierer)\s+(\S.*)$/i;

/** The reference the text stands for, or null if it is a team's name. */
export function parseRef(text: string): TeamRef | null {
  const trimmed = text.trim();
  const inGroup = PLACE_IN_GROUP.exec(trimmed);
  if (inGroup) return { kind: "place", place: Number(inGroup[1]), group: inGroup[2]!.trim() };
  const place = PLACE.exec(trimmed);
  if (place) return { kind: "place", place: Number(place[1]), group: null };
  const outcome = OUTCOME.exec(trimmed);
  if (outcome) {
    const kind = outcome[1]!.toLowerCase() === "sieger" ? "winner" : "loser";
    return { kind, match: outcome[2]!.trim() };
  }
  return null;
}

/** The reference as it is written in the plan. */
export function formatRef(ref: TeamRef): string {
  if (ref.kind === "place") {
    return ref.group === null ? `${ref.place}. Platz` : `${ref.place}. Gruppe ${ref.group}`;
  }
  return `${ref.kind === "winner" ? "Sieger" : "Verlierer"} ${ref.match}`;
}

/** The side that won the match: by its goals, or on a draw by its penalties. Null while open. */
export function winnerOf(match: PlannedMatch): Side | null {
  const decide = (score: { home: number; away: number } | undefined) =>
    !score || score.home === score.away ? null : score.home > score.away ? "home" : "away";
  if (!match.result) return null;
  return decide(match.result) ?? (isLevel(match) ? decide(match.penalties) : null);
}

/** Whether the match has a result with as many goals on both sides. */
export function isLevel(match: PlannedMatch): boolean {
  return !!match.result && match.result.home === match.result.away;
}

/** A team of a match as the plan resolves it. */
export interface ResolvedTeam {
  /** What the plan says: the team's name or a reference. */
  text: string;
  isRef: boolean;
  /** The team, or null while the reference is not decided yet. */
  team: string | null;
  /**
   * The teams that share the place the reference stands for, once every match of its table is
   * played: they are level, so the place never resolves by itself and the team must be set by
   * hand. Empty for any other reference and for a team.
   */
  tied: string[];
}

export interface ResolvedMatch {
  home: ResolvedTeam;
  away: ResolvedTeam;
}

/** The name to show for a team: the team once it is known, else what the plan says. */
export const shownName = (team: ResolvedTeam) => team.team ?? team.text.trim();

/** Why a reference is not decided yet, to tell on hover. */
export const pendingHint = (team: ResolvedTeam) =>
  team.tied.length > 0
    ? `Gleichstand: ${listTeams(team.tied)} liegen gleichauf. Trage das Team im Spielplan von Hand ein.`
    : "Steht fest, sobald die Spiele davor gespielt sind.";

/** The teams as a German list: "A, B und C". */
export function listTeams(teams: readonly string[]): string {
  return teams.length < 2
    ? (teams[0] ?? "")
    : `${teams.slice(0, -1).join(", ")} und ${teams[teams.length - 1]}`;
}

/**
 * The teams of every match, with each reference resolved as far as the played matches allow. A
 * place in a table is decided once every match of the table is settled and no other team shares
 * it (a shared place stays open and lists the teams level on it in `tied`); a winner or loser
 * once their match is settled with a winner. Nothing is stored, so a corrected result carries
 * through to every match that depends on it.
 *
 * `isSettled` tells whether a match is over, e.g. not the one still running on the board.
 */
export function resolvePlan(
  plan: readonly PlannedMatch[],
  groups: readonly string[],
  isSettled: (index: number) => boolean,
): ResolvedMatch[] {
  let tables: GroupTable[] | undefined;
  const tableOf = (group: string | null) => {
    tables ??= computeTables(plan, groups);
    return tables.find((table) => table.group === group);
  };

  /** Whether every match that counts for the table is over. */
  const isComplete = (group: string | null) => {
    const counted = plan
      .map((match, index) => ({ match, index }))
      .filter(
        ({ match }) =>
          !match.name &&
          match.home.trim() &&
          match.away.trim() &&
          (group === null || match.group === group),
      );
    return counted.length > 0 && counted.every(({ index }) => isSettled(index));
  };

  const place = (rank: number, group: string | null): Pick<ResolvedTeam, "team" | "tied"> => {
    const table = tableOf(group);
    if (!table || !isComplete(group)) return { team: null, tied: [] };
    // The table is sorted, so the team at the place's position holds it, unless others share
    // its rank. That covers the places a tie skips too, like the 2nd when two share the 1st.
    const holder = table.standings[rank - 1];
    if (!holder) return { team: null, tied: [] };
    const level = table.standings.filter((standing) => standing.rank === holder.rank);
    return level.length > 1
      ? { team: null, tied: level.map((standing) => standing.team) }
      : { team: holder.team, tied: [] };
  };

  const resolved = new Map<number, ResolvedMatch>();
  /** Matches being resolved right now, so a match that refers to itself ends the loop. */
  const resolving = new Set<number>();

  const outcome = (kind: "winner" | "loser", name: string): string | null => {
    const key = name.toLowerCase();
    const indexes = plan.flatMap((match, index) =>
      match.name?.trim().toLowerCase() === key ? [index] : [],
    );
    if (indexes.length !== 1) return null;
    const index = indexes[0]!;
    if (!isSettled(index) || resolving.has(index)) return null;
    const winner = winnerOf(plan[index]!);
    if (!winner) return null;
    const side = kind === "winner" ? winner : winner === "home" ? "away" : "home";
    return matchAt(index)[side].team;
  };

  const team = (text: string): ResolvedTeam => {
    const ref = parseRef(text);
    if (!ref) return { text, isRef: false, team: text.trim() || null, tied: [] };
    return {
      text,
      isRef: true,
      ...(ref.kind === "place"
        ? place(ref.place, ref.group)
        : { team: outcome(ref.kind, ref.match), tied: [] }),
    };
  };

  const matchAt = (index: number): ResolvedMatch => {
    const known = resolved.get(index);
    if (known) return known;
    resolving.add(index);
    const match = plan[index]!;
    const result = { home: team(match.home), away: team(match.away) };
    resolving.delete(index);
    resolved.set(index, result);
    return result;
  };

  return plan.map((_, index) => matchAt(index));
}
