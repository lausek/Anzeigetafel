import {
  createEffect,
  createMemo,
  createSignal,
  createStore,
  deep,
  For,
  onSettled,
  Show,
  snapshot,
} from "solid-js";
import { render } from "@solidjs/web";
import { createNow } from "../shared/now";
import { formatClock, isEndingSoon, remainingMs, type Phase } from "../shared/state";
import { createBroadcastChannelTransport } from "../shared/transport";
import { createGame, type Game, type PlannedMatch, type Side } from "./game";
import { AnzeigetafelTile } from "./AnzeigetafelTile";
import { alertDialog, confirmDialog, confirmReplace, importErrorMessage } from "./Dialog";
import { pickFiles } from "./files";
import {
  demoProject,
  emptyProject,
  importProject,
  PROJECT_ACCEPT,
  ProjectFormatError,
  type Project,
} from "./project";
import { SettingsView } from "./SettingsView";
import { setSoundLibrary } from "./sounds";
import { loadSession, saveSession, type Session } from "./storage";
import { StorageError } from "./StorageError";
import "../shared/base.css";
import "./regie.css";

/** An Anzeigetafel counts as connected if it announced itself this recently. */
const ANZEIGETAFEL_TIMEOUT_MS = 5000;

const PHASE_LABEL: Record<Phase, string> = {
  ready: "Bereit",
  running: "Läuft",
  paused: "Pausiert",
  over: "Spielende",
};

function Regie(props: { saved: Session | null }) {
  // A fresh start opens an empty project; the dev server starts with the demo filled in.
  const [project, setProject] = createStore<Project>(
    props.saved?.project ?? (import.meta.env.DEV ? demoProject() : emptyProject()),
  );
  const game = createGame(project, setProject, props.saved?.clock ?? null);
  const [view, setView] = createSignal<"start" | "live" | "settings">("start");
  const [saveFailed, setSaveFailed] = createSignal(false);
  const now = createNow();
  const [anzeigetafelSeenAt, setAnzeigetafelSeenAt] = createSignal(0);
  const anzeigetafelConnected = createMemo(
    () => now() - anzeigetafelSeenAt() < ANZEIGETAFEL_TIMEOUT_MS,
  );

  const transport = createBroadcastChannelTransport();
  createEffect(
    () => game.state(),
    (state) => transport.publish(state),
  );

  // Keep the project and the clock in the browser, a moment after the last change.
  createEffect(
    () => ({ project: snapshot(deep(project)), clock: snapshot(deep(game.progress)) }),
    (session) => {
      const timer = setTimeout(() => {
        saveSession(session).then(
          () => setSaveFailed(false),
          (error: unknown) => {
            console.error(error);
            setSaveFailed(true);
          },
        );
      }, 200);
      return () => clearTimeout(timer);
    },
  );
  createEffect(
    () => snapshot(deep(project.sounds)),
    (sounds) => setSoundLibrary(sounds),
  );

  onSettled(() => {
    const stopAnnounce = transport.onAnnounce(() => {
      setAnzeigetafelSeenAt(Date.now());
      transport.publish(game.state());
    });
    const ticker = setInterval(() => game.tick(Date.now()), 100);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || view() !== "live") return;
      if (event.target instanceof HTMLInputElement) return;
      // An open dialog is modal: Space belongs to its buttons, not the clock behind it.
      if (event.target instanceof Element && event.target.closest("dialog")) return;
      event.preventDefault();
      game.toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      stopAnnounce();
      clearInterval(ticker);
      window.removeEventListener("keydown", onKeyDown);
      transport.close();
    };
  });

  const openAnzeigetafel = () => {
    window.open(
      `${import.meta.env.BASE_URL}anzeigetafel.html`,
      "anzeigetafel",
      "popup,width=1280,height=720",
    );
  };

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
  const mayReplace = async () => project.plan.length === 0 || (await confirmReplace());

  const replaceProject = (next: Project) => {
    setProject((s) => {
      s.name = next.name;
      s.plan = next.plan;
      s.sounds = next.sounds;
      s.current = next.current;
      // Settings change leaf by leaf, so only what actually differs re-renders.
      Object.assign(s.timing, next.timing);
      Object.assign(s.look, next.look);
    });
    game.resetClock();
  };

  return (
    <div class="regie">
      <header class="topbar">
        {/* The start page stands on its own: its tile carries the name. */}
        <Show when={view() !== "start"}>
          <h1 class="topbar__title">Regie</h1>
          <div class="topbar__project">{project.name}</div>
          <nav class="topbar__nav">
            <button
              class={{ active: view() === "live" }}
              aria-current={view() === "live" ? "page" : undefined}
              onClick={() => setView("live")}
            >
              Live
            </button>
            <button
              class={{ active: view() === "settings" }}
              aria-current={view() === "settings" ? "page" : undefined}
              onClick={() => setView("settings")}
            >
              Einstellungen
            </button>
          </nav>
        </Show>
        <Show when={saveFailed()}>
          <p class="warning" role="alert">
            Das Projekt ließ sich nicht im Browser speichern und ginge beim Neuladen verloren.
            Speichere es unter „Einstellungen“ als Datei.
          </p>
        </Show>
      </header>

      <Show when={view() === "start"}>
        <StartView
          game={game}
          projectName={project.name}
          resumed={props.saved !== null}
          hasPlan={project.plan.length > 0}
          now={now()}
          onContinue={() => setView("live")}
          onCreate={async () => {
            if (!(await mayReplace())) return;
            replaceProject(emptyProject());
            setView("settings");
          }}
          onLoad={async () => {
            const [file] = await pickFiles(PROJECT_ACCEPT);
            if (!file || !(await mayReplace())) return;
            try {
              replaceProject(await importProject(file));
            } catch (error) {
              if (!(error instanceof ProjectFormatError)) console.error(error);
              await alertDialog({
                title: "Projekt nicht geladen",
                message: importErrorMessage(error),
              });
              return;
            }
            setView("live");
          }}
          onDemo={async () => {
            if (!(await mayReplace())) return;
            replaceProject(demoProject());
            setView("live");
          }}
        />
      </Show>
      <Show when={view() === "settings"}>
        <SettingsView
          project={project}
          setProject={setProject}
          onReplace={replaceProject}
          game={game}
        />
      </Show>
      <Show when={view() === "live"}>
        <div class="live">
          <div class="live__main">
            <LiveMatch game={game} now={now()} />
            <PlanTable
              plan={project.plan}
              current={game.current()}
              phase={game.clock().phase}
              onSelect={selectMatch}
            />
          </div>
          <aside class="live__side">
            <AnzeigetafelTile
              game={game}
              state={game.state()}
              now={now()}
              status={anzeigetafelConnected() ? "Verbunden" : "Nicht geöffnet"}
              overlay={
                anzeigetafelConnected() ? undefined : (
                  <button class="btn" onClick={openAnzeigetafel}>
                    Anzeigetafel öffnen
                  </button>
                )
              }
            />
          </aside>
        </div>
      </Show>
    </div>
  );
}

