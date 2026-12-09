/**
 * Club crests: team name to image, as a PNG data URL. A string travels to the Anzeigetafel and
 * into the browser's storage as it is, and renders straight in an `<img>`.
 */
export type Crests = Record<string, string>;

/** The bytes of a crest, to save it as a file. */
export function crestBytes(crest: string): Uint8Array {
  const base64 = crest.slice(crest.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/** A crest from the bytes of a PNG file. */
export function crestFromBytes(bytes: Uint8Array): string {
  let binary = "";
  // In chunks, as spreading a large array into one call overflows the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

/** The crest of a team, if it has one. */
export function crestOf(crests: Crests, team: string): string | null {
  return crests[team.trim()] ?? null;
}
