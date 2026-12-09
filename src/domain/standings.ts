import type { PlannedMatch } from "./match";

/** Points for a win and for a draw. A loss gives none. */
const POINTS = { win: 3, draw: 1 } as const;

/** One team's line in the table. */
export interface Standing {
  /** The place in the table. Teams level on points, goal difference and goals share it. */
  rank: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /**
   * How many places the team moved with the group's last played match: positive is up,
   * negative down. In the group's first match all teams were level before it, so only its
   * winner moves up one place and its loser down one.
   */
  trend: number;
}

/** The table of one group, or of the whole tournament when it has no groups (`group` null). */
export interface GroupTable {
  group: string | null;
  standings: Standing[];
}

export const goalDifference = (s: Standing) => s.goalsFor - s.goalsAgainst;

/**
 * The tables of the tournament. Every match with a result counts, the one on the board too,
 * so the table moves live with its score. A named match, like a final, counts for none. If any
 * match has a group, there is one table per group, in the order of `groups`, and matches without
 * a group count for none. Otherwise all matches make up one table.
 */
export function computeTables(
  plan: readonly PlannedMatch[],
  groups: readonly string[],
): GroupTable[] {
  const counted = plan.filter((match) => !match.name);
  if (!counted.some((match) => match.group))
    return [{ group: null, standings: withTrend(counted) }];
  return groups
    .map((group) => ({ group, matches: counted.filter((match) => match.group === group) }))
    .filter(({ matches }) => matches.length > 0)
    .map(({ group, matches }) => ({ group, standings: withTrend(matches) }));
}

/**
 * The table of the given matches, each line with its trend: the places it moved compared to
 * the table without the match that kicked off last, whatever its place in the plan.
 */
function withTrend(matches: PlannedMatch[]): Standing[] {
  const standings = rank(matches);
  const played = matches.filter(counts);
  const last = lastPlayed(played);
  if (!last?.result) return standings;
  if (played.length === 1) {
    const lead = Math.sign(last.result.home - last.result.away);
    for (const standing of standings) {
      if (standing.team === last.home) standing.trend = lead;
      else if (standing.team === last.away) standing.trend = -lead;
    }
    return standings;
  }
  const before = new Map(
    rank(matches.filter((match) => match !== last)).map((s) => [s.team, s.rank]),
  );
  for (const standing of standings) {
    const previous = before.get(standing.team);
    if (previous !== undefined) standing.trend = previous - standing.rank;
  }
  return standings;
}

/**
 * The match that kicked off last. Results from before kickoff times were recorded count as
 * played before all others, in plan order.
 */
function lastPlayed(played: PlannedMatch[]): PlannedMatch | undefined {
  return played.reduce<PlannedMatch | undefined>(
    (last, match) =>
      !last || (match.playedAt ?? -Infinity) >= (last.playedAt ?? -Infinity) ? match : last,
    undefined,
  );
}

/** Whether the match counts for the table: both teams are named and it has a result. */
const counts = (match: PlannedMatch) => Boolean(match.home && match.away && match.result);

/** The table of the given matches. Each team named in them has a line, even before it played. */
function rank(matches: PlannedMatch[]): Standing[] {
  const teams = new Map<string, Standing>();
  const line = (team: string) => {
    let standing = teams.get(team);
    if (!standing) {
      standing = {
        rank: 0,
        team,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
        trend: 0,
      };
      teams.set(team, standing);
    }
    return standing;
  };
  const record = (team: Standing, scored: number, conceded: number) => {
    team.played++;
    team.goalsFor += scored;
    team.goalsAgainst += conceded;
    if (scored > conceded) {
      team.won++;
      team.points += POINTS.win;
    } else if (scored === conceded) {
      team.drawn++;
      team.points += POINTS.draw;
    } else {
      team.lost++;
    }
  };

  for (const match of matches) {
    // A match whose teams are not named yet has no one to count for.
    if (!match.home || !match.away) continue;
    const home = line(match.home);
    const away = line(match.away);
    if (!counts(match) || !match.result) continue;
    record(home, match.result.home, match.result.away);
    record(away, match.result.away, match.result.home);
  }

  const sorted = [...teams.values()].sort(
    (a, b) => compareLevel(a, b) || a.team.localeCompare(b.team, "de", { sensitivity: "base" }),
  );
  sorted.forEach((standing, index) => {
    const above = sorted[index - 1];
    standing.rank = above && compareLevel(above, standing) === 0 ? above.rank : index + 1;
  });
  return sorted;
}

/** Orders by points, then goal difference, then goals scored. Zero means level. */
function compareLevel(a: Standing, b: Standing): number {
  return b.points - a.points || goalDifference(b) - goalDifference(a) || b.goalsFor - a.goalsFor;
}
