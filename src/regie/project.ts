import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { LAYOUTS, type Look } from "../shared/state";
import type { PlannedMatch } from "./game";
import { formatPlan, parsePlan, withPlanGroups } from "./plan";
import { parseRef } from "./references";
import { crestBytes, crestFromBytes, type Crests } from "./crests";
import {
  DEMO_GROUPS,
  DEMO_TEAMS,
  generatePlan,
  isTeamName,
  withFinalsBreaks,
  teamsOf,
  withPlanTeams,
  type TeamEntry,
} from "./tournament";
import { isTimeOfDay } from "./schedule";
import type { PlannedBreak } from "./entries";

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

export function demoProject(): Project {
  const teams = DEMO_TEAMS.map((team) => ({ ...team }));
  const groups = [...DEMO_GROUPS];
  const plan = generatePlan(teams, groups);
  return {
    ...emptyProject("Demo-Turnier"),
    teams,
    groups,
    plan,
    breaks: withFinalsBreaks(plan, []),
  };
}

/**
 * The version of the project file format. Raise it only for a change that a Regie which knows
 * the previous version would read wrong; additions it can safely ignore keep the version. Files
 * from before the manifest have no version and count as version 1. Once a version needs it,
 * `importProject` reads older files by migrating them step by step.
 *
 * Version 2 adds named matches (knockout matches with penalties) and references to other
 * matches' outcomes as teams, which a version 1 Regie would count as ordinary matches and teams.
 * A project without them is saved as version 1, so older Regies still open it.
 */
export const PROJECT_VERSION = 2;

/** The oldest version that reads the project right. */
function versionOf(project: Project): number {
  const needsKnockout = project.plan.some(
    (match) => !!match.name || !!parseRef(match.home) || !!parseRef(match.away),
  );
  return needsKnockout ? 2 : 1;
}

/** The extension project files are saved with. */
export const PROJECT_EXTENSION = "anzeigetafel";

/** What the file dialog offers when loading a project: today's files and the older zips. */
export const PROJECT_ACCEPT = `.${PROJECT_EXTENSION},.zip,application/zip`;

interface Manifest {
  version: number;
}

export async function exportProject(project: Project): Promise<Blob> {
  const { current, groups, teams, breaks, disabledSounds, timing, look } = project;
  const settings: Settings = { current, groups, teams, breaks, disabledSounds, timing, look };
  const manifest: Manifest = { version: versionOf(project) };
  const files: Zippable = {
    "manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
    "plan.csv": strToU8(formatPlan(project.plan)),
    "settings.json": strToU8(JSON.stringify(settings, null, 2)),
  };
  Object.assign(files, crestFiles(project));
  for (const kind of SOUND_KINDS) {
    for (const sound of project.sounds[kind]) {
      // Audio is compressed already, deflating it again only costs time.
      files[`sounds/${kind}/${sound.name}`] = [
        new Uint8Array(await sound.blob.arrayBuffer()),
        { level: 0 },
      ];
    }
  }
  // Typed as plain bytes, not as a zip: a browser saving it as a download could otherwise
  // "fix" the extension to `.zip`.
  return new Blob([zipSync(files)], { type: "application/octet-stream" });
}

/**
 * `crests.json` and the crest files. Only the teams and the teams of the plan keep their crest:
 * one that was renamed or removed would otherwise stay in the project unseen.
 */
function crestFiles(project: Project): Zippable {
  const index: Record<string, string> = {};
  const files: Zippable = {};
  const names = new Set([...project.teams.map((team) => team.name), ...teamsOf(project.plan)]);
  for (const team of names) {
    const crest = project.crests[team];
    if (!crest) continue;
    const path = `crests/${Object.keys(index).length + 1}.png`;
    index[team] = path;
    // PNG is compressed already.
    files[path] = [crestBytes(crest), { level: 0 }];
  }
  if (Object.keys(index).length === 0) return {};
  return { ...files, "crests.json": strToU8(JSON.stringify(index, null, 2)) };
}

export class ProjectFormatError extends Error {}

