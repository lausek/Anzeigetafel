import type { SoundFile, SoundKind } from "./project";

const base = import.meta.env.BASE_URL;

/** Built-in sounds, used when the project brings none of that kind. */
const BUILT_IN: Record<SoundKind, string> = {
  goal: `${base}demo/goal.wav`,
  ending: `${base}demo/ending.wav`,
  over: `${base}demo/over.wav`,
};

/** Object URLs of the project's sounds. */
let library: Record<SoundKind, string[]> = { goal: [], ending: [], over: [] };

export function setSoundLibrary(sounds: Record<SoundKind, SoundFile[]>) {
  for (const urls of Object.values(library)) urls.forEach((url) => URL.revokeObjectURL(url));
  library = {
    goal: sounds.goal.map((sound) => URL.createObjectURL(sound.blob)),
    ending: sounds.ending.map((sound) => URL.createObjectURL(sound.blob)),
    over: sounds.over.map((sound) => URL.createObjectURL(sound.blob)),
  };
}

type Playing = { kind: SoundKind | "preview"; stop: () => void };

/** The sound playing right now. Only one plays at a time. */
let playing: Playing | null = null;

function playUrl(
  kind: Playing["kind"],
  url: string,
  options: { fallback?: string; onEnded?: () => void } = {},
) {
  stopSounds();
  const audio = new Audio(url);
  audio.addEventListener("ended", () => options.onEnded?.());
  const started: Playing = { kind, stop: () => audio.pause() };
  playing = started;
  audio.play().catch((error: unknown) => {
    // Stopping a sound before it got going rejects as well, which is no failure.
    if (playing !== started) return;
    console.error(`Der Ton ${url} ließ sich nicht abspielen.`, error);
    if (options.fallback) playUrl(kind, options.fallback);
  });
}

/** Plays one of the project's sounds, or the built-in one if the project has none. */
function playKind(kind: SoundKind) {
  const url = pick(library[kind]);
  // A configured sound the browser cannot play falls back to the built-in one.
  if (url) playUrl(kind, url, { fallback: BUILT_IN[kind] });
  else playUrl(kind, BUILT_IN[kind]);
}

function pick(urls: string[]): string | undefined {
  return urls[Math.floor(Math.random() * urls.length)];
}

export function stopSounds() {
  playing?.stop();
  playing = null;
}

export function playEndingSoon() {
  playKind("ending");
}

export function playGameOver() {
  playKind("over");
}

export function playGoal() {
  playKind("goal");
}

/** Stops the goal sound, e.g. when a goal was counted by mistake. Other sounds keep playing. */
export function stopGoal() {
  if (playing?.kind === "goal") stopSounds();
}

/** Plays a single file, to listen to it while setting up the project. */
export function previewSound(blob: Blob) {
  const url = URL.createObjectURL(blob);
  playUrl("preview", url, { onEnded: () => URL.revokeObjectURL(url) });
}
