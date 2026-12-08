import {
  createSignal,
  For,
  Match,
  onCleanup,
  Show,
  snapshot,
  Switch as Choose,
  type Store,
  type StoreSetter,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Button,
  color,
  Columns,
  Field,
  type Frame,
  Heading,
  Muted,
  Panel,
  radius,
  RemoveButton,
  Row,
  Stack,
  Switch,
  TextButton,
  TextInput,
} from "../ui";
import { alertDialog, confirmReplace, importErrorMessage } from "./Dialog";
import type { Game } from "./game";
import { BoardPreview, demoState, LAYOUT_OPTIONS, LookFields, THEMES } from "./AnzeigetafelTile";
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

/** How long the save button says the project was saved. */
const SAVED_LABEL_MS = 3000;

interface SettingsProps {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  /** Replaces the whole project, e.g. after loading one. */
  onReplace: (project: Project) => void;
  game: Game;
  now: number;
}

/** The steps of setting up a tournament, in the order they are usually done. */
type Step = "teams" | "plan" | "times" | "board" | "sounds";

const STEPS: readonly { key: Step; title: string; purpose: string }[] = [
  {
    key: "teams",
    title: "Teams",
    purpose: "Wer spielt mit: Namen, Gruppen, Wappen, Kürzel und Farben.",
  },
  {
    key: "plan",
    title: "Spielplan",
    purpose:
      "Wer wann gegen wen spielt. Wird aus den Teams vorgeschlagen und lässt sich umstellen.",
  },
  {
    key: "times",
    title: "Zeiten",
    purpose: "Wie lange ein Spiel dauert und wann das Turnier beginnt.",
  },
  { key: "board", title: "Anzeigetafel", purpose: "Wie die Anzeigetafel auf dem Beamer aussieht." },
  {
    key: "sounds",
    title: "Töne",
    purpose:
      "Was bei Anpfiff, Tor und Spielende zu hören ist. Bei mehreren Tönen wird jedes Mal zufällig einer gespielt.",
  },
];

/**
 * Everything that is set up before the tournament, as one page of numbered steps. A sidebar holds
 * the project and a list of the steps, which jumps to a step and marks the one being read.
 */
export function SettingsView(props: SettingsProps) {
  const [current, setCurrent] = createSignal<Step>("teams");
  const sections: Partial<Record<Step, HTMLElement>> = {};
  let scroller!: HTMLDivElement;

  const jump = (step: Step) => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    sections[step]?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  /**
   * The step being read: the last one whose heading has scrolled past the upper third. At the
   * very end it is the last step, which may be too short to reach that far.
   */
  const follow = () => {
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
      setCurrent(STEPS[STEPS.length - 1]!.key);
      return;
    }
    const mark = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
    let found = STEPS[0]!.key;
    for (const step of STEPS) {
      const top = sections[step.key]?.getBoundingClientRect().top;
      if (top !== undefined && top <= mark) found = step.key;
    }
    setCurrent(found);
  };

  return (
    <Columns
      template="minmax(0, 1020px) 300px"
      gap={40}
      style={{ "min-height": 0, "justify-content": "center" }}
    >
      <div
        ref={scroller}
        onScroll={follow}
        style={{
          "min-height": 0,
          "overflow-y": "auto",
          // The scrollbar keeps its room even while nothing scrolls, so the steps do not shift
          // when it comes and goes, and keeps some distance from the tiles.
          "scrollbar-gutter": "stable",
          "padding-right": "24px",
        }}
      >
        <Stack gap={48} style={{ "padding-bottom": "80px" }}>
          <For each={STEPS}>
            {(step, index) => {
              const frame: Frame = (frameProps) => (
                <StepFrame
                  ref={(el) => (sections[step.key] = el)}
                  id={`step-${step.key}`}
                  number={index() + 1}
                  title={step.title}
                  purpose={step.purpose}
                  actions={frameProps.actions}
                >
                  {frameProps.children}
                </StepFrame>
              );
              return <StepContent {...props} step={step.key} frame={frame} />;
            }}
          </For>
        </Stack>
      </div>

      <aside
        style={{
          "min-height": 0,
          "overflow-y": "auto",
          display: "flex",
          "flex-direction": "column",
          gap: "24px",
        }}
      >
        <ProjectSection {...props} />
        <nav
          aria-label="Schritte"
          style={{ display: "flex", "flex-direction": "column", gap: "2px" }}
        >
          <For each={STEPS}>
            {(step, index) => (
              <StepLink
                number={index() + 1}
                title={step.title}
                summary={summary(props, step.key)}
                current={current() === step.key}
                onClick={() => jump(step.key)}
              />
            )}
          </For>
        </nav>
      </aside>
    </Columns>
  );
}

/** A step's number and title, and what the step is for. */
/**
 * A step of the page: its number, title and purpose, with the step's actions beside them, and
 * its content in a tile below. The title is the only one: the tile has none.
 */
