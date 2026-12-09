import type { ClockProgress } from "./game";
import { withPlanGroups } from "../domain/planCsv";
import { emptyProject, type Project } from "../domain/project";
import { withPlanTeams } from "../domain/tournament";

/**
 * The open project and its running clock live in IndexedDB, so a reload or a crash picks up
 * where it left off.
 */
const DB_NAME = "anzeigetafel";
const STORE = "projects";
const PROJECT_KEY = "current";
const CLOCK_KEY = "clock";

export interface Session {
  project: Project;
  clock: ClockProgress | null;
}

let db: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return db;
}

function get<T>(key: string) {
  return open().then(
    (database) =>
      new Promise<T | undefined>((resolve, reject) => {
        const request = database.transaction(STORE, "readonly").objectStore(STORE).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

/** The session from last time, or null on the very first start. */
export async function loadSession(): Promise<Session | null> {
  const project = await get<Partial<Project>>(PROJECT_KEY);
  if (!project) return null;
  return {
    project: complete(project),
    clock: (await get<ClockProgress>(CLOCK_KEY)) ?? null,
  };
}

/** Projects stored by earlier versions lack the newer fields. */
function complete(stored: Partial<Project>): Project {
  const empty = emptyProject();
  const project = {
    ...empty,
    ...stored,
    sounds: { ...empty.sounds, ...stored.sounds },
    timing: { ...empty.timing, ...stored.timing },
    // Sessions from before the layouts have none.
    look: { ...empty.look, ...stored.look },
  };
  return {
    ...project,
    groups: withPlanGroups(project.groups, project.plan),
    // Sessions from before the teams were kept take the teams of the plan.
    teams: stored.teams ?? withPlanTeams([], project.plan),
  };
}

export async function saveSession({ project, clock }: Session): Promise<void> {
  const database = await open();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    store.put(project, PROJECT_KEY);
    store.put(clock, CLOCK_KEY);
    transaction.oncomplete = () => resolve();
    // A full quota aborts the transaction.
    transaction.onabort = () => reject(transaction.error);
  });
}
