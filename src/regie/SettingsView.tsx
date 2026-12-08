import {
  createSignal,
  For,
  onCleanup,
  Show,
  snapshot,
  type Store,
  type StoreSetter,
} from "solid-js";
import { alertDialog, confirmDialog, confirmReplace, importErrorMessage } from "./Dialog";
import type { Game } from "./game";
import { AnzeigetafelTile, demoState } from "./AnzeigetafelTile";
import { parsePlan } from "./plan";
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
import { pickFiles, saveFile } from "./files";
import { playEndingSoon, playGameOver, playGoal, previewSound, stopSounds } from "./sounds";

const SOUND_LABEL: Record<SoundKind, string> = {
  goal: "Tor",
  ending: "Spiel endet bald",
  over: "Spielende",
};

/** With no sounds of a kind in the project, these play the built-in one. */
const PLAY_BUILT_IN: Record<SoundKind, () => void> = {
  goal: playGoal,
  ending: playEndingSoon,
  over: playGameOver,
};

/** How long the save button shows its check mark after the project was saved. */
const SAVED_MARK_MS = 3000;

/** Everything that is set up before the tournament: project, plan, sounds, clock and look. */
export function SettingsView(props: {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  /** Replaces the whole project, e.g. after loading one. */
  onReplace: (project: Project) => void;
  game: Game;
}) {
  const [saved, setSaved] = createSignal(false);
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
    });
    props.game.loadMatch(0);
  };

  const addSounds = async (kind: SoundKind) => {
    const files = await pickFiles("audio/*", true);
    props.setProject((s) => {
      for (const file of files) s.sounds[kind].push({ name: file.name, blob: file });
    });
  };

  return (
    <div class="project">
      <section class="panel project__plan">
        <div class="panel__head">
          <h2 class="panel__title">Spielplan</h2>
          <button class="btn btn--ghost" onClick={importCsv}>
            CSV einlesen
          </button>
        </div>
        <Show
          when={props.project.plan.length > 0}
          fallback={
            <p class="muted">
              Noch keine Spiele. Füge Spiele hinzu oder lies einen Spielplan aus einer CSV-Datei ein
              (eine Zeile pro Spiel, Team1;Team2).
            </p>
          }
        >
          <ol class="plan-edit">
            <For each={props.project.plan} keyed={false}>
              {(match, index) => (
                <li class="plan-edit__row">
                  <span class="plan-edit__number">{index + 1}</span>
                  <input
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
                  <span class="muted">vs.</span>
                  <input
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
                  <button
                    class="link"
                    disabled={isOnClock(index)}
                    title={isOnClock(index) ? "Das laufende Spiel lässt sich nicht entfernen." : ""}
                    onClick={() => props.game.removeMatch(index)}
                  >
                    Entfernen
                  </button>
                </li>
              )}
            </For>
          </ol>
        </Show>
        <button
          class="btn"
          onClick={() =>
            props.setProject((s) => {
              s.plan.push({ home: "", away: "" });
            })
          }
        >
          Spiel hinzufügen
        </button>
      </section>

      <div class="project__side">
        <section class="panel project__file">
          <h2 class="panel__title">Projekt</h2>
          <label class="field">
            Name
            <input
              class="input"
              value={props.project.name}
              onInput={(e) => {
                const value = e.currentTarget.value;
                props.setProject((s) => {
                  s.name = value;
                });
              }}
            />
          </label>
          <div class="button-row">
            <button class="btn" onClick={save}>
              Speichern
              <Show when={saved()}>
                <span class="btn__mark" aria-label="gespeichert">
                  ✓
                </span>
              </Show>
            </button>
            <button class="btn btn--ghost" onClick={load}>
              Laden
            </button>
            <button class="btn btn--ghost" onClick={createNew}>
              Neu
            </button>
          </div>
          <p class="muted">
            Änderungen bleiben im Browser erhalten. Mit „Speichern“ legst du das Projekt als
            .anzeigetafel-Datei ab und nimmst es auf einen anderen Rechner mit.
          </p>
        </section>

        <ClockSettings game={props.game} />
        <AnzeigetafelTile
          game={props.game}
          state={demoState(props.game.state().look, props.game.clock().durationMs)}
          now={0}
          status="Vorschau mit Demo-Spiel"
        />

        <section class="panel">
          <h2 class="panel__title">Töne</h2>
          <p class="muted">Bei mehreren Tönen wird jedes Mal zufällig einer gespielt.</p>
          <For each={SOUND_KINDS}>
            {(kind) => (
              <div class="sounds">
                <div class="panel__head">
                  <h3 class="sounds__title">{SOUND_LABEL[kind]}</h3>
                  <button class="btn btn--ghost" onClick={() => addSounds(kind)}>
                    Töne hinzufügen
                  </button>
                </div>
                <Show
                  when={props.project.sounds[kind].length > 0}
                  fallback={
                    <div class="sounds__item">
                      <span class="sounds__name muted">Eingebauter Ton</span>
                      <button class="link" onClick={() => PLAY_BUILT_IN[kind]()}>
                        Anhören
                      </button>
                    </div>
                  }
                >
                  <ul class="sounds__list">
                    <For each={props.project.sounds[kind]}>
                      {(sound, index) => (
                        <li class="sounds__item">
                          <span class="sounds__name">{sound.name}</span>
                          <button class="link" onClick={() => previewSound(sound.blob)}>
                            Anhören
                          </button>
                          <button
                            class="link"
                            onClick={() => {
                              stopSounds();
                              props.setProject((s) => {
                                s.sounds[kind].splice(index(), 1);
                              });
                            }}
                          >
                            Entfernen
                          </button>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </div>
            )}
          </For>
        </section>
      </div>
    </div>
  );
}

function ClockSettings(props: { game: Game }) {
  const clock = () => props.game.clock();
  return (
    <section class="panel settings">
      <h2 class="panel__title">Spielzeit</h2>

      <div class="field-row">
        <label class="field">
          Spielzeit (Min.)
          <input
            class="input"
            type="number"
            min="1"
            max="90"
            value={clock().durationMs / 60_000}
            disabled={clock().phase === "running" || clock().phase === "paused"}
            onChange={(e) => props.game.setDurationMinutes(atLeast(1, e.currentTarget))}
          />
        </label>
        <label class="field">
          Endet bald ab (Sek.)
          <input
            class="input"
            type="number"
            min="0"
            max="600"
            step="5"
            value={clock().endingSoonMs / 1000}
            onChange={(e) => props.game.setEndingSoonSeconds(atLeast(0, e.currentTarget))}
          />
        </label>
      </div>
    </section>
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
