/**
 * Club crests: team name to image, as a PNG data URL. A string travels to the Anzeigetafel and
 * into the browser's storage as it is, and renders straight in an `<img>`.
 */
export type Crests = Record<string, string>;

/** Crests are scaled down to fit this size. FuPa serves them up to 200x200. */
const CREST_SIZE = 200;

/** Images are scaled down to fit this size before their background is cut away. */
const SCAN_SIZE = 4 * CREST_SIZE;

/** A club or team found on FuPa. */
export interface CrestCandidate {
  name: string;
  /** Where the club plays, e.g. "Mittelhessen · Biedenkopf". */
  place: string;
  thumbnailUrl: string;
  imageUrl: string;
}

interface FupaResult {
  name: string;
  score: number;
  image?: { path: string };
  region?: { name: string } | null;
  district?: { name: string } | null;
}

const FUPA_SEARCH = "https://search.fupa.net/v2/query";

/** FuPa's crest for clubs that have none, which is no crest to us. */
const FUPA_PLACEHOLDER = "/club/cIvXzXdhOfRP/";

/** The season FuPa appends to a team's name, e.g. "TSV Kirchhain Herren 26/27". */
const SEASON = / (\d{2})\/\d{2}$/;

/**
 * Searches FuPa for clubs and teams. FuPa has no documented API: this is the search its own site
 * uses. It allows calls from any origin, and so do its images.
 *
 * Teams are searched too, as a team can have a crest its club lacks, e.g. one of a
 * Spielgemeinschaft. They are searched apart from the clubs, as FuPa returns at most 20 results
 * and the seasons of one team would crowd out the other clubs.
 */
export async function searchFupa(query: string, signal: AbortSignal): Promise<CrestCandidate[]> {
  const [clubs, teams] = await Promise.all([
    fupaQuery(query, "club", signal),
    fupaQuery(query, "teamseason", signal),
  ]);
  const results = [...clubs, ...latestSeasons(teams)].sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  return results.flatMap((result) => {
    const path = result.image?.path;
    if (!path || path.includes(FUPA_PLACEHOLDER) || seen.has(path)) return [];
    seen.add(path);
    return [
      {
        name: result.name.replace(SEASON, ""),
        place: [result.region?.name, result.district?.name].filter(Boolean).join(" · "),
        thumbnailUrl: `${path}64x64.png`,
        imageUrl: `${path}${CREST_SIZE}x${CREST_SIZE}.png`,
      },
    ];
  });
}

async function fupaQuery(query: string, type: string, signal: AbortSignal): Promise<FupaResult[]> {
  const response = await fetch(`${FUPA_SEARCH}?${new URLSearchParams({ q: query, type })}`, {
    signal,
  });
  if (!response.ok) throw new Error(`FuPa antwortete mit ${response.status}.`);
  return response.json();
}

/**
 * Only the latest season of each team, whose crest is the current one. Teams of the same name in
 * different regions or districts are different clubs' teams and stay apart.
 */
function latestSeasons(teams: FupaResult[]): FupaResult[] {
  const latest = new Map<string, FupaResult>();
  for (const team of teams) {
    const key = [team.name.replace(SEASON, ""), team.region?.name, team.district?.name].join("|");
    const current = latest.get(key);
    if (!current || seasonOf(team) > seasonOf(current)) latest.set(key, team);
  }
  return [...latest.values()];
}

/** The year a team's season starts in, e.g. 2026 for "26/27". */
function seasonOf(team: FupaResult): number {
  const match = SEASON.exec(team.name);
  if (!match) return 0;
  const year = Number(match[1]);
  // FuPa's seasons reach back into the 20th century.
  return year < 70 ? 2000 + year : 1900 + year;
}

