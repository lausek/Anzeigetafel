import type { JSX } from "@solidjs/web";
import type { GameState, Team } from "../state";
import {
  breakName,
  ClockFace,
  clubFill,
  Crest,
  nameSize,
  NextMatch,
  PenaltyNote,
  Title,
  type BoardModel,
} from "./parts";

interface LayoutProps {
  state: GameState;
  m: BoardModel;
}

/**
 * The layouts that stack the match over the clock and the next match: the match takes the room
 * the other two leave.
 */
export function Stacked(props: LayoutProps & { children: JSX.Element }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        "grid-template-rows": "1fr auto auto",
        "align-items": "center",
        "justify-items": "center",
        padding: "4cqmin 5cqmin",
        background: props.m.palette().bg,
        color: props.m.palette().fg,
        "font-variant-numeric": "tabular-nums",
        overflow: "hidden",
      }}
    >
      {props.children}
      <ClockFace
        m={props.m}
        size={18}
        labels="beside"
        style={{
          padding: "0.5cqmin 4cqmin",
          "border-top": `0.4cqmin solid ${props.m.palette().line}`,
        }}
      />
      <div style={{ "margin-top": "2cqmin" }}>
        <NextMatch state={props.state} m={props.m} />
      </div>
    </div>
  );
}

/** The goals, and the colon between them, in their grid areas. */
function Score(props: LayoutProps & { size: number }) {
  const goals = (area: string): JSX.CSSProperties => ({
    "grid-area": area,
    "font-size": props.m.team(props.size),
    "font-weight": 800,
    "line-height": 1,
    "text-align": "center",
  });
  return (
    <>
      <div style={goals("home-goals")}>{props.m.score().home}</div>
      <div
        style={{
          "grid-area": "colon",
          "font-size": props.m.team(props.size * (2 / 3)),
          "font-weight": 700,
          "line-height": 1,
          color: props.m.palette().muted,
          transform: "translateY(-0.08em)",
        }}
      >
        :
      </div>
      <div style={goals("away-goals")}>{props.m.score().away}</div>
    </>
  );
}

/** A team's crest over its name, centered. */
function CrestAndName(
  props: LayoutProps & {
    team: Team;
    area: string;
    size: JSX.CSSProperties["font-size"];
    crest: number;
    alignSelf?: string;
  },
) {
  return (
    <div
      style={{
        "grid-area": props.area,
        "align-self": props.alignSelf,
        display: "flex",
        "flex-direction": "column",
        "align-items": "center",
        gap: props.m.team(2),
        "font-size": props.size,
        "font-weight": 700,
        "line-height": 1.1,
        "text-align": "center",
        ...breakName,
      }}
    >
      <Crest url={props.team.crest} size={props.m.team(props.crest)} />
      {props.team.name}
    </div>
  );
}

/** Classic: each team's crest and name above its goals. */
export function Classic(props: LayoutProps) {
  return (
    <div
      style={{
        width: "100%",
        display: "grid",
        "grid-template-columns": "1fr auto 1fr",
        // During a shootout, the big numbers are the penalties and a note under them keeps
        // the match's score.
        "grid-template-areas": `"title title title" "home-name . away-name" "home-goals colon away-goals" "note note note"`,
        "align-items": "center",
        "column-gap": "4cqmin",
        "row-gap": "1cqmin",
      }}
    >
      <div style={{ "grid-area": "title", "margin-bottom": "2cqmin" }}>
        <Title state={props.state} m={props.m} />
      </div>
      <CrestAndName
        {...props}
        team={props.state.home}
        area="home-name"
        size={props.m.team(6)}
        crest={16}
        alignSelf="end"
      />
      <CrestAndName
        {...props}
        team={props.state.away}
        area="away-name"
        size={props.m.team(6)}
        crest={16}
        alignSelf="end"
      />
      <Score {...props} size={30} />
      <div style={{ "grid-area": "note", "margin-top": "1cqmin" }}>
        <PenaltyNote state={props.state} m={props.m} />
      </div>
    </div>
  );
}

/** About how wide a team's column is beside the goals, in container units of the width. */
const ROW_COLUMN_CQW = 22;

/** One row: each team's crest and name beside its goals. */
export function Row(props: LayoutProps) {
  const size = (team: Team) => nameSize(team.name, props.m.team(6), ROW_COLUMN_CQW);
  return (
    <div
      style={{
        width: "100%",
        display: "grid",
        "grid-template-columns": "minmax(0, 1fr) auto auto auto minmax(0, 1fr)",
        "grid-template-areas": `"title title title title title" "home-name home-goals colon away-goals away-name" "note note note note note"`,
        "align-items": "center",
        "column-gap": "4cqmin",
        "row-gap": "1cqmin",
      }}
    >
      <div style={{ "grid-area": "title", "margin-bottom": "2cqmin" }}>
        <Title state={props.state} m={props.m} />
      </div>
      <CrestAndName
        {...props}
        team={props.state.home}
        area="home-name"
        size={size(props.state.home)}
        crest={20}
      />
      <CrestAndName
        {...props}
        team={props.state.away}
        area="away-name"
        size={size(props.state.away)}
        crest={20}
      />
      <Score {...props} size={30} />
      <div style={{ "grid-area": "note", "margin-top": "1cqmin" }}>
        <PenaltyNote state={props.state} m={props.m} />
      </div>
    </div>
  );
}

