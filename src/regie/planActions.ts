import { createMemo, type Store, type StoreSetter } from "solid-js";
import type { PlannedMatch, Side } from "../domain/match";
import { isCsvCell, parsePlan } from "../domain/planCsv";
import {
  addBreak,
  addMatch,
  moveLine,
  removeBreak,
  removeMatch,
  setBreakDuration,
  setMatchGroup,
  setMatchName,
  setMatchTeam,
  useImportedPlan,
  useSuggestedPlan,
} from "../domain/planEdits";
import type { Project } from "../domain/project";
import { decodeText } from "../domain/projectFile";
import { generateFinals, generatePlan, matchesTeams } from "../domain/tournament";
import { editor } from "./edit";
import type { Game } from "./game";

/** Why the plan can't be suggested from the teams right now. */
export type SuggestionBlocked =
  /** Fewer than two teams. */
  | "noTeams"
  /** The plan's matches are what the teams would make already. */
  | "unchanged"
  /** The clock of the match on the board is started. */
  | "clockOn";

/** Everything the operator can do with the game plan and its breaks. */
export function createPlanActions(
  project: Store<Project>,
  setProject: StoreSetter<Project>,
  game: Game,
) {
  const edit = editor(setProject);

  /** The plan the teams make: a round robin per group, then the finals if the groups allow. */
  const suggestion = createMemo(() => generatePlan(project.teams, project.groups));

  const clockOn = () => {
    const { phase } = game.clock();
    return phase === "running" || phase === "paused";
  };

  return {
    suggestion,
    /** Whether the teams allow the finals (see `generateFinals`). */
    hasFinals: () => generateFinals(project.teams, project.groups) !== null,
    suggestionBlocked: (): SuggestionBlocked | null => {
      if (suggestion().length === 0) return "noTeams";
      if (matchesTeams(project.plan, suggestion())) return "unchanged";
      if (clockOn()) return "clockOn";
      return null;
    },
    /** Puts the suggested plan in place of the matches, with its first match on the board. */
    useSuggestion: () => {
      edit(useSuggestedPlan)(suggestion());
      game.loadMatch(0);
    },
    /** Reads a plan file, see `parsePlan`. */
    readCsv: async (file: Blob): Promise<PlannedMatch[]> =>
      parsePlan(decodeText(new Uint8Array(await file.arrayBuffer()))),
    /** Puts a plan read from a file in place of the matches, with its first match on the board. */
    useImported: (plan: PlannedMatch[]) => {
      edit(useImportedPlan)(plan);
      game.loadMatch(0);
    },
    /** Whether the match is on the board with its clock started, which keeps it in the plan. */
    isOnClock: (index: number) => clockOn() && index === project.current,
    /** Moves a line of the plan, a match or a break; the match on the board stays on it. */
    move: edit(moveLine),
    addMatch: edit(addMatch),
    /** Removes a match from the plan. The match on the board stays, unless it is the one removed. */
    removeMatch: (index: number) => {
      const isCurrent = index === project.current;
      edit(removeMatch)(index);
      if (isCurrent) game.resetClock();
    },
    /** Names the match, or clears its name. Returns false for a name the plan file can't hold. */
    setMatchName: (index: number, text: string): boolean => {
      const name = text.trim();
      if (!isCsvCell(name)) return false;
      edit(setMatchName)(index, name);
      return true;
    },
    setMatchGroup: edit(setMatchGroup),
    setMatchTeam: edit(setMatchTeam) as (index: number, side: Side, name: string) => void,
    addBreak: edit(addBreak),
    removeBreak: edit(removeBreak),
    setBreakDuration: edit(setBreakDuration),
  };
}

export type PlanActions = ReturnType<typeof createPlanActions>;
