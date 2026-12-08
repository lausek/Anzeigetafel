import { planEntries, type PlannedBreak } from "./entries";
import type { Timing } from "./project";

const MINUTE = 60_000;
const DAY_MINUTES = 24 * 60;

/** A time of day as `HH:MM`, like the value of an `<input type="time">`. */
const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isTimeOfDay(value: unknown): value is string {
  return typeof value === "string" && TIME_OF_DAY.test(value);
}

/**
 * Reads a time of day the way people type it: `10`, `9:30`, `9.30`, `930` or `10:30`.
 * Returns it as `HH:MM`, or null if it is no time of day.
 */
export function parseTimeOfDay(text: string): string | null {
  const match = /^(\d{1,2})(?:\s*[:.h]?\s*(\d{2}))?\s*(?:uhr)?$/i.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours > 23 || minutes > 59) return null;
  return formatTime(hours * 60 + minutes);
}

/** When each match and each break starts, as `HH:MM`, by their index in their list. */
export interface Schedule {
  matches: string[];
  breaks: string[];
}

/**
 * When each match and break of the plan starts, if the tournament has a start time: the matches
 * follow each other with their play time and the break in between, and a longer break pushes
 * everything after it back by its length. Null without a start time. Planned times only, a match
 * that starts late does not shift the ones after it.
 */
export function plannedStarts(
  timing: Timing,
  matchCount: number,
  breaks: readonly PlannedBreak[],
): Schedule | null {
  const match = timing.startTime ? TIME_OF_DAY.exec(timing.startTime) : null;
  if (!match) return null;
  const slot = (timing.durationMs + timing.breakMs) / MINUTE;
  const schedule: Schedule = { matches: [], breaks: [] };
  let time = Number(match[1]) * 60 + Number(match[2]);
  for (const entry of planEntries(matchCount, breaks)) {
    if (entry.kind === "match") {
      schedule.matches[entry.index] = formatTime(time);
      time += slot;
    } else {
      schedule.breaks[entry.index] = formatTime(time);
      time += breaks[entry.index]!.durationMs / MINUTE;
    }
  }
  return schedule;
}

/** Minutes since midnight as `HH:MM`, wrapping past midnight. */
function formatTime(minutes: number): string {
  const total = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
