# CLAUDE.md

## Workflow

Every change follows this loop:

1. **Start fresh.** In the main checkout run `git pull --ff-only origin master`.
2. **Use a worktree.** Never implement on `master` directly. Create one under
   `.claude/worktrees/` on a new branch (e.g. `feat/<topic>`, `fix/<topic>`), and do all work there.
3. **Implement and iterate.** Keep going until:
   - the user says they are satisfied,
   - the checks pass (see below).
4. **Ship.** Push the branch and open a PR against `master` with `gh pr create`.
   Use conventional commit titles (`feat:`, `fix:`, `chore:`, …).

All changes go through a PR.

## Product

A frontend-only scoreboard for football tournaments, opened in two windows on the same machine
(concept: https://github.com/lausek/AnzeigeSoftware/issues/2):

- **Regie**: creates, imports and exports projects, runs the matches and plays the sounds.
- **Anzeigetafel**: the scoreboard on the projector. It only renders the state the Regie publishes.

A **project** is a zip saved as `.anzeigetafel` (older `.zip` files still load) with a
`manifest.json` holding the format version, the game plan (`plan.csv`, `Team1;Team2` per line, optionally `;Gruppe;Name`),
the settings (`settings.json`, including the teams with their groups and optional codes and colors, the
breaks between matches and the board's look and layout),
the sound files and the optional club crests (`crests.json` naming a PNG per team). The game plan is
suggested from the teams (a round robin per group, then, where the groups allow, semi-finals, the match for
3rd place and the final) and can then be edited and reordered by hand. A named match, like a final, is a
knockout match: it counts for no table, and after a draw the operator chooses overtime or penalties. Its teams can be references in plain
text (`1. Gruppe A`, `2. Platz`, `Sieger Halbfinale 1`) that resolve once the matches they depend on are over.
Raise the version only for changes an older Regie would read wrong.
The board has several layouts (classic, two halves in the club colors, one row, codes on cards).
Each team's code comes from its name and its color from its crest, both worked out locally so the
Regie works offline, and both can be set by hand.
The Regie always publishes the full state through a `StateTransport` (BroadcastChannel for now).
The countdown is sent as an end timestamp and the Anzeigetafel renders the clock itself.
Besides the match, the board can show a pause (slides of the next match, the tables and the matches
ahead, rotating every 10 seconds or held on one) and the winners' podium. The rotation is sent as a
start time, so the Anzeigetafel turns the slides itself.

Rely only on long-supported browser APIs. Newer ones (`showSaveFilePicker`, Window Management,
`setSinkId`, Wake Lock) are optional enhancements with a working fallback.

The only outside service is FuPa's undocumented club search (`search.fupa.net`), used to find
crests. It is optional: a found crest is copied into the project, and crests can always be uploaded.

The old VB.NET desktop app is tagged `latest-legacy`.

## Dev

Vite + TypeScript + Solid.js 2. `pnpm dev` starts the dev server; the Regie is `/`, the Anzeigetafel `/anzeigetafel.html`.

The code is split in layers, each importing only from the ones before it:

- `src/shared/`: what the Regie publishes, the transport and the board, used by both windows.
- `src/domain/`: the tournament as plain TypeScript, without Solid or the DOM: the project and
  its file format, the plan, references, standings, and the edits of teams and plan as functions
  that change a plain `Project`.
- `src/regie/*.ts`: the Regie's state and browser services. `createRegie` owns the project store
  and wires the clock, the transport and the session; `game.ts` and `*Actions.ts` are the only code
  that writes to the store.
- `src/regie/views/`: the components. They read the project and call actions; they never write to
  the store. Dialogs and every word the operator reads live here.

## Checks

| What       | Command                                                    |
| ---------- | ---------------------------------------------------------- |
| Build      | `pnpm install --frozen-lockfile && pnpm build`             |
| Types      | `pnpm exec tsc --noEmit` (`vite build` does not typecheck) |
| Formatting | `pnpm exec prettier --check .`                             |

There is no test suite yet, so the typecheck and `pnpm build` together are the gate.
