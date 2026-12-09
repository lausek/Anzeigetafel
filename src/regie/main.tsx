import { render } from "@solidjs/web";
import { loadSession, type Session } from "./storage";
import { App } from "./views/App";
import { StorageError } from "./views/StorageError";

type Startup = { session: Session | null } | { error: unknown };

/** Loads the session from last time. Without working storage the Regie cannot run at all. */
async function startup(): Promise<Startup> {
  try {
    return { session: await loadSession() };
  } catch (error) {
    console.error(error);
    return { error };
  }
}

const started = await startup();
render(
  () =>
    "error" in started ? <StorageError error={started.error} /> : <App saved={started.session} />,
  document.getElementById("root")!,
);