/**
 * The first page after opening the Regie: start a new project, load an exported one or try
 * the demo. After a reload or a crash, it leads straight back to the match that was running.
 */
function StartView(props: {
  game: Game;
  projectName: string;
  /** Whether a session from last time was restored. */
  resumed: boolean;
  hasPlan: boolean;
  now: number;
  onContinue: () => void;
  onCreate: () => void;
  onLoad: () => void;
  onDemo: () => void;
}) {
  const state = () => props.game.state();
  const left = () => formatClock(remainingMs(state().clock, props.now));
  return (
    <div class="start">
      <Show when={props.hasPlan}>
        <section class="panel start__section">
          <h2 class="start__title">{props.projectName}</h2>
          <p class="muted">
            Spiel {props.game.current() + 1}: {state().home.name} vs. {state().away.name}
          </p>
          <ul class="start__status">
            <li>
              {state().home.goals} : {state().away.goals}
            </li>
            <li>{PHASE_LABEL[state().clock.phase]}</li>
            <li>noch {left()}</li>
          </ul>
          <button class="btn btn--big btn--start" onClick={() => props.onContinue()}>
            {props.resumed ? "Fortsetzen" : "Loslegen"}
          </button>
        </section>
      </Show>

      <section class="panel start__section">
        <h2 class="start__title">{props.hasPlan ? "Anderes Projekt" : "Anzeigetafel"}</h2>
        <p class="muted">
          Ein Projekt enthält den Spielplan und die Töne eines Turniers. Lege ein neues an oder lade
          ein gespeichertes Projekt (.anzeigetafel-Datei).
        </p>
        <div class="start__actions">
          <button
            class={["btn btn--big", { "btn--start": !props.hasPlan }]}
            onClick={() => props.onCreate()}
          >
            Neues Projekt
          </button>
          <button class="btn btn--big" onClick={() => props.onLoad()}>
            Projekt laden
          </button>
        </div>
      </section>

      <section class="panel start__section">
        <h2 class="panel__title">Ausprobieren</h2>
        <p class="muted">
          Die Demo bringt einen fertigen Spielplan mit. So lernst du Regie und Anzeigetafel kennen,
          bevor du dein eigenes Turnier einrichtest.
        </p>
        <button class="btn btn--ghost start__demo" onClick={() => props.onDemo()}>
          Demo starten
        </button>
      </section>
    </div>
  );
}

