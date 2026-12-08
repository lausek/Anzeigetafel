import { onSettled } from "solid-js";
import { render } from "@solidjs/web";

export interface ConfirmOptions {
  title: string;
  message?: string;
  /** The label of the button that agrees, naming what happens, e.g. "Ersetzen". */
  confirmLabel: string;
  cancelLabel?: string;
  /** For actions that throw something away: the confirm button turns red and cancel gets focus. */
  danger?: boolean;
}

/**
 * Asks the user to confirm an action in a modal dialog, in place of the browser's `confirm()`.
 * Resolves to true when they agree; Escape, the cancel button and a click on the backdrop
 * resolve to false.
 */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.append(host);
    const dispose = render(
      () => (
        <ConfirmDialog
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

function ConfirmDialog(props: ConfirmOptions & { onClose: (confirmed: boolean) => void }) {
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
          <button class="btn btn--ghost" value="cancel" autofocus={props.danger}>
            {props.cancelLabel ?? "Abbrechen"}
          </button>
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