export async function importProject(file: File): Promise<Project> {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ProjectFormatError("Die Datei ist keine gültige Projektdatei.");
  }

  // Zips made by hand often wrap everything in one folder, so match on the path's end.
  const paths = Object.keys(entries).filter((path) => !path.endsWith("/") && !isJunk(path));
  const manifestPath = paths.find((path) => /(^|\/)manifest\.json$/i.test(path));
  const version = manifestPath ? parseManifest(strFromU8(entries[manifestPath]!)).version : 1;
  if (version > PROJECT_VERSION) {
    throw new ProjectFormatError(
      "Das Projekt wurde mit einer neueren Version der Anzeigetafel gespeichert. Lade die Seite neu, um die neueste Version zu verwenden.",
    );
  }
  const planPath = paths.find((path) => /(^|\/)plan\.csv$/i.test(path));
  if (!planPath) {
    throw new ProjectFormatError("Im Projekt fehlt die Datei plan.csv.");
  }

  const project = emptyProject(file.name.replace(/\.(anzeigetafel|zip)$/i, ""));
  project.savedAt = file.lastModified || null;
  project.plan = parsePlan(decodeText(entries[planPath]!));
  const settingsPath = paths.find((path) => /(^|\/)settings\.json$/i.test(path));
  if (settingsPath) {
    Object.assign(project, parseSettings(strFromU8(entries[settingsPath]!), project.plan.length));
  }
  project.groups = withPlanGroups(project.groups, project.plan);
  project.teams = withPlanTeams(project.teams, project.plan);
  const crestsPath = paths.find((path) => /(^|\/)crests\.json$/i.test(path));
  if (crestsPath) project.crests = readCrests(entries, crestsPath);
  for (const path of paths) {
    const match = /(?:^|\/)sounds\/(kickoff|goal|ending|over)\/([^/]+)$/i.exec(path);
    if (!match) continue;
    const kind = match[1]!.toLowerCase() as SoundKind;
    const name = match[2]!;
    project.sounds[kind].push({
      name,
      blob: new Blob([entries[path]! as Uint8Array<ArrayBuffer>], { type: audioType(name) }),
    });
  }
  return project;
}

/** Reads `crests.json` and the files it names, which lie next to it. */
function readCrests(entries: Record<string, Uint8Array>, indexPath: string): Crests {
  const invalid = new ProjectFormatError("Die Datei crests.json im Projekt ist ungültig.");
  let index: unknown;
  try {
    index = JSON.parse(strFromU8(entries[indexPath]!));
  } catch {
    throw invalid;
  }
  if (typeof index !== "object" || index === null || Array.isArray(index)) throw invalid;
  const folder = indexPath.slice(0, indexPath.lastIndexOf("/") + 1);
  const crests: Crests = {};
  for (const [team, path] of Object.entries(index)) {
    const bytes = typeof path === "string" ? entries[folder + path] : undefined;
    if (!bytes) {
      throw new ProjectFormatError(`Im Projekt fehlt das Wappen von ${team} (${String(path)}).`);
    }
    crests[team.trim()] = crestFromBytes(bytes);
  }
  return crests;
}

/** Files the OS adds to a zip: Finder's `__MACOSX/` and `._*` copies, `.DS_Store`, `Thumbs.db`. */
function isJunk(path: string): boolean {
  const name = path.split("/").pop() ?? "";
  if (/(^|\/)__MACOSX\//.test(path)) return true;
  return name.startsWith(".") || /^(thumbs\.db|desktop\.ini)$/i.test(name);
}

function parseManifest(text: string): Manifest {
  const invalid = new ProjectFormatError("Die Datei manifest.json im Projekt ist ungültig.");
  let manifest: Partial<Manifest> | null;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw invalid;
  }
  const version = manifest?.version;
  if (!isNumber(version, 1) || !Number.isInteger(version)) throw invalid;
  return { version };
}

