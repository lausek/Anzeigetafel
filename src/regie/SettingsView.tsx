import {
  createSignal,
  For,
  onCleanup,
  Show,
  snapshot,
  type Store,
  type StoreSetter,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Button,
  color,
  Columns,
  DoneMark,
  Field,
  Muted,
  Panel,
  radius,
  Row,
  Select,
  Stack,
  Switch,
  TextButton,
  TextInput,
} from "../ui";
import { alertDialog, confirmDialog, confirmReplace, importErrorMessage } from "./Dialog";
import type { Game } from "./game";
import { AnzeigetafelTile, demoState } from "./AnzeigetafelTile";
import { parsePlan, withPlanGroups } from "./plan";
import { parseTimeOfDay, plannedStarts } from "./schedule";
import {
  decodeText,
  emptyProject,
  exportProject,
  fileName,
  importProject,
  PROJECT_ACCEPT,
  PROJECT_EXTENSION,
  ProjectFormatError,
  SOUND_KINDS,
  type Project,
  type SoundKind,
} from "./project";
import { CrestsPanel } from "./CrestsPanel";
import { pickFiles, saveFile } from "./files";
import { previewBuiltIn, previewSound, stopKind, stopSounds } from "./sounds";

const SOUND_LABEL: Record<SoundKind, string> = {
  kickoff: "Anpfiff",
  goal: "Tor",
  ending: "Spiel endet bald",
  over: "Spielende",
};

/** Names for new groups, in the order they are added. */
const GROUP_NAMES = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** How long the save button shows its check mark after the project was saved. */
const SAVED_MARK_MS = 3000;

