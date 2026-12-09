import { createMemo, createSignal, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Phase } from "../../shared/state";
import { crestOf, type Crests } from "../../domain/crests";
import { planEntries, type PlannedBreak } from "../../domain/entries";
import type { PlannedMatch, Side } from "../../domain/match";
import {
  pendingHint,
  shownName,
  type ResolvedMatch,
  type ResolvedTeam,
} from "../../domain/references";
import type { Schedule } from "../../domain/schedule";
import { matchCode } from "../../domain/teamCodes";
import { Button, color, Muted, narrow, Panel, Tabs, TextButton } from "../../ui";
import { PHASE_LABEL } from "./labels";
import { StandingsTables } from "./StandingsTables";
import { CELL, COLUMN, TABLE, Th } from "./table";

type PlanView = "plan" | "table";

const PLAN_VIEWS = [
  { value: "plan", label: "Spielplan" },
  { value: "table", label: "Tabelle" },
] as const;

/** The whole tournament at a glance: the game plan, or the table it adds up to so far. */
export function PlanTile(props: {
  plan: PlannedMatch[];
  breaks: PlannedBreak[];
  /** When each match and break starts, if the tournament has a start time. */
  starts: Schedule | null;
  groups: string[];
  /** The teams of each match, with their references resolved. */
  teams: ResolvedMatch[];
  crests: Crests;
  /** A team's code, which stands in for its name where the window is narrow. */
  code: (name: string) => string;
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
        {/* Both ways: on a phone the table is wider than the tile. */}
        <div style={{ "min-height": 0, overflow: "auto", margin: "0 -16px -16px" }}>
          <Show
            when={view() === "plan"}
            fallback={
              <StandingsTables
                plan={props.plan}
                groups={props.groups}
                crests={props.crests}
                code={props.code}
              />
            }
          >
            <PlanTable
              plan={props.plan}
              breaks={props.breaks}
              starts={props.starts}
              teams={props.teams}
              crests={props.crests}
              code={props.code}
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
  teams: ResolvedMatch[];
  crests: Crests;
  code: (name: string) => string;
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
  const hasNames = () => props.plan.some((match) => match.name);
  /** A column for the group, or for the round once some matches have names, like the finals. */
  const hasRound = () => hasGroups() || hasNames();
  /** What the round column says about a match: its name, else its group. */
  const round = (match: PlannedMatch) => {
    if (match.name) return match.name;
    if (!match.group) return "";
    return hasNames() ? `Gruppe ${match.group}` : match.group;
  };
  /**
   * The round in short, for a phone: the group's name, or the match's code, like "H1" for
   * "Halbfinale 1", which its winner's code "SH1" builds on.
   */
  const shortRound = (match: PlannedMatch) => (match.name ? matchCode(match.name) : match.group);
  const team = (resolved: ResolvedTeam | undefined, side: Side) => (
    <Show when={resolved}>
      {(resolved) => (
        <TeamName
          name={shownName(resolved())}
          short={narrow() ? props.code(shownName(resolved())) : undefined}
          crest={resolved().team ? crestOf(props.crests, resolved().team!) : null}
          pending={resolved().isRef && !resolved().team ? pendingHint(resolved()) : null}
          tied={resolved().tied.length > 0}
          // On a phone both crests come first, so each code reads right after its crest.
          crestFirst={side === "away" || narrow()}
        />
      )}
    </Show>
  );
  return (
    <table style={TABLE}>
      <thead>
        <tr>
          <Th style={{ ...COLUMN.number, color: color.muted }}>#</Th>
          <Show when={props.starts}>
            <Th title="Geplanter Beginn">Beginn</Th>
          </Show>
          <Show when={hasRound()}>
            <Th>{hasNames() ? "Runde" : "Gruppe"}</Th>
          </Show>
          <Th style={{ "text-align": "right" }}>Heim</Th>
          <Th style={COLUMN.versus} />
          <Th>Gast</Th>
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
                    <td colspan={hasRound() ? 7 : 6} style={td({ color: color.muted })}>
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
                  <Show when={hasRound()}>
                    <td
                      title={narrow() ? round(match()) : undefined}
                      style={td(narrow() ? { "white-space": "nowrap" } : undefined)}
                    >
                      {narrow() ? shortRound(match()) : round(match())}
                    </td>
                  </Show>
                  <td style={td({ "text-align": "right" })}>
                    {team(props.teams[index()]?.home, "home")}
                  </td>
                  <td style={td({ ...COLUMN.versus, color: color.muted, "font-size": "14px" })}>
                    vs.
                  </td>
                  <td style={td()}>{team(props.teams[index()]?.away, "away")}</td>
                  <td style={td({ ...COLUMN.score, color: undefined })}>
                    <Show when={match().result}>
                      {(result) => (
                        <>
                          {result().home} : {result().away}
                          <Show when={match().penalties}>
                            {(penalties) => (
                              <span
                                title="im Elfmeterschießen"
                                style={{
                                  "margin-left": "6px",
                                  color: color.muted,
                                  "font-size": "13px",
                                  "font-weight": 500,
                                }}
                              >
                                ({penalties().home} : {penalties().away} i.E.)
                              </span>
                            )}
                          </Show>
                        </>
                      )}
                    </Show>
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
 * A team in the game plan, with its crest beside the name, facing the "vs.", or before it on a
 * phone, where it never wraps below. The crest is as high
 * as the text, so it never makes the row higher. A reference that is not decided yet, like
 * "Sieger Halbfinale 1", is set apart as a placeholder, in yellow for a place that teams share,
 * as only the operator can decide it.
 */
function TeamName(props: {
  name: string;
  /** Shown in place of the name, e.g. the team's code on a phone. The name is then told on hover. */
  short?: string;
  crest: string | null;
  /** Why the reference is not decided yet, or null for a known team. */
  pending: string | null;
  /** Whether teams share the place the reference stands for. */
  tied: boolean;
  crestFirst: boolean;
}) {
  const crest = () => (
    <Show when={props.crest}>
      {(url) => (
        <img
          src={url()}
          alt=""
          style={{
            width: "1em",
            height: "1em",
            "object-fit": "contain",
            "vertical-align": "-0.15em",
            [props.crestFirst ? "margin-right" : "margin-left"]: "8px",
          }}
        />
      )}
    </Show>
  );
  return (
    <span
      title={
        [props.short !== undefined && props.name, props.pending].filter(Boolean).join(": ") ||
        undefined
      }
      style={{
        ...(props.short !== undefined && { "white-space": "nowrap" }),
        ...(props.pending && {
          color: props.tied ? color.pause : color.muted,
          "font-style": "italic",
        }),
      }}
    >
      <Show when={props.crestFirst}>{crest()}</Show>
      {props.short ?? props.name}
      <Show when={!props.crestFirst}>{crest()}</Show>
    </span>
  );
}
