import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Board } from "../../shared/Board";
import type { GameState } from "../../shared/state";
import { demoState } from "../../domain/demo";
import type { Regie } from "../createRegie";
import {
  color,
  Columns,
  Field,
  Panel,
  radius,
  Row,
  Segmented,
  Slider,
  Stack,
  TextButton,
  Tooltip,
} from "../../ui";
import { LAYOUT_OPTIONS, THEMES } from "./labels";
import { DisplayModeSwitch, PauseFields } from "./DisplayFields";

/**
 * The Anzeigetafel as one tile on the Live page: a preview of the board, what it shows (the
 * match, the pause or the winners) and the settings of that, and its colors for all of them.
 */
export function AnzeigetafelTile(props: {
  regie: Regie;
  /** A short note next to the title, e.g. whether the Anzeigetafel is open. */
  status?: string;
  /** Laid over the preview, e.g. a button to open the Anzeigetafel. */
  overlay?: JSX.Element;
}) {
  return (
    <Panel
      title="Anzeigetafel"
      gap={14}
      actions={
        <Row gap={10}>
          <Show when={props.status}>
            <span style={{ color: color.muted, "font-size": "14px" }}>{props.status}</span>
          </Show>
          <ThemeToggle regie={props.regie} />
        </Row>
      }
    >
      <BoardPreview
        state={props.regie.boardState()}
        now={props.regie.now()}
        overlay={props.overlay}
      />
      <DisplayModeSwitch display={props.regie.display} game={props.regie.game} />
      <Show when={props.regie.display.mode() === "match"}>
        <LayoutFields regie={props.regie} />
      </Show>
      <Show when={props.regie.display.mode() === "pause"}>
        <PauseFields display={props.regie.display} now={props.regie.now()} />
      </Show>
    </Panel>
  );
}

/**
 * The board next to how it looks, for the settings. It shows the current match, or a match from
 * the demo while there is no plan.
 */
export function BoardSettings(props: { regie: Regie }) {
  const game = () => props.regie.game;
  const hasMatch = () => props.regie.project.plan.length > 0;
  return (
    <Columns template="minmax(0, 3fr) minmax(0, 2fr)" gap={20}>
      <BoardPreview
        state={
          hasMatch()
            ? game().state()
            : demoState(game().state().look, game().clock().durationMs, props.regie.demoCrests())
        }
        now={props.regie.now()}
      />
      <Stack gap={14}>
        <LayoutFields regie={props.regie} />
        <ThemeField regie={props.regie} />
      </Stack>
    </Columns>
  );
}

/** The board as the projector shows it, scaled down to the width it is given. */
function BoardPreview(props: { state: GameState; now: number; overlay?: JSX.Element }) {
  return (
    <div
      style={{
        position: "relative",
        "aspect-ratio": "16 / 9",
        border: `1px solid ${color.line}`,
        "border-radius": radius.small,
        overflow: "hidden",
      }}
    >
      <Board state={props.state} now={props.now} />
      <Show when={props.overlay}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            "place-items": "center",
            background: "rgb(15 18 23 / 0.7)",
          }}
        >
          {props.overlay}
        </div>
      </Show>
    </div>
  );
}

/** How the board lays out the match: its layout and the size of the teams and the clock. */
function LayoutFields(props: { regie: Regie }) {
  const look = () => props.regie.game.state().look;
  const setLook = props.regie.settings.setLook;
  return (
    <>
      <Field label="Aufbau" as="div">
        <Segmented
          options={LAYOUT_OPTIONS}
          value={look().layout}
          onChange={(layout) => setLook({ layout })}
        />
      </Field>
      <Field label="Größe Teams und Tore">
        <Slider
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().teamScale}
          onInput={(e) => setLook({ teamScale: e.currentTarget.valueAsNumber })}
        />
      </Field>
      <Field label="Größe Uhr">
        <Slider
          min="0.6"
          max="1.4"
          step="0.05"
          value={look().clockScale}
          onInput={(e) => setLook({ clockScale: e.currentTarget.valueAsNumber })}
        />
      </Field>
    </>
  );
}

/** The board's colors, for everything it shows. On the settings page; the tile has an icon. */
function ThemeField(props: { regie: Regie }) {
  const look = () => props.regie.game.state().look;
  return (
    <Field label="Farben" as="div">
      <Segmented
        options={THEMES}
        value={look().theme}
        onChange={(theme) => props.regie.settings.setLook({ theme })}
      />
    </Field>
  );
}

/**
 * Swaps the board's colors, as an icon in the tile's corner: a circle half white, half black.
 * Its hint names the colors it switches to.
 */
function ThemeToggle(props: { regie: Regie }) {
  const theme = () => props.regie.game.state().look.theme;
  const next = () => (theme() === "dark" ? "light" : "dark");
  const hint = () => `${THEMES.find((t) => t.value === next())!.label} anzeigen`;
  return (
    <Tooltip text={hint()}>
      <TextButton
        aria-label={hint()}
        onClick={() => props.regie.settings.setLook({ theme: next() })}
        style={{ display: "grid", "place-items": "center", padding: "2px", margin: "-2px 0" }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M9 1.5 A7.5 7.5 0 0 1 9 16.5 Z" fill="currentColor" />
        </svg>
      </TextButton>
    </Tooltip>
  );
}
