import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { SOUND_KINDS, type SoundKind } from "../../domain/project";
import type { Regie } from "../createRegie";
import { pickFiles } from "../files";
import { previewBuiltIn, previewSound } from "../sounds";
import { Button, color, Panel, RemoveButton, Row, Stack, Switch, TextButton } from "../../ui";
import { SOUND_LABEL } from "./labels";

/** For each kind of sound: whether it plays, and the files it picks from. */
export function SoundSettings(props: { regie: Regie }) {
  const project = () => props.regie.project;
  const settings = () => props.regie.settings;
  const enabled = (kind: SoundKind) => !project().disabledSounds.includes(kind);

  const addSounds = async (kind: SoundKind) => {
    settings().addSounds(kind, await pickFiles("audio/*", true));
  };

  return (
    <div>
      <For each={SOUND_KINDS}>
        {(kind, index) => (
          <Panel
            plain
            sub
            title={SOUND_LABEL[kind]}
            actions={
              <Row gap={14}>
                <Switch
                  label="An"
                  checked={enabled(kind)}
                  onChange={(on) => settings().setSoundEnabled(kind, on)}
                />
                <Button variant="ghost" disabled={!enabled(kind)} onClick={() => addSounds(kind)}>
                  Töne hinzufügen
                </Button>
              </Row>
            }
            gap={8}
            style={{
              // A line between the kinds, none above the first.
              ...(index() > 0 && {
                "padding-top": "14px",
                "margin-top": "14px",
                "border-top": `1px solid ${color.line}`,
              }),
            }}
          >
            <div style={{ opacity: enabled(kind) ? 1 : 0.4 }}>
              <Show
                when={project().sounds[kind].length > 0}
                fallback={
                  <SoundItem name="Eingebauter Ton" muted>
                    <TextButton underline onClick={() => previewBuiltIn(kind)}>
                      Anhören
                    </TextButton>
                  </SoundItem>
                }
              >
                <Stack gap={6}>
                  <For each={project().sounds[kind]}>
                    {(sound, index) => (
                      <SoundItem name={sound.name}>
                        <TextButton underline onClick={() => previewSound(sound.blob)}>
                          Anhören
                        </TextButton>
                        <RemoveButton
                          label={`${sound.name} entfernen`}
                          onClick={() => settings().removeSound(kind, index())}
                        />
                      </SoundItem>
                    )}
                  </For>
                </Stack>
              </Show>
            </div>
          </Panel>
        )}
      </For>
    </div>
  );
}

/** One sound: its file name, cut short if needed, and what can be done with it. */
function SoundItem(props: { name: string; muted?: boolean; children: JSX.Element }) {
  return (
    <div style={{ display: "flex", "align-items": "baseline", gap: "12px", "font-size": "14px" }}>
      <span
        style={{
          flex: 1,
          "min-width": 0,
          overflow: "hidden",
          "text-overflow": "ellipsis",
          "white-space": "nowrap",
          color: props.muted ? color.muted : undefined,
        }}
      >
        {props.name}
      </span>
      {props.children}
    </div>
  );
}