/** The crest of FuPa's best match for a team, or null if FuPa has none. */
export async function bestFupaCrest(team: string, signal: AbortSignal): Promise<string | null> {
  const [best] = await searchFupa(team, signal);
  return best ? crestFromUrl(best.imageUrl) : null;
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
 * Loads a crest, e.g. from FuPa. A white background around it turns transparent and is cut
 * away. It is scaled down to fit `CREST_SIZE` and encoded as PNG, so a large photo doesn't bloat
 * the project and every message to the Anzeigetafel.
 */
export async function crestFromUrl(url: string): Promise<string> {
  const image = new Image();
  // Without it, the canvas counts FuPa's image as foreign and refuses to export it.
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const width = image.naturalWidth || CREST_SIZE;
  const height = image.naturalHeight || CREST_SIZE;
  // Large photos are scaled down first, as finding the background looks at every pixel.
  const prescale = Math.min(1, SCAN_SIZE / Math.max(width, height));
  const source = drawOnCanvas(image, Math.round(width * prescale), Math.round(height * prescale));
  const box = cutOutBackground(source);
  const scale = Math.min(1, CREST_SIZE / Math.max(box.width, box.height));
  const crest = drawOnCanvas(
    source.canvas,
    Math.round(box.width * scale),
    Math.round(box.height * scale),
    box,
  );
  return crest.canvas.toDataURL("image/png");
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Draws an image, or the `from` part of it, onto a new canvas of the given size. */
function drawOnCanvas(
  image: CanvasImageSource,
  width: number,
  height: number,
  from?: Box,
): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Der Browser kann keine Bilder umrechnen.");
  if (from) {
    context.drawImage(image, from.x, from.y, from.width, from.height, 0, 0, width, height);
  } else {
    context.drawImage(image, 0, 0, width, height);
  }
  return context;
}

/** Below this alpha a pixel counts as transparent. */
const TRANSPARENT = 16;

/** From this value on in every channel a pixel counts as white. */
const WHITE = 225;

/**
 * How many pixels into the crest its edge is unmixed from the white background. Crests from FuPa
 * are compressed as JPEG, which blurs their edge and scatters faint blots into the white.
 */
const FRINGE = 3;

/** Below this opacity an unmixed pixel of the fringe is noise and turns transparent. */
const NOISE = 0.25;

/**
 * Makes a white or transparent background transparent and returns the part of the image that is
 * left. The background is what reaches the image's edge: white inside the crest stays, as the
 * crest's outline encloses it.
 *
 * White only counts as background where it reaches the edge itself. A crest that already has a
 * transparent background keeps a white outline or body that touches it, as the fill never
 * crosses from transparent pixels into white ones.
 *
 * Where the crest meets a white background, its edge is blended into the white, which would show
 * as a pale halo on the board. There each pixel counts as a mix of the crest's color and white:
 * the white is taken out and becomes transparency.
 */
function cutOutBackground(context: CanvasRenderingContext2D): Box {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  const channel = (pixel: number, offset: number) => data[pixel * 4 + offset] ?? 0;
  const isTransparent = (pixel: number) => channel(pixel, 3) < TRANSPARENT;
  const isWhite = (pixel: number) =>
    !isTransparent(pixel) &&
    Math.min(channel(pixel, 0), channel(pixel, 1), channel(pixel, 2)) >= WHITE;

  // A flood fill from the edges, with a stack, as recursion would overflow on large images.
  const visited = new Uint8Array(width * height);
  const whiteBackground = new Uint8Array(width * height);
  const pending: number[] = [];
  const visit = (x: number, y: number, throughWhite: boolean) => {
    const pixel = y * width + x;
    if (visited[pixel]) return;
    if (!isTransparent(pixel) && !(throughWhite && isWhite(pixel))) return;
    visited[pixel] = 1;
    pending.push(pixel);
  };
  for (let x = 0; x < width; x++) {
    visit(x, 0, true);
    visit(x, height - 1, true);
  }
  for (let y = 0; y < height; y++) {
    visit(0, y, true);
    visit(width - 1, y, true);
  }
  for (let pixel = pending.pop(); pixel !== undefined; pixel = pending.pop()) {
    // Only white spreads into white, so transparent pixels never lead into the crest.
    const throughWhite = isWhite(pixel);
    whiteBackground[pixel] = throughWhite ? 1 : 0;
    data[pixel * 4 + 3] = 0;
    const x = pixel % width;
    const y = (pixel - x) / width;
    if (x > 0) visit(x - 1, y, throughWhite);
    if (x < width - 1) visit(x + 1, y, throughWhite);
    if (y > 0) visit(x, y - 1, throughWhite);
    if (y < height - 1) visit(x, y + 1, throughWhite);
  }
  unmixFringe(data, width, height, whiteBackground);

  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (channel(y * width + x, 3) < TRANSPARENT) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  // An image of nothing but background stays as it is.
  if (right < 0) return { x: 0, y: 0, width, height };
  context.putImageData(image, 0, 0);
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/**
 * A fringe pixel is part of the blend into the white only if it is lighter than its more inward
 * neighbour by at least this opacity, so compression noise on a solid edge does not count.
 */
const RAMP = 0.1;

/**
 * Below this opacity a group of fringe pixels that reaches no other part of the crest is a blot of
 * compression noise in the white. JPEG leaves such blots at up to about 30 % opacity.
 */
const SPECK = 0.4;

/**
 * Takes the white out of the pixels up to `FRINGE` pixels away from the white background. A pixel
 * is read as the most opaque color that, laid over white, gives it: (255, 255, 205) is pure yellow
 * at 20 % opacity. Only the blend is unmixed: a pixel lighter than its more inward neighbour. A
 * solid pale or mid-tone edge stays as it is, and so does a dark outline, which is opaque already
 * and ends the fringe. Faint specks that lie wholly within the fringe and never reach the crest are
 * compression noise and turn transparent.
 */
function unmixFringe(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  whiteBackground: Uint8Array,
): void {
  const size = width * height;
  const opacity = new Float32Array(size);
  for (let pixel = 0; pixel < size; pixel++) {
    const i = pixel * 4;
    opacity[pixel] = (255 - Math.min(data[i]!, data[i + 1]!, data[i + 2]!)) / 255;
  }
  const isCrest = (pixel: number) => !whiteBackground[pixel] && data[pixel * 4 + 3] !== 0;
  const neighbours = (pixel: number): number[] => {
    const x = pixel % width;
    const y = (pixel - x) / width;
    const result: number[] = [];
    if (x > 0) result.push(pixel - 1);
    if (x < width - 1) result.push(pixel + 1);
    if (y > 0) result.push(pixel - width);
    if (y < height - 1) result.push(pixel + width);
    return result;
  };

  // A breadth-first walk from the white background into the crest, to know each pixel's distance.
  // It stops at (nearly) opaque pixels, so the white inside a thin outline is not reached.
  const distance = new Uint8Array(size);
  const queue: number[] = [];
  for (let pixel = 0; pixel < size; pixel++) {
    if (whiteBackground[pixel]) queue.push(pixel);
  }
  for (let head = 0; head < queue.length; head++) {
    const pixel = queue[head]!;
    if ((distance[pixel] ?? 0) >= FRINGE || opacity[pixel]! >= 1 - NOISE) continue;
    for (const next of neighbours(pixel)) {
      if (!isCrest(next) || distance[next]) continue;
      distance[next] = (distance[pixel] ?? 0) + 1;
      queue.push(next);
    }
  }

  // Islands of faint pixels in the white that touch no part of the crest: neither a pixel at least
  // `SPECK` opaque nor one beyond the fringe, so a pale part of the crest standing apart stays.
  const island = new Uint8Array(size);
  const isFaint = (pixel: number) => isCrest(pixel) && opacity[pixel]! < SPECK;
  for (let seed = 0; seed < size; seed++) {
    if (!distance[seed] || island[seed] || !isFaint(seed)) continue;
    const members = [seed];
    island[seed] = 1;
    let reachesCrest = false;
    for (let head = 0; head < members.length; head++) {
      for (const next of neighbours(members[head]!)) {
        if (!isCrest(next)) continue;
        if (!isFaint(next) || !distance[next]) reachesCrest = true;
        else if (!island[next]) {
          island[next] = 1;
          members.push(next);
        }
      }
    }
    if (!reachesCrest) for (const pixel of members) data[pixel * 4 + 3] = 0;
  }

  // Decide on the original pixels first, as unmixing changes the neighbours compared against.
  const blended: number[] = [];
  for (let pixel = 0; pixel < size; pixel++) {
    if (!distance[pixel] || !isCrest(pixel)) continue;
    const inward = neighbours(pixel).filter(
      (next) => isCrest(next) && (!distance[next] || distance[next]! > distance[pixel]!),
    );
    if (inward.some((next) => opacity[pixel]! <= opacity[next]! - RAMP)) blended.push(pixel);
  }

  for (const pixel of blended) {
    const i = pixel * 4;
    const alpha = opacity[pixel]!;
    if (alpha < NOISE) {
      data[i + 3] = 0;
      continue;
    }
    const unmix = (value: number) => 255 - (255 - value) / alpha;
    data[i] = unmix(data[i]!);
    data[i + 1] = unmix(data[i + 1]!);
    data[i + 2] = unmix(data[i + 2]!);
    data[i + 3] = data[i + 3]! * alpha;
  }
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

/** The crest of a team, if it has one. */
export function crestOf(crests: Crests, team: string): string | null {
  return crests[team.trim()] ?? null;
}

/** Crests are scaled down to this size to find their color: enough for its areas, and fast. */
const COLOR_SCAN_SIZE = 64;

/** Below this alpha a pixel is left out of the color: the crest's edge is blended. */
const OPAQUE = 200;

/** Pixels whose channels differ by less than this are grey, white or black: no club color. */
const MIN_CHROMA = 48;

/** The club color needs at least this share of the crest's pixels. */
const MIN_SHARE = 0.04;

/**
 * The club's color, read from its crest on this machine: the most common color that is neither
 * white, black nor grey, as `#rrggbb`. Null for a crest of only those, like a black and white one.
 *
 * Similar colors count together, so the shades of one area, like a gradient or the blur of its
 * edge, add up to one color, whose average is the result.
 */
export async function crestColor(crest: string): Promise<string | null> {
  const image = new Image();
  image.src = crest;
  await image.decode();
  const scale = COLOR_SCAN_SIZE / Math.max(image.naturalWidth, image.naturalHeight, 1);
  const { data, width, height } = drawOnCanvas(
    image,
    Math.round(image.naturalWidth * scale),
    Math.round(image.naturalHeight * scale),
  ).getImageData(0, 0, COLOR_SCAN_SIZE, COLOR_SCAN_SIZE);

  const bins = new Map<number, { count: number; r: number; g: number; b: number }>();
  let opaque = 0;
  for (let pixel = 0; pixel < width * height; pixel++) {
    const [r, g, b, a] = [
      data[pixel * 4]!,
      data[pixel * 4 + 1]!,
      data[pixel * 4 + 2]!,
      data[pixel * 4 + 3]!,
    ];
    if (a < OPAQUE) continue;
    opaque++;
    if (Math.max(r, g, b) - Math.min(r, g, b) < MIN_CHROMA) continue;
    // 8 steps per channel.
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bin.count++;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bins.set(key, bin);
  }
  let best: { count: number; r: number; g: number; b: number } | undefined;
  for (const bin of bins.values()) if (!best || bin.count > best.count) best = bin;
  if (!best || best.count < opaque * MIN_SHARE) return null;
  const hex = (sum: number) =>
    Math.round(sum / best.count)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}
