import type { Room } from "colyseus.js";
import type { PlazaRoomState } from "../types/Room";

/** How long a joined room gets to send its first state. */
export const FIRST_STATE_TIMEOUT_MS = 10_000;

/**
 * Resolves once a freshly joined room has its first state.
 *
 * Since Colyseus 0.16 a join resolves before the state arrives, and until
 * then every collection on `room.state` (players, dogs, pets...) is
 * undefined. The scenes read them each frame, and a throw inside a Phaser
 * frame stops the game loop for good, so a room is only handed over ready.
 */
export function waitForFirstState(
  room: Room<PlazaRoomState>,
  timeoutMs = FIRST_STATE_TIMEOUT_MS,
): Promise<void> {
  if (room.state?.players) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      room.onStateChange.remove(onState);
      room.onLeave.remove(onLeave);
    };
    const onState = () => {
      stop();
      resolve();
    };
    const onLeave = (code: number) => {
      stop();
      reject(new Error(`Left the room before its first state (${code})`));
    };
    const timer = setTimeout(() => {
      stop();
      room.leave();
      reject(new Error("The room sent no state"));
    }, timeoutMs);

    room.onStateChange(onState);
    room.onLeave(onLeave);
  });
}
