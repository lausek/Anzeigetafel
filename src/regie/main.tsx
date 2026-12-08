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
import { render, type JSX } from "@solidjs/web";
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
import { planEntries, type PlannedBreak } from "./entries";
import { plannedStarts, type Schedule } from "./schedule";
import { crestOf, type Crests } from "./crests";
import { computeTables, goalDifference, type Standing } from "./standings";
import { setSoundLibrary } from "./sounds";
import { loadSession, saveSession, type Session } from "./storage";
import { StorageError } from "./StorageError";
import {
  Button,
  color,
  Columns,
  Heading,
  Muted,
  Page,
  Panel,
  radius,
  Row,
  Stack,
  Tabs,
  TextButton,
  TextInput,
  Warning,
} from "../ui";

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
      s.crests = next.crests;
      s.current = next.current;
      s.groups = next.groups;
      s.teams = next.teams;
      s.breaks = next.breaks;
      s.disabledSounds = next.disabledSounds;
      // Settings change leaf by leaf, so only what actually differs re-renders.
      Object.assign(s.timing, next.timing);
      Object.assign(s.look, next.look);
    });
    game.resetClock();
  };

  return (
    <Page
      header={
        <>
          {/* The start page stands on its own: its tile carries the name. */}
          <Show when={view() !== "start"}>
            <Heading
              as="h1"
              size="medium"
              style={{ display: "flex", "align-items": "center", gap: "10px" }}
            >
              <img
                src={`${import.meta.env.BASE_URL}favicon.svg`}
                alt=""
                style={{ width: "28px", height: "28px" }}
              />
              Anzeigetafel
            </Heading>
            <div style={{ color: color.muted }}>{project.name}</div>
            <nav style={{ display: "flex", gap: "4px", "margin-left": "12px" }}>
              <NavTab active={view() === "live"} onClick={() => setView("live")}>
                Live
              </NavTab>
              <NavTab active={view() === "settings"} onClick={() => setView("settings")}>
                Einstellungen
              </NavTab>
            </nav>
          </Show>
          <Show when={saveFailed()}>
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
        <Columns template="minmax(0, 2fr) minmax(0, 1fr)" style={{ "min-height": 0 }}>
          <Stack style={{ "min-height": 0 }}>
            <LiveMatch game={game} now={now()} />
            <PlanTile
              plan={project.plan}
              breaks={project.breaks}
              starts={plannedStarts(project.timing, project.plan.length, project.breaks)}
              groups={project.groups}
              crests={project.crests}
              current={game.current()}
              phase={game.clock().phase}
              onSelect={selectMatch}
            />
          </Stack>
          <Stack style={{ "min-height": 0, "overflow-y": "auto" }}>
            <AnzeigetafelTile
              game={game}
              state={game.state()}
              now={now()}
              status={anzeigetafelConnected() ? "Verbunden" : "Nicht geöffnet"}
              overlay={
                anzeigetafelConnected() ? undefined : (
                  <Button onClick={openAnzeigetafel}>Anzeigetafel öffnen</Button>
                )
              }
            />
          </Stack>
        </Columns>
      </Show>
    </Page>
  );
}

/** The year the Anzeigetafel was first released, where the copyright starts. */
const FIRST_YEAR = 2026;

function Copyright() {
  const year = new Date().getFullYear();
  return (
    <>
      © {year > FIRST_YEAR ? `${FIRST_YEAR}-${year}` : FIRST_YEAR} by{" "}
      <a
        href="https://lausek.eu"
        target="_blank"
        rel="noopener"
        style={{
          color: "inherit",
          "text-decoration": "underline",
          "text-decoration-color": color.line,
          "text-underline-offset": "3px",
        }}
      >
        lausek
      </a>
    </>
  );
}

