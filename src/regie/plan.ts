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

export const DEMO_PLAN = parsePlan(`TSV Lindenhof;SC Eichenbach
SG Buchenau;VfR Erlenbach
SV Ulmental;FC Ahornfeld
TSV Lindenhof;SG Buchenau
SC Eichenbach;SV Ulmental
VfR Erlenbach;FC Ahornfeld
TSV Lindenhof;SV Ulmental
SG Buchenau;FC Ahornfeld
SC Eichenbach;VfR Erlenbach`);
