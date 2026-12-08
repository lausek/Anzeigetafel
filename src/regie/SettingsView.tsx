import { createSignal, For, Show, snapshot, type Store, type StoreSetter } from "solid-js";
import type { Game } from "./game";
import { parsePlan } from "./plan";
import {
  decodeText,
  emptyProject,
  exportProject,
  fileName,
  importProject,
  ProjectFormatError,
  SOUND_KINDS,
  type Project,
  type SoundKind,
} from "./project";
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

const REPLACE_WARNING =
  "Das aktuelle Projekt wird ersetzt. Exportiere es vorher, wenn du es behalten willst.";

type Message = { kind: "info" | "error"; text: string };

/** Everything that is set up before the tournament: project, plan, sounds, clock and look. */
export function SettingsView(props: {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  /** Replaces the whole project, e.g. after an import. */
  onReplace: (project: Project) => void;
  game: Game;
}) {
  const [message, setMessage] = createSignal<Message | null>(null);

  /** Whether the match is on the board with its clock started. */
  const isOnClock = (index: number) => {
    const { phase } = props.game.clock();
    return index === props.project.current && (phase === "running" || phase === "paused");
  };

  const replace = (project: Project, text: string) => {
    props.onReplace(project);
    setMessage({ kind: "info", text });
  };

  const createNew = () => {
    if (!confirm(REPLACE_WARNING)) return;
    replace(emptyProject(), "Neues Projekt angelegt.");
  };

  const importZip = async () => {
    const [file] = await pickFiles(".zip,application/zip");
    if (!file || !confirm(REPLACE_WARNING)) return;
    try {
      replace(await importProject(file), `Projekt „${file.name}“ importiert.`);
    } catch (error) {
      if (error instanceof ProjectFormatError) {
        setMessage({ kind: "error", text: error.message });
        return;
      }
      console.error(error);
      setMessage({ kind: "error", text: "Das Projekt ließ sich nicht lesen." });
    }
  };

  const exportZip = async () => {
    try {
      const zip = await exportProject(snapshot(props.project));
      if (await saveFile(zip, fileName(props.project.name, "zip"))) {
        setMessage({ kind: "info", text: "Projekt exportiert." });
      }
    } catch (error) {
      console.error(error);
      setMessage({ kind: "error", text: "Das Projekt ließ sich nicht exportieren." });
    }
  };

  const importCsv = async () => {
    const [file] = await pickFiles(".csv,text/csv,text/plain");
    if (!file) return;
    const plan = parsePlan(decodeText(new Uint8Array(await file.arrayBuffer())));
    if (plan.length === 0) {
      setMessage({ kind: "error", text: "In der Datei steht kein Spiel im Format Team1;Team2." });
      return;
    }
    if (props.project.plan.length > 0 && !confirm("Der Spielplan wird ersetzt. Fortfahren?")) {
      return;
    }
    props.setProject((s) => {
      s.plan = plan;
    });
    props.game.loadMatch(0);
    setMessage({ kind: "info", text: `${plan.length} Spiele aus „${file.name}“ eingelesen.` });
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
            <button class="btn" onClick={exportZip}>
              Exportieren
            </button>
            <button class="btn btn--ghost" onClick={importZip}>
              Importieren
            </button>
            <button class="btn btn--ghost" onClick={createNew}>
              Neu
            </button>
          </div>
          <Show when={message()}>
            {(current) => (
              <p class={["message", { "message--error": current().kind === "error" }]}>
                {current().text}
              </p>
            )}
          </Show>
          <p class="muted">
            Das Projekt wird im Browser gespeichert. Als Zip exportiert, nimmst du es auf einen
            anderen Rechner mit.
          </p>
        </section>

        <ClockSettings game={props.game} />
        <LookSettings game={props.game} />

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

/** How the Anzeigetafel looks. Also on the Live page, to adjust it during the tournament. */
export function LookSettings(props: { game: Game }) {
  const look = () => props.game.state().look;
  return (
    <section class="panel settings">
      <h2 class="panel__title">Darstellung der Anzeigetafel</h2>

      <div class="field">
        Farben
        <div class="segmented">
          <button
            class={{ active: look().theme === "dark" }}
            onClick={() => props.game.setLook({ theme: "dark" })}
          >
            Weiß auf Schwarz
          </button>
          <button
            class={{ active: look().theme === "light" }}
            onClick={() => props.game.setLook({ theme: "light" })}
          >
            Schwarz auf Weiß
          </button>
        </div>
      </div>

      <label class="field">
        Größe Teams und Tore
        <input
          type="range"
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().teamScale}
          onInput={(e) => props.game.setLook({ teamScale: e.currentTarget.valueAsNumber })}
        />
      </label>
      <label class="field">
        Größe Uhr
        <input
          type="range"
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().clockScale}
          onInput={(e) => props.game.setLook({ clockScale: e.currentTarget.valueAsNumber })}
        />
      </label>
    </section>
  );
}

/** Opens the file dialog. Resolves with no files when it is cancelled. */
function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.hidden = true;
    const done = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () => done([...(input.files ?? [])]));
    input.addEventListener("cancel", () => done([]));
    // Some browsers only open the dialog for an input that is part of the page.
    document.body.append(input);
    input.click();
  });
}

type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

/**
 * Saves with the browser's save dialog where there is one (Chromium), otherwise as a
 * normal download. Resolves to false when the user cancels the dialog.
 */
async function saveFile(blob: Blob, name: string): Promise<boolean> {
  const showSaveFilePicker = (window as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (showSaveFilePicker) {
    try {
      const handle = await showSaveFilePicker({
        suggestedName: name,
        types: [{ description: "Projekt", accept: { "application/zip": [".zip"] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
      throw error;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
