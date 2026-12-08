import { createMemo, For, Match, Show, Switch, type Store, type StoreSetter } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Button,
  color,
  createSortable,
  Muted,
  Panel,
  Row,
  Select,
  Switch as Toggle,
  TextButton,
  TextInput,
} from "../ui";
import { alertDialog, confirmDialog } from "./Dialog";
import { pickFiles } from "./files";
import { moveEntry, planEntries } from "./entries";
import type { Game } from "./game";
import { isCsvCell, parsePlan, withPlanGroups } from "./plan";
import { decodeText, type Project } from "./project";
import { shownName, type ResolvedTeam } from "./references";
import { plannedStarts } from "./schedule";
import {
  FINALS_NEED,
  generateFinals,
  generatePlan,
  matchesTeams,
  withFinalsBreaks,
  withPlanTeams,
} from "./tournament";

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
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  game: Game;
}) {
  const hasGroups = () => props.project.groups.length > 0;
  /** Matches have names once there are finals, or someone named one in the CSV. */
  const hasNames = () => props.project.plan.some((match) => match.name);
  /** The matches and breaks in the order they happen. */
  const entries = createMemo(() => planEntries(props.project.plan.length, props.project.breaks));
  /** When each match and break starts, if the tournament has a start time. */
  const starts = () =>
    plannedStarts(props.project.timing, props.project.plan.length, props.project.breaks);
  const sortable = createSortable({
    onMove: (from, to) =>
      props.setProject((s) => {
        const moved = moveEntry(s.plan, s.breaks, s.current, from, to);
        s.plan = moved.plan;
        s.breaks = moved.breaks;
        s.current = moved.current;
      }),
    label: (position) => {
      const entry = entries()[position];
      return entry?.kind === "match" ? `Spiel ${entry.index + 1}` : "Pause";
    },
  });
  const generated = createMemo(() =>
    generatePlan(props.project.teams, props.project.groups, props.project.finals),
  );
  /** Whether the teams allow the finals (see `generateFinals`). */
  const finalsPossible = () => generateFinals(props.project.teams, props.project.groups) !== null;
  const setMatch = (index: number, change: (match: Project["plan"][number]) => void) =>
    props.setProject((s) => change(s.plan[index]!));

  const clockOn = () => {
    const { phase } = props.game.clock();
    return phase === "running" || phase === "paused";
  };

  /** Whether the match is on the board with its clock started. */
  const isOnClock = (index: number) => clockOn() && index === props.project.current;

  /** Why the plan can't be made from the teams right now, or null if it can. */
  const generateBlocked = (): string | null => {
    if (generated().length === 0) return "Lege mindestens zwei Teams an.";
    if (matchesTeams(props.project.plan, generated())) {
      return "Der Spielplan passt schon zu den Teams.";
    }
    if (clockOn()) return "Erst wenn die Uhr des laufenden Spiels zurückgesetzt ist.";
    return null;
  };

  const generate = async () => {
    const plan = generated();
    const played = props.project.plan.filter((match) => match.result).length;
    if (
      props.project.plan.length > 0 &&
      !(await confirmDialog({
        title: "Vorgeschlagenen Spielplan übernehmen?",
        message: [
          `Jedes Team spielt einmal gegen jedes andere${hasGroups() ? " seiner Gruppe" : ""}${plan.some((match) => match.name) ? ", danach die Finalrunde" : ""}, ${plan.length} Spiele.`,
          played > 0
            ? `Die Ergebnisse von ${played === 1 ? "einem Spiel" : `${played} Spielen`} gehen verloren.`
            : `Die bisherigen Spiele werden ersetzt, die Pausen bleiben an ihrem Platz${plan.some((match) => match.name) ? ". Vor dem Halbfinale und dem Spiel um Platz 3 kommt je eine halbe Stunde Pause dazu" : ""}.`,
        ].join(" "),
        confirmLabel: "Übernehmen",
        danger: played > 0,
      }))
    ) {
      return;
    }
    props.setProject((s) => {
      s.plan = plan.map((match) => ({ ...match }));
      keepBreaksInPlan(s);
      s.breaks = withFinalsBreaks(s.plan, s.breaks);
    });
    props.game.loadMatch(0);
  };

  const importCsv = async () => {
    const [file] = await pickFiles(".csv,text/csv,text/plain");
    if (!file) return;
    const plan = parsePlan(decodeText(new Uint8Array(await file.arrayBuffer())));
    if (plan.length === 0) {
      await alertDialog({
        title: "Kein Spielplan gefunden",
        message: "In der Datei steht kein Spiel im Format Team1;Team2.",
      });
      return;
    }
    if (
      props.project.plan.length > 0 &&
      !(await confirmDialog({
        title: "Spielplan ersetzen?",
        message: `Die ${props.project.plan.length} Spiele im Projekt werden durch die ${plan.length} aus der Datei ersetzt.`,
        confirmLabel: "Ersetzen",
        danger: true,
      }))
    ) {
      return;
    }
    props.setProject((s) => {
      s.plan = plan;
      s.groups = withPlanGroups(s.groups, plan);
      s.teams = withPlanTeams(s.teams, plan);
      keepBreaksInPlan(s);
    });
    props.game.loadMatch(0);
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
      "minmax(0, 1fr) auto minmax(0, 1fr) auto",
    ]
      .filter(Boolean)
      .join(" ");

  return (
    <Panel
      title="Spielplan"
      actions={
        <Row gap={16}>
          <span
            title={
              finalsPossible()
                ? "Halbfinale, Spiel um Platz 3 und Finale nach den Gruppenspielen"
                : FINALS_NEED
            }
          >
            <Toggle
              label="Finalrunde"
              checked={props.project.finals}
              disabled={!finalsPossible()}
              onChange={(on) =>
                props.setProject((s) => {
                  s.finals = on;
                })
              }
            />
          </span>
          <Button variant="ghost" onClick={importCsv}>
            CSV einlesen
          </Button>
          <Button
            variant={generateBlocked() ? "ghost" : "start"}
            disabled={generateBlocked() !== null}
            title={
              generateBlocked() ??
              `Jedes Team spielt einmal gegen jedes andere seiner Gruppe${props.project.finals && finalsPossible() ? ", danach die Finalrunde." : "."}`
            }
            onClick={generate}
          >
            Spielplan vorschlagen
          </Button>
        </Row>
      }
    >
      <datalist id={TEAM_NAMES_ID}>
        <For each={props.project.teams}>{(team) => <option value={team.name} />}</For>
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
                        project={props.project}
                        teams={props.game.resolved()[match().index]}
                        hasNames={hasNames()}
                        start={starts()?.matches[match().index]}
                        onChange={(change) => setMatch(match().index, change)}
                        removeBlocked={isOnClock(match().index)}
                        onRemove={() => props.game.removeMatch(match().index)}
                      />
                    )}
                  </Match>
                  <Match when={entry().kind === "break" && entry()}>
                    {(pause) => (
                      <BreakLine
                        durationMs={props.project.breaks[pause().index]?.durationMs ?? 0}
                        start={starts()?.breaks[pause().index]}
                        hasStarts={starts() !== null}
                        span={3 + (hasGroups() ? 1 : 0) + (hasNames() ? 1 : 0)}
                        onDuration={(durationMs) =>
                          props.setProject((s) => {
                            s.breaks[pause().index]!.durationMs = durationMs;
                          })
                        }
                        onRemove={() =>
                          props.setProject((s) => {
                            s.breaks.splice(pause().index, 1);
                          })
                        }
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
        <TextButton
          underline
          onClick={() =>
            props.setProject((s) => {
              s.plan.push({ home: "", away: "" });
            })
          }
        >
          + Spiel hinzufügen
        </TextButton>
        <TextButton
          underline
          onClick={() =>
            props.setProject((s) => {
              s.breaks.push({ after: s.plan.length, durationMs: DEFAULT_BREAK_MS });
            })
          }
        >
          + Pause hinzufügen
        </TextButton>
      </Row>
    </Panel>
  );
}

