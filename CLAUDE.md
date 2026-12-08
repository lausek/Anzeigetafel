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
`manifest.json` holding the format version, the game plan (`plan.csv`, `Team1;Team2` per line, optionally `;Gruppe`),
the settings (`settings.json`, including the teams and their groups and the breaks between matches),
the sound files and the optional club crests (`crests.json` naming a PNG per team). The game plan is
suggested from the teams (a round robin per group) and can then be edited and reordered by hand.
Raise the version only for changes an older Regie would read wrong.
The Regie always publishes the full state through a `StateTransport` (BroadcastChannel for now).
The countdown is sent as an end timestamp and the Anzeigetafel renders the clock itself.

Rely only on long-supported browser APIs. Newer ones (`showSaveFilePicker`, Window Management,
`setSinkId`, Wake Lock) are optional enhancements with a working fallback.

The only outside service is FuPa's undocumented club search (`search.fupa.net`), used to find
crests. It is optional: a found crest is copied into the project, and crests can always be uploaded.

The old VB.NET desktop app is tagged `latest-legacy`.

## Dev

Vite + TypeScript + Solid.js 2. `pnpm dev` starts the dev server; the Regie is `/`, the Anzeigetafel `/anzeigetafel.html`.

## Checks

| What       | Command                                                    |
| ---------- | ---------------------------------------------------------- |
| Build      | `pnpm install --frozen-lockfile && pnpm build`             |
| Types      | `pnpm exec tsc --noEmit` (`vite build` does not typecheck) |
| Formatting | `pnpm exec prettier --check .`                             |

There is no test suite yet, so the typecheck and `pnpm build` together are the gate.
