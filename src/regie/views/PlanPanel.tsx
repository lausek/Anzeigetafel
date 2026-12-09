import { createMemo, For, Match, Show, Switch } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Button,
  color,
  createSortable,
  Muted,
  Panel,
  Row,
  Select,
  RemoveButton,
  TextButton,
  TextInput,
  type Frame,
} from "../../ui";
import { planEntries } from "../../domain/entries";
import type { PlannedMatch, Side } from "../../domain/match";
import { pendingHint, shownName, type ResolvedTeam } from "../../domain/references";
import { plannedStarts } from "../../domain/schedule";
import type { Regie } from "../createRegie";
import { pickFiles } from "../files";
import type { SuggestionBlocked } from "../planActions";
import { alertDialog, confirmDialog } from "./Dialog";

/** The id of the list of team names the plan's inputs suggest. */
const TEAM_NAMES_ID = "plan-team-names";

const MINUTE = 60_000;

/** The width of a match's group dropdown, which a break's length input lines up with. */
const GROUP_WIDTH = "5rem";

/** The width of a match's name, wide enough for "Spiel um Platz 3". */
const NAME_WIDTH = "9.5rem";

/** How long a new break lasts. */
const DEFAULT_BREAK_MS = 15 * MINUTE;

/**
 * The game plan, suggested from the teams or edited match by match, with longer breaks in
 * between. Matches and breaks are put in order by dragging them. A suggestion from the teams is
 * offered whenever the plan's matches differ from what they would make: after the teams changed,
 * or after the plan was edited by hand.
 */
