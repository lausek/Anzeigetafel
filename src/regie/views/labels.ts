import type { Layout, Look, Phase } from "../../shared/state";
import type { SoundKind } from "../../domain/project";

/** The words the pages use for the values of the domain. */

export const PHASE_LABEL: Record<Phase, string> = {
  ready: "Bereit",
  running: "Läuft",
  paused: "Pausiert",
  over: "Spielende",
};

export const SOUND_LABEL: Record<SoundKind, string> = {
  kickoff: "Anpfiff",
  goal: "Tor",
  ending: "Spiel endet bald",
  over: "Spielende",
};

export const LAYOUT_OPTIONS = [
  { value: "classic", label: "Klassisch" },
  { value: "halves", label: "Hälften" },
  { value: "row", label: "Eine Zeile" },
  { value: "codes", label: "Kürzel" },
] as const satisfies readonly { value: Layout; label: string }[];

export const THEMES = [
  { value: "dark", label: "Weiß auf Schwarz" },
  { value: "light", label: "Schwarz auf Weiß" },
] as const satisfies readonly { value: Look["theme"]; label: string }[];
