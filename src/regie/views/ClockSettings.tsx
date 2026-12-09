import { parseTimeOfDay } from "../../domain/schedule";
import type { Regie } from "../createRegie";
import { Columns, Field, Muted, Stack, TextInput } from "../../ui";

/** How long a match lasts, when it ends soon, when the tournament starts and the breaks between. */
export function ClockSettings(props: { regie: Regie }) {
  const clock = () => props.regie.game.clock();
  const timing = () => props.regie.project.timing;
  const settings = () => props.regie.settings;
  return (
    <Stack gap={14}>
      <Columns template="1fr 1fr" gap={12}>
        <Field label="Spielzeit (Min.)">
          <TextInput
            type="number"
            min="1"
            max="90"
            value={clock().durationMs / 60_000}
            disabled={clock().phase === "running" || clock().phase === "paused"}
            onChange={(e) => settings().setDurationMinutes(atLeast(1, e.currentTarget))}
          />
        </Field>
        <Field label="Endet bald ab (Sek.)">
          <TextInput
            type="number"
            min="0"
            max="600"
            step="5"
            value={clock().endingSoonMs / 1000}
            onChange={(e) => settings().setEndingSoonSeconds(atLeast(0, e.currentTarget))}
          />
        </Field>
        <Field label="Turnierbeginn (optional)">
          <TextInput
            placeholder="z. B. 10:00"
            value={timing().startTime ?? ""}
            onChange={(e) => {
              const input = e.currentTarget;
              const text = input.value.trim();
              const time = text ? parseTimeOfDay(text) : null;
              // Something that is no time keeps the previous start time.
              if (text && !time) {
                input.value = timing().startTime ?? "";
                return;
              }
              settings().setStartTime(time);
              // Shows what was understood, e.g. "10" as "10:00".
              input.value = time ?? "";
            }}
          />
        </Field>
        <Field label="Pause zwischen Spielen (Min.)">
          <TextInput
            type="number"
            min="0"
            max="60"
            value={timing().breakMs / 60_000}
            onChange={(e) => settings().setBreakMinutes(atLeast(0, e.currentTarget))}
          />
        </Field>
      </Columns>
      <Muted>
        Mit einem Turnierbeginn zeigt der Spielplan, wann jedes Spiel beginnt: Spielzeit und Pause
        reihen sich aneinander.
      </Muted>
    </Stack>
  );
}

/**
 * The input's number, raised to `min` if it is lower or empty. Typed numbers ignore the
 * input's `min`, so the input is corrected to show the value that is used.
 */
function atLeast(min: number, input: HTMLInputElement): number {
  const value = Number.isNaN(input.valueAsNumber) ? min : Math.max(min, input.valueAsNumber);
  input.valueAsNumber = value;
  return value;
}
