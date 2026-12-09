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

/**
 * A match from the demo, so the look can be judged before the project has a plan.
 * The clock stands still at the full match time.
 */
export function demoState(look: Look, durationMs: number): GameState {
  const [match, next] = generatePlan(DEMO_TEAMS, DEMO_GROUPS);
  const codes = teamCodes([match!.home, match!.away]);
  return {
    title: null,
    // Club colors of their own, so the layouts that show them can be judged too.
    home: {
      name: match!.home,
      goals: 2,
      crest: null,
      code: codes.get(match!.home)!,
      color: "#1d4f91",
    },
    away: {
      name: match!.away,
      goals: 1,
      crest: null,
      code: codes.get(match!.away)!,
      color: "#a3212b",
    },
    penalties: null,
    clock: {
      phase: "ready",
      durationMs,
      endsAt: null,
      remainingMs: durationMs,
      endingSoonMs: 0,
      overtime: false,
    },
    next: { home: next!.home, away: next!.away },
    look,
  };
}
