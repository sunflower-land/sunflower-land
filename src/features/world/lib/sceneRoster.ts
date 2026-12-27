import { type Snapshot, pushSnapshot } from "./snapshotInterpolation";

/**
 * The players (or pets, or buds) of ONE scene, kept from the room's change
 * events instead of a full pass over every item in the room each frame.
 *
 * The room holds everyone in every scene. The roster listens to the
 * collection's `onAdd` / `onRemove` and to each item's `onChange` (plus
 * one nested object's, such as a player's clothing), and records:
 *   - who arrived in or left this scene (by scene id, or by leaving the room),
 *   - a timed position snapshot each time an item moves [snapshotInterpolation],
 *   - which items changed in any other way since the last `drain()`.
 * The scene calls `drain()` once a frame and only touches what changed.
 *
 * The listeners of a Colyseus room live on its state callbacks, not on the
 * state [stateCallbacks]: the scene passes the collection's callbacks as
 * `collection` and `itemChanges($)` as `changes`. Without `changes` an item's
 * own `onChange` is used, and an item with neither (a plain object) is polled
 * on each drain instead, so any room shape still works.
 *
 * With `external` positions (the movement channel [MovementChannel]), the
 * items' own x/y are only a starting point: moves arrive through `move()`.
 *
 * No Phaser here: the scene owns the drawing [BaseScene].
 */

export type RosterEntry<T> = {
  key: string;
  item: T;
  /** Positions with the time they arrived, oldest first. */
  snapshots: Snapshot[];
  /**
   * Started from the item's own x/y while external positions were on: the
   * first external move replaces it instead of gliding from it.
   */
  snapNext?: boolean;
};

type Positioned = { x?: number; y?: number; sceneId?: string };

type ChangeSource = { onChange?: (listener: () => void) => unknown };

type Detach = () => unknown;

/** Positions that come from outside the items (the movement channel). */
export type ExternalPositions = {
  positionOf(key: string, item: object): { x: number; y: number } | undefined;
};

export type RosterCollection<T> = {
  onAdd(
    listener: (item: T, key: string) => void,
    triggerAll?: boolean,
  ): unknown;
  onRemove(listener: (item: T, key: string) => void): unknown;
};

type Watch<T> = {
  item: T;
  detach?: Detach;
  nested?: unknown;
  detachNested?: Detach;
  polled: boolean;
};

export type SceneRosterOptions<T> = {
  collection: RosterCollection<T>;
  sceneId: string;
  /** The local player's key: never listed, but its changes are reported. */
  localKey?: string;
  /** Clock for the snapshots (performance.now() in the scenes). */
  now: () => number;
  /** A nested object whose own changes count as the item's (clothing). */
  nested?: (item: T) => unknown;
  /**
   * How to listen to an item (or its nested object) when it does not carry
   * `onChange` itself; returns what stops listening, or undefined when the
   * item cannot be listened to.
   */
  changes?: (item: unknown, listener: () => void) => Detach | undefined;
  /** Where positions come from instead of the items' x/y, when on. */
  external?: () => ExternalPositions | undefined;
  /**
   * Called for every other item in this scene when it joins and on each
   * change, whether or not external positions are on (the movement channel
   * learns players' pids this way).
   */
  track?: (key: string, item: T) => void;
  /** Called when an item leaves this scene or the collection. */
  forget?: (key: string) => void;
};

export type RosterDrain<T> = {
  added: RosterEntry<T>[];
  removed: string[];
  changed: RosterEntry<T>[];
  /** The local player's item changed since the last drain. */
  localChanged: boolean;
};

const asDetach = (value: unknown): Detach | undefined =>
  typeof value === "function" ? (value as Detach) : undefined;

const listen = (source: unknown, listener: () => void): Detach | undefined => {
  const onChange = (source as ChangeSource | undefined)?.onChange;
  if (typeof onChange !== "function") return undefined;
  return asDetach(onChange.call(source, listener)) ?? (() => undefined);
};

export class SceneRoster<T> {
  /** Items in this scene, the local player excluded. */
  readonly entries = new Map<string, RosterEntry<T>>();

  private watches = new Map<string, Watch<T>>();
  private added = new Set<string>();
  private removed = new Set<string>();
  private changed = new Set<string>();
  private localChanged = false;
  private detachCollection: Detach[] = [];

  constructor(private readonly options: SceneRosterOptions<T>) {
    const { collection } = options;
    const offRemove = asDetach(
      collection.onRemove((item, key) => {
        // A replaced item is removed and added under the same key: only
        // drop the watch if it belongs to the item being removed.
        if (this.watches.get(key)?.item === item) this.unwatch(key);
        this.leave(key);
      }),
    );
    const offAdd = asDetach(
      collection.onAdd((item, key) => this.watch(item, key), true),
    );
    if (offAdd) this.detachCollection.push(offAdd);
    if (offRemove) this.detachCollection.push(offRemove);
  }