/** The running match: both teams with their goals, and the clock in the middle. */
function LiveMatch(props: { game: Game; now: number }) {
  const clock = () => props.game.clock();
  return (
    <section class="panel match">
      <TeamControl game={props.game} side="home" label="Heim" />

      <div
        class={[
          "clock",
          `clock--${clock().phase}`,
          { "clock--ending": isEndingSoon(clock(), props.now) },
        ]}
      >
        <div class="clock__phase">{PHASE_LABEL[clock().phase]}</div>
        <div class="clock__time">{formatClock(remainingMs(clock(), props.now))}</div>
        <button
          class={["btn btn--big", clock().phase === "running" ? "btn--pause" : "btn--start"]}
          disabled={clock().phase === "over"}
          onClick={() => props.game.toggle()}
        >
          {clock().phase === "running"
            ? "Pause"
            : clock().phase === "paused"
              ? "Weiter"
              : "Anpfiff"}
        </button>
        <div class="clock__hint">Leertaste: Anpfiff / Pause</div>
        <button
          class="btn btn--ghost btn--small clock__reset"
          disabled={clock().phase === "ready"}
          onClick={async () => {
            const confirmed = await confirmDialog({
              title: "Uhr zurücksetzen?",
              message: "Die Uhr springt auf die volle Spielzeit zurück. Die Tore bleiben stehen.",
              confirmLabel: "Zurücksetzen",
            });
            if (confirmed) props.game.resetClock();
          }}
        >
          Uhr zurücksetzen
        </button>
      </div>

      <TeamControl game={props.game} side="away" label="Gast" />
    </section>
  );
}

function TeamControl(props: { game: Game; side: Side; label: string }) {
  const team = () => props.game.state()[props.side];
  return (
    <div class="team">
      <input
        class="team__name"
        aria-label={props.label}
        value={team().name}
        onInput={(e) => props.game.rename(props.side, e.currentTarget.value)}
      />
      <div class="team__goals">{team().goals}</div>
      <div class="team__buttons">
        <button
          class="btn btn--ghost"
          title={`Ein Tor von ${props.label} abziehen`}
          disabled={team().goals === 0}
          onClick={() => props.game.goal(props.side, -1)}
        >
          − Korrektur
        </button>
        <button class="btn btn--goal" onClick={() => props.game.goal(props.side, 1)}>
          + Tor
        </button>
      </div>
    </div>
  );
}

/** The whole tournament at a glance: what was played, what runs, what is next. */
function PlanTable(props: {
  plan: PlannedMatch[];
  current: number;
  phase: Phase;
  onSelect: (index: number) => void;
}) {
  const hasNext = () => props.current + 1 < props.plan.length;
  const status = (index: number, match: PlannedMatch) => {
    if (index === props.current) return PHASE_LABEL[props.phase];
    if (index === props.current + 1) return "Als Nächstes";
    if (match.result) return "Gespielt";
    return "";
  };

  return (
    <section class="panel schedule">
      <div class="panel__head">
        <h2 class="panel__title">Spielplan</h2>
        <button
          class="btn btn--ghost btn--small"
          disabled={!hasNext()}
          onClick={() => props.onSelect(props.current + 1)}
        >
          Nächstes Spiel
        </button>
      </div>
      <Show
        when={props.plan.length > 0}
        fallback={<p class="muted">Noch keine Spiele. Lege sie unter „Einstellungen“ an.</p>}
      >
        <div class="schedule__scroll">
          <table class="schedule__table">
            <thead>
              <tr>
                <th class="schedule__number">#</th>
                <th>Begegnung</th>
                <th class="schedule__score">Ergebnis</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <For each={props.plan} keyed={false}>
                {(match, index) => (
                  <tr
                    class={{
                      "schedule__row--current": index === props.current,
                      "schedule__row--done": index !== props.current && !!match().result,
                    }}
                  >
                    <td class="schedule__number">{index + 1}</td>
                    <td>
                      {match().home} <span class="muted">vs.</span> {match().away}
                    </td>
                    <td class="schedule__score">
                      {match().result ? `${match().result!.home} : ${match().result!.away}` : ""}
                    </td>
                    <td class="schedule__status">{status(index, match())}</td>
                    <td class="schedule__action">
                      <Show when={index !== props.current}>
                        <button class="link" onClick={() => props.onSelect(index)}>
                          Laden
                        </button>
                      </Show>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Show>
    </section>
  );
}

type Startup = { session: Session | null } | { error: unknown };

/** Loads the session from last time. Without working storage the Regie cannot run at all. */
async function startup(): Promise<Startup> {
  try {
    return { session: await loadSession() };
  } catch (error) {
    console.error(error);
    return { error };
  }
}

const started = await startup();
render(
  () =>
    "error" in started ? <StorageError error={started.error} /> : <Regie saved={started.session} />,
  document.getElementById("root")!,
);
