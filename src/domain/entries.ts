import type { PlannedMatch } from "./match";

/**
 * A longer break in the game plan, e.g. for lunch or before the finals. It sits after the first
 * `after` matches, so its place survives any change to the matches themselves. Breaks with the
 * same `after` follow each other in the order of the list.
 */
export interface PlannedBreak {
  after: number;
  durationMs: number;
}

/** A line of the game plan as it is shown: a match or a break, each with its index in its list. */
export type PlanEntry = { kind: "match"; index: number } | { kind: "break"; index: number };

/** The matches and breaks in the order they happen. */
export function planEntries(matchCount: number, breaks: readonly PlannedBreak[]): PlanEntry[] {
  const entries: PlanEntry[] = [];
  const breaksAfter = (after: number) =>
    breaks.flatMap((b, index) => (b.after === after ? [{ kind: "break" as const, index }] : []));
  for (let match = 0; match < matchCount; match++) {
    entries.push(...breaksAfter(match), { kind: "match", index: match });
  }
  // Breaks past the last match, or after a match that was removed since.
  entries.push(
    ...breaks.flatMap((b, index) =>
      b.after >= matchCount ? [{ kind: "break" as const, index }] : [],
    ),
  );
  return entries;
}

/** The plan after moving the line at position `from` to position `to` of `planEntries`. */
export interface Reordered {
  plan: PlannedMatch[];
  breaks: PlannedBreak[];
  /** Where the match that was at `current` is now. */
  current: number;
}

/**
 * Moves a line of the game plan, a match or a break, to another position. The match on the board
 * stays on the board: `current` follows it to its new place.
 */
export function moveEntry(
  plan: readonly PlannedMatch[],
  breaks: readonly PlannedBreak[],
  current: number,
  from: number,
  to: number,
): Reordered {
  const entries = planEntries(plan.length, breaks);
  const [moved] = entries.splice(from, 1);
  if (moved) entries.splice(to, 0, moved);

  const order: number[] = [];
  const nextBreaks: PlannedBreak[] = [];
  for (const entry of entries) {
    if (entry.kind === "match") order.push(entry.index);
    else nextBreaks.push({ ...breaks[entry.index]!, after: order.length });
  }
  return {
    plan: order.map((index) => plan[index]!),
    breaks: nextBreaks,
    // A match beyond the plan stays beyond it.
    current: current < plan.length ? order.indexOf(current) : current,
  };
}
