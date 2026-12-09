import { createSignal, onSettled, Show } from "solid-js";
import { plannedStarts } from "../../domain/schedule";
import { PROJECT_ACCEPT } from "../../domain/projectFile";
import { createRegie } from "../createRegie";
import { pickFiles } from "../files";
import type { Session } from "../storage";
import { Button, color, Columns, narrow, Page, Stack, Warning } from "../../ui";
import { AnzeigetafelTile } from "./AnzeigetafelTile";
import { AppTitle, Copyright, NavTab } from "./AppChrome";
import { alertLoadFailed, confirmDialog, confirmReplace } from "./Dialog";
import { LiveMatch } from "./LiveMatch";
import { PlanTile } from "./PlanTile";
import { PrototypeDisplayPanel, PrototypeSwitcher } from "./PrototypeDisplayPanel";
import { SettingsView } from "./SettingsView";
import { StartView } from "./StartView";

type View = "start" | "live" | "settings";

export function App(props: { saved: Session | null }) {
  const regie = createRegie(props.saved);
  const { project, game } = regie;
  const [view, showView] = createSignal<View>("start");
  /** Whether the user went past the start page, so it offers to go back to the project. */
  const [leftStart, setLeftStart] = createSignal(false);
  const setView = (next: View) => {
    if (next !== "start") setLeftStart(true);
    showView(next);
    // Where the window is narrow the page scrolls as a whole: a new view starts at its top.
    window.scrollTo(0, 0);
  };

  onSettled(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || view() !== "live") return;
      if (event.target instanceof HTMLInputElement) return;
      // An open dialog is modal: Space belongs to its buttons, not the clock behind it.
      if (event.target instanceof Element && event.target.closest("dialog")) return;
      event.preventDefault();
      game.toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const selectMatch = async (index: number) => {
    if (
      game.clock().phase === "running" &&
      !(await confirmDialog({
        title: "Das Spiel läuft noch",
        message: "Trotzdem zu einem anderen Spiel wechseln?",
        confirmLabel: "Wechseln",
      }))
    ) {
      return;
    }
    game.loadMatch(index);
  };

  /** Whether the current project may be replaced: it is empty, or the user agrees. */
  const mayReplace = async () => !regie.projects.hasPlan() || (await confirmReplace());

  return (
    <Page
      header={
        <>
          {/* The start page stands on its own: it carries the title above its tiles. */}
          <Show when={view() !== "start"}>
            <AppTitle onClick={() => setView("start")} />
            <div style={{ color: color.muted }}>{project.name}</div>
            <nav
              style={{
                display: "flex",
                gap: "4px",
                // Where the window is narrow, the tabs take a line of their own, their text in
                // line with the title.
                ...(narrow()
                  ? { width: "100%", "margin-left": "-12px" }
                  : { "margin-left": "12px" }),
              }}
            >
              <NavTab active={view() === "live"} onClick={() => setView("live")}>
                Live
              </NavTab>
              <NavTab active={view() === "settings"} onClick={() => setView("settings")}>
                Einstellungen
              </NavTab>
            </nav>
          </Show>
          <Show when={regie.saveFailed()}>
            <Warning framed style={{ "margin-left": "auto" }}>
              Das Projekt ließ sich nicht im Browser speichern und ginge beim Neuladen verloren.
              Speichere es unter „Einstellungen“ als Datei.
            </Warning>
          </Show>
        </>
      }
      footer={<Copyright />}
    >
      <Show when={view() === "start"}>
        <StartView
          game={game}
          projectName={project.name}
          resumed={props.saved !== null}
          canContinue={regie.projects.hasPlan() || leftStart()}
          now={regie.now()}
          onContinue={() => setView("live")}
          onCreate={async () => {
            if (!(await mayReplace())) return;
            regie.projects.startEmpty();
            setView("settings");
          }}
          onLoad={async () => {
            const [file] = await pickFiles(PROJECT_ACCEPT);
            if (!file || !(await mayReplace())) return;
            try {
              await regie.projects.load(file);
            } catch (error) {
              await alertLoadFailed(error);
              return;
            }
            setView("live");
          }}
          onDemo={async () => {
            if (!(await mayReplace())) return;
            regie.projects.startDemo();
            setView("live");
          }}
        />
      </Show>
      <Show when={view() === "settings"}>
        <SettingsView regie={regie} />
      </Show>
      <Show when={view() === "live"}>
        <Columns template="minmax(0, 2fr) minmax(0, 1fr)" style={{ "min-height": 0 }}>
          <Stack style={{ "min-height": 0 }}>
            <LiveMatch game={game} now={regie.now()} />
            <PlanTile
              plan={project.plan}
              breaks={project.breaks}
              starts={plannedStarts(project.timing, project.plan.length, project.breaks)}
              groups={project.groups}
              teams={game.resolved()}
              crests={project.crests}
              code={regie.looks.code}
              current={game.current()}
              phase={game.clock().phase}
              onSelect={selectMatch}
            />
          </Stack>
          <Stack style={{ "min-height": 0, "overflow-y": "auto" }}>
            <PrototypeDisplayPanel display={regie.display} game={game} now={regie.now()} />
            <AnzeigetafelTile
              regie={regie}
              status={regie.anzeigetafel.connected() ? "Verbunden" : "Nicht geöffnet"}
              overlay={
                regie.anzeigetafel.connected() ? undefined : (
                  <Button onClick={() => regie.anzeigetafel.open()}>Anzeigetafel öffnen</Button>
                )
              }
            />
          </Stack>
        </Columns>
        <PrototypeSwitcher display={regie.display} />
      </Show>
    </Page>
  );
}
