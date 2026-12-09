import type { Look } from "../shared/state";
import type { Crests } from "./crests";
import type { PlannedBreak } from "./entries";
import type { PlannedMatch } from "./match";
import type { TeamEntry } from "./tournament";

export type SoundKind = "kickoff" | "goal" | "ending" | "over";

export const SOUND_KINDS: SoundKind[] = ["kickoff", "goal", "ending", "over"];

export interface SoundFile {
  name: string;
  blob: Blob;
}

/**
 * Everything a tournament needs: the teams, the game plan and the sounds. Saved as a zip with the
 * extension `.anzeigetafel` (earlier versions saved `.zip`, which still loads):
 *
 *     manifest.json         `{ "version": 2 }`, the file format's version (see `PROJECT_VERSION`)
 *     plan.csv              one match per line, `Team1;Team2`, optionally `;Gruppe;Name` (see `parsePlan`)
 *     settings.json         current match, groups, teams, breaks, disabled sounds, times and look (optional, see `Settings`)
 *     crests.json           team name to its crest's file, e.g. `crests/1.png` (optional)
 *     crests/*.png          the club crests
 *     sounds/kickoff/*      one is picked at random when a match kicks off
 *     sounds/goal/*         one is picked at random when a goal is scored
 *     sounds/ending/*       one is picked at random when the match is ending soon
 *     sounds/over/*         one is picked at random when the match is over
 *
 * An empty sound folder means: use the built-in sound. A kind in `disabledSounds` plays nothing.
 */
export interface Project extends Settings {
  name: string;
  plan: PlannedMatch[];
  sounds: Record<SoundKind, SoundFile[]>;
  /** Optional: a team without a crest shows only its name. */
  crests: Crests;
  /**
   * When the project was last saved as a file, in milliseconds since the epoch, or null if it
   * never was. It is kept in the browser only, not in the file: a loaded file counts as saved
   * when it was written.
   */
  savedAt: number | null;
}

export interface Settings {
  /** Index of the match on the board. Equal to the plan's length for a match beyond the plan. */
  current: number;
  /**
   * The groups a match can be assigned to, in display order. Empty for a tournament without
   * groups, which is the default: then nothing about groups shows up.
   */
  groups: string[];
  /**
   * The teams, which the game plan is generated from (see `generatePlan`). The plan may differ
   * from them: it can be edited by hand. Importing a file adds every team the plan names, so
   * files from before the teams were kept get theirs too.
   */
  teams: TeamEntry[];
  /** The longer breaks between the matches of the plan. */
  breaks: PlannedBreak[];
  /** Kinds that play no sound at all, neither their own files nor the built-in one. */
  disabledSounds: SoundKind[];
  timing: Timing;
  look: Look;
}

export interface Timing {
  durationMs: number;
  /** From this much time left on, the clock shows "ending soon". */
  endingSoonMs: number;
  /**
   * When the first match starts, as `HH:MM`. Optional: with it, the plan shows when each
   * match starts (see `plannedStarts`).
   */
  startTime: string | null;
  /** The break between two matches, for the planned start times. */
  breakMs: number;
}

const MINUTE = 60_000;

export function emptyProject(name = "Neues Projekt"): Project {
  return {
    name,
    plan: [],
    sounds: { kickoff: [], goal: [], ending: [], over: [] },
    crests: {},
    savedAt: null,
    current: 0,
    groups: [],
    teams: [],
    breaks: [],
    disabledSounds: [],
    timing: { durationMs: 10 * MINUTE, endingSoonMs: 30_000, startTime: null, breakMs: 0 },
    look: { layout: "classic", theme: "dark", teamScale: 1, clockScale: 1 },
  };
}

/**
 * Puts another project in place of this one. Settings change leaf by leaf, so a store only
 * re-renders what actually differs.
 */
export function replaceProject(project: Project, next: Project) {
  project.name = next.name;
  project.plan = next.plan;
  project.sounds = next.sounds;
  project.crests = next.crests;
  project.current = next.current;
  project.groups = next.groups;
  project.teams = next.teams;
  project.breaks = next.breaks;
  project.disabledSounds = next.disabledSounds;
  project.savedAt = next.savedAt;
  Object.assign(project.timing, next.timing);
  Object.assign(project.look, next.look);
}

/** Turns a kind of sound on or off. */
export function setSoundEnabled(project: Project, kind: SoundKind, enabled: boolean) {
  const index = project.disabledSounds.indexOf(kind);
  if (!enabled && index === -1) project.disabledSounds.push(kind);
  if (enabled && index !== -1) project.disabledSounds.splice(index, 1);
}

/** A team's code typed in by hand: one to four capital letters or digits. */
export function isTeamCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Z0-9ÄÖÜ]{1,4}$/.test(code);
}

/** A color as `#rrggbb`. */
export function isColor(color: unknown): color is string {
  return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
}
