import { For, Show } from "solid-js";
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
} from "../../ui";
import type { Regie } from "../createRegie";
import { editCrest } from "./CrestSearch";
import { confirmDialog } from "./Dialog";

/** The teams of the tournament, their groups and their crests. The game plan is made from them. */
export function TeamsPanel(props: {
  regie: Regie;
  /** Lays out the actions and the list. A `Panel` by default. */
  frame?: Frame;
}) {
  const Frame = props.frame ?? Panel;
  const project = () => props.regie.project;
  const teams = () => props.regie.teams;
  const looks = () => props.regie.looks;
  /** Groups are opt-in: without any defined, nothing about them shows up. */
  const hasGroups = () => project().groups.length > 0;

  /** The columns of the team list, shared by its header and its rows so they line up. */
  const row = (): JSX.CSSProperties => ({
    display: "grid",
    "grid-template-columns": [
      // In pixels, as the header's smaller font would make em narrower than in the rows.
      // As wide as the header's "Wappen", which is wider than the crest.
      "56px",
      // Never narrower than a name needs, on a phone the list scrolls sideways instead.
      "minmax(140px, 1fr)",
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

  const removeGroup = async (name: string) => {
    const usage = teams().groupUsage(name);
    if (
      usage.teams + usage.matches > 0 &&
      !(await confirmDialog({
        title: `Gruppe ${name} entfernen?`,
        message: `${count(usage.teams, "Team", "Teams")} und ${count(usage.matches, "Spiel", "Spiele")} verlieren ihre Gruppe.`,
        confirmLabel: "Entfernen",
        danger: true,
      }))
    ) {
      return;
    }
    teams().removeGroup(name);
  };

  const fillLabel = () => {
    const progress = teams().crestFill();
    if (progress) return `Suche ${progress.done + 1} von ${progress.total} …`;
    return (
      <>
        Wappen aktualisieren
        <Show when={teams().crestFillUnreachable()}>
          <span style={{ color: color.ending, "margin-left": "6px" }}>✗</span>
        </Show>
      </>
    );
  };

  const chooseCrest = async (team: string) => {
    const choice = await editCrest(team, !!project().crests[team]);
    if (choice) teams().setCrest(team, choice.crest);
  };

  return (
    <Frame
      actions={
        <Row gap={16}>
          {/* The groups live in the header, so creating them does not shift the list below. */}
          <Show
            when={hasGroups()}
            fallback={
              <Button variant="ghost" onClick={() => teams().addGroup()}>
                Gruppen anlegen
              </Button>
            }
          >
            <Row gap={6}>
              <Muted>Gruppen:</Muted>
              <For each={project().groups}>
                {(name) => <GroupChip name={name} onRemove={() => removeGroup(name)} />}
              </For>
              <Button
                variant="ghost"
                size="small"
                aria-label="Gruppe hinzufügen"
                title="Gruppe hinzufügen"
                disabled={!teams().nextGroup()}
                onClick={() => teams().addGroup()}
              >
                +
              </Button>
            </Row>
          </Show>
          <Button
            variant="ghost"
            disabled={
              teams().crestFill() !== null ||
              project().teams.every((team) => project().crests[team.name])
            }
            onClick={() => teams().fillMissingCrests()}
            title={
              teams().crestFill() === null && teams().crestFillUnreachable()
                ? "FuPa ist gerade nicht erreichbar"
                : undefined
            }
          >
            {fillLabel()}
          </Button>
        </Row>
      }
    >
      <Show
        when={project().teams.length > 0}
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
          <For each={project().teams}>
            {(team) => (
              <li style={row()}>
                <CrestButton
                  team={team.name}
                  url={project().crests[team.name]}
                  onClick={() => chooseCrest(team.name)}
                />
                <TextInput
                  bare
                  aria-label="Name"
                  value={team.name}
                  onChange={(e) => {
                    const input = e.currentTarget;
                    // A name that is empty or taken keeps the previous one.
                    if (!teams().rename(team.name, input.value)) input.value = team.name;
                  }}
                />
                <TextInput
                  bare
                  aria-label={`${team.name}, Kürzel`}
                  title="Für den Aufbau „Kürzel“. Leer lassen, um es aus dem Namen zu bilden."
                  maxlength={4}
                  value={team.code ?? ""}
                  placeholder={looks().code(team.name)}
                  onChange={(e) => {
                    const input = e.currentTarget;
                    // A code that can't be one keeps the previous one.
                    if (!teams().setCode(team.name, input.value)) input.value = team.code ?? "";
                  }}
                  style={{ "text-transform": "uppercase" }}
                />
                <ClubColor
                  team={team.name}
                  picked={team.color}
                  fromCrest={looks().crestColor(team.name)}
                  onChange={(value) => teams().setColor(team.name, value)}
                />
                <Show when={hasGroups()}>
                  <Select
                    aria-label={`${team.name}, Gruppe`}
                    value={team.group ?? ""}
                    onChange={(e) => teams().setGroup(team.name, e.currentTarget.value)}
                  >
                    <option value="">–</option>
                    <For each={project().groups}>
                      {(name) => <option value={name}>{name}</option>}
                    </For>
                  </Select>
                </Show>
                <RemoveButton
                  label={`${team.name} entfernen`}
                  onClick={() => teams().remove(team.name)}
                  style={{ "justify-self": "end" }}
                />
              </li>
            )}
          </For>
        </ol>
      </Show>
      <AddTeams onAdd={(text) => teams().add(text)} />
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
