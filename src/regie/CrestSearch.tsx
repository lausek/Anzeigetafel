import { createEffect, createSignal, For, Match, Switch } from "solid-js";
import { Button, color, Heading, Muted, radius, Row, Stack, TextButton, TextInput } from "../ui";
import { crestFromUrl, searchFupa, type CrestCandidate } from "./crests";
import { MODAL_TITLE_ID, openModal } from "./Dialog";

/** How long typing has to pause before the search starts. */
const DEBOUNCE_MS = 300;

/** Searches FuPa for the crest of a team. Resolves to the crest, or null if none was picked. */
export function searchCrest(team: string): Promise<string | null> {
  return openModal<string | null>(null, (close) => <CrestSearch team={team} onPick={close} />, 520);
}

type Search =
  { status: "idle" | "loading" | "failed" } | { status: "done"; results: CrestCandidate[] };

function CrestSearch(props: { team: string; onPick: (crest: string | null) => void }) {
  const [query, setQuery] = createSignal(props.team);
  const [search, setSearch] = createSignal<Search>({ status: "idle" });
  const [pickFailed, setPickFailed] = createSignal(false);

  createEffect(
    () => query().trim(),
    (text) => {
      if (text.length < 2) {
        setSearch({ status: "idle" });
        return;
      }
      setSearch({ status: "loading" });
      const abort = new AbortController();
      const timer = setTimeout(() => {
        searchFupa(text, abort.signal).then(
          (results) => setSearch({ status: "done", results }),
          (error: unknown) => {
            if (abort.signal.aborted) return;
            console.error(error);
            setSearch({ status: "failed" });
          },
        );
      }, DEBOUNCE_MS);
      return () => {
        clearTimeout(timer);
        abort.abort();
      };
    },
  );

  const pick = async (candidate: CrestCandidate) => {
    setPickFailed(false);
    try {
      props.onPick(await crestFromUrl(candidate.imageUrl));
    } catch (error) {
      console.error(error);
      setPickFailed(true);
    }
  };

  const results = () => {
    const current = search();
    return current.status === "done" ? current.results : [];
  };

  return (
    <Stack gap={12}>
      <Heading id={MODAL_TITLE_ID} size="medium">
        Wappen für {props.team}
      </Heading>
      <TextInput
        type="search"
        aria-label="Verein suchen"
        placeholder="Verein suchen"
        value={query()}
        onInput={(e) => setQuery(e.currentTarget.value)}
        autofocus
      />
      <div style={{ height: "min(50vh, 360px)", "overflow-y": "auto" }}>
        <Switch>
          <Match when={search().status === "idle"}>
            <Muted>Gib mindestens zwei Buchstaben ein.</Muted>
          </Match>
          <Match when={search().status === "loading"}>
            <Muted>Suche …</Muted>
          </Match>
          <Match when={search().status === "failed"}>
            <Muted>FuPa ist gerade nicht erreichbar. Du kannst das Wappen auch hochladen.</Muted>
          </Match>
          <Match when={results().length === 0}>
            <Muted>Kein Verein mit Wappen gefunden. Versuche einen kürzeren Namen.</Muted>
          </Match>
          <Match when={results().length > 0}>
            <Stack gap={2}>
              <For each={results()}>
                {(candidate) => <CandidateItem candidate={candidate} onPick={pick} />}
              </For>
            </Stack>
          </Match>
        </Switch>
      </div>
      <Row style={{ "justify-content": "space-between" }}>
        <Muted>
          {pickFailed() ? "Das Wappen ließ sich nicht laden." : "Wappen und Vereine von FuPa"}
        </Muted>
        <Button variant="ghost" onClick={() => props.onPick(null)}>
          Abbrechen
        </Button>
      </Row>
    </Stack>
  );
}

function CandidateItem(props: { candidate: CrestCandidate; onPick: (c: CrestCandidate) => void }) {
  return (
    <TextButton
      onClick={() => props.onPick(props.candidate)}
      style={{
        display: "flex",
        "align-items": "center",
        gap: "12px",
        padding: "6px 8px",
        "border-radius": radius.small,
        "text-align": "left",
      }}
    >
      <img
        src={props.candidate.thumbnailUrl}
        alt=""
        style={{ width: "40px", height: "40px", "object-fit": "contain", "flex-shrink": 0 }}
      />
      <span style={{ display: "flex", "flex-direction": "column" }}>
        <span>{props.candidate.name}</span>
        <span style={{ color: color.muted, "font-size": "13px" }}>{props.candidate.place}</span>
      </span>
    </TextButton>
  );
}
