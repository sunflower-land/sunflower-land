import { decodeMovementFrame, MOVEMENT_FRAME_VERSION } from "./movementFrame";

/**
 * Client side of the compact movement channel (PLAZA_SCALE): remembers the
 * latest position of every player in the frames, maps the frames' short ids
 * (`pid`) to session ids, derives pets from their owners, and passes each
 * move on to whoever listens (the scene's rosters [SceneRoster]).
 *
 * No Phaser or Colyseus here; the room wiring is in `movementRoom.ts`.
 */

type Point = { x: number; y: number };

export type MovementListener = {
  player?: (sessionId: string, x: number, y: number) => void;
  pet?: (sessionId: string, x: number, y: number) => void;
};

/** How far behind a walking owner a pet trots, in world px. */
const PET_OFFSET_X = 13;
/** How far off a standing owner a pet waits. */
const PET_IDLE_OFFSET_X = 25;
/** Owner movement under this counts as standing. */
const IDLE_THRESHOLD = 0.5;
/** A pet further than this from its spot jumps there (a scene change). */
const PET_JUMP_PX = 100;
/** Share of the gap a pet closes on each owner move. */
const PET_FOLLOW = 0.2;

/**
 * Where a pet goes when its owner moves from `previous` to `owner`: behind
 * the owner on the side they came from, closing a fifth of the gap.
 */
export function followOwner(
  previous: Point | undefined,
  owner: Point,
  pet: Point | undefined,
): Point {
  const idle = previous
    ? Math.hypot(owner.x - previous.x, owner.y - previous.y) < IDLE_THRESHOLD
    : false;
  const movingLeft = !!previous && previous.x > owner.x;
  const offset = idle ? PET_IDLE_OFFSET_X : PET_OFFSET_X;
  const targetX = movingLeft ? owner.x + offset : owner.x - offset;

  if (!pet || Math.hypot(pet.x - targetX, pet.y - owner.y) > PET_JUMP_PX) {
    return { x: targetX, y: owner.y };
  }

  return {
    x: pet.x + (targetX - pet.x) * PET_FOLLOW,
    y: pet.y + (owner.y - pet.y) * PET_FOLLOW,
  };
}

type Tracked = { position: Point; pet: Point };

export class MovementChannel {
  /** The room sends positions here (not in the state). */
  active = false;

  /** Milliseconds between frames, from the hello. */
  intervalMs = 100;

  private byPid = new Map<number, Tracked>();
  private sessionOf = new Map<number, string>();
  private pidOf = new Map<string, number>();
  private listeners = new Set<MovementListener>();
  /** The local player, from the moves this client sends. */
  private local?: { sessionId: string } & Tracked;

  /** The room's hello: the channel is live, and how often frames come. */
  hello(message: unknown) {
    const { version, intervalMs } = (message ?? {}) as {
      version?: unknown;
      intervalMs?: unknown;
    };
    if (version !== MOVEMENT_FRAME_VERSION) return;
    this.active = true;
    if (typeof intervalMs === "number" && intervalMs > 0) {
      this.intervalMs = intervalMs;
    }
  }

  receive(bytes: Uint8Array) {
    const count = decodeMovementFrame(bytes, (pid, x, y) => {
      const tracked = this.byPid.get(pid);
      const pet = followOwner(tracked?.position, { x, y }, tracked?.pet);
      if (tracked) {
        tracked.position.x = x;
        tracked.position.y = y;
        tracked.pet = pet;
      } else {
        this.byPid.set(pid, { position: { x, y }, pet });
      }

      const sessionId = this.sessionOf.get(pid);
      if (sessionId === undefined || this.listeners.size === 0) return;
      this.listeners.forEach((listener) => {
        listener.player?.(sessionId, x, y);
        listener.pet?.(sessionId, pet.x, pet.y);
      });
    });

    if (count > 0) this.active = true;
  }

  /**
   * Link a player's session to the pid the frames name them by, so their
   * moves reach the listeners. Done for everyone in the scene, also before
   * the channel is active: players already there when the first frame
   * arrives would otherwise never move.
   */
  register(sessionId: string, player: { pid?: number }) {
    const pid = player.pid;
    if (!pid) return undefined;
    if (this.pidOf.get(sessionId) !== pid) {
      this.pidOf.set(sessionId, pid);
      this.sessionOf.set(pid, sessionId);
    }
    return pid;
  }

  /**
   * A player left this scene or the room. Frames only cover this scene, so
   * their last position here is stale by the time they come back.
   */
  forget(sessionId: string) {
    const pid = this.pidOf.get(sessionId);
    if (pid === undefined) return;
    this.pidOf.delete(sessionId);
    if (this.sessionOf.get(pid) === sessionId) this.sessionOf.delete(pid);
    this.byPid.delete(pid);
  }

  /**
   * A player's latest position from the frames. `player` is their room
   * state (its `pid` is how the frames name them); asking about a player
   * also means their later moves reach the listeners.
   */
  positionOf(sessionId: string, player: { pid?: number }) {
    const pid = this.register(sessionId, player);
    if (!pid) return undefined;
    const tracked = this.byPid.get(pid);
    return tracked ? { ...tracked.position } : undefined;
  }

  /**
   * The local player moved (what this client sends): their pet follows
   * here, since the frames are only read for other players.
   */
  moveLocal(sessionId: string, x: number, y: number) {
    const local = this.local?.sessionId === sessionId ? this.local : undefined;
    const pet = followOwner(local?.position, { x, y }, local?.pet);
    this.local = { sessionId, position: { x, y }, pet };

    this.listeners.forEach((listener) =>
      listener.pet?.(sessionId, pet.x, pet.y),
    );
  }

  /** Where a player's pet is, derived from their moves so far. */
  petPositionOf(sessionId: string) {
    if (this.local?.sessionId === sessionId) return { ...this.local.pet };
    const pid = this.pidOf.get(sessionId);
    const tracked = pid ? this.byPid.get(pid) : undefined;
    return tracked ? { ...tracked.pet } : undefined;
  }

  subscribe(listener: MovementListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
