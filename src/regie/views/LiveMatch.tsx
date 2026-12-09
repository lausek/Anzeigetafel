import { Show } from "solid-js";
import { formatClock, isEndingSoon, remainingMs } from "../../shared/state";
import type { Side } from "../../domain/match";
import type { Game } from "../game";
import { Button, color, Columns, narrow, Panel, Row, Stack, TextInput, touch } from "../../ui";
import { confirmDialog, overtimeDialog } from "./Dialog";
import { PHASE_LABEL } from "./labels";

/** The running match: both teams with their goals, and the clock in the middle. */
export function LiveMatch(props: { game: Game; now: number }) {
  const clock = () => props.game.clock();
  /** Why going on to overtime or penalties needs asking first, or undefined once time is up. */
  const earlyWarning = () => {
    if (clock().phase === "over") return undefined;
    return clock().phase === "ready"
      ? "Die Uhr steht auf der vollen Spielzeit."
      : "Die Spielzeit ist noch nicht abgelaufen.";
  };
  const ending = () => isEndingSoon(clock(), props.now) || clock().phase === "over";
  const phaseColor = () =>
    ({ ready: color.muted, running: color.accent, paused: color.pause, over: color.ending })[
      clock().phase
    ];
  const timeColor = () =>
    clock().phase === "paused" ? color.pause : ending() ? color.ending : undefined;
  return (
    <Panel style={{ padding: narrow() ? "16px" : "20px" }}>
      {/* Where the window is narrow, the clock goes on top and the teams side by side below it. */}
      <div
        style={{
          display: "grid",
          "grid-template-columns": "minmax(0, 1fr) auto minmax(0, 1fr)",
          "grid-template-areas": narrow()
            ? `"clock clock clock" "home . away"`
            : `"home clock away"`,
          gap: narrow() ? "20px 12px" : "24px",
          "align-items": "center",
        }}
      >
        <TeamControl game={props.game} side="home" label="Heim" />

        <Stack gap={10} style={{ "grid-area": "clock", "align-items": "center" }}>
          <div style={{ "font-size": "15px", "font-weight": 600, color: phaseColor() }}>
            <Show when={props.game.state().title}>
              {(title) => <span style={{ color: color.fg }}>{title()} · </span>}
            </Show>
            <Show when={clock().overtime && clock().phase !== "over"}>Verlängerung · </Show>
            {PHASE_LABEL[clock().phase]}
          </div>
          <div style={{ ...BIG_NUMBER, "font-size": "clamp(64px, 6vw, 96px)", color: timeColor() }}>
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
                {/* A phone or a tablet usually has no space bar. */}
                <Show when={!touch()}>
                  <div style={{ "font-size": "13px", color: color.muted }}>
                    Leertaste: Anpfiff / Pause
                  </div>
                </Show>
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
                message:
                  "Die Uhr springt auf die volle Spielzeit zurück. Die Tore und ein Elfmeterschießen bleiben stehen.",
                confirmLabel: "Zurücksetzen",
              });
              if (!confirmed) return;
              props.game.resetClock();
            }}
          >
            Uhr zurücksetzen
          </Button>
          {/*
            Always there, for every match: the operator decides how a match goes on, overtime or
            penalties. Once the time is up without asking, before that only after asking. A
            knockout match that ended level needs one of them for a winner, so then they stand
            out. While a shootout is shown, in any phase, its button discards the penalties
            instead, e.g. of a shootout started by mistake or of a reloaded match.
          */}
          <Show when={props.game.needsDecision()}>
            <div style={{ "font-size": "13px", "font-weight": 600, color: color.ending }}>
              Unentschieden: Verlängerung oder Elfmeterschießen?
            </div>
          </Show>
          <Row gap={6} style={{ "justify-content": "center" }}>
            <Button
              variant={props.game.needsDecision() ? "start" : "ghost"}
              size="small"
              style={props.game.needsDecision() ? undefined : { color: color.muted }}
              disabled={props.game.isShootout()}
              onClick={async () => {
                const minutes = await overtimeDialog(earlyWarning());
                if (minutes !== null) props.game.startOvertime(minutes);
              }}
            >
              Verlängerung
            </Button>
            <Button
              variant={props.game.needsDecision() ? "start" : "ghost"}
              size="small"
              style={props.game.needsDecision() ? undefined : { color: color.muted }}
              onClick={async () => {
                if (props.game.isShootout()) {
                  const confirmed = await confirmDialog({
                    title: "Elfmeterschießen verwerfen?",
                    message: "Die Elfmeter dieses Spiels werden gelöscht. Die Tore bleiben stehen.",
                    confirmLabel: "Verwerfen",
                  });
                  if (confirmed) props.game.clearPenalties();
                  return;
                }
                const warning = earlyWarning();
                if (warning) {
                  const confirmed = await confirmDialog({
                    title: "Zum Elfmeterschießen?",
                    message: `${warning} Das Spiel endet und das Elfmeterschießen erscheint auf der Anzeigetafel.`,
                    confirmLabel: "Elfmeterschießen",
                  });
                  if (!confirmed) return;
                }
                props.game.startShootout();
              }}
            >
              {props.game.isShootout() ? "Elfmeterschießen verwerfen" : "Elfmeterschießen"}
            </Button>
          </Row>
        </Stack>

        <TeamControl game={props.game} side="away" label="Gast" />
      </div>
      <Show when={props.game.state().penalties}>
        {(penalties) => <Shootout game={props.game} penalties={penalties()} />}
      </Show>
    </Panel>
  );
}

