import type { GameState, Look } from "../shared/state";
import { emptyProject, type Project } from "./project";
import { teamCodes } from "./teamCodes";
import { generatePlan, withFinalsBreaks, type TeamEntry } from "./tournament";

/** The demo tournament, to try the Regie without setting one up. */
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

export function demoProject(): Project {
  const teams = DEMO_TEAMS.map((team) => ({ ...team }));
  const groups = [...DEMO_GROUPS];
  const plan = generatePlan(teams, groups);
  return {
    ...emptyProject("Demo-Turnier"),
    teams,
    groups,
    plan,
    breaks: withFinalsBreaks(plan, []),
  };
}

/** Group B of the demo, whose teams the board shows before the project has a plan. */
const [demoHome, demoAway, demoNextHome, demoNextAway] = DEMO_TEAMS.filter(
  (team) => team.group === "B",
).map((team) => team.name);

/**
 * The match the board shows before the project has a plan. Its club colors are set as if by hand,
 * so they win over whatever a crest gives.
 */
export const DEMO_MATCH = {
  home: { name: demoHome!, color: "#5c3a21" },
  away: { name: demoAway!, color: "#0054a6" },
};

/** The match after `DEMO_MATCH`. */
const DEMO_NEXT = { home: demoNextHome!, away: demoNextAway! };

/**
 * A match from the demo, so the look can be judged before the project has a plan. `crests` holds
 * the crests found for its teams, by name; a team without one shows its club color alone.
 * The clock stands still at the full match time.
 */
export function demoState(
  look: Look,
  durationMs: number,
  crests: Readonly<Record<string, string>> = {},
): GameState {
  const { home, away } = DEMO_MATCH;
  const codes = teamCodes([home.name, away.name]);
  const team = (entry: { name: string; color: string }, goals: number) => ({
    name: entry.name,
    goals,
    crest: crests[entry.name] ?? null,
    code: codes.get(entry.name)!,
    color: entry.color,
  });
  return {
    title: null,
    home: team(home, 2),
    away: team(away, 1),
    penalties: null,
    clock: {
      phase: "ready",
      durationMs,
      endsAt: null,
      remainingMs: durationMs,
      endingSoonMs: 0,
      overtime: false,
    },
    next: DEMO_NEXT,
    look,
  };
}
