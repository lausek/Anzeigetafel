import type { PlannedBreak } from "./entries";
import type { PlannedMatch } from "./game";
import { formatRef, parseRef, type TeamRef } from "./references";

/** A team of the tournament, optionally in one of the project's groups. */
export interface TeamEntry {
  name: string;
  /** One of the project's groups. Optional: a tournament without groups has none. */
  group?: string;
}

/**
 * The game plan for the teams: everyone plays everyone else in their group once. Without groups,
 * all teams form one. Teams without a group, while there are groups, play among themselves and
 * their matches count for no group. With `finals`, the finals follow, if the groups allow them
 * (see `generateFinals`).
 *
 * The groups play their rounds side by side, match by match, so no group waits until another one
 * is done. Where possible, a team never plays two matches in a row, and every team is about as
 * often home as away.
 */
export function generatePlan(
  teams: readonly TeamEntry[],
  groups: readonly string[],
  finals = false,
): PlannedMatch[] {
  const groupStage = generateGroupStage(teams, groups);
  return finals ? [...groupStage, ...(generateFinals(teams, groups) ?? [])] : groupStage;
}

function generateGroupStage(
  teams: readonly TeamEntry[],
  groups: readonly string[],
): PlannedMatch[] {
  const pools = [
    ...groups.map((group) => ({ group, teams: teams.filter((team) => team.group === group) })),
    {
      group: undefined,
      teams: teams.filter((team) => !team.group || !groups.includes(team.group)),
    },
  ]
    .map(({ group, teams }) => ({ group, rounds: roundRobin(teams.map((team) => team.name)) }))
    .filter((pool) => pool.rounds.length > 0);

  const plan: PlannedMatch[] = [];
  const roundCount = Math.max(0, ...pools.map((pool) => pool.rounds.length));
  for (let round = 0; round < roundCount; round++) {
    const matches = interleave(
      pools.map((pool) =>
        (pool.rounds[round] ?? []).map(([home, away]): PlannedMatch =>
          pool.group ? { home, away, group: pool.group } : { home, away },
        ),
      ),
    );
    // Within a round every team plays once, so only its first match can clash with the match
    // before it, the last one of the previous round.
    while (matches.length > 0) {
      const last = plan[plan.length - 1];
      const rested = matches.findIndex((match) => !last || !sharesTeam(match, last));
      plan.push(...matches.splice(Math.max(0, rested), 1));
    }
  }
  return balanceHome(plan);
}

/** What the matches of the finals are called. Their teams refer to each other by these names. */
export const FINALS = {
  semi1: "Halbfinale 1",
  semi2: "Halbfinale 2",
  third: "Spiel um Platz 3",
  final: "Finale",
} as const;

/** How long the breaks before the semi-finals and before the match for third place last. */
export const FINALS_BREAK_MS = 30 * 60_000;

/**
 * The breaks, with one added before the semi-finals and one before the match for third place, if
 * the plan has them and there is no break in that place yet. So the teams that go through get a
 * rest, and the operator time to set up the finals.
 */
export function withFinalsBreaks(
  plan: readonly PlannedMatch[],
  breaks: readonly PlannedBreak[],
): PlannedBreak[] {
  const added = [FINALS.semi1, FINALS.third]
    .map((name) => plan.findIndex((match) => match.name === name))
    .filter((after) => after > 0 && !breaks.some((b) => b.after === after))
    .map((after) => ({ after, durationMs: FINALS_BREAK_MS }));
  return [...breaks, ...added];
}

/** Why the teams allow no finals, shown where they are offered. */
export const FINALS_NEED =
  "Die Finalrunde braucht mindestens vier Teams, ohne Gruppen oder in einer Gruppe, oder zwei oder vier Gruppen mit je mindestens zwei Teams.";

/**
 * The finals after the group stage: two semi-finals, the match for third place and the final.
 * Who plays the semi-finals depends on the groups that have teams:
 *
 * - none or one: the first against the fourth, the second against the third of the table
 * - two: each group's first against the other group's second
 * - four: the firsts of A and B, and of C and D
 *
 * Null if the teams fit none of these. Teams without a group, while there are groups, take no
 * part. The teams are references, so the finals fill in as the matches before them are played.
 */
export function generateFinals(
  teams: readonly TeamEntry[],
  groups: readonly string[],
): PlannedMatch[] | null {
  const size = (group: string) => teams.filter((team) => team.group === group).length;
  const used = groups.filter((group) => size(group) > 0);
  const place = (place: number, group: string | null): TeamRef => ({
    kind: "place",
    place,
    group,
  });

  let semis: [TeamRef, TeamRef][];
  if (used.length <= 1) {
    const group = used[0] ?? null;
    const count = group === null ? teams.length : size(group);
    if (count < 4) return null;
    semis = [
      [place(1, group), place(4, group)],
      [place(2, group), place(3, group)],
    ];
  } else if (used.length === 2 && used.every((group) => size(group) >= 2)) {
    const [a, b] = used as [string, string];
    semis = [
      [place(1, a), place(2, b)],
      [place(1, b), place(2, a)],
    ];
  } else if (used.length === 4 && used.every((group) => size(group) >= 2)) {
    const [a, b, c, d] = used as [string, string, string, string];
    semis = [
      [place(1, a), place(1, b)],
      [place(1, c), place(1, d)],
    ];
  } else {
    return null;
  }

  const match = (name: string, home: TeamRef, away: TeamRef): PlannedMatch => ({
    home: formatRef(home),
    away: formatRef(away),
    name,
  });
  const outcome = (kind: "winner" | "loser", match: string): TeamRef => ({ kind, match });
  return [
    match(FINALS.semi1, ...semis[0]!),
    match(FINALS.semi2, ...semis[1]!),
    match(FINALS.third, outcome("loser", FINALS.semi1), outcome("loser", FINALS.semi2)),
    match(FINALS.final, outcome("winner", FINALS.semi1), outcome("winner", FINALS.semi2)),
  ];
}

