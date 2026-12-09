import { snapshot, type Store, type StoreSetter } from "solid-js";
import { demoProject } from "../domain/demo";
import { emptyProject, replaceProject, type Project } from "../domain/project";
import { exportProject, fileName, importProject, PROJECT_EXTENSION } from "../domain/projectFile";
import { saveFile } from "./files";
import type { Game } from "./game";

/** Starting, loading and saving whole projects. */
export function createProjectActions(
  project: Store<Project>,
  setProject: StoreSetter<Project>,
  game: Game,
) {
  /** Puts another project in place of the current one, with its clock reset. */
  const replace = (next: Project) => {
    setProject((s) => {
      replaceProject(s, next);
    });
    game.resetClock();
  };

  return {
    /** Whether the project has a plan, which replacing it would lose. */
    hasPlan: () => project.plan.length > 0,
    rename: (name: string) =>
      setProject((s) => {
        s.name = name;
      }),
    startEmpty: () => replace(emptyProject()),
    startDemo: () => replace(demoProject()),
    /**
     * Loads a project file in place of the current project. Throws a `ProjectFormatError` for a
     * file that is no project, and keeps the current project then.
     */
    load: async (file: File) => replace(await importProject(file)),
    /**
     * Saves the project as a file. Resolves to false when the user cancelled, and throws when it
     * could not be saved.
     */
    save: async (): Promise<boolean> => {
      const zip = await exportProject(snapshot(project));
      const saved = await saveFile(zip, fileName(project.name, PROJECT_EXTENSION), {
        description: "Anzeigetafel-Projekt",
        accept: { "application/zip": [`.${PROJECT_EXTENSION}`] },
      });
      if (!saved) return false;
      const savedAt = Date.now();
      setProject((s) => {
        s.savedAt = savedAt;
      });
      return true;
    },
  };
}

export type ProjectActions = ReturnType<typeof createProjectActions>;
