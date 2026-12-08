import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { Store, StoreSetter } from "solid-js";
import { Button, color, Muted, Panel, radius, Stack, TextButton } from "../ui";
import { bestFupaCrest, crestFromFile, teamsOf } from "./crests";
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

  /** How far filling in the missing crests got, while it runs. */
  const [filling, setFilling] = createSignal<{ done: number; total: number } | null>(null);
  /** What the last fill found, e.g. "5 Wappen gefunden, 2 ohne Treffer." */
  const [fillReport, setFillReport] = createSignal("");
  const abort = new AbortController();
  onCleanup(() => abort.abort());

  /**
   * Takes FuPa's best match for every team without a crest. Teams that have one keep it, so an
   * uploaded crest or one picked by hand is never replaced.
   */
  const fillMissing = async () => {
    const missing = teams().filter((team) => !props.project.crests[team]);
    let found = 0;
    let failed = 0;
    setFillReport("");
    // One after another, so FuPa is not flooded with requests.
    for (const [index, team] of missing.entries()) {
      setFilling({ done: index, total: missing.length });
      try {
        const crest = await bestFupaCrest(team, abort.signal);
        if (abort.signal.aborted) return;
        if (!crest) continue;
        setCrest(team, crest);
        found++;
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error(`Das Wappen von ${team} ließ sich nicht von FuPa laden.`, error);
        failed++;
      }
    }
    setFilling(null);
    setFillReport(fillSummary(found, missing.length - found - failed, failed));
  };

  const fillLabel = () => {
    const progress = filling();
    return progress ? `Suche ${progress.done + 1} von ${progress.total} …` : "Laden (FuPa)";
  };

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
    <Panel
      title="Wappen"
      gap={10}
      actions={
        <Button
          variant="ghost"
          disabled={filling() !== null || teams().every((team) => props.project.crests[team])}
          onClick={fillMissing}
        >
          {fillLabel()}
        </Button>
      }
    >
      <Muted>
        Optional. Ein Team ohne Wappen zeigt nur seinen Namen. „Laden (FuPa)“ nimmt für jedes Team
        ohne Wappen den besten Treffer, mit „Suchen“ wählst du einen anderen.
      </Muted>
      <Show when={fillReport()}>
        <Muted>{fillReport()}</Muted>
      </Show>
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

function fillSummary(found: number, notFound: number, failed: number): string {
  const parts = [found === 1 ? "1 Wappen gefunden" : `${found} Wappen gefunden`];
  if (notFound > 0) parts.push(`${notFound} ohne Treffer`);
  if (failed > 0) parts.push(`${failed} nicht erreichbar`);
  return `${parts.join(", ")}.`;
}