/**
 * Picks the home team of each match in order: the one that was home less often so far. So every
 * team is about as often home as away.
 */
function balanceHome(plan: PlannedMatch[]): PlannedMatch[] {
  const home = new Map<string, number>();
  const count = (team: string) => home.get(team) ?? 0;
  return plan.map((match) => {
    const swap = count(match.home) > count(match.away);
    const balanced = swap ? { ...match, home: match.away, away: match.home } : match;
    home.set(balanced.home, count(balanced.home) + 1);
    return balanced;
  });
}

/**
 * The rounds of a single round robin, by the circle method: one team stays in place while the
 * others rotate around it. With an odd number of teams, one team sits out each round.
 */
function roundRobin(teams: string[]): [string, string][][] {
  if (teams.length < 2) return [];
  const slots: (string | null)[] = teams.length % 2 === 0 ? [...teams] : [...teams, null];
  const rounds: [string, string][][] = [];
  for (let round = 0; round < slots.length - 1; round++) {
    const matches: [string, string][] = [];
    for (let i = 0; i < slots.length / 2; i++) {
      const a = slots[i];
      const b = slots[slots.length - 1 - i];
      if (a != null && b != null) matches.push([a, b]);
    }
    rounds.push(matches);
    // All but the first slot move one place on.
    slots.splice(1, 0, slots.pop()!);
  }
  return rounds;
}

/** The first item of each list, then the second of each, and so on. */
function interleave<T>(lists: T[][]): T[] {
  const length = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length }, (_, i) =>
    lists.flatMap((list) => (i < list.length ? [list[i]!] : [])),
  ).flat();
}

function sharesTeam(a: PlannedMatch, b: PlannedMatch): boolean {
  return [a.home, a.away].some((team) => team === b.home || team === b.away);
}

/**
 * Whether the plan is what `generatePlan` makes of the teams: the same matches in the same order.
 * Results do not count, so playing a match keeps the plan in line with its teams.
 */
export function matchesTeams(plan: readonly PlannedMatch[], generated: readonly PlannedMatch[]) {
  return (
    plan.length === generated.length &&
    plan.every((match, index) => {
      const other = generated[index]!;
      return (
        match.home.trim() === other.home &&
        match.away.trim() === other.away &&
        (match.group ?? "") === (other.group ?? "") &&
        (match.name?.trim() ?? "") === (other.name ?? "")
      );
    })
  );
}

/** The teams a plan names, each once, in the order they first play. References are no teams. */
export function teamsOf(plan: readonly { home: string; away: string }[]): string[] {
  const names = plan.flatMap((match) => [match.home, match.away]).map((name) => name.trim());
  return [...new Set(names.filter((name) => name !== "" && !parseRef(name)))];
}

/**
 * The teams, completed with any team the plan names that is not one of them yet, e.g. after
 * reading a CSV or loading a project from before the teams were kept. A new team takes the group
 * of its first match that has one.
 */
export function withPlanTeams(teams: readonly TeamEntry[], plan: readonly PlannedMatch[]) {
  const known = new Set(teams.map((team) => team.name));
  const added = teamsOf(plan)
    .filter((name) => !known.has(name))
    .map((name): TeamEntry => {
      const group = plan.find(
        (match) => match.group && (match.home.trim() === name || match.away.trim() === name),
      )?.group;
      return group ? { name, group } : { name };
    });
  return [...teams, ...added];
}

/**
 * Whether a team name can be used: not empty, and without a semicolon or line break, which would
 * break the plan's CSV.
 */
export function isTeamName(name: string): boolean {
  return name.trim() !== "" && !/[;\r\n]/.test(name);
}

/**
 * Whether a new team can be named so: a team name that does not read as a reference to another
 * match, like "1. Gruppe A", which the plan would take for one.
 */
export function canNameTeam(name: string): boolean {
  return isTeamName(name) && !parseRef(name);
}

export const DEMO_GROUPS = ["A", "B"];

export const DEMO_TEAMS: TeamEntry[] = [
  { name: "FC Bayern München", group: "A" },
  { name: "SV Werder Bremen", group: "A" },
  { name: "Celtic Glasgow", group: "A" },
  { name: "Olympique Marseille", group: "A" },
  { name: "FC St. Pauli", group: "B" },
  { name: "SV Babelsberg 03", group: "B" },
  { name: "FC Carl Zeiss Jena", group: "B" },
  { name: "BSG Chemie Leipzig", group: "B" },
];