/** A page in the top bar's navigation. */
function NavTab(props: { active: boolean; onClick: () => void; children: string }) {
  return (
    <TextButton
      active={props.active}
      aria-current={props.active ? "page" : undefined}
      onClick={() => props.onClick()}
      style={{
        padding: "6px 12px",
        "border-radius": radius.small,
        ...(props.active && {
          "font-weight": 600,
          "text-decoration": "underline",
          "text-underline-offset": "6px",
        }),
      }}
    >
      {props.children}
    </TextButton>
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
    <Stack
      style={{
        "justify-self": "center",
        "align-self": "start",
        width: "min(100%, 560px)",
        "margin-top": "8vh",
      }}
    >
      <Show when={props.hasPlan}>
        <StartSection>
          <Heading size="large">{props.projectName}</Heading>
          <Muted>
            Spiel {props.game.current() + 1}: {state().home.name} vs. {state().away.name}
          </Muted>
          {/* The match state as separate values, divided by thin lines instead of commas. */}
          <ul
            style={{
              display: "flex",
              margin: 0,
              padding: 0,
              "list-style": "none",
              "font-size": "18px",
              "font-weight": 600,
              "font-variant-numeric": "tabular-nums",
            }}
          >
            <li>
              {state().home.goals} : {state().away.goals}
            </li>
            <li style={STATUS_DIVIDER}>{PHASE_LABEL[state().clock.phase]}</li>
            <li style={STATUS_DIVIDER}>noch {left()}</li>
          </ul>
          <Button
            variant="start"
            size="big"
            style={START_BUTTON}
            onClick={() => props.onContinue()}
          >
            {props.resumed ? "Fortsetzen" : "Loslegen"}
          </Button>
        </StartSection>
      </Show>

      <StartSection>
        <Heading size="large">{props.hasPlan ? "Anderes Projekt" : "Anzeigetafel"}</Heading>
        <Muted>
          Ein Projekt enthält den Spielplan und die Töne eines Turniers. Lege ein neues an oder lade
          ein gespeichertes Projekt (.anzeigetafel-Datei).
        </Muted>
        <Columns template="1fr 1fr" gap={12}>
          <Button
            variant={props.hasPlan ? "default" : "start"}
            size="big"
            style={START_BUTTON}
            onClick={() => props.onCreate()}
          >
            Neues Projekt
          </Button>
          <Button size="big" style={START_BUTTON} onClick={() => props.onLoad()}>
            Projekt laden
          </Button>
        </Columns>
      </StartSection>

      <StartSection>
        <Heading>Ausprobieren</Heading>
        <Muted>
          Die Demo bringt einen fertigen Spielplan mit. So lernst du Regie und Anzeigetafel kennen,
          bevor du dein eigenes Turnier einrichtest.
        </Muted>
        <Button variant="ghost" style={{ "align-self": "start" }} onClick={() => props.onDemo()}>
          Demo starten
        </Button>
      </StartSection>
    </Stack>
  );
}

const STATUS_DIVIDER = {
  "margin-left": "14px",
  "padding-left": "14px",
  "border-left": `1px solid ${color.line}`,
} as const;

const START_BUTTON = { padding: "18px 26px", "font-size": "22px" } as const;

function StartSection(props: { children: JSX.Element }) {
  return (
    <Panel gap={14} style={{ padding: "28px" }}>
      {props.children}
    </Panel>
  );
}

