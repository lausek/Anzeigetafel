import { createMemo, createStore, type Store, type StoreSetter } from "solid-js";
import type { Clock, GameState, Look, Match, Phase, Score, Team } from "../shared/state";
import { crestOf } from "./crests";
import { createTeamLooks } from "./teamLooks";
import type { Project, SoundKind } from "./project";
import { isLevel, resolvePlan, shownName } from "./references";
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

export type { Score };

/**
 * A match of the game plan. Once it has been played, it carries its result. Its teams may be
 * references to other matches' outcomes, e.g. "Sieger Halbfinale 1" (see `parseRef`).
 */
export interface PlannedMatch extends Match {
  /** The group the match belongs to, e.g. "A". Optional: most plans have no groups. */
  group?: string;
  /**
   * What the match is called, e.g. "Finale". Optional. A named match is a knockout match: it
   * counts for no table, and other matches can refer to its winner and loser by its name. After
   * a draw the operator decides how it goes on: overtime or penalties.
   */
  name?: string;
  result?: Score;
  /**
   * The penalty shootout, in any match the operator sends to penalties. It decides the winner only
   * when the goals are level, and counts for no table.
   */
  penalties?: Score;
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
  /**
   * Whether the clock runs extra time the operator added after the play time (see
   * `startOvertime`). Optional: clocks saved before overtime have none.
   */
  overtime?: boolean;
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
    overtime: !!progress.overtime,
    durationMs: project.timing.durationMs,
    endingSoonMs: project.timing.endingSoonMs,
  }));

  const looks = createTeamLooks(project);

  const team = (name: string, goals: number): Team => ({
    name,
    goals,
    crest: crestOf(project.crests, name),
    code: looks.code(name),
    color: looks.color(name),
  });

  /**
   * Whether the match is over: it has a result and is not the one on the board, unless that one's
   * clock ran out. Only settled matches decide the teams that references stand for.
   */
  const isSettled = (index: number) =>
    !!project.plan[index]?.result && (index !== project.current || progress.phase === "over");

  /** The teams of every match, with each reference resolved as far as it is decided. */
  const resolved = createMemo(() => resolvePlan(project.plan, project.groups, isSettled));

  /** The names to show for a match's teams. */
  const shownTeams = (index: number): Match | null => {
    const match = resolved()[index];
    return match ? { home: shownName(match.home), away: shownName(match.away) } : null;
  };

  /** Whether the current match is in a penalty shootout, which only the operator starts. */
  const isShootout = () => !!project.plan[project.current]?.penalties;

  /**
   * Whether the current match is a knockout match that ended level and still lacks a winner: the
   * operator has to choose overtime or penalties.
   */
  const needsDecision = () => {
    const match = project.plan[project.current];
    return !!match?.name && isLevel(match) && progress.phase === "over" && !match.penalties;
  };

  /** Ends the clock as if the time ran out, quietly. */
  const endClock = () => {
    stopSounds();
    setProgress((p) => {
      p.phase = "over";
      p.endsAt = null;
      p.remainingMs = 0;
    });
  };

  /** Everything the Anzeigetafel needs, as a plain object. */
  const state = createMemo<GameState>(() => {
    const match = project.plan[project.current];
    const teams = shownTeams(project.current) ?? UNNAMED;
    const penalties = match?.penalties ?? null;
    return {
      title: match?.name?.trim() || null,
      home: team(teams.home, match?.result?.home ?? 0),
      away: team(teams.away, match?.result?.away ?? 0),
      penalties: penalties && { ...penalties },
      clock: clock(),
      next: shownTeams(project.current + 1),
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
      p.overtime = false;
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
    resolved,
    isShootout,
    needsDecision,
    /**
     * Adds extra time to the current match, in any match: the operator decides. The clock waits,
     * paused, on the extra time until it is started; the goals count on. When it is up, the
     * operator can add more or go to penalties.
     */
    startOvertime: (minutes: number) => {
      stopSounds();
      endingSoonPlayed = false;
      setProgress((p) => {
        p.phase = "paused";
        p.endsAt = null;
        p.remainingMs = minutes * MINUTE;
        p.overtime = true;
      });
      updateMatch((match) => {
        markPlayed(match);
      });
    },
    /** Drops the current match's penalties, e.g. after it was sent to penalties by mistake. */
    clearPenalties: () =>
      setProject((s) => {
        const match = s.plan[s.current];
        if (match) delete match.penalties;
      }),
    /**
     * Sends any match to penalties: the operator decides, whatever its score or round. Its time
     * ends as if it ran out, so the clock cannot run on and the match counts as over. Penalties
     * decide a winner only when the goals are level, and count for no table.
     */
    startShootout: () => {
      if (isShootout()) return;
      endClock();
      updateMatch((match) => {
        markPlayed(match);
        match.penalties ??= { home: 0, away: 0 };
      });
    },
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
    /** Counts a penalty, or takes one back, in the current match's shootout. */
    penalty: (side: Side, delta: 1 | -1) =>
      updateMatch((match) => {
        match.penalties ??= { home: 0, away: 0 };
        match.penalties[side] = Math.max(0, match.penalties[side] + delta);
      }),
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
    /** Each team's code and color, also for the team list and the preview. */
    looks,
  };
}

export type Game = ReturnType<typeof createGame>;
