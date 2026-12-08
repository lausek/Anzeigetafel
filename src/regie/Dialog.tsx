import { onSettled, Show } from "solid-js";
import { render } from "@solidjs/web";
import { ProjectFormatError } from "./project";

export interface ConfirmOptions {
  title: string;
  message?: string;
  /** The label of the button that agrees, naming what happens, e.g. "Ersetzen". */
  confirmLabel: string;
  cancelLabel?: string;
  /** For actions that throw something away: the confirm button turns red and cancel gets focus. */
  danger?: boolean;
}

export interface AlertOptions {
  title: string;
  message?: string;
}

/**
 * Asks the user to confirm an action in a modal dialog, in place of the browser's `confirm()`.
 * Resolves to true when they agree; Escape, the cancel button and a click on the backdrop
 * resolve to false.
 */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return openDialog({ ...options, cancelLabel: options.cancelLabel ?? "Abbrechen" });
}

/** Tells the user something went wrong, in place of the browser's `alert()`. */
export async function alertDialog(options: AlertOptions): Promise<void> {
  await openDialog({ ...options, confirmLabel: "OK" });
}

/** Asks before the current project is replaced by another one. */
export function confirmReplace(): Promise<boolean> {
  return confirmDialog({
    title: "Aktuelles Projekt ersetzen?",
    message: "Speichere es vorher unter „Einstellungen“ als Datei, wenn du es behalten willst.",
    confirmLabel: "Ersetzen",
    danger: true,
  });
}

/** What to tell the user when `importProject` failed. */
export function importErrorMessage(error: unknown): string {
  return error instanceof ProjectFormatError ? error.message : "Das Projekt ließ sich nicht lesen.";
}

interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Without one, the dialog only informs and has a single button. */
  cancelLabel?: string;
  danger?: boolean;
}

/** Renders the dialog outside the app, so it can be opened from anywhere. */
function openDialog(options: DialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.append(host);
    const dispose = render(
      () => (
        <Dialog
          {...options}
          onClose={(confirmed) => {
            dispose();
            host.remove();
            resolve(confirmed);
          }}
        />
      ),
      host,
    );
  });
}

function Dialog(props: DialogOptions & { onClose: (confirmed: boolean) => void }) {
  let dialog!: HTMLDialogElement;
  onSettled(() => dialog.showModal());
  return (
    <dialog
      ref={(element) => (dialog = element)}
      class="dialog"
      aria-labelledby="dialog-title"
      onClose={() => props.onClose(dialog.returnValue === "confirm")}
      onClick={(event) => {
        // A click on the dialog element itself, not its content, landed on the backdrop.
        if (event.target === dialog) dialog.close();
      }}
    >
      <form method="dialog" class="dialog__body">
        <h2 id="dialog-title" class="dialog__title">
          {props.title}
        </h2>
        {props.message && <p class="dialog__message">{props.message}</p>}
        <div class="dialog__buttons">
          <Show when={props.cancelLabel}>
            {(label) => (
              <button class="btn btn--ghost" value="cancel" autofocus={props.danger}>
                {label()}
              </button>
            )}
          </Show>
          <button
            class={["btn", props.danger ? "btn--danger" : "btn--start"]}
            value="confirm"
            autofocus={!props.danger}
          >
            {props.confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
