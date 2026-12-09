import { createMemo, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { crestOf, type Crests } from "../../domain/crests";
import type { PlannedMatch } from "../../domain/match";
import { computeTables, goalDifference, type Standing } from "../../domain/standings";
import { color, Muted } from "../../ui";
import { CELL, COLUMN, STAT, TABLE, Th } from "./table";

/**
 * The standings, one table per group. The match on the board counts with its current score,
 * so the table moves with every goal.
 */
export function StandingsTables(props: { plan: PlannedMatch[]; groups: string[]; crests: Crests }) {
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
