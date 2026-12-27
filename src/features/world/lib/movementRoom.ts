import type { Room } from "colyseus.js";
import type { GameState } from "features/game/types/game";
import { hasFeatureAccess } from "lib/flags";
import { MovementChannel } from "./movementChannel";
import {
  MOVEMENT_HELLO,
  MOVEMENT_MESSAGE,
  MOVEMENT_PROTOCOL,
} from "./movementFrame";
import {
  configureInterpolation,
  SEND_INTERVAL_MS,
} from "./snapshotInterpolation";

/**
 * Joins the movement channel to a room (PLAZA_SCALE). A room that doesn't
 * speak it never sends the hello or a frame, so its channel stays inactive
 * and positions keep coming from the state.
 */

const channels = new WeakMap<object, MovementChannel>();

/** PLAZA_SCALE does not depend on the farm: it is on for the network. */
export const isPlazaScaleOn = () =>
  hasFeatureAccess({} as GameState, "PLAZA_SCALE");

/** The join option asking for the movement channel, when the flag is on. */
export const movementJoinOptions = (): { protocol?: number } =>
  isPlazaScaleOn() ? { protocol: MOVEMENT_PROTOCOL } : {};

/**
 * Listen for the channel's messages on a freshly joined room. Call straight
 * after the join resolves, before its messages are dispatched.
 */
export function attachMovementChannel(room: Room) {
  const channel = new MovementChannel();
  // Until the room says otherwise, positions come at the usual rate
  configureInterpolation(SEND_INTERVAL_MS);

  room.onMessage(MOVEMENT_HELLO, (message: unknown) => {
    channel.hello(message);
    if (channel.active) configureInterpolation(channel.intervalMs);
  });
  room.onMessage(MOVEMENT_MESSAGE, (bytes: Uint8Array) =>
    channel.receive(bytes),
  );

  channels.set(room, channel);
  return channel;
}

/** The room's movement channel, if it was joined with one. */
export const movementChannelOf = (room: object | undefined) =>
  room ? channels.get(room) : undefined;
