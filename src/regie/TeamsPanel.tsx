import { createSignal, For, onCleanup, Show, type Store, type StoreSetter } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  Button,
  color,
  Muted,
  Panel,
  radius,
  RemoveButton,
  Row,
  Select,
  TextButton,
  TextInput,
  type Frame,
} from "../ui";
import { bestFupaCrest } from "./crests";
import { editCrest } from "./CrestSearch";
import { confirmDialog } from "./Dialog";
import { isTeamCode, type Project } from "./project";
import type { TeamLooks } from "./teamLooks";
import { canNameTeam, type TeamEntry } from "./tournament";

/** Names for new groups, in the order they are added. */
const GROUP_NAMES = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** The teams of the tournament, their groups and their crests. The game plan is made from them. */
export function TeamsPanel(props: {
  project: Store<Project>;
  setProject: StoreSetter<Project>;
  looks: TeamLooks;
  /** Lays out the actions and the list. A `Panel` by default. */
  frame?: Frame;
}) {
  const Frame = props.frame ?? Panel;
  /** Groups are opt-in: without any defined, nothing about them shows up. */
  const hasGroups = () => props.project.groups.length > 0;
  /** The next free letter for a new group, or undefined once all are taken. */
  const nextGroup = () => GROUP_NAMES.find((name) => !props.project.groups.includes(name));
  const isTaken = (name: string) => props.project.teams.some((team) => team.name === name);

  const setCrest = (team: string, crest: string | null) =>
    props.setProject((s) => {
      if (crest) s.crests[team] = crest;
      else delete s.crests[team];
    });

  /** The columns of the team list, shared by its header and its rows so they line up. */
  const row = (): JSX.CSSProperties => ({
    display: "grid",
    "grid-template-columns": [
      // In pixels, as the header's smaller font would make em narrower than in the rows.
      // As wide as the header's "Wappen", which is wider than the crest.
      "56px",
      "minmax(0, 1fr)",
      // Kürzel and Farbe.
      "64px",
      "64px",
      hasGroups() && "80px",
      "40px",
    ]
      .filter(Boolean)
      .join(" "),
    "align-items": "center",
    gap: "10px",
  });

  /** The group with the fewest teams, for a new team, so the groups fill up evenly. */
  const emptiestGroup = (teams: readonly TeamEntry[], groups: readonly string[]) =>
    groups.reduce<string | undefined>((emptiest, group) => {
      const size = (name: string | undefined) => teams.filter((team) => team.group === name).length;
      return emptiest === undefined || size(group) < size(emptiest) ? group : emptiest;
    }, undefined);

  /** Adds the teams, one per line. Names that are taken or unusable are skipped. */
  const addTeams = (text: string) =>
    props.setProject((s) => {
      for (const line of text.split(/\r?\n/)) {
        const name = line.trim();
        if (!canNameTeam(name) || s.teams.some((team) => team.name === name)) continue;
        const group = emptiestGroup(s.teams, s.groups);
        s.teams.push(group ? { name, group } : { name });
      }
    });

  /** Renames a team, in the plan and its crest too. Returns false if the name can't be used. */
  const rename = (team: TeamEntry, text: string): boolean => {
    const name = text.trim();
    if (name === team.name) return true;
    if (!canNameTeam(name) || isTaken(name)) return false;
    const previous = team.name;
    props.setProject((s) => {
      const entry = s.teams.find((t) => t.name === previous);
      if (entry) entry.name = name;
      for (const match of s.plan) {
        if (match.home.trim() === previous) match.home = name;
        if (match.away.trim() === previous) match.away = name;
      }
      const crest = s.crests[previous];
      if (crest) {
        s.crests[name] = crest;
        delete s.crests[previous];
      }
    });
    return true;
  };

  const remove = (name: string) =>
    props.setProject((s) => {
      const index = s.teams.findIndex((team) => team.name === name);
      if (index !== -1) s.teams.splice(index, 1);
    });

  /** Sets the code typed in by hand, or clears it. Returns false if it can't be a code or another team has it. */
  const setCode = (name: string, text: string): boolean => {
    const code = text.trim().toLocaleUpperCase("de");
    if (code && !isTeamCode(code)) return false;
    if (code && props.project.teams.some((t) => t.name !== name && t.code === code)) return false;
    props.setProject((s) => {
      const team = s.teams.find((t) => t.name === name);
      if (!team) return;
      if (code) team.code = code;
      else delete team.code;
    });
    return true;
  };

  /** Sets the color picked by hand, or clears it so the crest's is used again. */
  const setColor = (name: string, value: string | null) =>
    props.setProject((s) => {
      const team = s.teams.find((t) => t.name === name);
      if (!team) return;
      if (value) team.color = value;
      else delete team.color;
    });

  const setGroup = (name: string, group: string) =>
    props.setProject((s) => {
      const team = s.teams.find((t) => t.name === name);
      if (!team) return;
      if (group) team.group = group;
      else delete team.group;
    });

  const addGroup = () => {
    const name = nextGroup();
    if (!name) return;
    const first = !hasGroups();
    props.setProject((s) => {
      s.groups.push(name);
      // With the first group, all teams start in it, rather than in no group at all.
      if (first) for (const team of s.teams) team.group = name;
    });
  };

  const removeGroup = async (name: string) => {
    const teams = props.project.teams.filter((team) => team.group === name).length;
    const matches = props.project.plan.filter((match) => match.group === name).length;
    if (
      teams + matches > 0 &&
      !(await confirmDialog({
        title: `Gruppe ${name} entfernen?`,
        message: `${count(teams, "Team", "Teams")} und ${count(matches, "Spiel", "Spiele")} verlieren ihre Gruppe.`,
        confirmLabel: "Entfernen",
        danger: true,
      }))
    ) {
      return;
    }
    props.setProject((s) => {
      s.groups.splice(s.groups.indexOf(name), 1);
      for (const team of s.teams) if (team.group === name) delete team.group;
      for (const match of s.plan) if (match.group === name) delete match.group;
    });
  };

  /** How far filling in the missing crests got, while it runs. */
  const [filling, setFilling] = createSignal<{ done: number; total: number } | null>(null);
  /** Whether the last fill reached FuPa for none of the teams. */
  const [unreachable, setUnreachable] = createSignal(false);
  const abort = new AbortController();
  onCleanup(() => abort.abort());

  /**
   * Takes FuPa's best match for every team without a crest. Teams that have one keep it, so an
   * uploaded crest or one picked by hand is never replaced.
   */
  const fillMissing = async () => {
    const missing = props.project.teams
      .map((team) => team.name)
      .filter((team) => !props.project.crests[team]);
    setUnreachable(false);
    let failed = 0;
    // One after another, so FuPa is not flooded with requests.
    for (const [index, team] of missing.entries()) {
      setFilling({ done: index, total: missing.length });
      try {
        const crest = await bestFupaCrest(team, abort.signal);
        if (abort.signal.aborted) return;
        // The user may have picked or uploaded a crest, or renamed the team, in the meantime.
        if (crest && isTaken(team) && !props.project.crests[team]) setCrest(team, crest);
      } catch (error) {
        if (abort.signal.aborted) return;
        failed++;
        console.error(`Das Wappen von ${team} ließ sich nicht von FuPa laden.`, error);
      }
    }
    setUnreachable(missing.length > 0 && failed === missing.length);
    setFilling(null);
  };

  const fillLabel = () => {
    const progress = filling();
    if (progress) return `Suche ${progress.done + 1} von ${progress.total} …`;
    return (
      <>
        Wappen aktualisieren
        <Show when={unreachable()}>
          <span style={{ color: color.ending, "margin-left": "6px" }}>✗</span>
        </Show>
      </>
    );
  };

  const chooseCrest = async (team: string) => {
    const choice = await editCrest(team, !!props.project.crests[team]);
    // The team may have been renamed or removed while the dialog was open.
    if (choice && isTaken(team)) setCrest(team, choice.crest);
  };

  return (
    <Frame
      actions={
        <Row gap={16}>
          {/* The groups live in the header, so creating them does not shift the list below. */}
          <Show
            when={hasGroups()}
            fallback={
              <Button variant="ghost" onClick={addGroup}>
                Gruppen anlegen
              </Button>
            }
          >
            <Row gap={6}>
              <Muted>Gruppen:</Muted>
              <For each={props.project.groups}>
                {(name) => <GroupChip name={name} onRemove={() => removeGroup(name)} />}
              </For>
              <Button
                variant="ghost"
                size="small"
                aria-label="Gruppe hinzufügen"
                title="Gruppe hinzufügen"
                disabled={!nextGroup()}
                onClick={addGroup}
              >
                +
              </Button>
            </Row>
          </Show>
          <Button
            variant="ghost"
            disabled={
              filling() !== null ||
              props.project.teams.every((team) => props.project.crests[team.name])
            }
            onClick={fillMissing}
            title={
              filling() === null && unreachable() ? "FuPa ist gerade nicht erreichbar" : undefined
            }
          >
            {fillLabel()}
          </Button>
        </Row>
      }
    >
      <Show
        when={props.project.teams.length > 0}
        fallback={
          <Muted>
            Noch keine Teams. Füge sie unten hinzu, auch mehrere auf einmal, ein Team pro Zeile.
            Wappen sind optional: ein Team ohne Wappen zeigt nur seinen Namen.
          </Muted>
        }
      >
        <div
          aria-hidden="true"
          style={{
            ...row(),
            "padding-bottom": "6px",
            "border-bottom": `1px solid ${color.line}`,
            color: color.muted,
            "font-size": "13px",
            "font-weight": 500,
          }}
        >
          <span style={{ "text-align": "center" }}>Wappen</span>
          {/* In line with the values, which start inside their inputs' padding. */}
          <span style={{ "padding-left": "11px" }}>Name</span>
          <span style={{ "padding-left": "11px" }}>Kürzel</span>
          <span>Farbe</span>
          <Show when={hasGroups()}>
            <span style={{ "padding-left": "11px" }}>Gruppe</span>
          </Show>
        </div>
        <ol
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "4px",
            margin: 0,
            padding: 0,
            "list-style": "none",
          }}
        >
          <For each={props.project.teams}>
            {(team) => (
              <li style={row()}>
                <CrestButton
                  team={team.name}
                  url={props.project.crests[team.name]}
                  onClick={() => chooseCrest(team.name)}
                />
                <TextInput
                  bare
                  aria-label="Name"
                  value={team.name}
                  onChange={(e) => {
                    const input = e.currentTarget;
                    // A name that is empty or taken keeps the previous one.
                    if (!rename(team, input.value)) input.value = team.name;
                  }}
                />
                <TextInput
                  bare
                  aria-label={`${team.name}, Kürzel`}
                  title="Für den Aufbau „Kürzel“. Leer lassen, um es aus dem Namen zu bilden."
                  maxlength={4}
                  value={team.code ?? ""}
                  placeholder={props.looks.code(team.name)}
                  onChange={(e) => {
                    const input = e.currentTarget;
                    // A code that can't be one keeps the previous one.
                    if (!setCode(team.name, input.value)) input.value = team.code ?? "";
                  }}
                  style={{ "text-transform": "uppercase" }}
                />
                <ClubColor
                  team={team.name}
                  picked={team.color}
                  fromCrest={props.looks.crestColor(team.name)}
                  onChange={(value) => setColor(team.name, value)}
                />
                <Show when={hasGroups()}>
                  <Select
                    aria-label={`${team.name}, Gruppe`}
                    value={team.group ?? ""}
                    onChange={(e) => setGroup(team.name, e.currentTarget.value)}
                  >
                    <option value="">–</option>
                    <For each={props.project.groups}>
                      {(name) => <option value={name}>{name}</option>}
                    </For>
                  </Select>
                </Show>
                <RemoveButton
                  label={`${team.name} entfernen`}
                  onClick={() => remove(team.name)}
                  style={{ "justify-self": "end" }}
                />
              </li>
            )}
          </For>
        </ol>
      </Show>
      <AddTeams onAdd={addTeams} />
    </Frame>
  );
}

