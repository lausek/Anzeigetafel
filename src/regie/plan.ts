import type { PlannedMatch } from "./game";

/**
 * The game plan format: one match per line, `Team1;Team2`, as the legacy app wrote it. An
 * optional third column names the match's group: `Team1;Team2;A`. Only blank lines are
 * skipped: a match whose teams are not named yet (`;`) stays, so the plan keeps its order.
 */
export function parsePlan(csv: string): PlannedMatch[] {
  return csv
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [home = "", away = "", group = ""] = line.split(";").map((part) => part.trim());
      return group ? { home, away, group } : { home, away };
    });
}

/** Writes the group column only for matches that have one, so plans without groups stay legacy. */
export function formatPlan(plan: PlannedMatch[]): string {
  return plan
    .map((match) => `${match.home};${match.away}${match.group ? `;${match.group}` : ""}\n`)
    .join("");
}

/**
 * The project's groups, completed with any group the plan uses that is not defined yet, e.g.
 * after reading a CSV. Keeps the order of the defined groups and appends the new ones.
 * The project keeps one central list of groups and a match's group must be one of them, so
 * every place where data comes in (CSV import, file import, session restore) calls this.
 */
export function withPlanGroups(groups: string[], plan: PlannedMatch[]): string[] {
  const used = plan.flatMap((match) => (match.group ? [match.group] : []));
  return [...new Set([...groups, ...used])];
}

export const DEMO_PLAN = parsePlan(`FC Bayern München;SV Werder Bremen;A
Celtic Glasgow;Olympique Marseille;A
FC St. Pauli;SV Babelsberg 03;B
FC Carl Zeiss Jena;BSG Chemie Leipzig;B
Olympique Marseille;FC Bayern München;A
SV Werder Bremen;Celtic Glasgow;A
BSG Chemie Leipzig;FC St. Pauli;B
SV Babelsberg 03;FC Carl Zeiss Jena;B
FC Bayern München;Celtic Glasgow;A
Olympique Marseille;SV Werder Bremen;A
FC St. Pauli;FC Carl Zeiss Jena;B
BSG Chemie Leipzig;SV Babelsberg 03;B`);
