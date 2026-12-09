import type { PlannedMatch } from "./match";

/**
 * The game plan format: one match per line, `Team1;Team2`, as the legacy app wrote it. An
 * optional third column names the match's group: `Team1;Team2;A`, and an optional fourth what
 * the match is called: `Sieger Halbfinale 1;Sieger Halbfinale 2;;Finale`. A team may be a
 * reference (see `parseRef`). Only blank lines are skipped: a match whose teams are not named
 * yet (`;`) stays, so the plan keeps its order.
 */
export function parsePlan(csv: string): PlannedMatch[] {
  return csv
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [home = "", away = "", group = "", name = ""] = line
        .split(";")
        .map((part) => part.trim());
      return { home, away, ...(group && { group }), ...(name && { name }) };
    });
}

/**
 * Writes the group and name columns only as far as a match needs them, so plans without groups
 * or names stay legacy.
 */
export function formatPlan(plan: PlannedMatch[]): string {
  return plan
    .map((match) => {
      const columns = [match.home, match.away, match.group ?? "", match.name ?? ""];
      while (columns.length > 2 && columns[columns.length - 1] === "") columns.pop();
      return `${columns.join(";")}\n`;
    })
    .join("");
}

/** Whether text can be a cell of the plan's CSV: without a semicolon or line break. */
export function isCsvCell(text: string): boolean {
  return !/[;\r\n]/.test(text);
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
