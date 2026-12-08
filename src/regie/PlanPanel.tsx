import { createMemo, For, Show, type Store, type StoreSetter } from "solid-js";
import { Button, color, Muted, Panel, Row, Select, TextButton, TextInput } from "../ui";
import { alertDialog, confirmDialog } from "./Dialog";
import { pickFiles } from "./files";
import type { Game } from "./game";
import { parsePlan, withPlanGroups } from "./plan";
import { decodeText, type Project } from "./project";
import { plannedStarts } from "./schedule";
import { generatePlan, matchesTeams, withPlanTeams } from "./tournament";

/** The id of the list of team names the plan's inputs suggest. */
const TEAM_NAMES_ID = "plan-team-names";

/**
 * The game plan, made from the teams or edited match by match. Making it from the teams is
 * offered whenever the plan differs from what they would make: after the teams changed, or
 * after the plan was edited by hand.
 */
export function PlanPanel(props: {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  game: Game;
}) {
  const hasGroups = () => props.project.groups.length > 0;
  /** When each match starts, if the tournament has a start time. */
  const starts = () => plannedStarts(props.project.timing, props.project.plan.length);
  const generated = createMemo(() => generatePlan(props.project.teams, props.project.groups));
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
        title: "Spielplan neu erstellen?",
        message: [
          `Jedes Team spielt einmal gegen jedes andere${hasGroups() ? " seiner Gruppe" : ""}, ${plan.length} Spiele.`,
          played > 0
            ? `Die Ergebnisse von ${played === 1 ? "einem Spiel" : `${played} Spielen`} gehen verloren.`
            : "Der bisherige Spielplan wird ersetzt.",
        ].join(" "),
        confirmLabel: "Neu erstellen",
        danger: played > 0,
      }))
    ) {
      return;
    }
    props.setProject((s) => {
      s.plan = plan.map((match) => ({ ...match }));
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
    });
    props.game.loadMatch(0);
  };

  return (
    <Panel
      title="Spielplan"
      actions={
        <Row>
          <Button variant="ghost" onClick={importCsv}>
            CSV einlesen
          </Button>
          <Button
            variant={generateBlocked() ? "ghost" : "start"}
            disabled={generateBlocked() !== null}
            title={
              generateBlocked() ?? "Jedes Team spielt einmal gegen jedes andere seiner Gruppe."
            }
            onClick={generate}
          >
            Spielplan erstellen
          </Button>
        </Row>
      }
      style={{ "align-items": "flex-start" }}
    >
      <datalist id={TEAM_NAMES_ID}>
        <For each={props.project.teams}>{(team) => <option value={team.name} />}</For>
      </datalist>
      <Show
        when={props.project.plan.length > 0}
        fallback={
          <Muted>
            Noch keine Spiele. Erstelle den Spielplan aus den Teams, füge Spiele einzeln hinzu oder
            lies ihn aus einer CSV-Datei ein (eine Zeile pro Spiel, Team1;Team2, optional mit
            Gruppe: Team1;Team2;A).
          </Muted>
        }
      >
        <ol
          style={{
            "align-self": "stretch",
            display: "flex",
            "flex-direction": "column",
            gap: "8px",
            margin: 0,
            padding: 0,
            "list-style": "none",
          }}
        >
          <For each={props.project.plan} keyed={false}>
            {(match, index) => (
              <li
                style={{
                  display: "grid",
                  "grid-template-columns": [
                    "2em",
                    starts() && "3.5em",
                    hasGroups() && "5em",
                    "minmax(0, 1fr) auto minmax(0, 1fr) auto",
                  ]
                    .filter(Boolean)
                    .join(" "),
                  "align-items": "center",
                  gap: "10px",
                }}
              >
                <span
                  style={{
                    color: color.muted,
                    "text-align": "right",
                    "font-variant-numeric": "tabular-nums",
                  }}
                >
                  {index + 1}
                </span>
                <Show when={starts()}>
                  {(times) => (
                    <span
                      title="Geplanter Beginn"
                      style={{ color: color.muted, "font-variant-numeric": "tabular-nums" }}
                    >
                      {times()[index]}
                    </span>
                  )}
                </Show>
                <Show when={hasGroups()}>
                  <Select
                    aria-label={`Spiel ${index + 1}, Gruppe`}
                    value={match().group ?? ""}
                    onChange={(e) => {
                      const value = e.currentTarget.value;
                      props.setProject((s) => {
                        if (value) s.plan[index]!.group = value;
                        else delete s.plan[index]!.group;
                      });
                    }}
                  >
                    <option value="">–</option>
                    <For each={props.project.groups}>
                      {(name) => <option value={name}>{name}</option>}
                    </For>
                  </Select>
                </Show>
                <TextInput
                  aria-label={`Spiel ${index + 1}, Heim`}
                  placeholder="Heim"
                  list={TEAM_NAMES_ID}
                  value={match().home}
                  onInput={(e) => {
                    const value = e.currentTarget.value;
                    props.setProject((s) => {
                      s.plan[index]!.home = value;
                    });
                  }}
                />
                <span style={{ color: color.muted, "font-size": "14px" }}>vs.</span>
                <TextInput
                  aria-label={`Spiel ${index + 1}, Gast`}
                  placeholder="Gast"
                  list={TEAM_NAMES_ID}
                  value={match().away}
                  onInput={(e) => {
                    const value = e.currentTarget.value;
                    props.setProject((s) => {
                      s.plan[index]!.away = value;
                    });
                  }}
                />
                <TextButton
                  underline
                  disabled={isOnClock(index)}
                  title={isOnClock(index) ? "Das laufende Spiel lässt sich nicht entfernen." : ""}
                  onClick={() => props.game.removeMatch(index)}
                >
                  Entfernen
                </TextButton>
              </li>
            )}
          </For>
        </ol>
      </Show>
      <Button
        onClick={() =>
          props.setProject((s) => {
            s.plan.push({ home: "", away: "" });
          })
        }
      >
        Spiel hinzufügen
      </Button>
    </Panel>
  );
}
