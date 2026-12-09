import { createSignal, type Store, type StoreSetter } from "solid-js";
import type { Project } from "../domain/project";
import {
  addGroup,
  addTeams,
  canRename,
  canSetCode,
  groupUsage,
  isTaken,
  nextGroup,
  normalizeCode,
  removeGroup,
  removeTeam,
  renameTeam,
  setCrest,
  setTeamCode,
  setTeamColor,
  setTeamGroup,
} from "../domain/teams";
import { bestFupaCrest } from "./crests";
import { editor } from "./edit";

/** Everything the operator can do with the teams, their groups and their crests. */
export function createTeamActions(project: Store<Project>, setProject: StoreSetter<Project>) {
  const edit = editor(setProject);

  /** Sets a crest, unless the team was renamed or removed in the meantime. */
  const setCrestOf = (team: string, crest: string | null) => {
    if (isTaken(project, team)) edit(setCrest)(team, crest);
  };

  /** How far filling in the missing crests got, while it runs. */
  const [filling, setFilling] = createSignal<{ done: number; total: number } | null>(null);
  /** Whether the last fill reached FuPa for none of the teams. */
  const [unreachable, setUnreachable] = createSignal(false);

  /**
   * Takes FuPa's best match for every team without a crest. Teams that have one keep it, so an
   * uploaded crest or one picked by hand is never replaced.
   */
  const fillMissingCrests = async () => {
    if (filling()) return;
    const missing = project.teams.map((team) => team.name).filter((team) => !project.crests[team]);
    setUnreachable(false);
    let failed = 0;
    // One after another, so FuPa is not flooded with requests.
    for (const [index, team] of missing.entries()) {
      setFilling({ done: index, total: missing.length });
      try {
        const crest = await bestFupaCrest(team);
        // The user may have picked or uploaded a crest, or renamed the team, in the meantime.
        if (crest && !project.crests[team]) setCrestOf(team, crest);
      } catch (error) {
        failed++;
        console.error(`Das Wappen von ${team} ließ sich nicht von FuPa laden.`, error);
      }
    }
    setUnreachable(missing.length > 0 && failed === missing.length);
    setFilling(null);
  };

  return {
    /** Adds the teams, one per line. Names that are taken or unusable are skipped. */
    add: edit(addTeams),
    /** Renames a team, in the plan and its crest too. Returns false if the name can't be used. */
    rename: (previous: string, text: string): boolean => {
      const name = text.trim();
      if (!canRename(project, previous, name)) return false;
      edit(renameTeam)(previous, name);
      return true;
    },
    remove: edit(removeTeam),
    /**
     * Sets the code typed in by hand, or clears it. Returns false if it can't be a code or another
     * team has it.
     */
    setCode: (name: string, text: string): boolean => {
      const code = normalizeCode(text);
      if (!canSetCode(project, name, code)) return false;
      edit(setTeamCode)(name, code);
      return true;
    },
    /** Sets the color picked by hand, or clears it so the crest's is used again. */
    setColor: edit(setTeamColor),
    setGroup: edit(setTeamGroup),
    setCrest: setCrestOf,
    /** The next free letter for a new group, or undefined once all are taken. */
    nextGroup: () => nextGroup(project.groups),
    addGroup: edit(addGroup),
    /** How many teams and matches lose their group when it is removed. */
    groupUsage: (name: string) => groupUsage(project, name),
    removeGroup: edit(removeGroup),
    /** How far filling in the missing crests got, or null while it does not run. */
    crestFill: filling,
    /** Whether the last fill reached FuPa for none of the teams. */
    crestFillUnreachable: unreachable,
    fillMissingCrests,
  };
}

export type TeamActions = ReturnType<typeof createTeamActions>;
