import { createSignal, For, Match, Show, Switch as Choose } from "solid-js";
import type { JSX } from "@solidjs/web";
import { SOUND_KINDS } from "../../domain/project";
import type { Regie } from "../createRegie";
import { color, Columns, type Frame, Heading, Muted, narrow, Panel, radius, Stack } from "../../ui";
import { BoardSettings } from "./AnzeigetafelTile";
import { ClockSettings } from "./ClockSettings";
import { LAYOUT_OPTIONS, THEMES } from "./labels";
import { PlanPanel } from "./PlanPanel";
import { ProjectSection } from "./ProjectSection";
import { SoundSettings } from "./SoundSettings";
import { TeamsPanel } from "./TeamsPanel";

/** The steps of setting up a tournament, in the order they are usually done. */
type Step = "teams" | "plan" | "times" | "board" | "sounds";

const STEPS: readonly { key: Step; title: string; purpose: string }[] = [
  {
    key: "times",
    title: "Zeiten",
    purpose: "Wie lange ein Spiel dauert und wann das Turnier beginnt.",
  },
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
 * the project and a list of the steps, which jumps to a step and marks the one being read. Where
 * the window is narrow, the project goes on top and the whole page scrolls through the steps.
 */
export function SettingsView(props: { regie: Regie }) {
  const [current, setCurrent] = createSignal<Step>(STEPS[0].key);
  const sections: Partial<Record<Step, HTMLElement>> = {};
  let scroller!: HTMLDivElement;

  // The step jumped to from the sidebar. It stays marked until the operator scrolls again, as a
  // short step near the end never reaches the reading line.
  let jumpedTo: Step | null = null;

  const jump = (step: Step) => {
    jumpedTo = step;
    setCurrent(step);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    sections[step]?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  /** The operator scrolls again: the steps follow the reading line from here on. */
  const release = () => {
    jumpedTo = null;
  };

  /**
   * The step being read: the last one whose heading has passed the reading line. The line moves
   * down the window as the page scrolls, from its top edge at the start to its bottom edge at the
   * end, so the first and the last step are marked there however short they are.
   */
  const follow = () => {
    if (jumpedTo) return;
    const box = scroller.getBoundingClientRect();
    const range = scroller.scrollHeight - scroller.clientHeight;
    const progress = range > 0 ? Math.min(1, scroller.scrollTop / range) : 0;
    const line = box.top + progress * scroller.clientHeight;
    let found = STEPS[0]!.key;
    for (const step of STEPS) {
      const top = sections[step.key]?.getBoundingClientRect().top;
      // A pixel of slack for the fractions a scrolled page lands on.
      if (top !== undefined && top <= line + 1) found = step.key;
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
        onWheel={release}
        onTouchStart={release}
        onKeyDown={release}
        onPointerDown={release}
        style={
          narrow()
            ? undefined
            : {
                "min-height": 0,
                "overflow-y": "auto",
                // The scrollbar keeps its room even while nothing scrolls, so the steps do not
                // shift when it comes and goes, and keeps some distance from the tiles.
                "scrollbar-gutter": "stable",
                "padding-right": "24px",
              }
        }
      >
        <Stack gap={narrow() ? 32 : 48} style={{ "padding-bottom": narrow() ? "16px" : "80px" }}>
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
              return <StepContent regie={props.regie} step={step.key} frame={frame} />;
            }}
          </For>
        </Stack>
      </div>

      <aside
        style={{
          "min-height": 0,
          "overflow-y": narrow() ? "visible" : "auto",
          order: narrow() ? -1 : 0,
          display: "flex",
          "flex-direction": "column",
          gap: "24px",
        }}
      >
        <ProjectSection regie={props.regie} />
        <Show when={!narrow()}>
          <nav
            aria-label="Schritte"
            style={{ display: "flex", "flex-direction": "column", gap: "2px" }}
          >
            <For each={STEPS}>
              {(step, index) => (
                <StepLink
                  number={index() + 1}
                  title={step.title}
                  summary={summary(props.regie, step.key)}
                  current={current() === step.key}
                  onClick={() => jump(step.key)}
                />
              )}
            </For>
          </nav>
        </Show>
      </aside>
    </Columns>
  );
}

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
      <div
        style={{
          display: "flex",
          "flex-wrap": "wrap",
          "align-items": "flex-end",
          gap: "12px 16px",
        }}
      >
        <div style={{ flex: "1 1 240px", "min-width": 0 }}>
          <Heading id={props.id} size="medium">
            <span style={{ color: color.muted }}>{props.number}</span> {props.title}
          </Heading>
          <Muted style={{ "margin-top": "4px" }}>{props.purpose}</Muted>
        </div>
        {props.actions}
      </div>
      {/* A list wider than a phone scrolls sideways within its tile, not the whole page. */}
      <Panel style={{ "overflow-x": "auto" }}>{props.children}</Panel>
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
function summary(regie: Regie, step: Step): string {
  const project = regie.project;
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
      return `${regie.game.clock().durationMs / 60_000} Min. Spielzeit, ${project.timing.breakMs / 60_000} Min. Pause${start}`;
    }
    case "board": {
      const look = project.look;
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
function StepContent(props: { regie: Regie; step: Step; frame: Frame }) {
  const Frame = props.frame;
  return (
    <Choose>
      <Match when={props.step === "teams"}>
        <TeamsPanel regie={props.regie} frame={props.frame} />
      </Match>
      <Match when={props.step === "plan"}>
        <PlanPanel regie={props.regie} frame={props.frame} />
      </Match>
      <Match when={props.step === "times"}>
        <Frame>
          <ClockSettings regie={props.regie} />
        </Frame>
      </Match>
      <Match when={props.step === "board"}>
        <Frame>
          <BoardSettings regie={props.regie} />
        </Frame>
      </Match>
      <Match when={props.step === "sounds"}>
        <Frame>
          <SoundSettings regie={props.regie} />
        </Frame>
      </Match>
    </Choose>
  );
}
