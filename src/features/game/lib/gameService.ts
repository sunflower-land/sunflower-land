import type { EventObject, Subscription } from "xstate";
import type {
  EventRejectedEvent,
  MachineInterpreter,
  MachineState,
} from "./gameMachine";

/**
 * Three things the game was written against under xstate v4, which a v5 actor
 * does not do by itself:
 * - `send` threw when a reducer rejected the event, into the try/catch around
 *   it or past the code that followed it;
 * - `onEvent` listeners were handed every event the machine had been through;
 * - a state carried the one before it (`state.history`).
 */

type GameEventListener = (event: EventObject) => void;

type Tracking = {
  listeners: Set<GameEventListener>;
  /** The snapshot the last event left... */
  state: MachineState;
  /** ...and the one it started from. */
  history?: MachineState;
  /** The event a reducer has just rejected. */
  rejected?: unknown;
  /** How many calls of the service's own `send` are under way. */
  sending: number;
};

const TRACKING = new WeakMap<object, Tracking>();

/** The way xstate reports a subscriber that throws: nothing else is affected. */
const reportError = (error: unknown) => {
  setTimeout(() => {
    throw error;
  });
};

const track = (gameService: MachineInterpreter): Tracking => {
  const existing = TRACKING.get(gameService);
  if (existing) return existing;

  const tracking: Tracking = {
    listeners: new Set(),
    state: gameService.getSnapshot(),
    sending: 0,
  };
  TRACKING.set(gameService, tracking);

  // A rejected event is thrown back at whoever sent it. One sent while
  // another is being handled is queued behind it, so it is that first send
  // which throws.
  const send = gameService.send;
  gameService.send = (event) => {
    const rejections: EventRejectedEvent[] = [];
    const subscription = gameService.on("EVENT_REJECTED", (rejection) => {
      rejections.push(rejection);
    });

    tracking.sending += 1;
    try {
      send(event);
    } finally {
      tracking.sending -= 1;
      subscription.unsubscribe();
    }

    if (rejections.length > 0) throw rejections[0].error;
  };

  let rejections: Subscription | undefined;
  const listenForRejections = () => {
    rejections?.unsubscribe();
    rejections = gameService.on("EVENT_REJECTED", ({ event, error }) => {
      tracking.rejected = event;

      // Nobody to throw at: the event was relayed by a child actor (the
      // landscaping machine), not sent through `send`
      if (tracking.sending === 0) reportError(error);
    });
  };
  listenForRejections();

  // Each event the machine has been through, once its snapshot is updated
  // and its subscribers told. Throwing here would jam the actor's mailbox for
  // good.
  gameService.system.inspect((inspected) => {
    if (
      inspected.type !== "@xstate.snapshot" ||
      inspected.actorRef !== gameService
    ) {
      return;
    }

    const { event } = inspected;

    // Stopping the service was not an event under xstate v4
    if (event.type === "xstate.stop") return;

    // Handlers of emitted events do not outlive a stop
    if (event.type === "xstate.init") listenForRejections();

    // Under xstate v4 this one threw before the state was updated, so
    // nothing heard of it
    if (event === tracking.rejected) {
      tracking.rejected = undefined;
      return;
    }

    tracking.history = tracking.state;
    tracking.state = gameService.getSnapshot();

    tracking.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (error) {
        reportError(error);
      }
    });
  });

  return tracking;
};

/**
 * Sets the game service up as described above. GameProvider calls this as the
 * service is created, so that nothing ever sees it without.
 */
export const prepareGameService = (gameService: MachineInterpreter) => {
  track(gameService);

  return gameService;
};

/**
 * Calls `listener` with each event the game machine has been through, once
 * its snapshot is updated and its subscribers told: game events, machine
 * events and xstate's own (`xstate.done.actor.*`), whether or not anything
 * handled them. Not the events of child actors, and not an event a reducer
 * rejected. A listener that throws is reported as an uncaught error and
 * affects nothing else.
 *
 * @returns the function that stops listening
 */
export const onGameEvent = (
  gameService: MachineInterpreter,
  listener: GameEventListener,
) => {
  const { listeners } = track(gameService);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/**
 * The snapshot before the last event the game service went through: the same
 * object as its current snapshot when that event changed nothing, and
 * undefined before the first event (or for a service that is not tracked).
 * Not for use inside a subscriber, which is told before this is updated.
 */
export const getHistory = <TSnapshot>(service: {
  getSnapshot: () => TSnapshot;
}) => TRACKING.get(service)?.history as TSnapshot | undefined;
