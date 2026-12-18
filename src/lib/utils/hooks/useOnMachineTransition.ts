import { useEffect } from "react";
import type {
  ActorRef,
  EventObject,
  MachineContext,
  MachineSnapshot,
} from "xstate";
import { getHistory } from "features/game/lib/gameService";

export const useOnMachineTransition = <
  TContext extends MachineContext,
  TEvent extends EventObject,
>(
  service: ActorRef<
    MachineSnapshot<TContext, TEvent, any, any, any, any, any, any>,
    TEvent
  >,
  prevState: string,
  newState: string,
  callback?: () => void,
  shouldListen = true,
) => {
  useEffect(() => {
    if (!shouldListen) return;

    let previous = service.getSnapshot();

    type Snapshot = typeof previous;

    const handleTransition = (state: Snapshot, history?: Snapshot) => {
      // An event that takes no transition hands back the same snapshot
      if (!history || state === history) return;

      // Check if the state transitioned from prevState to newState
      if (history.matches(prevState) && state.matches(newState) && callback) {
        callback();
      }
    };

    // The transition that led to the current state counts as well: a
    // component can mount only once it has happened (e.g. the game finished
    // loading), and xstate v4 handed the current state to a new listener.
    handleTransition(previous, getHistory(service));

    // Register the transition handler
    const subscription = service.subscribe((state) => {
      const history = previous;
      previous = state;

      handleTransition(state, history);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []); // Empty dependency array is fine since we only want to set up the listener once
};
