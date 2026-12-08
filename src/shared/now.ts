import { createSignal, onSettled, type Accessor } from "solid-js";

/** The current wall-clock time, refreshed often enough for a seconds display. */
export function createNow(intervalMs = 100): Accessor<number> {
  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  });
  return now;
}