/** The running match: both teams with their goals, and the clock in the middle. */
function LiveMatch(props: { game: Game; now: number }) {
  const clock = () => props.game.clock();
  const ending = () => isEndingSoon(clock(), props.now) || clock().phase === "over";
  const phaseColor = () =>
    ({ ready: color.muted, running: color.accent, paused: color.pause, over: color.ending })[
      clock().phase
    ];
  const timeColor = () =>
    clock().phase === "paused" ? color.pause : ending() ? color.ending : undefined;
  return (
    <Panel style={{ padding: "20px" }}>
      <Columns
        template="minmax(0, 1fr) auto minmax(0, 1fr)"
        gap={24}
        style={{ "align-items": "center" }}
      >
        <TeamControl game={props.game} side="home" label="Heim" />

        <Stack gap={10} style={{ "align-items": "center" }}>
          <div style={{ "font-size": "15px", "font-weight": 600, color: phaseColor() }}>
            {PHASE_LABEL[clock().phase]}
          </div>
          <div style={{ ...BIG_NUMBER, "font-size": "clamp(56px, 6vw, 96px)", color: timeColor() }}>
            {formatClock(remainingMs(clock(), props.now))}
          </div>
          <Show
            when={clock().phase === "over"}
            fallback={
              <>
                <Button
                  variant={clock().phase === "running" ? "pause" : "start"}
                  size="big"
                  style={{ "min-width": "200px" }}
                  onClick={() => props.game.toggle()}
                >
                  {clock().phase === "running"
                    ? "Pause"
                    : clock().phase === "paused"
                      ? "Weiter"
                      : "Anpfiff"}
                </Button>
                <div style={{ "font-size": "13px", color: color.muted }}>
                  Leertaste: Anpfiff / Pause
                </div>
              </>
            }
          >
            <Button
              size="big"
              style={{ "min-width": "200px" }}
              disabled={!props.game.hasNextMatch()}
              title={props.game.hasNextMatch() ? "" : "Das war das letzte Spiel des Plans."}
              onClick={() => props.game.nextMatch()}
            >
              Nächstes Spiel
            </Button>
          </Show>
          {/* Kept well away from Anpfiff, so it is not hit by accident. */}
          <Button
            variant="ghost"
            size="small"
            style={{ "margin-top": "12px", color: color.muted }}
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
          </Button>
        </Stack>

        <TeamControl game={props.game} side="away" label="Gast" />
      </Columns>
    </Panel>
  );
}

const BIG_NUMBER = {
  "font-weight": 800,
  "line-height": 1,
  "font-variant-numeric": "tabular-nums",
} as const;

function TeamControl(props: { game: Game; side: Side; label: string }) {
  const team = () => props.game.state()[props.side];
  return (
    <Stack gap={10}>
      <TextInput
        bare
        aria-label={props.label}
        value={team().name}
        onInput={(e) => props.game.rename(props.side, e.currentTarget.value)}
        style={{ "font-size": "20px", "font-weight": 700, "text-align": "center" }}
      />
      <div
        style={{ ...BIG_NUMBER, "font-size": "clamp(56px, 6vw, 104px)", "text-align": "center" }}
      >
        {team().goals}
      </div>
      <Row style={{ "flex-wrap": "nowrap", "align-items": "stretch" }}>
        <Button
          variant="ghost"
          style={{ color: color.muted }}
          title={`Ein Tor von ${props.label} abziehen`}
          disabled={team().goals === 0}
          onClick={() => props.game.goal(props.side, -1)}
        >
          − Korrektur
        </Button>
        <Button
          variant="goal"
          style={{ flex: 1, padding: "14px", "font-size": "20px", "font-weight": 800 }}
          onClick={() => props.game.goal(props.side, 1)}
        >
          + Tor
        </Button>
      </Row>
    </Stack>
  );
}

type PlanView = "plan" | "table";

const PLAN_VIEWS = [
  { value: "plan", label: "Spielplan" },
  { value: "table", label: "Tabelle" },
] as const;

