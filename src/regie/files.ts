/** Opens the file dialog. Resolves with no files when it is cancelled. */
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = multiple;
    input.hidden = true;
    const done = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () => done([...(input.files ?? [])]));
    input.addEventListener("cancel", () => done([]));
    // Some browsers only open the dialog for an input that is part of the page.
    document.body.append(input);
    input.click();
  });
}

/** A kind of file the save dialog offers, e.g. `{ "application/zip": [".anzeigetafel"] }`. */
export interface FileType {
  description: string;
  accept: Record<string, string[]>;
}

type SaveFilePicker = (options: {
  suggestedName: string;
  types: FileType[];
}) => Promise<FileSystemFileHandle>;

/**
 * Saves with the browser's save dialog where there is one (Chromium), otherwise as a
 * normal download. Resolves to false when the user cancels the dialog.
 */
export async function saveFile(blob: Blob, name: string, type: FileType): Promise<boolean> {
  const showSaveFilePicker = (window as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (showSaveFilePicker) {
    try {
      const handle = await showSaveFilePicker({
        suggestedName: name,
        types: [type],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
      throw error;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
