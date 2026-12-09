/**
 * What the board shows besides the match. Kept in memory only: nothing goes into the project file.
 *
 *     match    the board as it is
 *     pause    slides that rotate on their own: the next match, the tables, the matches ahead
 *     winners  the podium, for the ceremony after the final
 *
 * While the slides rotate, the board works out the current one itself from `since` and
 * `intervalMs`, like the clock from its end time, so the Regie publishes only on changes.
 */
import { createEffect, createMemo, createSignal, type Store } from "solid-js";
import { slideIndex } from "../shared/state";
import type {
  BoardTeam,
  Display,
  Slide,
  TableRow,
  UpcomingMatch,
  UpNextSlide,
} from "../shared/state";
import { crestOf } from "../domain/crests";
import type { Project } from "../domain/project";
import { shownName, winnerOf } from "../domain/references";
import { plannedStarts } from "../domain/schedule";
import { computeTables, goalDifference } from "../domain/standings";
import { FINALS } from "../domain/tournament";
import type { Game } from "./game";
import type { TeamLooks } from "./teamLooks";

export type DisplayMode = Display["mode"];

/** How long each slide stays while they rotate. */
export const ROTATION_MS = 10_000;

export function createBoardDisplay(project: Store<Project>, game: Game, looks: TeamLooks) {
  const [mode, setMode] = createSignal<DisplayMode>("match");
  const [startIndex, setStartIndex] = createSignal(0);
  const [since, setSince] = createSignal(Date.now());
  const [rotating, setRotatingSignal] = createSignal(true);

  const team = (name: string): BoardTeam => ({
    name,
    crest: crestOf(project.crests, name),
    code: looks.code(name),
    color: looks.color(name),
  });

  const starts = createMemo(() =>
    plannedStarts(project.timing, project.plan.length, project.breaks),
  );

  /** The match the pause leads up to: after the one on the board once that is over. */
  const nextIndex = () => (game.clock().phase === "over" ? project.current + 1 : project.current);

  const upcoming = (index: number): UpcomingMatch | null => {
    const match = project.plan[index];
    const teams = game.resolved()[index];
    if (!match || !teams) return null;
    return {
      home: team(shownName(teams.home)),
      away: team(shownName(teams.away)),
      label: match.name?.trim() || (match.group ? `Gruppe ${match.group}` : null),
      kickoff: starts()?.matches[index] ?? null,
    };
  };

  const upNext = createMemo<UpNextSlide>(() => {
    const index = nextIndex();
    const lastIndex = index - 1;
    const lastMatch = project.plan[lastIndex];
    const lastTeams = game.resolved()[lastIndex];
    return {
      kind: "upNext",
      match: upcoming(index),
      last:
        lastMatch?.result && lastTeams
          ? {
              home: team(shownName(lastTeams.home)),
              away: team(shownName(lastTeams.away)),
              score: { ...lastMatch.result },
            }
          : null,
    };
  });

  const tables = createMemo<Slide[]>(() => {
    const next = upNext().match;
    const playsNext = (name: string) => name === next?.home.name || name === next?.away.name;
    return computeTables(project.plan, project.groups)
      .filter((table) => table.standings.length > 0)
      .map((table) => ({
        kind: "table",
        group: table.group,
        rows: table.standings.map((s): TableRow => ({
          rank: s.rank,
          team: team(s.team),
          played: s.played,
          goals: `${s.goalsFor}:${s.goalsAgainst}`,
          diff: goalDifference(s),
          points: s.points,
          trend: s.trend,
          next: playsNext(s.team),
        })),
      }));
  });

  const ahead = createMemo<Slide>(() => {
    const first = nextIndex();
    const matches = [first, first + 1, first + 2, first + 3, first + 4]
      .map(upcoming)
      .filter((m): m is UpcomingMatch => m !== null);
    return { kind: "upcoming", matches };
  });

  /** The slides the pause rotates through. */
  const slides = createMemo<Slide[]>(() => [upNext(), ...tables(), ahead()]);

  /** First, second and third, as far as they are decided. */
  const podium = createMemo<(BoardTeam | null)[]>(() => {
    const at = (name: string) => project.plan.findIndex((m) => m.name === name);
    const outcome = (index: number, kind: "winner" | "loser") => {
      const match = project.plan[index];
      const teams = game.resolved()[index];
      const winner = match && winnerOf(match);
      if (!teams || !winner) return null;
      const side = kind === "winner" ? winner : winner === "home" ? "away" : "home";
      const name = teams[side].team;
      return name ? team(name) : null;
    };
    const final = at(FINALS.final);
    if (final >= 0) {
      const third = at(FINALS.third);
      return [
        outcome(final, "winner"),
        outcome(final, "loser"),
        third >= 0 ? outcome(third, "winner") : null,
      ];
    }
    // Without a final, the top of the table, but only if there is just one:
    // with several groups and no final, no place is decided.
    const all = computeTables(project.plan, project.groups);
    const table = all.length === 1 ? all[0] : undefined;
    return [0, 1, 2].map((i) => {
      const s = table?.standings[i];
      return s ? team(s.team) : null;
    });
  });

  const display = createMemo<Display>(() => {
    switch (mode()) {
      case "match":
        return { mode: "match" };
      case "winners":
        return { mode: "winners", podium: podium() };
      case "pause":
        return {
          mode: "pause",
          slides: slides(),
          startIndex: Math.min(startIndex(), Math.max(0, slides().length - 1)),
          since: since(),
          intervalMs: rotating() ? ROTATION_MS : null,
        };
    }
  });

  // A match that kicks off goes on the board, whatever it showed.
  createEffect(
    () => game.clock().phase,
    (phase) => {
      if (phase === "running") setMode("match");
    },
  );

  const restart = (index: number) => {
    setStartIndex(index);
    setSince(Date.now());
  };

  return {
    display,
    mode,
    slides,
    rotating,
    show: (next: DisplayMode) => {
      if (next === "pause" && mode() !== "pause") restart(0);
      setMode(next);
    },
    /** Shows the slide now; the rotation goes on from it. */
    jump: (index: number) => {
      setMode("pause");
      restart(index);
    },
    /** Turns the rotation on or off; it goes on from, or stays on, the slide shown now. */
    setRotating: (on: boolean) => {
      const shown = display();
      if (shown.mode === "pause") restart(slideIndex(shown, Date.now()));
      setRotatingSignal(on);
    },
  };
}

export type BoardDisplay = ReturnType<typeof createBoardDisplay>;

/** What a slide is called in the Regie. */
export function slideLabel(slide: Slide): string {
  switch (slide.kind) {
    case "upNext":
      return "Nächstes Spiel";
    case "upcoming":
      return "Die nächsten Spiele";
    case "table":
      return slide.group ? `Tabelle Gruppe ${slide.group}` : "Tabelle";
  }
}