function StepFrame(props: {
  ref: (el: HTMLElement) => void;
  id: string;
  number: number;
  title: string;
  purpose: string;
  actions?: JSX.Element;
  children?: JSX.Element;
}) {
  return (
    <section
      ref={props.ref}
      aria-labelledby={props.id}
      style={{ display: "flex", "flex-direction": "column", gap: "12px" }}
    >
      <div style={{ display: "flex", "align-items": "flex-end", gap: "16px" }}>
        <div style={{ flex: 1, "min-width": 0 }}>
          <Heading id={props.id} size="medium">
            <span style={{ color: color.muted }}>{props.number}</span> {props.title}
          </Heading>
          <Muted style={{ "margin-top": "4px" }}>{props.purpose}</Muted>
        </div>
        {props.actions}
      </div>
      <Panel>{props.children}</Panel>
    </section>
  );
}

/** A step in the sidebar: it shows where the step stands and jumps to it. */
function StepLink(props: {
  number: number;
  title: string;
  summary: string;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <button
      class="ui-button"
      aria-current={props.current ? "location" : undefined}
      onClick={() => props.onClick()}
      style={{
        "--ui-bg": props.current ? color.panel2 : "transparent",
        "--ui-bg-hover": color.panel2Hover,
        "--ui-focus": color.accent,
        display: "grid",
        "grid-template-columns": "22px 1fr",
        gap: "8px",
        padding: "10px 12px",
        border: "none",
        "border-radius": radius.control,
        "text-align": "left",
      }}
    >
      <span style={{ color: color.muted, "font-weight": 600 }}>{props.number}</span>
      <span>
        <span style={{ display: "block", "font-weight": 600, "font-size": "15px" }}>
          {props.title}
        </span>
        <span
          style={{ display: "block", color: color.muted, "font-size": "13px", "margin-top": "2px" }}
        >
          {props.summary}
        </span>
      </span>
    </button>
  );
}

/** Where a step stands, in one line for the sidebar. */
function summary(props: SettingsProps, step: Step): string {
  const project = props.project;
  switch (step) {
    case "teams": {
      const count = project.teams.length;
      if (count === 0) return "Noch keine Teams";
      const groups = project.groups.length;
      const crests = project.teams.filter((team) => project.crests[team.name]).length;
      return [
        `${count} ${count === 1 ? "Team" : "Teams"}`,
        groups > 0 ? ` in ${groups} ${groups === 1 ? "Gruppe" : "Gruppen"}` : "",
        crests > 0 ? `, ${crests} mit Wappen` : "",
      ].join("");
    }
    case "plan": {
      const count = project.plan.length;
      if (count === 0) return "Noch kein Spielplan";
      const played = project.plan.filter((match) => match.result).length;
      return (
        `${count} ${count === 1 ? "Spiel" : "Spiele"}` + (played > 0 ? `, ${played} gespielt` : "")
      );
    }
    case "times": {
      const start = project.timing.startTime ? `, Beginn ${project.timing.startTime} Uhr` : "";
      return `${props.game.clock().durationMs / 60_000} Min. Spielzeit, ${project.timing.breakMs / 60_000} Min. Pause${start}`;
    }
    case "board": {
      const look = props.game.state().look;
      const layout = LAYOUT_OPTIONS.find((option) => option.value === look.layout)?.label;
      const theme = THEMES.find((option) => option.value === look.theme)?.label;
      return `${layout}, ${theme}`;
    }
    case "sounds": {
      const on = SOUND_KINDS.filter((kind) => !project.disabledSounds.includes(kind)).length;
      const own = SOUND_KINDS.reduce((sum, kind) => sum + project.sounds[kind].length, 0);
      return (
        `${on} von ${SOUND_KINDS.length} an` +
        (own > 0 ? `, ${own} ${own === 1 ? "eigener Ton" : "eigene Töne"}` : "")
      );
    }
  }
}

/** A step's content, laid out by `frame`. Teams and plan bring actions of their own. */
function StepContent(props: SettingsProps & { step: Step; frame: Frame }) {
  const Frame = props.frame;
  return (
    <Choose>
      <Match when={props.step === "teams"}>
        <TeamsPanel
          project={props.project}
          setProject={props.setProject}
          looks={props.game.looks}
          frame={props.frame}
        />
      </Match>
      <Match when={props.step === "plan"}>
        <PlanPanel
          project={props.project}
          setProject={props.setProject}
          game={props.game}
          frame={props.frame}
        />
      </Match>
      <Match when={props.step === "times"}>
        <Frame>
          <ClockSettings
            game={props.game}
            startTime={props.project.timing.startTime}
            breakMs={props.project.timing.breakMs}
          />
        </Frame>
      </Match>
      <Match when={props.step === "board"}>
        <Frame>
          <BoardSettings {...props} />
        </Frame>
      </Match>
      <Match when={props.step === "sounds"}>
        <Frame>
          <SoundSettings project={props.project} setProject={props.setProject} />
        </Frame>
      </Match>
    </Choose>
  );
}