export function PlanPanel(props: {
  regie: Regie;
  /** Lays out the actions and the plan. A `Panel` by default. */
  frame?: Frame;
}) {
  const Frame = props.frame ?? Panel;
  const project = () => props.regie.project;
  const plan = () => props.regie.plan;
  const hasGroups = () => project().groups.length > 0;
  /** Matches have names once there are finals, or someone named one in the CSV. */
  const hasNames = () => project().plan.some((match) => match.name);
  /** The matches and breaks in the order they happen. */
  const entries = createMemo(() => planEntries(project().plan.length, project().breaks));
  /** When each match and break starts, if the tournament has a start time. */
  const starts = () => plannedStarts(project().timing, project().plan.length, project().breaks);
  const sortable = createSortable({
    onMove: (from, to) => plan().move(from, to),
    label: (position) => {
      const entry = entries()[position];
      return entry?.kind === "match" ? `Spiel ${entry.index + 1}` : "Pause";
    },
  });

  /** Why the plan can't be suggested from the teams right now, or null if it can. */
  const suggestionBlocked = () => {
    const reason = plan().suggestionBlocked();
    return reason && SUGGESTION_BLOCKED[reason];
  };

  const useSuggestion = async () => {
    const suggestion = plan().suggestion();
    const played = project().plan.filter((match) => match.result).length;
    const hasFinals = suggestion.some((match) => match.name);
    if (
      project().plan.length > 0 &&
      !(await confirmDialog({
        title: "Vorgeschlagenen Spielplan übernehmen?",
        message: [
          `Jedes Team spielt einmal gegen jedes andere${hasGroups() ? " seiner Gruppe" : ""}${hasFinals ? ", danach die Finalrunde" : ""}, ${suggestion.length} Spiele.`,
          played > 0
            ? `Die Ergebnisse von ${played === 1 ? "einem Spiel" : `${played} Spielen`} gehen verloren.`
            : `Die bisherigen Spiele und Pausen werden ersetzt${hasFinals ? ". Vor dem Halbfinale und dem Spiel um Platz 3 kommt je eine halbe Stunde Pause" : ""}.`,
        ].join(" "),
        confirmLabel: "Übernehmen",
        danger: played > 0,
      }))
    ) {
      return;
    }
    plan().useSuggestion();
  };

  const importCsv = async () => {
    const [file] = await pickFiles(".csv,text/csv,text/plain");
    if (!file) return;
    const imported = await plan().readCsv(file);
    if (imported.length === 0) {
      await alertDialog({
        title: "Kein Spielplan gefunden",
        message: "In der Datei steht kein Spiel im Format Team1;Team2.",
      });
      return;
    }
    if (
      project().plan.length > 0 &&
      !(await confirmDialog({
        title: "Spielplan ersetzen?",
        message: `Die ${project().plan.length} Spiele im Projekt werden durch die ${imported.length} aus der Datei ersetzt.`,
        confirmLabel: "Ersetzen",
        danger: true,
      }))
    ) {
      return;
    }
    plan().useImported(imported);
  };

  /** The grid of a line: grip, number, start time, group, home, "vs.", away and remove. */
  const columns = () =>
    [
      "auto",
      // Wide enough for "Pause", which a break shows in place of a number.
      "3em",
      starts() && "3.5em",
      hasNames() && NAME_WIDTH,
      hasGroups() && GROUP_WIDTH,
      // Never narrower than a name needs, on a phone the plan scrolls sideways instead.
      "minmax(120px, 1fr) auto minmax(120px, 1fr) auto",
    ]
      .filter(Boolean)
      .join(" ");

  return (
    <Frame
      actions={
        <Row>
          <Button variant="ghost" onClick={importCsv}>
            CSV einlesen
          </Button>
          <Button
            variant={suggestionBlocked() ? "ghost" : "start"}
            disabled={suggestionBlocked() !== null}
            title={
              suggestionBlocked() ??
              `Jedes Team spielt einmal gegen jedes andere seiner Gruppe${plan().hasFinals() ? ", danach Halbfinale, Spiel um Platz 3 und Finale." : "."}`
            }
            onClick={useSuggestion}
          >
            Spielplan vorschlagen
          </Button>
        </Row>
      }
    >
      <datalist id={TEAM_NAMES_ID}>
        <For each={project().teams}>{(team) => <option value={team.name} />}</For>
      </datalist>
      <Show
        when={entries().length > 0}
        fallback={
          <Muted>
            Noch keine Spiele. Lass dir einen Spielplan aus den Teams vorschlagen, füge Spiele
            einzeln hinzu oder lies ihn aus einer CSV-Datei ein (eine Zeile pro Spiel, Team1;Team2,
            optional mit Gruppe und Name: Team1;Team2;A oder 1. Gruppe A;2. Gruppe B;;Halbfinale 1).
          </Muted>
        }
      >
        <ol
          ref={sortable.ref}
          style={{
            position: "relative",
            display: "flex",
            "flex-direction": "column",
            gap: "8px",
            // Each line is a grid of its own. Where the window is too narrow for a match, the
            // list takes the width of its widest line, so every line ends at the same place.
            "min-width": "min-content",
            margin: 0,
            padding: 0,
            "list-style": "none",
          }}
        >
          <For each={entries()} keyed={false}>
            {(entry, position) => (
              <li
                {...sortable.rowAttribute}
                style={{
                  display: "grid",
                  "grid-template-columns": columns(),
                  "align-items": "center",
                  gap: "10px",
                  opacity: sortable.isDragged(position) ? 0.4 : 1,
                }}
              >
                <sortable.Handle index={position} />
                <Switch>
                  <Match when={entry().kind === "match" && entry()}>
                    {(match) => (
                      <MatchLine
                        index={match().index}
                        match={project().plan[match().index]!}
                        groups={project().groups}
                        teams={props.regie.game.resolved()[match().index]}
                        hasNames={hasNames()}
                        start={starts()?.matches[match().index]}
                        onName={(name) => plan().setMatchName(match().index, name)}
                        onGroup={(group) => plan().setMatchGroup(match().index, group)}
                        onTeam={(side, name) => plan().setMatchTeam(match().index, side, name)}
                        removeBlocked={plan().isOnClock(match().index)}
                        onRemove={() => plan().removeMatch(match().index)}
                      />
                    )}
                  </Match>
                  <Match when={entry().kind === "break" && entry()}>
                    {(pause) => (
                      <BreakLine
                        durationMs={project().breaks[pause().index]?.durationMs ?? 0}
                        start={starts()?.breaks[pause().index]}
                        hasStarts={starts() !== null}
                        span={3 + (hasGroups() ? 1 : 0) + (hasNames() ? 1 : 0)}
                        onDuration={(durationMs) =>
                          plan().setBreakDuration(pause().index, durationMs)
                        }
                        onRemove={() => plan().removeBreak(pause().index)}
                      />
                    )}
                  </Match>
                </Switch>
              </li>
            )}
          </For>
          <sortable.Indicator />
          <sortable.Announcer />
        </ol>
      </Show>
      <Row gap={20}>
        <TextButton underline onClick={() => plan().addMatch()}>
          + Spiel hinzufügen
        </TextButton>
        <TextButton underline onClick={() => plan().addBreak(DEFAULT_BREAK_MS)}>
          + Pause hinzufügen
        </TextButton>
      </Row>
    </Frame>
  );
}

/** What the button tells about a plan that can't be suggested. */
const SUGGESTION_BLOCKED: Record<SuggestionBlocked, string> = {
  noTeams: "Lege mindestens zwei Teams an.",
  unchanged: "Der Spielplan passt schon zu den Teams.",
  clockOn: "Erst wenn die Uhr des laufenden Spiels zurückgesetzt ist.",
};

const MUTED_NUMBER = {
  color: color.muted,
  "font-variant-numeric": "tabular-nums",
} as const satisfies JSX.CSSProperties;

