import { createSignal } from "solid-js";
import { DEMO_MATCH } from "../domain/demo";
import { bestFupaCrest } from "./crests";

/**
 * The crests of the demo match, found on FuPa, by team. They are searched once, the first time
 * they are asked for, so FuPa is only called when the demo is shown. Until they arrive, or if
 * FuPa can't be reached, there are none.
 */
export function createDemoCrests() {
  const [crests, setCrests] = createSignal<Readonly<Record<string, string>>>({});
  let started = false;

  const load = async () => {
    // One after another, so FuPa is not flooded with requests.
    for (const { name } of [DEMO_MATCH.home, DEMO_MATCH.away]) {
      try {
        const crest = await bestFupaCrest(name);
        if (crest) setCrests((found) => ({ ...found, [name]: crest }));
      } catch (error) {
        console.error(`Das Wappen von ${name} ließ sich nicht von FuPa laden.`, error);
      }
    }
  };

  return (): Readonly<Record<string, string>> => {
    if (!started) {
      started = true;
      void load();
    }
    return crests();
  };
}
