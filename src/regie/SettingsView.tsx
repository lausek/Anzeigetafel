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
  Row,
  Stack,
  Switch,
  TextButton,
  TextInput,
} from "../ui";
import { alertDialog, confirmReplace, importErrorMessage } from "./Dialog";
import type { Game } from "./game";
import { AnzeigetafelTile, demoState } from "./AnzeigetafelTile";
import { parseTimeOfDay } from "./schedule";
import {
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
import { PlanPanel } from "./PlanPanel";
import { TeamsPanel } from "./TeamsPanel";
import { pickFiles, saveFile } from "./files";
import { previewBuiltIn, previewSound, stopKind, stopSounds } from "./sounds";

const SOUND_LABEL: Record<SoundKind, string> = {
  kickoff: "Anpfiff",
  goal: "Tor",
  ending: "Spiel endet bald",
  over: "Spielende",
};

/**
 * A column that scrolls on its own. Its scrollbar keeps some room from the tiles, and the room is
 * kept even while nothing scrolls, so the tiles do not shift when the scrollbar comes and goes.
 */
const SCROLL_COLUMN = {
  "min-height": 0,
  "overflow-y": "auto",
  "scrollbar-gutter": "stable",
  "padding-right": "10px",
} as const satisfies JSX.CSSProperties;

/** How long the save button shows its check mark after the project was saved. */
const SAVED_MARK_MS = 3000;

/** Everything that is set up before the tournament: teams, plan, project, clock, look and sounds. */
export function SettingsView(props: {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  /** Replaces the whole project, e.g. after loading one. */
  onReplace: (project: Project) => void;
  game: Game;
  now: number;
}) {
  /** The preview shows the current match, or a match from the demo while there is no plan. */
  const hasMatch = () => props.project.plan.length > 0;
  const [saved, setSaved] = createSignal(false);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(savedTimer));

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

  const enabled = (kind: SoundKind) => !props.project.disabledSounds.includes(kind);

  const addSounds = async (kind: SoundKind) => {
    const files = await pickFiles("audio/*", true);
    props.setProject((s) => {
      for (const file of files) s.sounds[kind].push({ name: file.name, blob: file });
    });
  };

  return (
    <Columns template="minmax(0, 2fr) minmax(0, 1fr)" style={{ "min-height": 0 }}>
      <Stack style={SCROLL_COLUMN}>
        <TeamsPanel
          project={props.project}
          setProject={props.setProject}
          looks={props.game.looks}
        />
        <PlanPanel project={props.project} setProject={props.setProject} game={props.game} />
      </Stack>

      <Stack style={SCROLL_COLUMN}>
        <Panel
          title="Projekt"
          gap={14}
          actions={
            <Row gap={6}>
              <Button size="inline" onClick={save}>
                Speichern
                <Show when={saved()}>
                  <DoneMark label="gespeichert" />
                </Show>
              </Button>
              <Button size="inline" variant="ghost" onClick={load}>
                Laden
              </Button>
              <Button size="inline" variant="ghost" onClick={createNew}>
                Neu
              </Button>
            </Row>
          }
        >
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
          state={
            hasMatch()
              ? props.game.state()
              : demoState(props.game.state().look, props.game.clock().durationMs)
          }
          now={props.now}
          status={hasMatch() ? "Aktuelles Spiel" : "Vorschau mit Demo-Spiel"}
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