/** A match of the plan, its teams and group to edit. Fills the line's columns after the grip. */
function MatchLine(props: {
  index: number;
  match: PlannedMatch;
  /** The groups the match can be in. */
  groups: string[];
  /** The match's teams, with their references resolved. */
  teams: { home: ResolvedTeam; away: ResolvedTeam } | undefined;
  hasNames: boolean;
  start: string | undefined;
  /** Names the match. Returns false for a name that can't be used, which is then undone. */
  onName: (name: string) => boolean;
  onGroup: (group: string) => void;
  onTeam: (side: Side, name: string) => void;
  removeBlocked: boolean;
  onRemove: () => void;
}) {
  const match = () => props.match;
  const label = () => `Spiel ${props.index + 1}`;
  return (
    <>
      <span style={{ ...MUTED_NUMBER, "text-align": "right" }}>{props.index + 1}</span>
      <Show when={props.start !== undefined}>
        <span title="Geplanter Beginn" style={MUTED_NUMBER}>
          {props.start}
        </span>
      </Show>
      <Show when={props.hasNames}>
        <TextInput
          aria-label={`${label()}, Name`}
          placeholder="Name"
          title="Ein Spiel mit Namen, wie ein Finale, zählt für keine Tabelle. Andere Spiele können auf seinen Sieger und Verlierer verweisen."
          value={match().name ?? ""}
          onChange={(e) => {
            const input = e.currentTarget;
            // A semicolon or line break would corrupt plan.csv.
            if (!props.onName(input.value)) input.value = match().name ?? "";
          }}
        />
      </Show>
      <Show when={props.groups.length > 0}>
        <Select
          aria-label={`${label()}, Gruppe`}
          value={match().group ?? ""}
          onChange={(e) => props.onGroup(e.currentTarget.value)}
        >
          <option value="">–</option>
          <For each={props.groups}>{(name) => <option value={name}>{name}</option>}</For>
        </Select>
      </Show>
      <TextInput
        aria-label={`${label()}, Heim`}
        placeholder="Heim"
        list={TEAM_NAMES_ID}
        value={match().home}
        {...refHint(props.teams?.home)}
        onInput={(e) => props.onTeam("home", e.currentTarget.value)}
      />
      <span style={{ color: color.muted, "font-size": "14px" }}>vs.</span>
      <TextInput
        aria-label={`${label()}, Gast`}
        placeholder="Gast"
        list={TEAM_NAMES_ID}
        value={match().away}
        {...refHint(props.teams?.away)}
        onInput={(e) => props.onTeam("away", e.currentTarget.value)}
      />
      <RemoveButton
        label={`${label()} entfernen`}
        disabled={props.removeBlocked}
        title={props.removeBlocked ? "Das laufende Spiel lässt sich nicht entfernen." : undefined}
        onClick={() => props.onRemove()}
      />
    </>
  );
}

/**
 * Sets a reference, like "1. Gruppe A", apart from a team's name, and tells on hover which team
 * it stands for, or that it is not decided yet. A place that teams share is yellow, as only the
 * operator can decide it.
 */
function refHint(team: ResolvedTeam | undefined): {
  title?: string;
  style?: JSX.CSSProperties;
} {
  if (!team?.isRef) return {};
  return {
    title: team.team ? `Steht fest: ${shownName(team)}` : pendingHint(team),
    style: { "font-style": "italic", color: team.tied.length > 0 ? color.pause : undefined },
  };
}

/** The lengths a break can be set to with one click. */
const QUICK_BREAKS = [
  { minutes: 15, label: "15 Min." },
  { minutes: 30, label: "30 Min." },
  { minutes: 60, label: "1 Std." },
] as const;

/**
 * A longer break, its length to edit: any in minutes, or one of the usual lengths with a click.
 * "Pause" stands in the number's column, as a break is no match, and the length spans the
 * columns of a match's group and teams.
 */
function BreakLine(props: {
  durationMs: number;
  start: string | undefined;
  hasStarts: boolean;
  /** How many columns the break spans: those of a match's group, teams and "vs.". */
  span: number;
  onDuration: (durationMs: number) => void;
  onRemove: () => void;
}) {
  const minutes = () => props.durationMs / MINUTE;
  return (
    <>
      <span style={{ "text-align": "right", "font-size": "14px", "font-weight": 600 }}>Pause</span>
      <Show when={props.hasStarts}>
        <span title="Geplanter Beginn" style={MUTED_NUMBER}>
          {props.start}
        </span>
      </Show>
      <Row
        gap={6}
        style={{
          "grid-column": `span ${props.span}`,
          "font-size": "14px",
        }}
      >
        <TextInput
          type="number"
          min="1"
          max="240"
          aria-label="Länge der Pause in Minuten"
          value={minutes()}
          onChange={(e) => {
            const input = e.currentTarget;
            const value = Number.isNaN(input.valueAsNumber) ? 1 : Math.max(1, input.valueAsNumber);
            input.valueAsNumber = value;
            props.onDuration(value * MINUTE);
          }}
          style={{ width: GROUP_WIDTH, padding: "5px 10px" }}
        />
        {/* Set apart, so the unit reads with the input and not with the first quick pick. */}
        <span style={{ color: color.muted, "margin-right": "18px" }}>Min.</span>
        <For each={QUICK_BREAKS}>
          {(quick) => (
            <Button
              size="small"
              variant={quick.minutes === minutes() ? "default" : "ghost"}
              aria-pressed={quick.minutes === minutes() ? "true" : "false"}
              onClick={() => props.onDuration(quick.minutes * MINUTE)}
            >
              {quick.label}
            </Button>
          )}
        </For>
      </Row>
      <RemoveButton label="Pause entfernen" onClick={() => props.onRemove()} />
    </>
  );
}
