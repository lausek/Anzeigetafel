import { createEffect, createSignal, For, Match, Show, Switch } from "solid-js";
import {
  Button,
  color,
  Heading,
  Muted,
  radius,
  Row,
  Stack,
  TextButton,
  TextInput,
  Warning,
} from "../../ui";
import { crestFromFile, crestFromUrl, searchFupa, type CrestCandidate } from "../crests";
import { MODAL_TITLE_ID, openModal } from "./Dialog";
import { pickFiles } from "../files";

/** How long typing has to pause before the search starts. */
const DEBOUNCE_MS = 300;

/** What the user chose for a team's crest: a new one, or none (`crest` null). */
export type CrestChoice = { crest: string | null };

/**
 * Everything about the crest of a team: search it on FuPa, upload an image, or remove it.
 * Resolves to the choice, or undefined if the user cancelled.
 */
export function editCrest(team: string, hasCrest: boolean): Promise<CrestChoice | undefined> {
  return openModal<CrestChoice | undefined>(
    undefined,
    (close) => <CrestSearch team={team} hasCrest={hasCrest} onChoose={close} />,
    520,
  );
}

type Search =
  { status: "idle" | "loading" | "failed" } | { status: "done"; results: CrestCandidate[] };

function CrestSearch(props: {
  team: string;
  hasCrest: boolean;
  onChoose: (choice: CrestChoice | undefined) => void;
}) {
  const [query, setQuery] = createSignal(props.team);
  const [search, setSearch] = createSignal<Search>({ status: "idle" });
  /** Why the last crest the user picked or uploaded could not be read. */
  const [failure, setFailure] = createSignal<string | null>(null);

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
    setFailure(null);
    try {
      props.onChoose({ crest: await crestFromUrl(candidate.imageUrl) });
    } catch (error) {
      console.error(error);
      setFailure("Das Wappen ließ sich nicht laden.");
    }
  };

  const upload = async () => {
    const [file] = await pickFiles("image/*");
    if (!file) return;
    setFailure(null);
    try {
      props.onChoose({ crest: await crestFromFile(file) });
    } catch (error) {
      console.error(error);
      setFailure(`${file.name} ist kein Bild, das der Browser lesen kann.`);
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
      <Show
        when={failure()}
        fallback={<Muted>Wappen und Vereine von FuPa. Oder lade ein eigenes Bild hoch.</Muted>}
      >
        {(message) => <Warning>{message()}</Warning>}
      </Show>
      <Row>
        <Button variant="ghost" onClick={upload}>
          Bild hochladen
        </Button>
        <Show when={props.hasCrest}>
          <Button variant="ghost" onClick={() => props.onChoose({ crest: null })}>
            Wappen entfernen
          </Button>
        </Show>
        <Button
          variant="ghost"
          style={{ "margin-left": "auto" }}
          onClick={() => props.onChoose(undefined)}
        >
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