/** The whole tournament at a glance: the game plan, or the table it adds up to so far. */
function PlanTile(props: {
  plan: PlannedMatch[];
  breaks: PlannedBreak[];
  /** When each match and break starts, if the tournament has a start time. */
  starts: Schedule | null;
  groups: string[];
  crests: Crests;
  current: number;
  phase: Phase;
  onSelect: (index: number) => void;
}) {
  const [view, setView] = createSignal<PlanView>("plan");
  const hasNext = () => props.current + 1 < props.plan.length;
  return (
    <Panel
      heading={<Tabs label="Ansicht" tabs={PLAN_VIEWS} value={view()} onChange={setView} />}
      actions={
        // Hidden rather than removed on the table, so the header keeps its height and the
        // content does not jump when switching tabs.
        <Button
          variant="ghost"
          size="small"
          disabled={!hasNext()}
          onClick={() => props.onSelect(props.current + 1)}
          style={{ visibility: view() === "plan" ? "visible" : "hidden" }}
        >
          Nächstes Spiel
        </Button>
      }
      gap={18}
      style={{ flex: 1, "min-height": 0 }}
    >
      <Show
        when={props.plan.length > 0}
        fallback={<Muted>Noch keine Spiele. Lege sie unter „Einstellungen“ an.</Muted>}
      >
        <div style={{ "min-height": 0, "overflow-y": "auto", margin: "0 -16px -16px" }}>
          <Show
            when={view() === "plan"}
            fallback={
              <StandingsTables plan={props.plan} groups={props.groups} crests={props.crests} />
            }
          >
            <PlanTable
              plan={props.plan}
              breaks={props.breaks}
              starts={props.starts}
              current={props.current}
              phase={props.phase}
              onSelect={props.onSelect}
            />
          </Show>
        </div>
      </Show>
    </Panel>
  );
}

/** What was played, what runs, what is next. */
function PlanTable(props: {
  plan: PlannedMatch[];
  breaks: PlannedBreak[];
  starts: Schedule | null;
  current: number;
  phase: Phase;
  onSelect: (index: number) => void;
}) {
  const status = (index: number, match: PlannedMatch) => {
    if (index === props.current) return PHASE_LABEL[props.phase];
    if (index === props.current + 1) return "Als Nächstes";
    if (match.result) return "Gespielt";
    return "";
  };

  const entries = createMemo(() => planEntries(props.plan.length, props.breaks));
  const last = () => entries().length - 1;
  const hasGroups = () => props.plan.some((match) => match.group);
  return (
    <table style={TABLE}>
      <thead>
        <tr>
          <Th style={{ ...COLUMN.number, color: color.muted }}>#</Th>
          <Show when={props.starts}>
            <Th title="Geplanter Beginn">Beginn</Th>
          </Show>
          <Show when={hasGroups()}>
            <Th>Gruppe</Th>
          </Show>
          <Th>Begegnung</Th>
          <Th style={{ ...COLUMN.score, "font-weight": 500 }}>Ergebnis</Th>
          <Th>Status</Th>
          <Th />
        </tr>
      </thead>
      <tbody>
        <For each={entries()} keyed={false}>
          {(entry, position) => {
            const index = () => entry().index;
            const match = () => props.plan[index()]!;
            const isCurrent = () => entry().kind === "match" && index() === props.current;
            const isDone = () =>
              entry().kind === "match" && !isCurrent() && !!props.plan[index()]?.result;
            const td = (style?: JSX.CSSProperties): JSX.CSSProperties => ({
              ...CELL,
              "border-bottom": position === last() ? 0 : `1px solid ${color.line}`,
              background: isCurrent() ? color.panel2 : undefined,
              color: isDone() ? color.muted : undefined,
              ...style,
            });
            const minutes = () => (props.breaks[index()]?.durationMs ?? 0) / 60_000;
            return (
              <Show
                when={entry().kind === "match"}
                fallback={
                  <tr>
                    <td style={td(COLUMN.number)} />
                    <Show when={props.starts}>
                      {(starts) => (
                        <td style={td({ ...COLUMN.time, color: color.muted })}>
                          {starts().breaks[index()]}
                        </td>
                      )}
                    </Show>
                    <td colspan={hasGroups() ? 5 : 4} style={td({ color: color.muted })}>
                      Pause · {minutes()} Min.
                    </td>
                  </tr>
                }
              >
                <tr>
                  <td style={td(COLUMN.number)}>{index() + 1}</td>
                  <Show when={props.starts}>
                    {(starts) => <td style={td(COLUMN.time)}>{starts().matches[index()]}</td>}
                  </Show>
                  <Show when={hasGroups()}>
                    <td style={td()}>{match().group}</td>
                  </Show>
                  <td style={td()}>
                    {match().home}{" "}
                    <span style={{ color: color.muted, "font-size": "14px" }}>vs.</span>{" "}
                    {match().away}
                  </td>
                  <td style={td({ ...COLUMN.score, color: undefined })}>
                    {match().result ? `${match().result!.home} : ${match().result!.away}` : ""}
                  </td>
                  <td
                    style={td({
                      ...COLUMN.status,
                      ...(isCurrent() && { color: color.fg, "font-weight": 600 }),
                    })}
                  >
                    {status(index(), match())}
                  </td>
                  <td style={td(COLUMN.action)}>
                    <Show when={!isCurrent()}>
                      <TextButton underline onClick={() => props.onSelect(index())}>
                        Laden
                      </TextButton>
                    </Show>
                  </td>
                </tr>
              </Show>
            );
          }}
        </For>
      </tbody>
    </table>
  );
}

