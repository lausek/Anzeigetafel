import {
  createEffect,
  createMemo,
  createSignal,
  createStore,
  deep,
  onSettled,
  snapshot,
} from "solid-js";
import { createNow } from "../shared/now";
import { createBroadcastChannelTransport } from "../shared/transport";
import { demoProject } from "../domain/demo";
import { emptyProject, type Project } from "../domain/project";
import { createGame } from "./game";
import { createBoardDisplay } from "./display";
import { createPlanActions } from "./planActions";
import { createProjectActions } from "./projectActions";
import { createSettingsActions } from "./settingsActions";
import { setSoundLibrary } from "./sounds";
import { saveSession, type Session } from "./storage";
import { createTeamActions } from "./teamActions";
import { createTeamLooks } from "./teamLooks";
import { createDemoCrests } from "./demoCrests";

/** An Anzeigetafel counts as connected if it announced itself this recently. */
const ANZEIGETAFEL_TIMEOUT_MS = 5000;

/** How long the project waits for the last change before it is kept in the browser. */
const SAVE_DELAY_MS = 200;

/**
 * The Regie without its pages: the project, the match on the board and everything the operator
 * can do with them. It publishes the board to the Anzeigetafel, runs the clock and keeps the
 * session in the browser. The pages only read from it and call its actions: none of them
 * changes the project directly.
 *
 * Call it inside a component, as it ties its timers and listeners to that component's lifetime.
 */
export function createRegie(saved: Session | null) {
  // A fresh start opens an empty project; the dev server starts with the demo filled in.
  const [project, setProject] = createStore<Project>(
    saved?.project ?? (import.meta.env.DEV ? demoProject() : emptyProject()),
  );
  const looks = createTeamLooks(project);
  const game = createGame(project, setProject, looks, saved?.clock ?? null);
  const now = createNow();
  // What the board shows: the match, the pause or the winners.
  const display = createBoardDisplay(project, game, looks);
  const boardState = createMemo(() => ({ ...game.state(), display: display.display() }));

  // The board goes to the Anzeigetafel with every change, and again whenever one announces itself.
  const transport = createBroadcastChannelTransport();
  const [anzeigetafelSeenAt, setAnzeigetafelSeenAt] = createSignal(0);
  createEffect(
    () => boardState(),
    (state) => transport.publish(state),
  );

  // Keep the project and the clock in the browser, a moment after the last change.
  const [saveFailed, setSaveFailed] = createSignal(false);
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
      }, SAVE_DELAY_MS);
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
      transport.publish(boardState());
    });
    const ticker = setInterval(() => game.tick(Date.now()), 100);
    return () => {
      stopAnnounce();
      clearInterval(ticker);
      transport.close();
    };
  });

  return {
    /** The open project, to read. It changes only through the actions below. */
    project,
    /** The match on the board and its clock. */
    game,
    /** What the board shows, and the whole state it is published with. */
    display,
    boardState,
    /** Each team's code and color. */
    looks,
    /** The crests of the demo match the board shows before there is a plan. */
    demoCrests: createDemoCrests(),
    /** The current time, ticking, for the clocks on the pages. */
    now,
    /** Whether the project could not be kept in the browser the last time it was tried. */
    saveFailed,
    anzeigetafel: {
      /** Whether an Anzeigetafel is open and listening. */
      connected: createMemo(() => now() - anzeigetafelSeenAt() < ANZEIGETAFEL_TIMEOUT_MS),
      /** Opens the Anzeigetafel in a window of its own, to move to the projector. */
      open: () => {
        window.open(
          `${import.meta.env.BASE_URL}anzeigetafel.html`,
          "anzeigetafel",
          "popup,width=1280,height=720",
        );
      },
    },
    projects: createProjectActions(project, setProject, game),
    teams: createTeamActions(project, setProject),
    plan: createPlanActions(project, setProject, game),
    settings: createSettingsActions(setProject),
  };
}

export type Regie = ReturnType<typeof createRegie>;