/** A field for new teams. Pasting several lines adds a team per line. */
function AddTeams(props: { onAdd: (text: string) => void }) {
  let input!: HTMLInputElement;
  const add = () => {
    props.onAdd(input.value);
    input.value = "";
    input.focus();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      style={{ display: "flex", gap: "8px" }}
    >
      <TextInput
        ref={input}
        aria-label="Neues Team"
        placeholder="Neues Team"
        onPaste={(e) => {
          const text = e.clipboardData?.getData("text") ?? "";
          if (!/[\r\n]/.test(text.trim())) return;
          e.preventDefault();
          props.onAdd(text);
        }}
        style={{ flex: 1 }}
      />
      <Button type="submit">Hinzufügen</Button>
    </form>
  );
}

/**
 * A team's club color: the one picked by hand, else the crest's. A picked one can be reset to
 * the crest's again.
 */
function ClubColor(props: {
  team: string;
  picked: string | undefined;
  fromCrest: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <span style={{ display: "inline-flex", "align-items": "center", gap: "4px" }}>
      <input
        type="color"
        aria-label={`${props.team}, Farbe`}
        title={
          props.picked
            ? "Von Hand gewählt"
            : props.fromCrest
              ? "Aus dem Wappen"
              : "Noch keine Farbe: wähle eine oder lade ein Wappen hoch"
        }
        value={props.picked ?? props.fromCrest ?? NO_COLOR}
        onInput={(e) => props.onChange(e.currentTarget.value)}
        style={{
          width: "32px",
          height: "28px",
          padding: 0,
          // No frame: a light line around a dark color reads as a border of its own.
          border: "none",
          "border-radius": radius.small,
          background: "transparent",
          cursor: "pointer",
          // Without a color, the swatch is faint, so it does not read as a chosen grey.
          opacity: props.picked || props.fromCrest ? 1 : 0.35,
        }}
      />
      <Show when={props.picked}>
        <TextButton
          aria-label={`${props.team}, Farbe aus dem Wappen nehmen`}
          title="Farbe aus dem Wappen nehmen"
          onClick={() => props.onChange(null)}
          style={{ padding: "2px 4px" }}
        >
          ↺
        </TextButton>
      </Show>
    </span>
  );
}

