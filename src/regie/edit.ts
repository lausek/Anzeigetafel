import type { StoreSetter } from "solid-js";
import type { Project } from "../domain/project";

/**
 * Turns an edit of the domain, a function that changes a plain project, into an action that
 * changes the project in the store.
 */
export function editor(setProject: StoreSetter<Project>) {
  return <A extends unknown[]>(change: (project: Project, ...args: A) => void) =>
    (...args: A) =>
      setProject((s) => {
        change(s, ...args);
      });
}