/** Everything that is set up before the tournament: project, plan, clock, look, sounds and crests. */
export function SettingsView(props: {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  /** Replaces the whole project, e.g. after loading one. */
  onReplace: (project: Project) => void;
  game: Game;
}) {
  const [saved, setSaved] = createSignal(false);
  /** Groups are opt-in: without any defined, nothing about them shows up. */
  const hasGroups = () => props.project.groups.length > 0;
  /** The next free letter for a new group, or undefined once all are taken. */
  const nextGroup = () => GROUP_NAMES.find((name) => !props.project.groups.includes(name));
  /** When each match starts, if the tournament has a start time. */
  const starts = () => plannedStarts(props.project.timing, props.project.plan.length);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(savedTimer));

  /** Whether the match is on the board with its clock started. */
  const isOnClock = (index: number) => {
    const { phase } = props.game.clock();
    return index === props.project.current && (phase === "running" || phase === "paused");
  };

  const createNew = async () => {
    if (!(await confirmReplace())) return;
    props.onReplace(emptyProject());
  };

  const load = async () => {
    const [file] = await pickFiles(PROJECT_ACCEPT);
    if (!file || !(await confirmReplace())) return;
    try {
      props.onReplace(await importProject(file));
    } catch (error) {
      if (!(error instanceof ProjectFormatError)) console.error(error);
      await alertDialog({ title: "Projekt nicht geladen", message: importErrorMessage(error) });
    }
  };

  const save = async () => {
    try {
      const zip = await exportProject(snapshot(props.project));
      const name = fileName(props.project.name, PROJECT_EXTENSION);
      const type = {
        description: "Anzeigetafel-Projekt",
        accept: { "application/zip": [`.${PROJECT_EXTENSION}`] },
      };
      if (!(await saveFile(zip, name, type))) return;
    } catch (error) {
      console.error(error);
      await alertDialog({
        title: "Projekt nicht gespeichert",
        message: "Das Projekt ließ sich nicht als Datei speichern.",
      });
      return;
    }
    setSaved(true);
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => setSaved(false), SAVED_MARK_MS);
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
    });
    props.game.loadMatch(0);
  };

  const addGroup = () => {
    const name = nextGroup();
    if (!name) return;
    props.setProject((s) => {
      s.groups.push(name);
    });
  };

  const removeGroup = async (name: string) => {
    const used = props.project.plan.filter((match) => match.group === name).length;
    if (
      used > 0 &&
      !(await confirmDialog({
        title: `Gruppe ${name} entfernen?`,
        message:
          used === 1 ? "Ein Spiel verliert seine Gruppe." : `${used} Spiele verlieren ihre Gruppe.`,
        confirmLabel: "Entfernen",
        danger: true,
      }))
    ) {
      return;
    }
    props.setProject((s) => {
      s.groups.splice(s.groups.indexOf(name), 1);
      for (const match of s.plan) if (match.group === name) delete match.group;
    });
  };

  const enabled = (kind: SoundKind) => !props.project.disabledSounds.includes(kind);

  const addSounds = async (kind: SoundKind) => {
    const files = await pickFiles("audio/*", true);
    props.setProject((s) => {
      for (const file of files) s.sounds[kind].push({ name: file.name, blob: file });
    });
  };

  return (
    <Columns template="minmax(0, 2fr) minmax(0, 1fr)" style={{ "min-height": 0 }}>
      <Panel
        title="Spielplan"
        actions={
          <Row>
            <Show when={!hasGroups()}>
              <Button variant="ghost" onClick={addGroup}>
                Gruppen anlegen
              </Button>
            </Show>
            <Button variant="ghost" onClick={importCsv}>
              CSV einlesen
            </Button>
          </Row>
        }
        style={{ "align-items": "flex-start", "min-height": 0, "overflow-y": "auto" }}
      >
        <Show when={hasGroups()}>
          <Row gap={6} style={{ "align-self": "stretch" }}>
            <Muted>Gruppen:</Muted>
            <For each={props.project.groups}>
              {(name) => <GroupChip name={name} onRemove={() => removeGroup(name)} />}
            </For>
            <Button variant="ghost" size="small" disabled={!nextGroup()} onClick={addGroup}>
              + Gruppe
            </Button>
          </Row>
        </Show>
        <Show
          when={props.project.plan.length > 0}
          fallback={
            <Muted>
              Noch keine Spiele. Füge Spiele hinzu oder lies einen Spielplan aus einer CSV-Datei ein
              (eine Zeile pro Spiel, Team1;Team2, optional mit Gruppe: Team1;Team2;A).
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

      <Stack style={{ "min-height": 0, "overflow-y": "auto" }}>
        <Panel title="Projekt" gap={14}>
          <Field label="Name">
            <TextInput
              value={props.project.name}
              onInput={(e) => {
                const value = e.currentTarget.value;
                props.setProject((s) => {
                  s.name = value;
                });
              }}
            />
          </Field>
          <Row>
            <Button onClick={save}>
              Speichern
              <Show when={saved()}>
                <DoneMark label="gespeichert" />
              </Show>
            </Button>
            <Button variant="ghost" onClick={load}>
              Laden
            </Button>
            <Button variant="ghost" onClick={createNew}>
              Neu
            </Button>
          </Row>
          <Muted>
            Änderungen bleiben im Browser erhalten. Mit „Speichern“ legst du das Projekt als
            .anzeigetafel-Datei ab und nimmst es auf einen anderen Rechner mit.
          </Muted>
        </Panel>

        <ClockSettings
          game={props.game}
          startTime={props.project.timing.startTime}
          breakMs={props.project.timing.breakMs}
        />
        <AnzeigetafelTile
          game={props.game}
          state={demoState(props.game.state().look, props.game.clock().durationMs)}
          now={0}
          status="Vorschau mit Demo-Spiel"
        />

        <Panel title="Töne" gap={0}>
          <Muted style={{ "margin-top": "12px" }}>
            Bei mehreren Tönen wird jedes Mal zufällig einer gespielt.
          </Muted>
          <For each={SOUND_KINDS}>
            {(kind) => (
              <Panel
                plain
                sub
                title={SOUND_LABEL[kind]}
                actions={
                  <Row gap={14}>
                    <Switch
                      label="An"
                      checked={enabled(kind)}
                      onChange={(on) => {
                        if (!on) stopKind(kind);
                        props.setProject((s) => setEnabled(s, kind, on));
                      }}
                    />
                    <Button
                      variant="ghost"
                      disabled={!enabled(kind)}
                      onClick={() => addSounds(kind)}
                    >
                      Töne hinzufügen
                    </Button>
                  </Row>
                }
                gap={8}
                style={{
                  "padding-top": "14px",
                  "margin-top": "14px",
                  "border-top": `1px solid ${color.line}`,
                }}
              >
                <div style={{ opacity: enabled(kind) ? 1 : 0.4 }}>
                  <Show
                    when={props.project.sounds[kind].length > 0}
                    fallback={
                      <SoundItem name="Eingebauter Ton" muted>
                        <TextButton underline onClick={() => previewBuiltIn(kind)}>
                          Anhören
                        </TextButton>
                      </SoundItem>
                    }
                  >
                    <Stack gap={6}>
                      <For each={props.project.sounds[kind]}>
                        {(sound, index) => (
                          <SoundItem name={sound.name}>
                            <TextButton underline onClick={() => previewSound(sound.blob)}>
                              Anhören
                            </TextButton>
                            <TextButton
                              underline
                              onClick={() => {
                                stopSounds();
                                props.setProject((s) => {
                                  s.sounds[kind].splice(index(), 1);
                                });
                              }}
                            >
                              Entfernen
                            </TextButton>
                          </SoundItem>
                        )}
                      </For>
                    </Stack>
                  </Show>
                </div>
              </Panel>
            )}
          </For>
        </Panel>

        <CrestsPanel project={props.project} setProject={props.setProject} />
      </Stack>
    </Columns>
  );
}

