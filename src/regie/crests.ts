/**
 * Club crests: team name to image, as a PNG data URL. A string travels to the Anzeigetafel and
 * into the browser's storage as it is, and renders straight in an `<img>`.
 */
export type Crests = Record<string, string>;

/** Crests are scaled down to fit this size. FuPa serves them up to 200x200. */
const CREST_SIZE = 200;

/** A club found on FuPa. */
export interface CrestCandidate {
  name: string;
  /** Where the club plays, e.g. "Mittelhessen · Biedenkopf". */
  place: string;
  thumbnailUrl: string;
  imageUrl: string;
}

interface FupaClub {
  name: string;
  image?: { path: string };
  region?: { name: string } | null;
  district?: { name: string } | null;
}

const FUPA_SEARCH = "https://search.fupa.net/v2/query";

/** FuPa's crest for clubs that have none, which is no crest to us. */
const FUPA_PLACEHOLDER = "/club/cIvXzXdhOfRP/";

/**
 * Searches FuPa for clubs. FuPa has no documented API: this is the search its own site uses.
 * It allows calls from any origin, and so do its images.
 */
export async function searchFupa(query: string, signal: AbortSignal): Promise<CrestCandidate[]> {
  const url = `${FUPA_SEARCH}?${new URLSearchParams({ q: query, type: "club" })}`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`FuPa antwortete mit ${response.status}.`);
  const clubs: FupaClub[] = await response.json();
  return clubs.flatMap((club) => {
    const path = club.image?.path;
    if (!path || path.includes(FUPA_PLACEHOLDER)) return [];
    const place = [club.region?.name, club.district?.name].filter(Boolean).join(" · ");
    return [
      {
        name: club.name,
        place,
        thumbnailUrl: `${path}64x64.png`,
        imageUrl: `${path}${CREST_SIZE}x${CREST_SIZE}.png`,
      },
    ];
  });
}

/** Reads a crest from an image file the user picked. */
export async function crestFromFile(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    return await crestFromUrl(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Loads a crest, e.g. from FuPa. It is scaled down to fit `CREST_SIZE` and encoded as PNG, so
 * a large photo doesn't bloat the project and every message to the Anzeigetafel.
 */
export async function crestFromUrl(url: string): Promise<string> {
  const image = new Image();
  // Without it, the canvas counts FuPa's image as foreign and refuses to export it.
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const width = image.naturalWidth || CREST_SIZE;
  const height = image.naturalHeight || CREST_SIZE;
  const scale = Math.min(1, CREST_SIZE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Der Browser kann keine Bilder umrechnen.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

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

/** The teams of a plan, each once, in the order they first play. */
export function teamsOf(plan: readonly { home: string; away: string }[]): string[] {
  const names = plan.flatMap((match) => [match.home, match.away]).map((name) => name.trim());
  return [...new Set(names.filter((name) => name !== ""))];
}

/** The crest of a team, if it has one. */
export function crestOf(crests: Crests, team: string): string | null {
  return crests[team.trim()] ?? null;
}