/** What the color picker shows for a team without a color. */
const NO_COLOR = "#808080";

/** A team's crest, or an empty frame. A click opens the crest's search, upload and removal. */
function CrestButton(props: { team: string; url: string | undefined; onClick: () => void }) {
  const box = { width: "32px", height: "32px", display: "block" };
  return (
    <TextButton
      aria-label={`Wappen von ${props.team}`}
      title="Wappen suchen, hochladen oder entfernen"
      onClick={() => props.onClick()}
      style={{ "border-radius": radius.small, "justify-self": "center" }}
    >
      <Show when={props.url} fallback={<EmptyCrest style={box} />}>
        {(url) => <img src={url()} alt="" style={{ ...box, "object-fit": "contain" }} />}
      </Show>
    </TextButton>
  );
}

/**
 * Stands in for a crest a team has not got yet: the dashed outline of a shield with a plus, so it
 * reads as a crest to add. It takes the button's text color, so it brightens on hover too.
 */
function EmptyCrest(props: { style: JSX.CSSProperties }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" style={props.style}>
      <path
        d="M16 3 L27 7 V15 C27 22 22 27 16 29 C10 27 5 22 5 15 V7 Z"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-dasharray="3 2.5"
        stroke-linejoin="round"
      />
      <path
        d="M16 11 V21 M11 16 H21"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
      />
    </svg>
  );
}

/** A defined group, with a button to remove it. */
function GroupChip(props: { name: string; onRemove: () => void }) {
  return (
    <span
      style={{
        display: "inline-flex",
        "align-items": "center",
        gap: "8px",
        padding: "4px 10px 4px 12px",
        border: `1px solid ${color.line}`,
        "border-radius": radius.control,
        background: color.panel2,
        "font-size": "14px",
        "font-weight": 600,
      }}
    >
      {props.name}
      <TextButton
        aria-label={`Gruppe ${props.name} entfernen`}
        title={`Gruppe ${props.name} entfernen`}
        onClick={() => props.onRemove()}
      >
        ✕
      </TextButton>
    </span>
  );
}

/** "1 Team", "2 Teams", "kein Team". */
function count(n: number, one: string, many: string): string {
  if (n === 0) return `kein ${one}`;
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}
