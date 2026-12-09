/**
 * PROTOTYPE (branch prototype/display-modes): the board's screens besides the match. Three
 * designs for the pause, picked by `display.variant`, and one for the winners.
 *
 *     A  Folien    every slide takes the whole board, dots at the foot
 *     B  Band      the next match stays in a band on top, the rest rotates below it
 *     C  Geteilt   the next match and the ones after it on the left, the tables rotate right
 */
import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { boardPalette } from "../../ui";
import {
  formatClock,
  slideIndex,
  slideProgress,
  type BoardTeam,
  type Display,
  type GameState,
  type Slide,
  type TableRow,
  type UpcomingMatch,
  type UpNextSlide,
} from "../state";
import { breakName, clubFill, Crest, nameSize } from "./parts";

type Pause = Extract<Display, { mode: "pause" }>;
type Winners = Extract<Display, { mode: "winners" }>;
type Palette = (typeof boardPalette)[keyof typeof boardPalette];

interface ScreenProps {
  state: GameState;
  now: number;
}

const frame = (p: Palette): JSX.CSSProperties => ({
  width: "100%",
  height: "100%",
  background: p.bg,
  color: p.fg,
  "font-variant-numeric": "tabular-nums",
  overflow: "hidden",
});

const kicker = (p: Palette, size = 2.6): JSX.CSSProperties => ({
  "font-size": `${size}cqmin`,
  "font-weight": 700,
  "letter-spacing": "0.1em",
  "text-transform": "uppercase",
  color: p.muted,
});

// ---------------------------------------------------------------------------------------------
// Pause
// ---------------------------------------------------------------------------------------------

