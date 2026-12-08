import { createMemo, For, Show } from "solid-js";
import type { Store, StoreSetter } from "solid-js";
import { color, Muted, Panel, radius, Stack, TextButton } from "../ui";
import { crestFromFile, teamsOf } from "./crests";
import { searchCrest } from "./CrestSearch";
import { alertDialog } from "./Dialog";
import { pickFiles } from "./files";
import type { Project } from "./project";

/** The teams of the plan with their crests, to find them on FuPa or upload them. */
export function CrestsPanel(props: { project: Store<Project>; setProject: StoreSetter<Project> }) {
  const teams = createMemo(() => teamsOf(props.project.plan));

  const setCrest = (team: string, crest: string | null) =>
    props.setProject((s) => {
      if (crest) s.crests[team] = crest;
      else delete s.crests[team];
    });

  const search = async (team: string) => {
    const crest = await searchCrest(team);
    if (crest) setCrest(team, crest);
  };

  const upload = async (team: string) => {
    const [file] = await pickFiles("image/*");
    if (!file) return;
    try {
      setCrest(team, await crestFromFile(file));
    } catch (error) {
      console.error(error);
      await alertDialog({
        title: "Wappen nicht geladen",
        message: `Die Datei ${file.name} ist kein Bild, das der Browser lesen kann.`,
      });
    }
  };

  return (
    <Panel title="Wappen" gap={10}>
      <Muted>Optional. Ein Team ohne Wappen zeigt nur seinen Namen.</Muted>
      <Show when={teams().length > 0} fallback={<Muted>Der Spielplan hat noch keine Teams.</Muted>}>
        <Stack gap={6}>
          <For each={teams()}>
            {(team) => (
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  gap: "10px",
                  "font-size": "14px",
                }}
              >
                <CrestThumbnail url={props.project.crests[team]} />
                <span
                  style={{
                    flex: 1,
                    "min-width": 0,
                    overflow: "hidden",
                    "text-overflow": "ellipsis",
                    "white-space": "nowrap",
                  }}
                >
                  {team}
                </span>
                <TextButton underline onClick={() => search(team)}>
                  Suchen
                </TextButton>
                <TextButton underline onClick={() => upload(team)}>
                  Hochladen
                </TextButton>
                <Show when={props.project.crests[team]}>
                  <TextButton underline onClick={() => setCrest(team, null)}>
                    Entfernen
                  </TextButton>
                </Show>
              </div>
            )}
          </For>
        </Stack>
      </Show>
    </Panel>
  );
}

function CrestThumbnail(props: { url: string | undefined }) {
  const box = { width: "32px", height: "32px", "flex-shrink": 0 };
  return (
    <Show
      when={props.url}
      fallback={
        <span
          style={{ ...box, border: `1px dashed ${color.line}`, "border-radius": radius.small }}
        />
      }
    >
      {(url) => <img src={url()} alt="" style={{ ...box, "object-fit": "contain" }} />}
    </Show>
  );
}