  /** Everything that happened since the last drain. */
  drain(): RosterDrain<T> {
    this.watches.forEach((watch, key) => {
      if (watch.polled) this.evaluate(key, true);
    });

    const removed = [...this.removed];
    const added: RosterEntry<T>[] = [];
    this.added.forEach((key) => {
      const entry = this.entries.get(key);
      if (entry) added.push(entry);
    });
    const changed: RosterEntry<T>[] = [];
    this.changed.forEach((key) => {
      const entry = this.entries.get(key);
      if (entry && !this.added.has(key)) changed.push(entry);
    });
    const localChanged = this.localChanged;

    this.added.clear();
    this.removed.clear();
    this.changed.clear();
    this.localChanged = false;

    return { added, removed, changed, localChanged };
  }

  /** A position from the external source for an item in this scene. */
  move(key: string, x: number, y: number) {
    const entry = this.entries.get(key);
    if (!entry) return;
    if (entry.snapNext) {
      entry.snapNext = false;
      entry.snapshots = [{ t: this.options.now(), x, y }];
      return;
    }
    const last = entry.snapshots[entry.snapshots.length - 1];
    if (last && last.x === x && last.y === y) return;
    pushSnapshot(entry.snapshots, { t: this.options.now(), x, y });
  }

  /** List an item as added again (its drawing was lost). */
  readd(key: string) {
    if (this.entries.has(key)) this.added.add(key);
  }

  dispose() {
    this.detachCollection.forEach((detach) => detach());
    this.detachCollection = [];
    [...this.watches.keys()].forEach((key) => this.unwatch(key));
    // Frames only cover the scene on screen: positions from this visit are
    // stale by the next one
    this.entries.forEach((_, key) => this.options.forget?.(key));
    this.entries.clear();
    this.added.clear();
    this.removed.clear();
    this.changed.clear();
  }

  private watch(item: T, key: string) {
    if (this.watches.has(key)) this.unwatch(key);

    const watch: Watch<T> = { item, polled: false };
    this.watches.set(key, watch);
    watch.detach = this.listen(item, () => this.evaluate(key, false));
    watch.polled = !watch.detach;
    this.bindNested(watch, key);

    this.evaluate(key, false);
  }

  private unwatch(key: string) {
    const watch = this.watches.get(key);
    if (!watch) return;
    watch.detach?.();
    watch.detachNested?.();
    this.watches.delete(key);
  }

  private bindNested(watch: Watch<T>, key: string) {
    const nested = this.options.nested?.(watch.item);
    if (nested === watch.nested) return;
    watch.detachNested?.();
    watch.nested = nested;
    watch.detachNested = nested
      ? this.listen(nested, () => this.noteChange(key))
      : undefined;
  }

  private listen(source: unknown, listener: () => void) {
    return (this.options.changes ?? listen)(source, listener);
  }

  private noteChange(key: string) {
    if (key === this.options.localKey) this.localChanged = true;
    else if (this.entries.has(key)) this.changed.add(key);
  }

  /** Re-read an item after a change (or a poll). */
  private evaluate(key: string, polled: boolean) {
    const watch = this.watches.get(key);
    if (!watch) return;
    const item = watch.item as T & Positioned;

    if (!polled) this.bindNested(watch, key);

    // A polled item can't say what changed, so it counts as changed on
    // every poll (the old per-frame cost, for that item only).
    if (key === this.options.localKey) {
      this.localChanged = true;
      return;
    }

    const inScene = item.sceneId === this.options.sceneId;
    const entry = this.entries.get(key);

    if (inScene) this.options.track?.(key, watch.item);

    const external = this.options.external?.();

    if (inScene && (!entry || entry.item !== watch.item)) {
      if (entry) this.leave(key);
      const known = external?.positionOf(key, item);
      const start = known ?? { x: item.x ?? 0, y: item.y ?? 0 };
      this.entries.set(key, {
        key,
        item: watch.item,
        snapshots: [{ t: this.options.now(), x: start.x, y: start.y }],
        snapNext: !!external && !known,
      });
      this.added.add(key);
      return;
    }

    if (!inScene) {
      if (entry) this.leave(key);
      return;
    }

    if (!entry) return;

    // Moves come through move(); a change here is the rest of the item
    if (external) {
      this.changed.add(key);
      return;
    }

    const last = entry.snapshots[entry.snapshots.length - 1];
    const x = item.x ?? 0;
    const y = item.y ?? 0;
    if (!last || last.x !== x || last.y !== y) {
      pushSnapshot(entry.snapshots, { t: this.options.now(), x, y });
    }
    this.changed.add(key);
  }

  private leave(key: string) {
    if (!this.entries.delete(key)) return;
    this.options.forget?.(key);
    this.changed.delete(key);
    // Never drawn: nothing to take away.
    if (this.added.delete(key)) return;
    this.removed.add(key);
  }
}
