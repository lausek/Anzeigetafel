import { onSettled, Show } from "solid-js";
import { render, type JSX } from "@solidjs/web";
import { ProjectFormatError } from "../../domain/projectFile";
import { Button, color, Field, Heading, Muted, radius, Row, Stack, TextInput } from "../../ui";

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

/** Tells the user that a project could not be loaded, and why if the file is to blame. */
export async function alertLoadFailed(error: unknown): Promise<void> {
  if (!(error instanceof ProjectFormatError)) console.error(error);
  await alertDialog({
    title: "Projekt nicht geladen",
    message:
      error instanceof ProjectFormatError ? error.message : "Das Projekt ließ sich nicht lesen.",
  });
}

interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Without one, the dialog only informs and has a single button. */
  cancelLabel?: string;
  danger?: boolean;
}

function openDialog(options: DialogOptions): Promise<boolean> {
  return openModal(false, (close) => (
    <Stack gap={12}>
      <Heading id={MODAL_TITLE_ID} size="medium">
        {options.title}
      </Heading>
      {options.message && <Muted style={{ "font-size": "inherit" }}>{options.message}</Muted>}
      <Row gap={10} style={{ "justify-content": "flex-end", "margin-top": "8px" }}>
        <Show when={options.cancelLabel}>
          {(label) => (
            <Button variant="ghost" autofocus={options.danger} onClick={() => close(false)}>
              {label()}
            </Button>
          )}
        </Show>
        <Button
          variant={options.danger ? "danger" : "start"}
          autofocus={!options.danger}
          onClick={() => close(true)}
        >
          {options.confirmLabel}
        </Button>
      </Row>
    </Stack>
  ));
}

/** How long overtime lasts unless the operator says otherwise. */
const DEFAULT_OVERTIME_MINUTES = 5;

/**
 * Asks how many minutes of overtime to add, with an optional warning, e.g. that the play time is
 * not up yet. Resolves to the minutes, or null when cancelled.
 */
export function overtimeDialog(warning?: string): Promise<number | null> {
  return openModal<number | null>(null, (close) => {
    let input!: HTMLInputElement;
    const submit = () => {
      const minutes = input.valueAsNumber;
      close(Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_OVERTIME_MINUTES);
    };
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Stack gap={12}>
          <Heading id={MODAL_TITLE_ID} size="medium">
            Verlängerung
          </Heading>
          <Muted style={{ "font-size": "inherit" }}>
            {warning ? `${warning} ` : ""}Die Uhr wartet auf der Verlängerung, bis du sie startest.
            Die Tore zählen weiter.
          </Muted>
          <Field label="Länge (Min.)">
            <TextInput
              ref={input}
              type="number"
              min="1"
              max="60"
              value={DEFAULT_OVERTIME_MINUTES}
              autofocus
            />
          </Field>
          <Row gap={10} style={{ "justify-content": "flex-end", "margin-top": "8px" }}>
            <Button type="button" variant="ghost" onClick={() => close(null)}>
              Abbrechen
            </Button>
            <Button type="submit" variant="start">
              Verlängern
            </Button>
          </Row>
        </Stack>
      </form>
    );
  });
}

/** The id the modal's heading carries, so the modal is announced by its title. */
export const MODAL_TITLE_ID = "modal-title";

/**
 * Shows `content` in a modal dialog, rendered outside the app so it can be opened from anywhere.
 * Resolves to what the content passes to `close`; Escape and a click on the backdrop resolve
 * to `dismissed`.
 */
export function openModal<T>(
  dismissed: T,
  content: (close: (value: T) => void) => JSX.Element,
  width = 440,
): Promise<T> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.append(host);
    let result = dismissed;
    let dialog!: HTMLDialogElement;
    const close = (value: T) => {
      result = value;
      dialog.close();
    };
    const dispose = render(
      () => (
        <ModalFrame
          width={width}
          ref={(element) => (dialog = element)}
          onClose={() => {
            dispose();
            host.remove();
            resolve(result);
          }}
        >
          {content(close)}
        </ModalFrame>
      ),
      host,
    );
  });
}

function ModalFrame(props: {
  width: number;
  ref: (element: HTMLDialogElement) => void;
  onClose: () => void;
  children: JSX.Element;
}) {
  let dialog!: HTMLDialogElement;
  let pressedOnBackdrop = false;
  onSettled(() => dialog.showModal());
  return (
    <dialog
      ref={(element) => {
        dialog = element;
        props.ref(element);
      }}
      aria-labelledby={MODAL_TITLE_ID}
      onClose={() => props.onClose()}
      onPointerDown={(event) => {
        pressedOnBackdrop = event.target === dialog;
      }}
      onClick={(event) => {
        // The dialog has no padding and its content fills it, so a press and release on the
        // dialog element itself landed on the backdrop. Requiring both keeps a text selection
        // that ends outside the box from closing it.
        if (pressedOnBackdrop && event.target === dialog) dialog.close();
        pressedOnBackdrop = false;
      }}
      style={{
        width: `min(calc(100% - 32px), ${props.width}px)`,
        padding: "0",
        border: `1px solid ${color.line}`,
        "border-radius": radius.panel,
        background: color.panel,
        color: color.fg,
        "box-shadow": "0 24px 64px rgb(0 0 0 / 0.5)",
      }}
    >
      <div style={{ padding: "24px" }}>{props.children}</div>
    </dialog>
  );
}
