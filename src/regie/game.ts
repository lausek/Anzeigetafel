import { createMemo, createStore, type Store, type StoreSetter } from "solid-js";
import type { Clock, GameState, Look, Match, Phase, Team } from "../shared/state";
import { crestOf } from "./crests";
import type { Project, SoundKind } from "./project";
import {
  playEndingSoon,
  playGameOver,
  playGoal,
  playKickoff,
  setEndingSoonPaused,
  stopEndingSoon,
  stopGoal,
  stopSounds,
} from "./sounds";

export type Side = "home" | "away";

export interface Score {
  home: number;
  away: number;
}

/** A match of the game plan. Once it has been played, it carries its result. */
export interface PlannedMatch extends Match {
  /** The group the match belongs to, e.g. "A". Optional: most plans have no groups. */
  group?: string;
  result?: Score;
  /**
   * When the match kicked off, in milliseconds since the epoch. Matches are not always played
   * in plan order, so this is how the table knows which one was played last. Results from
   * before it was recorded have none.
   */
  playedAt?: number;
}

/** Marks the match as played, the first time only: it gets a result and its kickoff time. */
function markPlayed(match: PlannedMatch): Score {
  if (!match.result) {
    match.result = { home: 0, away: 0 };
    match.playedAt = Date.now();
  }
  return match.result;
}

/** Where the clock of the current match stands. Its times live in the project. */
export interface ClockProgress {
  phase: Phase;
  endsAt: number | null;
  /** Time left while paused or over. While ready, the full play time is left. */
  remainingMs: number;
}

const MINUTE = 60_000;

/** Shown on the board for a match beyond the plan, until it is named. */
const UNNAMED: Match = { home: "Heim", away: "Gast" };

/**
 * Everything the operator can do with the current match. The board is derived from the
 * project's plan, so editing the plan anywhere shows up on the board right away. Scores
 * and names are written to the plan.
 */
export function createGame(
  project: Store<Project>,
  setProject: StoreSetter<Project>,
  savedProgress: ClockProgress | null,
) {
  const [progress, setProgress] = createStore<ClockProgress>(
    savedProgress ?? { phase: "ready", endsAt: null, remainingMs: 0 },
  );

  const clock = createMemo<Clock>(() => ({
    phase: progress.phase,
    endsAt: progress.endsAt,
    remainingMs: progress.phase === "ready" ? project.timing.durationMs : progress.remainingMs,
    durationMs: project.timing.durationMs,
    endingSoonMs: project.timing.endingSoonMs,
  }));

  const team = (name: string, goals: number): Team => ({
    name,
    goals,
    crest: crestOf(project.crests, name),
  });

  /** Everything the Anzeigetafel needs, as a plain object. */
  const state = createMemo<GameState>(() => {
    const match = project.plan[project.current];
    const next = project.plan[project.current + 1];
    return {
      home: team(match?.home ?? UNNAMED.home, match?.result?.home ?? 0),
      away: team(match?.away ?? UNNAMED.away, match?.result?.away ?? 0),
      clock: clock(),
      next: next ? { home: next.home, away: next.away } : null,
      look: { ...project.look },
    };
  });

  /** Whether the project plays sounds of this kind at all. */
  const soundOn = (kind: SoundKind) => !project.disabledSounds.includes(kind);

  /** Whether the "ending soon" sound already played in this match. */
  let endingSoonPlayed = false;

  /** Changes the current match. A match played beyond the plan is added to it. */
  const updateMatch = (change: (match: PlannedMatch) => void) =>
    setProject((s) => {
      if (s.current === s.plan.length) s.plan.push({ ...UNNAMED });
      change(s.plan[s.current]!);
    });

  const start = () => {
    const { phase, remainingMs } = clock();
    if (phase !== "ready" && phase !== "paused") return;
    // Only the first start is a kickoff, resuming after a pause is not.
    if (phase === "ready" && soundOn("kickoff")) playKickoff();
    setEndingSoonPaused(false);
    setProgress((p) => {
      p.phase = "running";
      p.endsAt = Date.now() + remainingMs;
      // The running clock never shows more than this, so it must be the time left now, not
      // what a match before the last reset was paused at.
      p.remainingMs = remainingMs;
    });
    // A result marks the match as played.
    updateMatch(markPlayed);
  };

  const pause = () => {
    const { phase, endsAt } = progress;
    if (phase !== "running" || endsAt === null) return;
    setProgress((p) => {
      p.phase = "paused";
      p.remainingMs = Math.max(0, endsAt - Date.now());
      p.endsAt = null;
    });
    // The "ending soon" loop keeps going through the pause, only quieter.
    setEndingSoonPaused(true);
  };

  const resetClock = () => {
    stopSounds();
    endingSoonPlayed = false;
    setProgress((p) => {
      p.phase = "ready";
      p.endsAt = null;
    });
  };

  /** Puts a match of the plan on the board. A played match keeps its score, to correct it. */
  const loadMatch = (index: number) => {
    resetClock();
    setProject((s) => {
      s.current = index;
    });
  };

  /** Whether the plan has a match after the current one. */
  const hasNextMatch = () => project.current + 1 < project.plan.length;

  /** Puts the plan's match after the current one on the board, if there is one. */
  const nextMatch = () => {
    if (hasNextMatch()) loadMatch(project.current + 1);
  };

  /** Removes a match from the plan. The match on the board stays, unless it is the one removed. */
  const removeMatch = (index: number) => {
    const isCurrent = index === project.current;
    setProject((s) => {
      s.plan.splice(index, 1);
      if (index < s.current) s.current--;
      // Breaks keep their place between the matches around them.
      for (const b of s.breaks) if (b.after > index) b.after--;
    });
    if (isCurrent) resetClock();
  };

  /** Advances the clock. Call it often; it fires the sounds when their moment comes. */
  const tick = (now: number) => {
    const { phase, endsAt, endingSoonMs } = clock();
    if (phase !== "running" || endsAt === null) return;
    const left = endsAt - now;
    if (left <= 0) {
      setProgress((p) => {
        p.phase = "over";
        p.endsAt = null;
        p.remainingMs = 0;
      });
      // The loop ends with the match, whether or not the final whistle sounds.
      stopEndingSoon();
      if (soundOn("over")) playGameOver();
    } else if (left <= endingSoonMs && !endingSoonPlayed) {
      endingSoonPlayed = true;
      if (soundOn("ending")) playEndingSoon();
    }
  };

  return {
    state,
    clock,
    progress,
    current: () => project.current,
    start,
    pause,
    resetClock,
    loadMatch,
    hasNextMatch,
    nextMatch,
    removeMatch,
    tick,
    toggle: () => (progress.phase === "running" ? pause() : start()),
    goal: (side: Side, delta: 1 | -1) => {
      if (delta < 0) stopGoal();
      else if (soundOn("goal")) playGoal();
      updateMatch((match) => {
        const result = markPlayed(match);
        result[side] = Math.max(0, result[side] + delta);
      });
    },
    rename: (side: Side, name: string) =>
      updateMatch((match) => {
        match[side] = name;
      }),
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
  };
}

export type Game = ReturnType<typeof createGame>;
