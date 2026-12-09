import { createMemo, createSignal, type Store } from "solid-js";
import { crestColor } from "./crests";
import type { Project } from "../domain/project";
import { refCode, teamCodes } from "../domain/teamCodes";
import { teamsOf } from "../domain/tournament";

/**
 * Each team's code and club color, as the board shows them: what the operator typed in, or else
 * what the name and the crest give (see `teamCodes` and `crestColor`).
 */
export function createTeamLooks(project: Store<Project>) {
  /** Every team the tournament knows, for codes that differ from each other. */
  const codes = createMemo(() => {
    const names = [
      ...new Set([...project.teams.map((team) => team.name), ...teamsOf(project.plan)]),
    ];
    const fixed: Record<string, string> = {};
    for (const team of project.teams) if (team.code) fixed[team.name] = team.code;
    return teamCodes(names, fixed);
  });

  // Reading a crest's color takes a moment, so it is read once per crest and kept. A finished
  // read bumps the version, which makes everything that asked for a color ask again.
  const crestColors = new Map<string, string | null>();
  const [version, setVersion] = createSignal(0);
  const colorOfCrest = (crest: string): string | null => {
    version();
    if (crestColors.has(crest)) return crestColors.get(crest)!;
    crestColors.set(crest, null);
    crestColor(crest)
      .catch((error: unknown) => {
        console.error(error);
        return null;
      })
      .then((color) => {
        crestColors.set(crest, color);
        if (color) setVersion((v) => v + 1);
      });
    return null;
  };

  const entry = (name: string) => project.teams.find((team) => team.name === name.trim());

  /** The color the team's crest gives, or null without a crest or without a color in it. */
  const colorOfTeamCrest = (name: string): string | null => {
    const crest = project.crests[name.trim()];
    return crest ? colorOfCrest(crest) : null;
  };

  return {
    /** The team's code. A reference still open gets one of its own, like SH1. */
    code: (name: string): string =>
      refCode(name) ?? codes().get(name.trim()) ?? teamCodes([name.trim()]).get(name.trim())!,
    crestColor: colorOfTeamCrest,
    /** The team's color: the one picked by hand, else its crest's. */
    color: (name: string): string | null => entry(name)?.color ?? colorOfTeamCrest(name),
  };
}

export type TeamLooks = ReturnType<typeof createTeamLooks>;
