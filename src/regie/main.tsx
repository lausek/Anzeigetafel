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
import { Board } from "../shared/Board";
import { createNow } from "../shared/now";
import { formatClock, isEndingSoon, remainingMs, type Phase } from "../shared/state";
import { createBroadcastChannelTransport } from "../shared/transport";
import { createGame, type Game, type PlannedMatch, type Side } from "./game";
import { demoProject, emptyProject, type Project } from "./project";
import { LookSettings, SettingsView } from "./SettingsView";
import { setSoundLibrary } from "./sounds";
import { loadSession, saveSession, type Session } from "./storage";
import { StorageError } from "./StorageError";
import "../shared/base.css";
import "./regie.css";

/** An Anzeigetafel counts as connected if it announced itself this recently. */
const ANZEIGETAFEL_TIMEOUT_MS = 5000;

const DEMO_WARNING =
  "Die Demo ersetzt das aktuelle Projekt. Exportiere es vorher, wenn du es behalten willst.";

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

  const selectMatch = (index: number) => {
    if (game.clock().phase === "running" && !confirm("Das Spiel läuft noch. Trotzdem wechseln?"))
      return;
    game.loadMatch(index);
  };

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
            Exportiere es unter „Einstellungen“.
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
          onSettings={() => setView("settings")}
          onDemo={() => {
            if (project.plan.length > 0 && !confirm(DEMO_WARNING)) return;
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
            <section class="panel">
              <div class="panel__head">
                <h2 class="panel__title">Anzeigetafel</h2>
                <span class="muted">
                  {anzeigetafelConnected() ? "Verbunden" : "Nicht geöffnet"}
                </span>
              </div>
              <div class="preview">
                <Board state={game.state()} now={now()} />
                <Show when={!anzeigetafelConnected()}>
                  <div class="preview__overlay">
                    <button class="btn" onClick={openAnzeigetafel}>
                      Anzeigetafel öffnen
                    </button>
                  </div>
                </Show>
              </div>
            </section>
            <LookSettings game={game} />
          </aside>
        </div>
      </Show>
    </div>
  );
}

/**
 * The first page after opening the Regie. After a reload or a crash, it leads straight back
 * to the match that was running.
 */
function StartView(props: {
  game: Game;
  projectName: string;
  /** Whether a session from last time was restored. */
  resumed: boolean;
  hasPlan: boolean;
  now: number;
  onContinue: () => void;
  onSettings: () => void;
  onDemo: () => void;
}) {
  const state = () => props.game.state();
  const left = () => formatClock(remainingMs(state().clock, props.now));
  return (
    <section class="panel start">
      <Show
        when={props.hasPlan}
        fallback={
          <>
            <h2 class="start__title">Anzeigetafel</h2>
            <p class="muted">
              Lege ein Projekt mit Spielplan und Tönen an, importiere ein exportiertes Projekt oder
              probiere die Demo aus.
            </p>
            <button class="btn btn--big btn--start" onClick={() => props.onSettings()}>
              Projekt einrichten
            </button>
            <button class="btn btn--ghost" onClick={() => props.onDemo()}>
              Demo ausprobieren
            </button>
          </>
        }
      >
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
        <button class="btn btn--ghost" onClick={() => props.onSettings()}>
          Projekt einrichten
        </button>
        <button class="btn btn--ghost" onClick={() => props.onDemo()}>
          Demo ausprobieren
        </button>
      </Show>
    </section>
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
          onClick={() => {
            if (confirm("Die Uhr auf die volle Spielzeit zurücksetzen? Die Tore bleiben stehen.")) {
              props.game.resetClock();
            }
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
