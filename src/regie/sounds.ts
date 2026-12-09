import { SOUND_KINDS, type SoundFile, type SoundKind } from "../domain/project";

const base = import.meta.env.BASE_URL;

/** Built-in sounds, used when the project brings none of that kind. */
const BUILT_IN: Record<SoundKind, string> = {
  kickoff: `${base}demo/kickoff.wav`,
  goal: `${base}demo/goal.wav`,
  ending: `${base}demo/ending.wav`,
  over: `${base}demo/over.wav`,
};

/** How loud the "ending soon" loop plays while the match is paused. */
const PAUSED_VOLUME = 0.3;

/** Object URLs of the project's sounds. */
let library = emptyLibrary();

function emptyLibrary(): Record<SoundKind, string[]> {
  return { kickoff: [], goal: [], ending: [], over: [] };
}

export function setSoundLibrary(sounds: Record<SoundKind, SoundFile[]>) {
  for (const urls of Object.values(library)) urls.forEach((url) => URL.revokeObjectURL(url));
  library = emptyLibrary();
  for (const kind of SOUND_KINDS) {
    library[kind] = sounds[kind].map((sound) => URL.createObjectURL(sound.blob));
  }
}

type Playing = { kind: SoundKind | "preview"; audio: HTMLAudioElement };

/**
 * Sounds play on two channels. The "ending soon" sound loops in the background until the match
 * is over, so a goal scored in the last minutes plays on top of it. Every other sound is a
 * one-shot on the foreground channel and replaces the one playing there.
 */
const channels: { foreground: Playing | null; ending: Playing | null } = {
  foreground: null,
  ending: null,
};

type Channel = keyof typeof channels;

function playUrl(
  channel: Channel,
  kind: Playing["kind"],
  url: string,
  options: { fallback?: string; loop?: boolean; volume?: number; onEnded?: () => void } = {},
) {
  stopChannel(channel);
  const audio = new Audio(url);
  audio.loop = options.loop ?? false;
  audio.volume = options.volume ?? 1;
  audio.addEventListener("ended", () => options.onEnded?.());
  const started: Playing = { kind, audio };
  channels[channel] = started;
  audio.play().catch((error: unknown) => {
    // Stopping a sound before it got going rejects as well, which is no failure.
    if (channels[channel] !== started) return;
    console.error(`Der Ton ${url} ließ sich nicht abspielen.`, error);
    if (options.fallback)
      playUrl(channel, kind, options.fallback, { ...options, fallback: undefined });
  });
}

function stopChannel(channel: Channel) {
  channels[channel]?.audio.pause();
  channels[channel] = null;
}

/** Plays one of the project's sounds, or the built-in one if the project has none. */
function playKind(
  channel: Channel,
  kind: SoundKind,
  options: { loop?: boolean; volume?: number } = {},
) {
  const url = pick(library[kind]);
  // A configured sound the browser cannot play falls back to the built-in one.
  if (url) playUrl(channel, kind, url, { ...options, fallback: BUILT_IN[kind] });
  else playUrl(channel, kind, BUILT_IN[kind], options);
}

/** Plays a built-in sound, to listen to it while setting up the project. */
export function previewBuiltIn(kind: SoundKind) {
  playUrl("foreground", "preview", BUILT_IN[kind]);
}

function pick(urls: string[]): string | undefined {
  return urls[Math.floor(Math.random() * urls.length)];
}

/** Stops every sound, the "ending soon" loop included. */
export function stopSounds() {
  stopChannel("foreground");
  stopChannel("ending");
}

export function playKickoff() {
  playKind("foreground", "kickoff");
}

/** Loops the "ending soon" sound until the match is over or reset. */
export function playEndingSoon() {
  playKind("ending", "ending", { loop: true });
}

export function stopEndingSoon() {
  stopChannel("ending");
}

/** Turns the "ending soon" loop down while the match is paused, and up again once it resumes. */
export function setEndingSoonPaused(paused: boolean) {
  const ending = channels.ending;
  if (ending) ending.audio.volume = paused ? PAUSED_VOLUME : 1;
}

export function playGameOver() {
  playKind("foreground", "over");
}

export function playGoal() {
  playKind("foreground", "goal");
}

/** Stops the goal sound, e.g. when a goal was counted by mistake. Other sounds keep playing. */
export function stopGoal() {
  stopKind("goal");
}

/** Stops the sounds of the given kind. Other sounds keep playing. */
export function stopKind(kind: SoundKind) {
  for (const channel of ["foreground", "ending"] as const) {
    if (channels[channel]?.kind === kind) stopChannel(channel);
  }
}

/** Plays a single file, to listen to it while setting up the project. */
export function previewSound(blob: Blob) {
  const url = URL.createObjectURL(blob);
  playUrl("foreground", "preview", url, { onEnded: () => URL.revokeObjectURL(url) });
}