export function PauseScreen(props: ScreenProps & { display: Pause }) {
  const p = () => boardPalette[props.state.look.theme];
  const index = () => slideIndex(props.display, props.now);
  const slide = () => props.display.slides[index()];
  const progress = () => slideProgress(props.display, props.now);
  const common = () => ({ p: p(), now: props.now });
  return (
    <div style={frame(p())}>
      <Show when={props.display.variant === "A"}>
        <div
          style={{
            height: "100%",
            display: "grid",
            "grid-template-rows": "1fr auto",
            padding: "5cqmin 6cqmin 3cqmin",
          }}
        >
          <SlideView slide={slide()} {...common()} />
          <Dots count={props.display.slides.length} index={index()} progress={progress()} p={p()} />
        </div>
      </Show>

      <Show when={props.display.variant === "B"}>
        <div style={{ height: "100%", display: "grid", "grid-template-rows": "auto 1fr auto" }}>
          <Band upNext={props.display.upNext} {...common()} />
          <div style={{ padding: "4cqmin 6cqmin 2cqmin", "min-height": 0 }}>
            <SlideView slide={slide()} {...common()} />
          </div>
          <Bar count={props.display.slides.length} index={index()} progress={progress()} p={p()} />
        </div>
      </Show>

      <Show when={props.display.variant === "C"}>
        <div
          style={{
            height: "100%",
            display: "grid",
            "grid-template-columns": "minmax(0, 4fr) minmax(0, 6fr)",
          }}
        >
          <Aside upNext={props.display.upNext} after={props.display.after} {...common()} />
          <div
            style={{
              padding: "5cqmin 5cqmin 3cqmin",
              display: "grid",
              "grid-template-rows": "auto 1fr",
              gap: "3cqmin",
              "align-content": "start",
              "min-height": 0,
            }}
          >
            <GroupTabs slides={props.display.slides} index={index()} p={p()} />
            <Show when={slide()?.kind === "table" ? slide() : undefined}>
              {(s) => (
                <Table rows={(s() as Extract<Slide, { kind: "table" }>).rows} p={p()} size={1.1} />
              )}
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}

function SlideView(props: { slide: Slide | undefined; p: Palette; now: number }) {
  return (
    <Show when={props.slide} fallback={<Empty p={props.p} />}>
      {(slide) => (
        <div
          style={{
            height: "100%",
            display: "grid",
            "grid-template-rows": "auto 1fr",
            gap: "3cqmin",
            "min-height": 0,
          }}
        >
          <div style={kicker(props.p, 3.2)}>{title(slide())}</div>
          <div style={{ "min-height": 0, display: "grid", "align-content": "center" }}>
            <Show when={slide().kind === "upNext"}>
              <UpNextBig slide={slide() as UpNextSlide} p={props.p} now={props.now} />
            </Show>
            <Show when={slide().kind === "table"}>
              <Table rows={(slide() as Extract<Slide, { kind: "table" }>).rows} p={props.p} />
            </Show>
            <Show when={slide().kind === "upcoming"}>
              <Upcoming
                matches={(slide() as Extract<Slide, { kind: "upcoming" }>).matches}
                p={props.p}
              />
            </Show>
          </div>
        </div>
      )}
    </Show>
  );
}

function title(slide: Slide): string {
  switch (slide.kind) {
    case "upNext":
      return "Gleich geht's weiter";
    case "upcoming":
      return "Die nächsten Spiele";
    case "table":
      return slide.group ? `Tabelle · Gruppe ${slide.group}` : "Tabelle";
  }
}

function Empty(props: { p: Palette }) {
  return (
    <div
      style={{ display: "grid", "place-items": "center", height: "100%", ...kicker(props.p, 4) }}
    >
      Pause
    </div>
  );
}

/** The kickoff as "14:20 · in 04:12", or null without a planned start. */
function kickoffText(kickoff: string | null, now: number): string | null {
  if (!kickoff) return null;
  const [h, m] = kickoff.split(":").map(Number);
  const at = new Date(now);
  at.setHours(h!, m!, 0, 0);
  const left = at.getTime() - now;
  return left > 0 ? `Anpfiff ${kickoff} · in ${formatClock(left)}` : `Anpfiff ${kickoff}`;
}

/** A team's crest, or its code on its club color where it has none. */
function Mark(props: { team: BoardTeam; size: number; p: Palette }) {
  const theme = () => (props.p === boardPalette.dark ? "dark" : "light");
  return (
    <Show
      when={props.team.crest}
      fallback={
        <div
          style={{
            width: `${props.size}cqmin`,
            height: `${props.size}cqmin`,
            "flex-shrink": 0,
            display: "grid",
            "place-items": "center",
            background: clubFill(props.team.color, theme()).fill,
            color: clubFill(props.team.color, theme()).ink,
            "font-size": `${props.size * 0.32}cqmin`,
            "font-weight": 800,
            "letter-spacing": "0.04em",
          }}
        >
          {props.team.code}
        </div>
      }
    >
      <Crest url={props.team.crest} size={`${props.size}cqmin`} />
    </Show>
  );
}

/** The next match, as big as the slide allows. */
function UpNextBig(props: { slide: UpNextSlide; p: Palette; now: number }) {
  return (
    <Show
      when={props.slide.match}
      fallback={<div style={kicker(props.p, 5)}>Kein weiteres Spiel</div>}
    >
      {(match) => (
        <div style={{ display: "grid", gap: "4cqmin", "justify-items": "center" }}>
          <Show when={match().label}>
            <div style={kicker(props.p, 3.4)}>{match().label}</div>
          </Show>
          <div
            style={{
              display: "grid",
              "grid-template-columns": "minmax(0, 1fr) auto minmax(0, 1fr)",
              "align-items": "center",
              gap: "4cqmin",
              width: "100%",
            }}
          >
            <TeamBlock team={match().home} p={props.p} />
            <div style={{ "font-size": "5cqmin", "font-weight": 700, color: props.p.muted }}>
              vs.
            </div>
            <TeamBlock team={match().away} p={props.p} />
          </div>
          <Show when={kickoffText(match().kickoff, props.now)}>
            {(text) => <div style={{ "font-size": "5cqmin", "font-weight": 700 }}>{text()}</div>}
          </Show>
          <Show when={props.slide.last}>
            {(last) => (
              <div style={{ "font-size": "2.8cqmin", color: props.p.muted }}>
                Zuletzt: {last().home.name} {last().score.home} : {last().score.away}{" "}
                {last().away.name}
              </div>
            )}
          </Show>
        </div>
      )}
    </Show>
  );
}

function TeamBlock(props: { team: BoardTeam; p: Palette }) {
  return (
    <div style={{ display: "grid", "justify-items": "center", gap: "2.5cqmin" }}>
      <Mark team={props.team} size={18} p={props.p} />
      <div
        style={{
          "font-size": nameSize(props.team.name, "7cqmin", 26),
          "font-weight": 800,
          "line-height": 1.05,
          "text-align": "center",
          ...breakName,
        }}
      >
        {props.team.name}
      </div>
    </div>
  );
}

/** A group's table, sized to fit the room of a slide. */
function Table(props: { rows: TableRow[]; p: Palette; size?: number }) {
  const s = (cqmin: number) => `${cqmin * (props.size ?? 1)}cqmin`;
  // Solid's compiler keeps the first of two equal keys in a style literal, so each cell gets its
  // alignment once, never as an override.
  const pad = `${s(1.1)} ${s(1.2)}`;
  const cell = (align: "left" | "right"): JSX.CSSProperties => ({
    padding: pad,
    "text-align": align,
  });
  const head = (align: "left" | "right"): JSX.CSSProperties => ({
    ...cell(align),
    ...kicker(props.p, 2.2 * (props.size ?? 1)),
  });
  const stat: JSX.CSSProperties = { ...cell("right"), color: props.p.muted };
  return (
    <table
      style={{
        width: "100%",
        "border-collapse": "collapse",
        "font-size": s(4),
        "line-height": 1.15,
      }}
    >
      <thead>
        <tr>
          <th style={head("left")} />
          <th style={head("left")}>Team</th>
          <th style={head("right")}>Sp</th>
          <th style={head("right")}>Tore</th>
          <th style={head("right")}>Diff</th>
          <th style={head("right")}>Pkt</th>
        </tr>
      </thead>
      <tbody>
        <For each={props.rows}>
          {(row) => (
            <tr
              style={{
                "border-top": `0.25cqmin solid ${props.p.line}`,
                background: row.next ? props.p.line : undefined,
              }}
            >
              <td style={{ ...cell("left"), width: "1%", "white-space": "nowrap" }}>
                <span style={{ "font-weight": 800 }}>{row.rank}.</span>
                <Trend trend={row.trend} p={props.p} />
              </td>
              <td style={cell("left")}>
                <div style={{ display: "flex", "align-items": "center", gap: s(1.6) }}>
                  <Mark team={row.team} size={5.2 * (props.size ?? 1)} p={props.p} />
                  <span style={{ "font-weight": 700 }}>{row.team.name}</span>
                </div>
              </td>
              <td style={stat}>{row.played}</td>
              <td style={stat}>{row.goals}</td>
              <td style={stat}>{row.diff > 0 ? `+${row.diff}` : row.diff}</td>
              <td style={{ ...cell("right"), "font-weight": 800 }}>{row.points}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}

function Trend(props: { trend: number; p: Palette }) {
  return (
    <span
      style={{
        display: "inline-block",
        width: "1.2em",
        "text-align": "center",
        "font-size": "0.6em",
        color: props.trend > 0 ? "#3ddc84" : props.trend < 0 ? props.p.ending : "transparent",
      }}
    >
      {props.trend > 0 ? "▲" : props.trend < 0 ? "▼" : "·"}
    </span>
  );
}

/** The matches ahead, one per line with their kickoff. */
function Upcoming(props: { matches: UpcomingMatch[]; p: Palette }) {
  return (
    <div style={{ display: "grid", "font-size": "4cqmin" }}>
      <For each={props.matches}>
        {(match, i) => (
          <div
            style={{
              display: "grid",
              "grid-template-columns": "6em minmax(0, 1fr) auto minmax(0, 1fr) 7em",
              "align-items": "center",
              gap: "2cqmin",
              padding: "1.6cqmin 0",
              "border-top": i() === 0 ? undefined : `0.25cqmin solid ${props.p.line}`,
              opacity: i() === 0 ? 1 : 0.8,
            }}
          >
            <div style={{ "font-weight": 800 }}>{match.kickoff ?? `${i() + 1}.`}</div>
            <TeamInline team={match.home} p={props.p} align="end" />
            <div style={{ color: props.p.muted }}>:</div>
            <TeamInline team={match.away} p={props.p} align="start" />
            <div style={{ ...kicker(props.p, 2.2), "text-align": "right" }}>{match.label}</div>
          </div>
        )}
      </For>
    </div>
  );
}

function TeamInline(props: { team: BoardTeam; p: Palette; align: "start" | "end"; size?: number }) {
  return (
    <div
      style={{
        display: "flex",
        "align-items": "center",
        gap: "1.6cqmin",
        // Reversed for the home side, so its crest sits next to the colon and the name ends there.
        "justify-content": "flex-start",
        "flex-direction": props.align === "end" ? "row-reverse" : "row",
        "min-width": 0,
      }}
    >
      <Mark team={props.team} size={props.size ?? 5.5} p={props.p} />
      <span
        style={{
          "font-weight": 700,
          "white-space": "nowrap",
          overflow: "hidden",
          "text-overflow": "ellipsis",
        }}
      >
        {props.team.name}
      </span>
    </div>
  );
}

/** A dot per slide, the current one filling up until the next. (Variant A) */
function Dots(props: { count: number; index: number; progress: number; p: Palette }) {
  return (
    <div style={{ display: "flex", "justify-content": "center", gap: "1.2cqmin" }}>
      <For each={Array.from({ length: props.count }, (_, i) => i)}>
        {(i) => (
          <div
            style={{
              width: i === props.index ? "6cqmin" : "1.2cqmin",
              height: "1.2cqmin",
              "border-radius": "1cqmin",
              background: props.p.line,
              overflow: "hidden",
              transition: "width 0.4s",
            }}
          >
            <div
              style={{
                height: "100%",
                width: i === props.index ? `${props.progress * 100}%` : "0",
                background: props.p.muted,
              }}
            />
          </div>
        )}
      </For>
    </div>
  );
}

/** The next match in a band across the top. (Variant B) */
function Band(props: { upNext: UpNextSlide; p: Palette; now: number }) {
  return (
    <div
      style={{
        padding: "3.5cqmin 6cqmin",
        "border-bottom": `0.4cqmin solid ${props.p.line}`,
        display: "grid",
        gap: "1.5cqmin",
      }}
    >
      <div style={{ display: "flex", "justify-content": "space-between", ...kicker(props.p) }}>
        <span>
          Gleich geht's weiter
          <Show when={props.upNext.match?.label}>{(label) => <> · {label()}</>}</Show>
        </span>
        <Show when={props.upNext.match && kickoffText(props.upNext.match.kickoff, props.now)}>
          {(text) => (
            <span style={{ color: props.p.fg, "letter-spacing": "0.04em" }}>{text()}</span>
          )}
        </Show>
      </div>
      <Show
        when={props.upNext.match}
        fallback={<div style={{ "font-size": "6cqmin", "font-weight": 800 }}>Pause</div>}
      >
        {(match) => (
          <div
            style={{
              display: "grid",
              "grid-template-columns": "minmax(0, 1fr) auto minmax(0, 1fr)",
              "align-items": "center",
              gap: "3cqmin",
              "font-size": "6cqmin",
            }}
          >
            <TeamInline team={match().home} p={props.p} align="end" size={9} />
            <div style={{ color: props.p.muted, "font-size": "4cqmin" }}>vs.</div>
            <TeamInline team={match().away} p={props.p} align="start" size={9} />
          </div>
        )}
      </Show>
    </div>
  );
}

/** A thin line at the foot, a segment per slide. (Variant B) */
function Bar(props: { count: number; index: number; progress: number; p: Palette }) {
  return (
    <div style={{ display: "flex", gap: "0.6cqmin", height: "0.8cqmin" }}>
      <For each={Array.from({ length: props.count }, (_, i) => i)}>
        {(i) => (
          <div style={{ flex: 1, background: props.p.line }}>
            <div
              style={{
                height: "100%",
                background: props.p.muted,
                width:
                  i < props.index ? "100%" : i === props.index ? `${props.progress * 100}%` : "0",
              }}
            />
          </div>
        )}
      </For>
    </div>
  );
}

/** The next match and the ones after it, down the left. (Variant C) */
function Aside(props: { upNext: UpNextSlide; after: UpcomingMatch[]; p: Palette; now: number }) {
  return (
    <div
      style={{
        padding: "5cqmin 4cqmin 4cqmin 5cqmin",
        "border-right": `0.4cqmin solid ${props.p.line}`,
        display: "grid",
        "grid-template-rows": "auto auto 1fr",
        gap: "3cqmin",
        "min-height": 0,
      }}
    >
      <div style={kicker(props.p)}>Gleich geht's weiter</div>
      <Show
        when={props.upNext.match}
        fallback={<div style={{ "font-size": "5cqmin", "font-weight": 800 }}>Pause</div>}
      >
        {(match) => (
          <div style={{ display: "grid", gap: "2cqmin" }}>
            <Show when={match().label}>
              <div style={kicker(props.p, 2.2)}>{match().label}</div>
            </Show>
            <div style={{ "font-size": "5.5cqmin", display: "grid", gap: "1.5cqmin" }}>
              <TeamInline team={match().home} p={props.p} align="start" size={8} />
              <TeamInline team={match().away} p={props.p} align="start" size={8} />
            </div>
            <Show when={kickoffText(match().kickoff, props.now)}>
              {(text) => (
                <div style={{ "font-size": "3.4cqmin", "font-weight": 700 }}>{text()}</div>
              )}
            </Show>
          </div>
        )}
      </Show>
      <div style={{ "align-self": "end", display: "grid", gap: "1.2cqmin" }}>
        <div style={kicker(props.p, 2.2)}>Danach</div>
        <AfterList p={props.p} matches={props.after} />
      </div>
    </div>
  );
}

/** The matches after the next one, small. (Variant C) */
function AfterList(props: { p: Palette; matches: UpcomingMatch[] }) {
  return (
    <div style={{ "font-size": "2.8cqmin", display: "grid", gap: "1.2cqmin" }}>
      <For each={props.matches} fallback={<span style={{ color: props.p.muted }}>–</span>}>
        {(match) => (
          <div style={{ display: "flex", gap: "1.6cqmin", "align-items": "center" }}>
            <span style={{ "font-weight": 800, width: "3.2em" }}>{match.kickoff ?? ""}</span>
            <Mark team={match.home} size={3.6} p={props.p} />
            <span style={{ "font-weight": 700 }}>{match.home.code}</span>
            <span style={{ color: props.p.muted }}>:</span>
            <span style={{ "font-weight": 700 }}>{match.away.code}</span>
            <Mark team={match.away} size={3.6} p={props.p} />
          </div>
        )}
      </For>
    </div>
  );
}

/** The groups as tabs, the one shown bright. (Variant C) */
function GroupTabs(props: { slides: Slide[]; index: number; p: Palette }) {
  return (
    <div style={{ display: "flex", gap: "3cqmin", "align-items": "baseline" }}>
      <div style={kicker(props.p, 3)}>Tabelle</div>
      <For each={props.slides}>
        {(slide, i) => (
          <div
            style={{
              "font-size": "3.4cqmin",
              "font-weight": 800,
              color: i() === props.index ? props.p.fg : props.p.muted,
              opacity: i() === props.index ? 1 : 0.5,
              transition: "color 0.3s, opacity 0.3s",
            }}
          >
            {slide.kind === "table" && slide.group ? `Gruppe ${slide.group}` : ""}
          </div>
        )}
      </For>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Winners
// ---------------------------------------------------------------------------------------------

/** First in the middle and highest, second left, third right. */
export function WinnersScreen(props: ScreenProps & { display: Winners }) {
  const p = () => boardPalette[props.state.look.theme];
  const order = [1, 0, 2];
  const heights = [46, 32, 22];
  return (
    <div
      style={{
        ...frame(p()),
        display: "grid",
        "grid-template-rows": "auto 1fr",
        padding: "5cqmin 8cqmin 0",
        gap: "2cqmin",
      }}
    >
      <div style={{ ...kicker(p(), 3.4), "text-align": "center" }}>Siegerehrung</div>
      <div
        style={{
          display: "grid",
          "grid-template-columns": "repeat(3, minmax(0, 1fr))",
          "align-items": "end",
          gap: "2cqmin",
        }}
      >
        <For each={order}>
          {(place) => {
            const team = () => props.display.podium[place] ?? null;
            const fill = () => clubFill(team()?.color ?? null, props.state.look.theme);
            return (
              <div style={{ display: "grid", "justify-items": "center", gap: "2cqmin" }}>
                <Show
                  when={team()}
                  fallback={<div style={{ ...kicker(p(), 4), padding: "4cqmin 0" }}>?</div>}
                >
                  {(t) => (
                    <>
                      <Mark team={t()} size={place === 0 ? 20 : 14} p={p()} />
                      <div
                        style={{
                          "font-size": nameSize(t().name, place === 0 ? "5.5cqmin" : "4cqmin", 26),
                          "font-weight": 800,
                          "text-align": "center",
                          "line-height": 1.1,
                          ...breakName,
                        }}
                      >
                        {t().name}
                      </div>
                    </>
                  )}
                </Show>
                <div
                  style={{
                    width: "100%",
                    height: `${heights[place]}cqh`,
                    background: fill().fill,
                    color: fill().ink,
                    display: "grid",
                    "place-items": "start center",
                    "padding-top": "2cqmin",
                    "font-size": place === 0 ? "14cqmin" : "10cqmin",
                    "font-weight": 800,
                    "line-height": 1,
                  }}
                >
                  {place + 1}
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}
