import { Match, Switch } from "solid-js";
import { Classic, Codes, Halves, Row, Stacked } from "./board/layouts";
import { createBoardModel, type BoardProps } from "./board/parts";

/**
 * The scoreboard itself. The Anzeigetafel renders it fullscreen, the Regie renders it as a
 * live preview. It sizes itself in container units, so it fits any box it is put in. How it
 * arranges the match is the look's layout.
 */
export function Board(props: BoardProps) {
  const m = createBoardModel(props);
  const layout = () => props.state.look.layout;
  return (
    <div style={{ "container-type": "size", width: "100%", height: "100%" }}>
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
    </div>
  );
}
