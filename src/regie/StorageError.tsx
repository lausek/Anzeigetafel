import { For } from "solid-js";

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
    <div class="regie">
      <header class="topbar">
        <h1 class="topbar__title">Regie</h1>
      </header>
      <section class="panel failure">
        <h2 class="panel__title">Der Browser lässt die Regie nichts speichern</h2>
        <p class="muted">
          Die Regie hält das Projekt im Speicher des Browsers, damit es ein Neuladen übersteht. Auf
          diesen Speicher kommt sie gerade nicht zu, deshalb startet sie nicht.
        </p>
        <p class="message message--error">{detail()}</p>

        <h3 class="failure__title">So klappt es meist</h3>
        <ul class="failure__list">
          <li>Öffne die Regie in einem normalen Fenster statt in einem privaten.</li>
          <li>Erlaube dieser Seite in den Browser-Einstellungen, Daten zu speichern.</li>
          <li>Versuche es in einem anderen, aktuellen Browser, z. B. Firefox, Chrome oder Edge.</li>
        </ul>
        <div class="button-row">
          <button class="btn" onClick={() => location.reload()}>
            Neu laden
          </button>
        </div>

        <h3 class="failure__title">Was dieser Browser kann</h3>
        <table class="failure__apis">
          <tbody>
            <For each={APIS}>
              {(api) => (
                <tr>
                  <td>{api.name}</td>
                  <td class="muted">{api.purpose}</td>
                  <td>{status(api)}</td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </section>
    </div>
  );
}
