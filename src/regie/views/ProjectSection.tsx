import { createSignal, onCleanup } from "solid-js";
import { PROJECT_ACCEPT } from "../../domain/projectFile";
import type { Regie } from "../createRegie";
import { pickFiles } from "../files";
import { Button, Heading, Muted, Panel, Stack, TextInput } from "../../ui";
import { alertDialog, alertLoadFailed, confirmReplace } from "./Dialog";

/** How long the save button says the project was saved. */
const SAVED_LABEL_MS = 3000;

/**
 * The project: its name, saving it as a file, loading another and starting anew. Every action is
 * a full-width button that says what it does.
 */
export function ProjectSection(props: { regie: Regie }) {
  const [justSaved, setJustSaved] = createSignal(false);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(savedTimer));

  const projects = () => props.regie.projects;

  const createNew = async () => {
    if (!(await confirmReplace())) return;
    projects().startEmpty();
  };

  const load = async () => {
    const [file] = await pickFiles(PROJECT_ACCEPT);
    if (!file || !(await confirmReplace())) return;
    try {
      await projects().load(file);
    } catch (error) {
      await alertLoadFailed(error);
    }
  };

  const save = async () => {
    try {
      if (!(await projects().save())) return;
    } catch (error) {
      console.error(error);
      await alertDialog({
        title: "Projekt nicht gespeichert",
        message: "Das Projekt ließ sich nicht als Datei speichern.",
      });
      return;
    }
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
          value={props.regie.project.name}
          onInput={(e) => projects().rename(e.currentTarget.value)}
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
        <Muted style={{ "font-size": "13px" }}>
          {savedNote(props.regie.project.savedAt, props.regie.now())}
        </Muted>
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
