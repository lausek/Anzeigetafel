import { Match, Show, Switch } from "solid-js";
import { Classic, Codes, Halves, Row, Stacked } from "./board/layouts";
import { createBoardModel, type BoardProps } from "./board/parts";
import { PauseScreen, WinnersScreen } from "./board/prototypeScreens";

/**
 * The scoreboard itself. The Anzeigetafel renders it fullscreen, the Regie renders it as a
 * live preview. It sizes itself in container units, so it fits any box it is put in. How it
 * arranges the match is the look's layout.
 */
export function Board(props: BoardProps) {
  const m = createBoardModel(props);
  const layout = () => props.state.look.layout;
  // PROTOTYPE: the screens besides the match.
  const display = () => props.state.display;
  const pause = () => {
    const d = display();
    return d?.mode === "pause" ? d : undefined;
  };
  const winners = () => {
    const d = display();
    return d?.mode === "winners" ? d : undefined;
  };
  return (
    <div style={{ "container-type": "size", width: "100%", height: "100%" }}>
      <Show when={pause()}>
        {(d) => <PauseScreen state={props.state} now={props.now} display={d()} />}
      </Show>
      <Show when={winners()}>
        {(d) => <WinnersScreen state={props.state} now={props.now} display={d()} />}
      </Show>
      <Show when={!pause() && !winners()}>
        <Switch
          fallback={
            <Stacked state={props.state} m={m}>
              <Switch fallback={<Classic state={props.state} m={m} />}>
                <Match when={layout() === "row"}>
                  <Row state={props.state} m={m} />
                </Match>
                <Match when={layout() === "codes"}>
                  <Codes state={props.state} m={m} />
                </Match>
              </Switch>
            </Stacked>
          }
        >
          <Match when={layout() === "halves"}>
            <Halves state={props.state} m={m} />
          </Match>
        </Switch>
      </Show>
    </div>
  );
}