/** Turns a kind of sound on or off. */
function setEnabled(project: Project, kind: SoundKind, enabled: boolean) {
  const index = project.disabledSounds.indexOf(kind);
  if (!enabled && index === -1) project.disabledSounds.push(kind);
  if (enabled && index !== -1) project.disabledSounds.splice(index, 1);
}

/** One sound: its file name, cut short if needed, and what can be done with it. */
function SoundItem(props: { name: string; muted?: boolean; children: JSX.Element }) {
  return (
    <div style={{ display: "flex", "align-items": "baseline", gap: "12px", "font-size": "14px" }}>
      <span
        style={{
          flex: 1,
          "min-width": 0,
          overflow: "hidden",
          "text-overflow": "ellipsis",
          "white-space": "nowrap",
          color: props.muted ? color.muted : undefined,
        }}
      >
        {props.name}
      </span>
      {props.children}
    </div>
  );
}

function ClockSettings(props: { game: Game; startTime: string | null; breakMs: number }) {
  const clock = () => props.game.clock();
  return (
    <Panel title="Zeiten" gap={14}>
      <Columns template="1fr 1fr" gap={12}>
        <Field label="Spielzeit (Min.)">
          <TextInput
            type="number"
            min="1"
            max="90"
            value={clock().durationMs / 60_000}
            disabled={clock().phase === "running" || clock().phase === "paused"}
            onChange={(e) => props.game.setDurationMinutes(atLeast(1, e.currentTarget))}
          />
        </Field>
        <Field label="Endet bald ab (Sek.)">
          <TextInput
            type="number"
            min="0"
            max="600"
            step="5"
            value={clock().endingSoonMs / 1000}
            onChange={(e) => props.game.setEndingSoonSeconds(atLeast(0, e.currentTarget))}
          />
        </Field>
        <Field label="Turnierbeginn (optional)">
          <TextInput
            placeholder="z. B. 10:00"
            value={props.startTime ?? ""}
            onChange={(e) => {
              const input = e.currentTarget;
              const text = input.value.trim();
              const time = text ? parseTimeOfDay(text) : null;
              // Something that is no time keeps the previous start time.
              if (text && !time) {
                input.value = props.startTime ?? "";
                return;
              }
              props.game.setStartTime(time);
              // Shows what was understood, e.g. "10" as "10:00".
              input.value = time ?? "";
            }}
          />
        </Field>
        <Field label="Pause zwischen Spielen (Min.)">
          <TextInput
            type="number"
            min="0"
            max="60"
            value={props.breakMs / 60_000}
            onChange={(e) => props.game.setBreakMinutes(atLeast(0, e.currentTarget))}
          />
        </Field>
      </Columns>
      <Muted>
        Mit einem Turnierbeginn zeigt der Spielplan, wann jedes Spiel beginnt: Spielzeit und Pause
        reihen sich aneinander.
      </Muted>
    </Panel>
  );
}

/**
 * The input's number, raised to `min` if it is lower or empty. Typed numbers ignore the
 * input's `min`, so the input is corrected to show the value that is used.
 */
function atLeast(min: number, input: HTMLInputElement): number {
  const value = Number.isNaN(input.valueAsNumber) ? min : Math.max(min, input.valueAsNumber);
  input.valueAsNumber = value;
  return value;
}

/** A defined group, with a button to remove it. */
function GroupChip(props: { name: string; onRemove: () => void }) {
  return (
    <span
      style={{
        display: "inline-flex",
        "align-items": "center",
        gap: "8px",
        padding: "4px 10px 4px 12px",
        border: `1px solid ${color.line}`,
        "border-radius": radius.control,
        background: color.panel2,
        "font-size": "14px",
        "font-weight": 600,
      }}
    >
      {props.name}
      <TextButton
        aria-label={`Gruppe ${props.name} entfernen`}
        title={`Gruppe ${props.name} entfernen`}
        onClick={() => props.onRemove()}
      >
        ✕
      </TextButton>
    </span>
  );
}
