import { For } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Button, color, Heading, Muted, Page, Panel, Row, Warning } from "../../ui";

interface BrowserApi {
  name: string;
  purpose: string;
  required: boolean;
  isAvailable: () => boolean;
}

const APIS: BrowserApi[] = [
  {
    name: "IndexedDB",
    purpose: "speichert das Projekt im Browser",
    required: true,
    isAvailable: () => typeof indexedDB !== "undefined",
  },
  {
    name: "BroadcastChannel",
    purpose: "verbindet Regie und Anzeigetafel",
    required: true,
    isAvailable: () => typeof BroadcastChannel !== "undefined",
  },
  {
    name: "Audio",
    purpose: "spielt die Töne",
    required: true,
    isAvailable: () => typeof Audio !== "undefined",
  },
  {
    name: "Blob-URLs",
    purpose: "spielt die Töne des Projekts und speichert es als Datei",
    required: true,
    isAvailable: () => typeof URL.createObjectURL === "function",
  },
  {
    name: "showSaveFilePicker",
    purpose: "fragt beim Speichern, wo das Projekt hin soll",
    required: false,
    isAvailable: () => "showSaveFilePicker" in window,
  },
];

function status(api: BrowserApi): string {
  if (!api.isAvailable()) return api.required ? "Fehlt" : "Fehlt, es geht auch ohne";
  // This page only shows when the storage failed, even if the browser has it.
  return api.name === "IndexedDB" ? "Vorhanden, aber gesperrt" : "Vorhanden";
}

/** Shown instead of the Regie when the browser storage does not work. */
export function StorageError(props: { error: unknown }) {
  const detail = () => {
    const { error } = props;
    return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  };

  return (
    <Page
      header={
        <Heading as="h1" size="medium">
          Regie
        </Heading>
      }
    >
      <Panel
        title="Der Browser lässt die Regie nichts speichern"
        gap={14}
        style={{
          "justify-self": "center",
          "align-self": "start",
          width: "min(100%, 560px)",
          "margin-top": "8vh",
          padding: "28px",
        }}
      >
        <Muted>
          Die Regie hält das Projekt im Speicher des Browsers, damit es ein Neuladen übersteht. Auf
          diesen Speicher kommt sie gerade nicht zu, deshalb startet sie nicht.
        </Muted>
        <Warning>{detail()}</Warning>

        <Heading as="h3" size="small" style={{ "margin-top": "8px" }}>
          So klappt es meist
        </Heading>
        <ul style={{ margin: 0, "padding-left": "20px", "font-size": "14px", "line-height": 1.6 }}>
          <li>Öffne die Regie in einem normalen Fenster statt in einem privaten.</li>
          <li>Erlaube dieser Seite in den Browser-Einstellungen, Daten zu speichern.</li>
          <li>Versuche es in einem anderen, aktuellen Browser, z. B. Firefox, Chrome oder Edge.</li>
        </ul>
        <Row>
          <Button onClick={() => location.reload()}>Neu laden</Button>
        </Row>

        <Heading as="h3" size="small" style={{ "margin-top": "8px" }}>
          Was dieser Browser kann
        </Heading>
        <table style={{ "border-collapse": "collapse", "font-size": "14px" }}>
          <tbody>
            <For each={APIS}>
              {(api) => (
                <tr>
                  <Cell>{api.name}</Cell>
                  <Cell style={{ color: color.muted }}>{api.purpose}</Cell>
                  <Cell>{status(api)}</Cell>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </Panel>
    </Page>
  );
}

function Cell(props: { style?: JSX.CSSProperties; children: string }) {
  return (
    <td
      style={{
        padding: "6px 12px 6px 0",
        "border-bottom": `1px solid ${color.line}`,
        ...props.style,
      }}
    >
      {props.children}
    </td>
  );
}
