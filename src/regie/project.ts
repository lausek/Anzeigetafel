import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import type { Look } from "../shared/state";
import { confirmDialog } from "./Dialog";
import type { PlannedMatch } from "./game";
import { DEMO_PLAN, formatPlan, parsePlan } from "./plan";

export type SoundKind = "goal" | "ending" | "over";

export const SOUND_KINDS: SoundKind[] = ["goal", "ending", "over"];

export interface SoundFile {
  name: string;
  blob: Blob;
}

/**
 * Everything a tournament needs: the game plan and the sounds. Exported as a zip:
 *
 *     plan.csv              one match per line, `Team1;Team2`
 *     settings.json         current match, times and look (optional, see `Settings`)
 *     sounds/goal/*         one is picked at random when a goal is scored
 *     sounds/ending/*       one is picked at random when the match is ending soon
 *     sounds/over/*         one is picked at random when the match is over
 *
 * An empty sound folder means: use the built-in sound.
 */
export interface Project extends Settings {
  name: string;
  plan: PlannedMatch[];
  sounds: Record<SoundKind, SoundFile[]>;
}

export interface Settings {
  /** Index of the match on the board. Equal to the plan's length for a match beyond the plan. */
  current: number;
  timing: Timing;
  look: Look;
}

export interface Timing {
  durationMs: number;
  /** From this much time left on, the clock shows "ending soon". */
  endingSoonMs: number;
}

const MINUTE = 60_000;

export function emptyProject(name = "Neues Projekt"): Project {
  return {
    name,
    plan: [],
    sounds: { goal: [], ending: [], over: [] },
    current: 0,
    timing: { durationMs: 10 * MINUTE, endingSoonMs: MINUTE },
    look: { theme: "dark", teamScale: 1, clockScale: 1 },
  };
}

export function demoProject(): Project {
  return { ...emptyProject("Demo-Turnier"), plan: DEMO_PLAN.map((match) => ({ ...match })) };
}

export async function exportProject(project: Project): Promise<Blob> {
  const { current, timing, look } = project;
  const settings: Settings = { current, timing, look };
  const files: Zippable = {
    "plan.csv": strToU8(formatPlan(project.plan)),
    "settings.json": strToU8(JSON.stringify(settings, null, 2)),
  };
  for (const kind of SOUND_KINDS) {
    for (const sound of project.sounds[kind]) {
      // Audio is compressed already, deflating it again only costs time.
      files[`sounds/${kind}/${sound.name}`] = [
        new Uint8Array(await sound.blob.arrayBuffer()),
        { level: 0 },
      ];
    }
  }
  return new Blob([zipSync(files)], { type: "application/zip" });
}

/** Asks before the current project is replaced by another one. */
export function confirmReplace(): Promise<boolean> {
  return confirmDialog({
    title: "Aktuelles Projekt ersetzen?",
    message: "Speichere es vorher unter „Einstellungen“ als Datei, wenn du es behalten willst.",
    confirmLabel: "Ersetzen",
    danger: true,
  });
}

export class ProjectFormatError extends Error {}

/** What to tell the user when `importProject` failed. */
export function importErrorMessage(error: unknown): string {
  if (error instanceof ProjectFormatError) return error.message;
  console.error(error);
  return "Das Projekt ließ sich nicht lesen.";
}

export async function importProject(file: File): Promise<Project> {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new ProjectFormatError("Die Datei ist kein gültiges Zip-Archiv.");
  }

  // Zips made by hand often wrap everything in one folder, so match on the path's end.
  const paths = Object.keys(entries).filter((path) => !path.endsWith("/") && !isJunk(path));
  const planPath = paths.find((path) => /(^|\/)plan\.csv$/i.test(path));
  if (!planPath) {
    throw new ProjectFormatError("Im Projekt fehlt die Datei plan.csv.");
  }

  const project = emptyProject(file.name.replace(/\.zip$/i, ""));
  project.plan = parsePlan(decodeText(entries[planPath]!));
  const settingsPath = paths.find((path) => /(^|\/)settings\.json$/i.test(path));
  if (settingsPath) {
    Object.assign(project, parseSettings(strFromU8(entries[settingsPath]!), project.plan.length));
  }
  for (const path of paths) {
    const match = /(?:^|\/)sounds\/(goal|ending|over)\/([^/]+)$/i.exec(path);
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

/** Files the OS adds to a zip: Finder's `__MACOSX/` and `._*` copies, `.DS_Store`, `Thumbs.db`. */
function isJunk(path: string): boolean {
  const name = path.split("/").pop() ?? "";
  if (/(^|\/)__MACOSX\//.test(path)) return true;
  return name.startsWith(".") || /^(thumbs\.db|desktop\.ini)$/i.test(name);
}

function parseSettings(text: string, planLength: number): Settings {
  const invalid = new ProjectFormatError("Die Datei settings.json im Projekt ist ungültig.");
  let settings: Partial<Settings> | null;
  try {
    settings = JSON.parse(text);
  } catch {
    throw invalid;
  }
  const { current, timing, look }: Partial<Settings> = settings ?? {};
  if (!isNumber(current, 0) || !Number.isInteger(current) || current > planLength) throw invalid;
  if (!timing || !isNumber(timing.durationMs, 1) || !isNumber(timing.endingSoonMs, 0)) {
    throw invalid;
  }
  if (
    !look ||
    (look.theme !== "dark" && look.theme !== "light") ||
    !isNumber(look.teamScale, 0) ||
    !isNumber(look.clockScale, 0)
  ) {
    throw invalid;
  }
  return {
    current,
    timing: { durationMs: timing.durationMs, endingSoonMs: timing.endingSoonMs },
    look: { theme: look.theme, teamScale: look.teamScale, clockScale: look.clockScale },
  };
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