/**
 * The project: its name, saving it as a file, loading another and starting anew. Every action is
 * a full-width button that says what it does.
 */
function ProjectSection(props: SettingsProps) {
  const [justSaved, setJustSaved] = createSignal(false);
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
    const savedAt = Date.now();
    props.setProject((s) => {
      s.savedAt = savedAt;
    });
    setJustSaved(true);
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => setJustSaved(false), SAVED_LABEL_MS);
  };

  const action = { width: "100%", "text-align": "left", "font-size": "14px" } as const;

  return (
    <section
      aria-labelledby="project-heading"
      style={{ display: "flex", "flex-direction": "column", gap: "12px" }}
    >
      {/* Built like a step's heading, so it lines up with the first step beside it. */}
      <div>
        <Heading id="project-heading" size="medium">
          Projekt
        </Heading>
        <Muted style={{ "margin-top": "4px" }}>Wird im Browser laufend gesichert.</Muted>
      </div>
      <Panel gap={8}>
        <TextInput
          aria-label="Name des Projekts"
          value={props.project.name}
          onInput={(e) => {
            const value = e.currentTarget.value;
            props.setProject((s) => {
              s.name = value;
            });
          }}
          style={{ "font-size": "18px", "font-weight": 600 }}
        />
        <Stack gap={6} style={{ "margin-top": "8px" }}>
          {/* The label says it, as a check mark would not show on the green. */}
          <Button variant="start" onClick={save} style={action}>
            {justSaved() ? "Gespeichert ✓" : "Als Datei speichern"}
          </Button>
          <Button variant="ghost" onClick={load} style={action}>
            Anderes Projekt laden
          </Button>
          <Button variant="ghost" onClick={createNew} style={action}>
            Neues Projekt anfangen
          </Button>
        </Stack>
        <Muted style={{ "font-size": "13px" }}>{savedNote(props.project.savedAt, props.now)}</Muted>
      </Panel>
    </section>
  );
}

/** When the project was last saved as a file. The day shows only when it was not today. */
function savedNote(savedAt: number | null, now: number): string {
  if (savedAt === null) return "Noch nicht als Datei gespeichert.";
  const saved = new Date(savedAt);
  const time = saved.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (saved.toDateString() === new Date(now).toDateString()) return `Gespeichert um ${time} Uhr.`;
  const day = saved.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return `Gespeichert am ${day} um ${time} Uhr.`;
}

/**
 * The board next to how it looks. It shows the current match, or a match from the demo while
 * there is no plan.
 */
function BoardSettings(props: SettingsProps) {
  const hasMatch = () => props.project.plan.length > 0;
  return (
    <Columns template="minmax(0, 3fr) minmax(0, 2fr)" gap={20}>
      <Stack gap={8}>
        <BoardPreview
          state={
            hasMatch()
              ? props.game.state()
              : demoState(props.game.state().look, props.game.clock().durationMs)
          }
          now={props.now}
        />
        <Muted style={{ "font-size": "13px" }}>
          {hasMatch() ? "Zeigt das aktuelle Spiel." : "Zeigt ein Spiel aus der Demo."}
        </Muted>
      </Stack>
      <Stack gap={14}>
        <LookFields game={props.game} />
      </Stack>
    </Columns>
  );
}

/** For each kind of sound: whether it plays, and the files it picks from. */
function SoundSettings(props: { project: Store<Project>; setProject: StoreSetter<Project> }) {
  const enabled = (kind: SoundKind) => !props.project.disabledSounds.includes(kind);

  const addSounds = async (kind: SoundKind) => {
    const files = await pickFiles("audio/*", true);
    props.setProject((s) => {
      for (const file of files) s.sounds[kind].push({ name: file.name, blob: file });
    });
  };

  return (
    <div>
      <For each={SOUND_KINDS}>
        {(kind, index) => (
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
                <Button variant="ghost" disabled={!enabled(kind)} onClick={() => addSounds(kind)}>
                  Töne hinzufügen
                </Button>
              </Row>
            }
            gap={8}
            style={{
              // A line between the kinds, none above the first.
              ...(index() > 0 && {
                "padding-top": "14px",
                "margin-top": "14px",
                "border-top": `1px solid ${color.line}`,
              }),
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
                        <RemoveButton
                          label={`${sound.name} entfernen`}
                          onClick={() => {
                            stopSounds();
                            props.setProject((s) => {
                              s.sounds[kind].splice(index(), 1);
                            });
                          }}
                        />
                      </SoundItem>
                    )}
                  </For>
                </Stack>
              </Show>
            </div>
          </Panel>
        )}
      </For>
    </div>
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
    <Stack gap={14}>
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
    </Stack>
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
