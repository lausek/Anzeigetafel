import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { formatClock, remainingMs } from "../../shared/state";
import type { Game } from "../game";
import { Button, color, Columns, Heading, Muted, Panel, Stack } from "../../ui";
import { AppTitle } from "./AppChrome";
import { PHASE_LABEL } from "./labels";

/**
 * The first page after opening the Regie: start a new project, load an exported one or try
 * the demo. After a reload or a crash, it leads straight back to the match that was running.
 */
export function StartView(props: {
  game: Game;
  projectName: string;
  /** Whether a session from last time was restored. */
  resumed: boolean;
  /** Whether there is a project to go back to: one with a plan, or one the user worked on. */
  canContinue: boolean;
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
      <AppTitle large />

      <Show when={props.canContinue}>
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
        <Heading size="large">{props.canContinue ? "Anderes Projekt" : "Projekt"}</Heading>
        <Muted>
          Ein Projekt enthält den Spielplan und die Töne eines Turniers. Lege ein neues an oder lade
          ein gespeichertes Projekt (.anzeigetafel-Datei).
        </Muted>
        <Columns template="1fr 1fr" gap={12} keep>
          <Button
            variant={props.canContinue ? "default" : "start"}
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