/**
 * The match's penalty shootout: each team's penalties, counted with a click. After a draw, its
 * winner goes through to the matches that refer to it.
 */
function Shootout(props: { game: Game; penalties: { home: number; away: number } }) {
  const side = (side: Side, label: string) => (
    <Row gap={6} style={{ "flex-wrap": "nowrap" }}>
      <Button
        variant="ghost"
        size="small"
        aria-label={`Einen Elfmeter von ${label} abziehen`}
        disabled={props.penalties[side] === 0}
        onClick={() => props.game.penalty(side, -1)}
      >
        −
      </Button>
      <Button
        size="small"
        aria-label={`Elfmeter für ${label}`}
        onClick={() => props.game.penalty(side, 1)}
      >
        + Treffer
      </Button>
    </Row>
  );
  return (
    <Columns
      template="minmax(0, 1fr) auto minmax(0, 1fr)"
      gap={narrow() ? 12 : 24}
      keep
      style={{
        "align-items": "center",
        "margin-top": "16px",
        "padding-top": "16px",
        "border-top": `1px solid ${color.line}`,
      }}
    >
      <div style={{ "justify-self": "center" }}>{side("home", "Heim")}</div>
      <Stack gap={4} style={{ "align-items": "center" }}>
        <div style={{ "font-size": "14px", "font-weight": 600, color: color.muted }}>
          Elfmeterschießen
        </div>
        <div style={{ ...BIG_NUMBER, "font-size": "36px" }}>
          {props.penalties.home} : {props.penalties.away}
        </div>
      </Stack>
      <div style={{ "justify-self": "center" }}>{side("away", "Gast")}</div>
    </Columns>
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
    <Stack gap={10} style={{ "grid-area": props.side }}>
      <TextInput
        bare
        aria-label={props.label}
        value={team().name}
        onInput={(e) => props.game.rename(props.side, e.currentTarget.value)}
        style={{
          "font-size": narrow() ? "16px" : "20px",
          "font-weight": 700,
          "text-align": "center",
        }}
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
          aria-label={`Ein Tor von ${props.label} abziehen`}
          disabled={team().goals === 0}
          onClick={() => props.game.goal(props.side, -1)}
        >
          {narrow() ? "−" : "− Korrektur"}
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
