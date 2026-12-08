import type { Match } from "../shared/state";

/**
 * The legacy game plan format: one match per line, `Team1;Team2`. Only blank lines are
 * skipped: a match whose teams are not named yet (`;`) stays, so the plan keeps its order.
 */
export function parsePlan(csv: string): Match[] {
  return csv
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [home = "", away = ""] = line.split(";").map((part) => part.trim());
      return { home, away };
    });
}

export function formatPlan(plan: Match[]): string {
  return plan.map((match) => `${match.home};${match.away}\n`).join("");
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