/** One row: each team as a card in its club color with its crest and code, its name below. */
export function Codes(props: LayoutProps) {
  const card = (team: Team, area: string, mirrored: boolean) => {
    const { fill, ink } = clubFill(team.color, props.state.look.theme);
    return (
      <div
        style={{
          "grid-area": area,
          display: "flex",
          "flex-direction": mirrored ? "row-reverse" : "row",
          "align-items": "center",
          "justify-content": "center",
          gap: props.m.team(2.5),
          padding: `${props.m.team(2.5)} ${props.m.team(3)}`,
          "border-radius": "1.6cqmin",
          background: fill,
          color: ink,
          overflow: "hidden",
        }}
      >
        <Crest url={team.crest} size={`min(${props.m.team(12)}, 6cqw)`} outline={ink} />
        <div
          style={{
            "font-size": `min(${props.m.team(15)}, 7cqw)`,
            "font-weight": 800,
            "line-height": 1,
            "letter-spacing": "0.02em",
            "white-space": "nowrap",
          }}
        >
          {team.code}
        </div>
      </div>
    );
  };
  const name = (team: Team, area: string): JSX.Element => (
    <div
      style={{
        "grid-area": area,
        "align-self": "start",
        "font-size": nameSize(team.name, props.m.team(3.6), ROW_COLUMN_CQW),
        "font-weight": 500,
        "line-height": 1.15,
        "text-align": "center",
        color: props.m.palette().muted,
        ...breakName,
      }}
    >
      {team.name}
    </div>
  );
  return (
    <div
      style={{
        width: "100%",
        display: "grid",
        "grid-template-columns": "minmax(0, 1fr) auto auto auto minmax(0, 1fr)",
        "grid-template-areas": `"title title title title title" "home-card home-goals colon away-goals away-card" "home-name . . . away-name" "note note note note note"`,
        "align-items": "center",
        "column-gap": "4cqmin",
        "row-gap": "1.5cqmin",
      }}
    >
      <div style={{ "grid-area": "title", "margin-bottom": "2cqmin" }}>
        <Title state={props.state} m={props.m} />
      </div>
      {card(props.state.home, "home-card", false)}
      {card(props.state.away, "away-card", true)}
      <Score {...props} size={28} />
      {name(props.state.home, "home-name")}
      {name(props.state.away, "away-name")}
      <div style={{ "grid-area": "note", "margin-top": "1cqmin" }}>
        <PenaltyNote state={props.state} m={props.m} />
      </div>
    </div>
  );
}

/** About how wide a team's half is for its name, in container units of the width. */
const HALF_CQW = 40;

/**
 * Two halves in the clubs' colors, each with its team's crest, name and goals. The clock sits on
 * top where the halves meet, the next match at the foot.
 */
export function Halves(props: LayoutProps) {
  const half = (team: Team, goals: number) => {
    const { fill, ink } = clubFill(team.color, props.state.look.theme);
    return (
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          "align-items": "center",
          "justify-content": "flex-end",
          gap: props.m.team(1.5),
          // Clear of the clock on top.
          padding: "30cqmin 4cqmin 4cqmin",
          background: fill,
          color: ink,
          "min-width": 0,
          overflow: "hidden",
        }}
      >
        <Crest url={team.crest} size={props.m.team(16)} outline={ink} />
        <div
          style={{
            "font-size": nameSize(team.name, props.m.team(5.5), HALF_CQW),
            "font-weight": 700,
            "line-height": 1.1,
            "text-align": "center",
            ...breakName,
          }}
        >
          {team.name}
        </div>
        <div style={{ "font-size": props.m.team(28), "font-weight": 800, "line-height": 0.9 }}>
          {goals}
        </div>
      </div>
    );
  };
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "grid",
        "grid-template-rows": "minmax(0, 1fr) auto",
        background: props.m.palette().bg,
        color: props.m.palette().fg,
        "font-variant-numeric": "tabular-nums",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "grid",
          "grid-template-columns": "minmax(0, 1fr) minmax(0, 1fr)",
          // A gap in the board's own color keeps two clubs of the same color apart.
          gap: "0.6cqmin",
        }}
      >
        {half(props.state.home, props.m.score().home)}
        {half(props.state.away, props.m.score().away)}
      </div>
      <div style={{ padding: "1.5cqmin 4cqmin" }}>
        <NextMatch state={props.state} m={props.m} />
      </div>
      <div
        style={{
          position: "absolute",
          top: "3cqmin",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          "flex-direction": "column",
          "align-items": "center",
          gap: "0.5cqmin",
          padding: "1cqmin 3cqmin",
          "border-radius": "1.6cqmin",
          background: props.m.palette().bg,
        }}
      >
        <Title state={props.state} m={props.m} size={3} />
        <ClockFace m={props.m} size={15} labels="below" />
        <PenaltyNote state={props.state} m={props.m} size={2.6} stacked />
      </div>
    </div>
  );
}
