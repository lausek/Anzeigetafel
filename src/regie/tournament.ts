import type { PlannedMatch } from "./game";

/** A team of the tournament, optionally in one of the project's groups. */
export interface TeamEntry {
  name: string;
  /** One of the project's groups. Optional: a tournament without groups has none. */
  group?: string;
}

/**
 * The game plan for the teams: everyone plays everyone else in their group once. Without groups,
 * all teams form one. Teams without a group, while there are groups, play among themselves and
 * their matches count for no group.
 *
 * The groups play their rounds side by side, match by match, so no group waits until another one
 * is done. Where possible, a team never plays two matches in a row, and every team is about as
 * often home as away.
 */
export function generatePlan(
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
        (match.group ?? "") === (other.group ?? "")
      );
    })
  );
}

/** The teams of a plan, each once, in the order they first play. */
export function teamsOf(plan: readonly { home: string; away: string }[]): string[] {
  const names = plan.flatMap((match) => [match.home, match.away]).map((name) => name.trim());
  return [...new Set(names.filter((name) => name !== ""))];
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
