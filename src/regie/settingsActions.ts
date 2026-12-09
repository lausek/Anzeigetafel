import type { StoreSetter } from "solid-js";
import type { Look } from "../shared/state";
import { setSoundEnabled, type Project, type SoundKind } from "../domain/project";
import { stopKind, stopSounds } from "./sounds";

const MINUTE = 60_000;

/** The project's times, the board's look and the sounds. */
export function createSettingsActions(setProject: StoreSetter<Project>) {
  return {
    setDurationMinutes: (minutes: number) =>
      setProject((s) => {
        s.timing.durationMs = minutes * MINUTE;
      }),
    setEndingSoonSeconds: (seconds: number) =>
      setProject((s) => {
        s.timing.endingSoonMs = seconds * 1000;
      }),
    /** The tournament's start time as `HH:MM`, or null for none. */
    setStartTime: (time: string | null) =>
      setProject((s) => {
        s.timing.startTime = time;
      }),
    setBreakMinutes: (minutes: number) =>
      setProject((s) => {
        s.timing.breakMs = minutes * MINUTE;
      }),
    setLook: (look: Partial<Look>) =>
      setProject((s) => {
        Object.assign(s.look, look);
      }),
    /** Turns a kind of sound on or off. Turned off, it stops right away. */
    setSoundEnabled: (kind: SoundKind, enabled: boolean) => {
      if (!enabled) stopKind(kind);
      setProject((s) => {
        setSoundEnabled(s, kind, enabled);
      });
    },
    addSounds: (kind: SoundKind, files: readonly File[]) =>
      setProject((s) => {
        for (const file of files) s.sounds[kind].push({ name: file.name, blob: file });
      }),
    removeSound: (kind: SoundKind, index: number) => {
      stopSounds();
      setProject((s) => {
        s.sounds[kind].splice(index, 1);
      });
    },
  };
}

export type SettingsActions = ReturnType<typeof createSettingsActions>;
