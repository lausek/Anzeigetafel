import { isTeamCode, type Project } from "./project";
import { canNameTeam, type TeamEntry } from "./tournament";

/** Names for new groups, in the order they are added. */
const GROUP_NAMES = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** The next free letter for a new group, or undefined once all are taken. */
export function nextGroup(groups: readonly string[]): string | undefined {
  return GROUP_NAMES.find((name) => !groups.includes(name));
}

export function isTaken(project: Project, name: string): boolean {
  return project.teams.some((team) => team.name === name);
}

/** The group with the fewest teams, for a new team, so the groups fill up evenly. */
function emptiestGroup(teams: readonly TeamEntry[], groups: readonly string[]) {
  const size = (name: string | undefined) => teams.filter((team) => team.group === name).length;
  return groups.reduce<string | undefined>(
    (emptiest, group) =>
      emptiest === undefined || size(group) < size(emptiest) ? group : emptiest,
    undefined,
  );
}

/** Adds the teams, one per line. Names that are taken or unusable are skipped. */
export function addTeams(project: Project, text: string) {
  for (const line of text.split(/\r?\n/)) {
    const name = line.trim();
    if (!canNameTeam(name) || isTaken(project, name)) continue;
    const group = emptiestGroup(project.teams, project.groups);
    project.teams.push(group ? { name, group } : { name });
  }
}

/** Whether a team can be renamed so: the name is usable and no other team has it. */
export function canRename(project: Project, previous: string, name: string): boolean {
  return name === previous || (canNameTeam(name) && !isTaken(project, name));
}

/** Renames a team, in the plan and its crest too. */
export function renameTeam(project: Project, previous: string, name: string) {
  if (name === previous) return;
  const entry = project.teams.find((team) => team.name === previous);
  if (entry) entry.name = name;
  for (const match of project.plan) {
    if (match.home.trim() === previous) match.home = name;
    if (match.away.trim() === previous) match.away = name;
  }
  const crest = project.crests[previous];
  if (crest) {
    project.crests[name] = crest;
    delete project.crests[previous];
  }
}

export function removeTeam(project: Project, name: string) {
  const index = project.teams.findIndex((team) => team.name === name);
  if (index !== -1) project.teams.splice(index, 1);
}

/** A code as typed in by hand, in the form it is kept: trimmed and in capitals. */
export function normalizeCode(text: string): string {
  return text.trim().toLocaleUpperCase("de");
}

/** Whether a team can get the code: empty to clear it, or a code no other team has. */
export function canSetCode(project: Project, name: string, code: string): boolean {
  if (!code) return true;
  return isTeamCode(code) && !project.teams.some((t) => t.name !== name && t.code === code);
}

/** Sets the team's code typed in by hand, or clears it for one made from its name. */
export function setTeamCode(project: Project, name: string, code: string) {
  const team = project.teams.find((t) => t.name === name);
  if (!team) return;
  if (code) team.code = code;
  else delete team.code;
}

/** Sets the color picked by hand, or clears it so the crest's is used again. */
export function setTeamColor(project: Project, name: string, color: string | null) {
  const team = project.teams.find((t) => t.name === name);
  if (!team) return;
  if (color) team.color = color;
  else delete team.color;
}

/** Puts the team in a group, or in none for an empty `group`. */
export function setTeamGroup(project: Project, name: string, group: string) {
  const team = project.teams.find((t) => t.name === name);
  if (!team) return;
  if (group) team.group = group;
  else delete team.group;
}

/** Sets the team's crest, or removes it for null. */
export function setCrest(project: Project, team: string, crest: string | null) {
  if (crest) project.crests[team] = crest;
  else delete project.crests[team];
}

/**
 * Adds the next free group. With the first group, all teams start in it, rather than in no group
 * at all.
 */
export function addGroup(project: Project) {
  const name = nextGroup(project.groups);
  if (!name) return;
  if (project.groups.length === 0) for (const team of project.teams) team.group = name;
  project.groups.push(name);
}

/** How many teams and matches are in the group, which lose it when it is removed. */
export function groupUsage(project: Project, name: string): { teams: number; matches: number } {
  return {
    teams: project.teams.filter((team) => team.group === name).length,
    matches: project.plan.filter((match) => match.group === name).length,
  };
}

/** Removes a group. Its teams and matches are left in none. */
export function removeGroup(project: Project, name: string) {
  const index = project.groups.indexOf(name);
  if (index !== -1) project.groups.splice(index, 1);
  for (const team of project.teams) if (team.group === name) delete team.group;
  for (const match of project.plan) if (match.group === name) delete match.group;
}