function parseSettings(text: string, planLength: number): Settings {
  const invalid = new ProjectFormatError("Die Datei settings.json im Projekt ist ungültig.");
  let settings: Partial<Settings> | null;
  try {
    settings = JSON.parse(text);
  } catch {
    throw invalid;
  }
  // Files from before groups, teams, breaks or disabled sounds have none.
  const {
    current,
    groups = [],
    teams = [],
    breaks = [],
    disabledSounds = [],
    timing,
    look,
  }: Partial<Settings> = settings ?? {};
  if (!isNumber(current, 0) || !Number.isInteger(current) || current > planLength) throw invalid;
  // A semicolon or line break would corrupt the group column of plan.csv.
  if (
    !Array.isArray(groups) ||
    !groups.every((g) => typeof g === "string" && g.trim() && !/[;\r\n]/.test(g))
  ) {
    throw invalid;
  }
  if (
    !Array.isArray(teams) ||
    !teams.every(
      (team) =>
        typeof team?.name === "string" &&
        isTeamName(team.name) &&
        (team.group === undefined || typeof team.group === "string") &&
        (team.code === undefined || isTeamCode(team.code)) &&
        (team.color === undefined || isColor(team.color)),
    )
  ) {
    throw invalid;
  }
  if (
    !Array.isArray(breaks) ||
    !breaks.every(
      (b) =>
        isNumber(b?.after, 0) &&
        Number.isInteger(b.after) &&
        b.after <= planLength &&
        isNumber(b.durationMs, 0),
    )
  ) {
    throw invalid;
  }
  if (
    !Array.isArray(disabledSounds) ||
    !disabledSounds.every((kind) => SOUND_KINDS.includes(kind))
  ) {
    throw invalid;
  }
  if (!timing || !isNumber(timing.durationMs, 1) || !isNumber(timing.endingSoonMs, 0)) {
    throw invalid;
  }
  // Files from before the start time and break have neither.
  const { startTime = null, breakMs = 0 } = timing;
  if ((startTime !== null && !isTimeOfDay(startTime)) || !isNumber(breakMs, 0)) throw invalid;
  if (
    !look ||
    (look.theme !== "dark" && look.theme !== "light") ||
    !isNumber(look.teamScale, 0) ||
    !isNumber(look.clockScale, 0)
  ) {
    throw invalid;
  }
  const groupNames = groups.map((g) => g.trim());
  return {
    current,
    groups: groupNames,
    teams: uniqueTeams(teams, groupNames),
    breaks: breaks.map(({ after, durationMs }) => ({ after, durationMs })),
    disabledSounds: [...new Set(disabledSounds)],
    timing: {
      durationMs: timing.durationMs,
      endingSoonMs: timing.endingSoonMs,
      startTime,
      breakMs,
    },
    look: {
      // Files from before the layouts have none, and a layout a newer Regie added shows the
      // classic one.
      layout: LAYOUTS.includes(look.layout) ? look.layout : "classic",
      theme: look.theme,
      teamScale: look.teamScale,
      clockScale: look.clockScale,
    },
  };
}

/** Each team once, by its trimmed name. A group that is not one of `groups` is dropped. */
function uniqueTeams(teams: TeamEntry[], groups: string[]): TeamEntry[] {
  const seen = new Set<string>();
  return teams.flatMap(({ name, group, code, color }) => {
    const trimmed = name.trim();
    if (seen.has(trimmed)) return [];
    seen.add(trimmed);
    return [
      {
        name: trimmed,
        ...(group && groups.includes(group) && { group }),
        ...(code && { code }),
        ...(color && { color }),
      },
    ];
  });
}

/** A team's code typed in by hand: one to four capital letters or digits. */
export function isTeamCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Z0-9ÄÖÜ]{1,4}$/.test(code);
}

/** A color as `#rrggbb`. */
export function isColor(color: unknown): color is string {
  return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
}

function isNumber(value: unknown, min: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min;
}

/** Reads a plan file. The old desktop app wrote Windows-1252, newer files are UTF-8. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function audioType(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase();
  const types: Record<string, string> = {
    wav: "audio/wav",
    mp3: "audio/mpeg",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    flac: "audio/flac",
  };
  return types[extension ?? ""] ?? "application/octet-stream";
}

/** A name that is safe as a file name on every OS. */
export function fileName(name: string, extension: string): string {
  const safe = name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "Projekt";
  return `${safe}.${extension}`;
}
