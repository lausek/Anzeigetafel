/**
 * PROTOTYPE (branch prototype/display-modes): what the board shows besides the match. Throwaway:
 * kept in memory only, nothing goes into the project file.
 *
 *     match    the board as it is
 *     pause    slides that rotate on their own: the next match, the tables, the matches ahead
 *     winners  the podium, for the ceremony after the final
 *
 * The board works out the current slide itself from `since` and `intervalMs`, like the clock
 * from its end time, so the Regie publishes only when the operator changes something.
 */
import { createEffect, createMemo, createSignal, type Store } from "solid-js";
import type {
  BoardTeam,
  Display,
  PrototypeVariant,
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

export const PROTOTYPE_VARIANTS: { key: PrototypeVariant; name: string }[] = [
  { key: "A", name: "Folien" },
  { key: "B", name: "Nächstes Spiel als Band" },
  { key: "C", name: "Geteilt" },
];

const readVariant = (): PrototypeVariant => {
  const value = new URLSearchParams(location.search).get("variant");
  return PROTOTYPE_VARIANTS.some((v) => v.key === value) ? (value as PrototypeVariant) : "A";
};

export function createPrototypeDisplay(project: Store<Project>, game: Game, looks: TeamLooks) {
  const [mode, setMode] = createSignal<DisplayMode>("match");
  const [variant, setVariantSignal] = createSignal<PrototypeVariant>(readVariant());
  const [startIndex, setStartIndex] = createSignal(0);
  const [since, setSince] = createSignal(Date.now());
  const [intervalMs, setIntervalMs] = createSignal(10_000);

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

  /** The slides the pause rotates through, in the current design. */
  const slides = createMemo<Slide[]>(() => {
    switch (variant()) {
      case "A":
        return [upNext(), ...tables(), ahead()];
      case "B":
        return [...tables(), ahead()];
      case "C":
        return tables();
    }
  });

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
    // Without a final, the top of the one table.
    const [table] = computeTables(project.plan, project.groups);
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
          variant: variant(),
          slides: slides(),
          upNext: upNext(),
          after: (ahead() as Extract<Slide, { kind: "upcoming" }>).matches.slice(1, 4),
          startIndex: Math.min(startIndex(), Math.max(0, slides().length - 1)),
          since: since(),
          intervalMs: intervalMs(),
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
    variant,
    intervalMs,
    show: (next: DisplayMode) => {
      if (next === "pause" && mode() !== "pause") restart(0);
      setMode(next);
    },
    /** Shows the slide now; the rotation goes on from it. */
    jump: (index: number) => {
      setMode("pause");
      restart(index);
    },
    setIntervalMs: (ms: number) => {
      setIntervalMs(ms);
      setSince(Date.now());
    },
    setVariant: (next: PrototypeVariant) => {
      setVariantSignal(next);
      restart(0);
      const url = new URL(location.href);
      url.searchParams.set("variant", next);
      history.replaceState(null, "", url);
    },
  };
}

export type PrototypeDisplay = ReturnType<typeof createPrototypeDisplay>;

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