/**
 * The standings, one table per group. The match on the board counts with its current score,
 * so the table moves with every goal.
 */
function StandingsTables(props: { plan: PlannedMatch[]; groups: string[]; crests: Crests }) {
  const tables = createMemo(() => computeTables(props.plan, props.groups));
  return (
    <Show
      when={tables().some((table) => table.standings.length > 0)}
      fallback={
        <Muted style={{ padding: "0 16px 16px" }}>
          Noch keine Teams. Lege sie unter „Einstellungen“ an.
        </Muted>
      }
    >
      <For each={tables()} keyed={false}>
        {(table, index) => (
          <table style={{ ...TABLE, "table-layout": "fixed" }}>
            {/* Columns of fixed width, so the tables of all groups line up. */}
            <colgroup>
              <col style={{ width: COLUMN.number.width }} />
              <col style={{ width: COLUMN.trend.width }} />
              <col />
              <For each={STAT_COLUMNS}>{() => <col style={{ width: "3.5em" }} />}</For>
              <col style={{ width: "5em" }} />
              <col style={{ width: "3.5em" }} />
              <col style={{ width: "4em" }} />
            </colgroup>
            <Show when={table().group !== null}>
              <caption
                style={{
                  padding: index === 0 ? "8px 16px 8px" : "28px 16px 8px",
                  "text-align": "left",
                  "font-size": "14px",
                  "font-weight": 600,
                }}
              >
                Gruppe {table().group}
              </caption>
            </Show>
            <thead>
              <tr>
                <Th style={{ ...COLUMN.number, color: color.muted }}>#</Th>
                <Th style={COLUMN.trend} />
                <Th>Team</Th>
                <For each={STAT_COLUMNS}>
                  {(column) => (
                    <Th title={column.title} style={STAT}>
                      {column.label}
                    </Th>
                  )}
                </For>
                <Th title="Tore : Gegentore" style={STAT}>
                  Tore
                </Th>
                <Th title="Tordifferenz" style={STAT}>
                  Diff.
                </Th>
                <Th title="Punkte" style={STAT}>
                  Pkt.
                </Th>
              </tr>
            </thead>
            <tbody>
              <For each={table().standings} keyed={false}>
                {(standing, row) => {
                  const td = (style?: JSX.CSSProperties): JSX.CSSProperties => ({
                    ...CELL,
                    "border-bottom":
                      row === table().standings.length - 1 ? 0 : `1px solid ${color.line}`,
                    ...style,
                  });
                  const difference = () => goalDifference(standing());
                  return (
                    <tr>
                      <td style={td(COLUMN.number)}>{standing().rank}</td>
                      <td style={td(COLUMN.trend)}>
                        <Trend places={standing().trend} />
                      </td>
                      <td style={td()}>
                        <div style={{ display: "flex", "align-items": "center", gap: "8px" }}>
                          <Show when={crestOf(props.crests, standing().team)}>
                            {(url) => (
                              <img
                                src={url()}
                                alt=""
                                style={{
                                  width: "1.4em",
                                  height: "1.4em",
                                  // Taller than the text, but the negative margin keeps it from
                                  // making the row any higher than a row without a crest.
                                  margin: "-0.2em 0",
                                  "flex-shrink": 0,
                                  "object-fit": "contain",
                                }}
                              />
                            )}
                          </Show>
                          <span
                            style={{
                              "min-width": 0,
                              overflow: "hidden",
                              "text-overflow": "ellipsis",
                              "white-space": "nowrap",
                            }}
                          >
                            {standing().team}
                          </span>
                        </div>
                      </td>
                      <For each={STAT_COLUMNS}>
                        {(column) => <td style={td(STAT)}>{standing()[column.key]}</td>}
                      </For>
                      <td style={td(STAT)}>
                        {standing().goalsFor} : {standing().goalsAgainst}
                      </td>
                      <td style={td(STAT)}>
                        {difference() > 0 ? `+${difference()}` : difference()}
                      </td>
                      <td style={td({ ...STAT, "font-weight": 700 })}>{standing().points}</td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>
        )}
      </For>
    </Show>
  );
}

/**
 * A chevron for the places a team moved with its group's last match: green up, red down,
 * nothing when it kept its place.
 */
function Trend(props: { places: number }) {
  const up = () => props.places > 0;
  const places = () => Math.abs(props.places);
  return (
    <Show when={props.places !== 0}>
      <svg
        viewBox="0 0 12 12"
        width="12"
        height="12"
        role="img"
        aria-label={`${places()} ${places() === 1 ? "Platz" : "Plätze"} ${up() ? "hoch" : "runter"}`}
        style={{ display: "block", margin: "0 auto", color: up() ? color.accent : color.ending }}
      >
        <title>
          {places()} {places() === 1 ? "Platz" : "Plätze"} {up() ? "hoch" : "runter"} seit dem
          letzten Spiel der Gruppe
        </title>
        <path
          d={up() ? "M2 8 L6 4 L10 8" : "M2 4 L6 8 L10 4"}
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </Show>
  );
}

/** The counting columns of the standings, between the team and its goals. */
const STAT_COLUMNS = [
  { key: "played", label: "Sp.", title: "Spiele" },
  { key: "won", label: "S", title: "Siege" },
  { key: "drawn", label: "U", title: "Unentschieden" },
  { key: "lost", label: "N", title: "Niederlagen" },
] as const satisfies { key: keyof Standing; label: string; title: string }[];

const TABLE = {
  width: "100%",
  "border-collapse": "collapse",
  "font-size": "15px",
} as const satisfies JSX.CSSProperties;

const CELL = { padding: "10px 16px" } as const satisfies JSX.CSSProperties;

const STAT = {
  "padding-left": "4px",
  "padding-right": "4px",
  "text-align": "center",
  "font-variant-numeric": "tabular-nums",
} as const satisfies JSX.CSSProperties;

const COLUMN = {
  number: {
    width: "2.5em",
    color: color.muted,
    "text-align": "right",
    "font-variant-numeric": "tabular-nums",
  },
  trend: { width: "1.5em", "padding-left": 0, "padding-right": 0 },
  time: { width: "4.5em", "font-variant-numeric": "tabular-nums" },
  score: {
    width: "6em",
    "text-align": "center",
    "font-weight": 700,
    "font-variant-numeric": "tabular-nums",
  },
  status: { width: "8em", color: color.muted, "white-space": "nowrap" },
  action: { width: "5em", "text-align": "right" },
} as const satisfies Record<string, JSX.CSSProperties>;

/** A column heading that stays in view while the table scrolls. */
function Th(props: { style?: JSX.CSSProperties; title?: string; children?: string }) {
  return (
    <th
      title={props.title}
      style={{
        position: "sticky",
        top: 0,
        padding: "8px 16px",
        background: color.panel,
        "border-bottom": `1px solid ${color.line}`,
        color: color.muted,
        "font-size": "13px",
        "font-weight": 500,
        "text-align": "left",
        ...props.style,
      }}
    >
      {props.children}
    </th>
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