/** Keeps every break within the plan, after a new plan replaced the matches. */
function keepBreaksInPlan(project: Project) {
  for (const b of project.breaks) b.after = Math.min(b.after, project.plan.length);
}

const MUTED_NUMBER = {
  color: color.muted,
  "font-variant-numeric": "tabular-nums",
} as const satisfies JSX.CSSProperties;

/** A match of the plan, its teams and group to edit. Fills the line's columns after the grip. */
function MatchLine(props: {
  index: number;
  project: Store<Project>;
  /** The match's teams, with their references resolved. */
  teams: { home: ResolvedTeam; away: ResolvedTeam } | undefined;
  hasNames: boolean;
  start: string | undefined;
  onChange: (change: (match: Project["plan"][number]) => void) => void;
  removeBlocked: boolean;
  onRemove: () => void;
}) {
  const match = () => props.project.plan[props.index]!;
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
            const value = input.value.trim();
            // A semicolon or line break would corrupt plan.csv.
            if (!isCsvCell(value)) {
              input.value = match().name ?? "";
              return;
            }
            props.onChange((m) => {
              if (value) m.name = value;
              else delete m.name;
            });
          }}
        />
      </Show>
      <Show when={props.project.groups.length > 0}>
        <Select
          aria-label={`${label()}, Gruppe`}
          value={match().group ?? ""}
          onChange={(e) => {
            const value = e.currentTarget.value;
            props.onChange((m) => {
              if (value) m.group = value;
              else delete m.group;
            });
          }}
        >
          <option value="">–</option>
          <For each={props.project.groups}>{(name) => <option value={name}>{name}</option>}</For>
        </Select>
      </Show>
      <TextInput
        aria-label={`${label()}, Heim`}
        placeholder="Heim"
        list={TEAM_NAMES_ID}
        value={match().home}
        {...refHint(props.teams?.home)}
        onInput={(e) => {
          const value = e.currentTarget.value;
          props.onChange((m) => {
            m.home = value;
          });
        }}
      />
      <span style={{ color: color.muted, "font-size": "14px" }}>vs.</span>
      <TextInput
        aria-label={`${label()}, Gast`}
        placeholder="Gast"
        list={TEAM_NAMES_ID}
        value={match().away}
        {...refHint(props.teams?.away)}
        onInput={(e) => {
          const value = e.currentTarget.value;
          props.onChange((m) => {
            m.away = value;
          });
        }}
      />
      <TextButton
        underline
        disabled={props.removeBlocked}
        title={props.removeBlocked ? "Das laufende Spiel lässt sich nicht entfernen." : ""}
        onClick={() => props.onRemove()}
      >
        Entfernen
      </TextButton>
    </>
  );
}

/**
 * Sets a reference, like "1. Gruppe A", apart from a team's name, and tells on hover which team
 * it stands for, or that it is not decided yet.
 */
function refHint(team: ResolvedTeam | undefined): {
  title?: string;
  style?: JSX.CSSProperties;
} {
  if (!team?.isRef) return {};
  return {
    title: team.team
      ? `Steht fest: ${shownName(team)}`
      : "Steht fest, sobald die Spiele davor gespielt sind.",
    style: { "font-style": "italic" },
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
      <TextButton underline onClick={() => props.onRemove()}>
        Entfernen
      </TextButton>
    </>
  );
}
