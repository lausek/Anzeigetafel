import type { GameState } from "./state";

/**
 * How the Regie and the Anzeigetafel talk to each other. The Regie publishes the whole state,
 * the Anzeigetafel only listens. An Anzeigetafel that opens late asks for the current state once.
 */
export interface StateTransport {
  publish(state: GameState): void;
  subscribe(onState: (state: GameState) => void): () => void;
  /** Anzeigetafel side: ask the Regie for the current state, and tell it an Anzeigetafel is listening. */
  announce(): void;
  /** Regie side: called whenever an Anzeigetafel announces itself. */
  onAnnounce(handler: () => void): () => void;
  close(): void;
}

type Message = { type: "state"; state: GameState } | { type: "announce" };

/** Both windows on the same machine, in the same browser. No server needed. */
export function createBroadcastChannelTransport(name = "anzeigetafel"): StateTransport {
  const channel = new BroadcastChannel(name);

  const listen = (handler: (message: Message) => void) => {
    const listener = (event: MessageEvent<Message>) => handler(event.data);
    channel.addEventListener("message", listener);
    return () => channel.removeEventListener("message", listener);
  };

  return {
    publish: (state) => channel.postMessage({ type: "state", state } satisfies Message),
    subscribe: (onState) =>
      listen((message) => {
        if (message.type === "state") onState(message.state);
      }),
    announce: () => channel.postMessage({ type: "announce" } satisfies Message),
    onAnnounce: (handler) =>
      listen((message) => {
        if (message.type === "announce") handler();
      }),
    close: () => channel.close(),
  };
}
