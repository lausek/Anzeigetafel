import { parseRef, type TeamRef } from "./references";

/**
 * Short codes for teams, like "FCB" for FC Bayern or "KIR" for TSV Kirchhain, made from the names
 * alone so they work offline. Each team gets a different one.
 *
 * A club with a type of two letters is known by the type and its main word's initial, as is usual:
 * FC Bayern FCB, SV Werder Bremen SVW, SV Babelsberg SVB. Longer types, like TSV or SpVgg, are
 * rarely part of a club's short name, so those clubs, and clubs without a type, take their main
 * word's first three letters: TSV Kirchhain KIR.
 *
 * Where two clubs would get the same code, both give it up for their next choice: FC Bayern and FC
 * Basel become BAY and BAS, TSV Kirchhain and FSV Kirchhain TKI and FKI. A second team, like
 * "Kirchhain II", carries its number: KI2.
 *
 * `fixed` holds codes typed in by hand. They win, and no other team gets one of them.
 */
export function teamCodes(
  names: readonly string[],
  fixed: Readonly<Record<string, string>> = {},
): Map<string, string> {
  const codes = new Map<string, string>();
  const taken = new Set<string>();
  for (const name of names) {
    const code = fixed[name];
    if (code) {
      codes.set(name, code);
      taken.add(code);
    }
  }
  const open = [...new Set(names)].filter((name) => !codes.has(name));
  const candidates = new Map(open.map((name) => [name, candidatesOf(name)]));

  // A team keeps its first choice if no other team wants it too.
  const firstChoices = open.map((name) => candidates.get(name)![0]!);
  const wanted = (code: string) => firstChoices.filter((c) => c === code).length;
  const clashing: string[] = [];
  for (const name of open) {
    const first = candidates.get(name)![0]!;
    if (wanted(first) === 1 && !taken.has(first)) {
      codes.set(name, first);
      taken.add(first);
    } else {
      clashing.push(name);
    }
  }
  // The others all give up their first choice, so no team of a clash is preferred, and take
  // their next free one.
  for (const name of clashing) {
    const list = candidates.get(name)!;
    const code = list.slice(1).find((c) => !taken.has(c) && !firstChoices.includes(c));
    const free = code ?? numbered(list[0]!, taken);
    codes.set(name, free);
    taken.add(free);
  }
  return codes;
}

/**
 * The code for a reference that is not decided yet, like "1A" for "1. Gruppe A" or "SH1" for
 * "Sieger Halbfinale 1", or null for a team's name.
 */
export function refCode(name: string): string | null {
  const ref = parseRef(name);
  return ref ? codeOfRef(ref) : null;
}

function codeOfRef(ref: TeamRef): string {
  if (ref.kind === "place") return `${ref.place}${letters(ref.group ?? "").slice(0, 1)}` || "?";
  return `${ref.kind === "winner" ? "S" : "V"}${matchCode(ref.match)}`.slice(0, 4);
}

/**
 * The code for a named match: its initial and number, e.g. "H1" for "Halbfinale 1" or "S3" for
 * "Spiel um Platz 3". The codes of its winner and loser build on it, like "SH1".
 */
export function matchCode(name: string): string {
  const words = name.trim().split(/\s+/);
  const initial = letters(words[0] ?? "").slice(0, 1);
  const number = words.find((word) => /^\d+$/.test(word)) ?? "";
  return `${initial}${number}`.slice(0, 3);
}

/** The club types that start or end so many names that they tell no club apart. */
const CLUB_TYPES = new Set(
  "asv atsv bsc bsg bv djk esv fc ffc fk fsg fsv fv jfg jfv jsg ksv mtv psv rsv sc sf sfr sg sgm sk spg spvg spvgg ssc ssg ssv stv sus sv tb tg tsc tsg tsv tura tus tv usv vfb vfl vfr".split(
    " ",
  ),
);

/** A team's number at its end, like the 2 of "Kirchhain II" or "Kirchhain 2". */
const TEAM_NUMBER: Record<string, string> = {
  ii: "2",
  iii: "3",
  iv: "4",
  "2": "2",
  "3": "3",
  "4": "4",
};

/** The codes a name could get, the best first. Every one has three characters. */
function candidatesOf(name: string): string[] {
  const words = name.split(/[\s\-/]+/).filter(Boolean);
  const isType = (word: string) => CLUB_TYPES.has(word.toLowerCase().replace(/\./g, ""));
  const last = words.at(-1)?.toLowerCase() ?? "";
  const number = words.length > 1 ? TEAM_NUMBER[last] : undefined;
  if (number) words.pop();

  const type = letters(words.find(isType) ?? "");
  // Years, like the 1912 of "TSV Blau-Weiß 1912", and "e.V." tell no club apart either.
  const content = words
    .filter((word) => !isType(word) && !/^e\.?v\.?$/i.test(word))
    .map(letters)
    .filter(Boolean);
  // A main word too short for a code, like the "St." of "FC St. Pauli", takes the next word in:
  // STP.
  const joined = content.length > 1 && content[0]!.length < 3;
  while (content.length > 1 && content[0]!.length < 3) {
    content.splice(0, 2, content[0]! + content[1]!);
  }
  const main = content[0] ?? (type || letters(name) || "X");
  const rest = content.slice(1);

  const list: string[] = [];
  const add = (code: string, length = 3) => {
    if (code.length === length && !list.includes(code)) list.push(code);
  };
  // The usual short name of a club with a two letter type, like FCB. Not for a name that is
  // nothing but its type, like "SV", nor for a main word that starts with an abbreviation, whose
  // initial says little: FC St. Pauli is STP, not FCS.
  const shortType = type.length === 2 && content.length > 0 && !joined;
  if (number) {
    // Two letters and the team's number.
    if (shortType) add(type[0] + main[0] + number);
    add(main.slice(0, 2) + number);
    if (type) add(type[0] + main[0] + number);
    if (rest[0]) add(main[0] + rest[0][0] + number);
    for (let i = 2; i < main.length; i++) add(main[0] + main[i] + number);
    return list.length > 0 ? list : [(main + "XX").slice(0, 2) + number];
  }
  if (shortType) add(type + main[0]);
  add(main.slice(0, 3));
  // A main word too short for three letters, like the "SV" of a name that is nothing else, stays
  // as it is.
  if (main.length < 3) add(main, main.length);
  if (type) add(type[0] + main.slice(0, 2));
  if (rest[0]) add(main[0] + rest[0][0] + (rest[1]?.[0] ?? rest[0][1] ?? ""));
  // Then the main word's first letter with two others of it, consonants first, as they carry
  // more of a word's sound: KRC, KRH, ...
  const later = [...main.slice(1)].map((char, i) => ({ char, i: i + 1 }));
  const ordered = [...later.filter(({ char }) => !VOWELS.has(char)), ...later];
  for (const a of ordered) {
    for (const b of ordered) if (b.i > a.i) add(main[0] + a.char + b.char);
  }
  return list.length > 0 ? list : [(main + "XXX").slice(0, 3)];
}

const VOWELS = new Set([..."AEIOUÄÖÜY"]);

/** The letters of a word, in capitals. "ß" becomes "SS", as in German capitals. */
function letters(word: string): string {
  return word.toLocaleUpperCase("de").replace(/[^A-ZÄÖÜ]/g, "");
}

/** The first of the code's first two letters with a number that is still free, e.g. KI1. */
function numbered(code: string, taken: Set<string>): string {
  for (let n = 1; ; n++) {
    const candidate = code.slice(0, 3 - String(n).length) + n;
    if (!taken.has(candidate)) return candidate;
  }
}
