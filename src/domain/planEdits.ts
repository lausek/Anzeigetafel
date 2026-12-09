import { moveEntry } from "./entries";
import type { PlannedMatch, Side } from "./match";
import { withPlanGroups } from "./planCsv";
import type { Project } from "./project";
import { withFinalsBreaks, withPlanTeams } from "./tournament";

/**
 * Puts a suggested plan in place of the matches. It starts afresh: earlier breaks would sit in the
 * wrong place in the new plan, so only the breaks before the finals are added.
 */
export function useSuggestedPlan(project: Project, plan: readonly PlannedMatch[]) {
  project.plan = plan.map((match) => ({ ...match }));
  project.breaks = withFinalsBreaks(project.plan, []);
}

/**
 * Puts a plan read from a file in place of the matches. The groups and teams it names are added,
 * and every break stays within the new plan.
 */
export function useImportedPlan(project: Project, plan: PlannedMatch[]) {
  project.plan = plan;
  project.groups = withPlanGroups(project.groups, plan);
  project.teams = withPlanTeams(project.teams, plan);
  for (const b of project.breaks) b.after = Math.min(b.after, plan.length);
}

/** Moves a line of the plan, a match or a break, from one position to another. */
export function moveLine(project: Project, from: number, to: number) {
  const moved = moveEntry(project.plan, project.breaks, project.current, from, to);
  project.plan = moved.plan;
  project.breaks = moved.breaks;
  project.current = moved.current;
}

/** Adds a match whose teams are still to be named. */
export function addMatch(project: Project) {
  project.plan.push({ home: "", away: "" });
}

/** Removes a match. The match on the board stays, and breaks keep their place between matches. */
export function removeMatch(project: Project, index: number) {
  project.plan.splice(index, 1);
  if (index < project.current) project.current--;
  for (const b of project.breaks) if (b.after > index) b.after--;
}

/** Names the match, or clears its name for an empty one. */
export function setMatchName(project: Project, index: number, name: string) {
  const match = project.plan[index];
  if (!match) return;
  if (name) match.name = name;
  else delete match.name;
}

/** Puts the match in a group, or in none for an empty `group`. */
export function setMatchGroup(project: Project, index: number, group: string) {
  const match = project.plan[index];
  if (!match) return;
  if (group) match.group = group;
  else delete match.group;
}

export function setMatchTeam(project: Project, index: number, side: Side, name: string) {
  const match = project.plan[index];
  if (match) match[side] = name;
}

/** Adds a break after the last match. */
export function addBreak(project: Project, durationMs: number) {
  project.breaks.push({ after: project.plan.length, durationMs });
}

export function removeBreak(project: Project, index: number) {
  project.breaks.splice(index, 1);
}

export function setBreakDuration(project: Project, index: number, durationMs: number) {
  const pause = project.breaks[index];
  if (pause) pause.durationMs = durationMs;
}
