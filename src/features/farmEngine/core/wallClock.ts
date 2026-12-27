import Phaser from "phaser";

/**
 * Wake-ups for REAL-WORLD deadlines (a rock recovers at 14:05), as opposed
 * to `scene.time.delayedCall`, which counts game time. Game time only moves
 * while the loop runs and Phaser smooths away big frame gaps, so a background
 * tab, a sleeping phone or a suspended PWA left recovered nodes on their
 * depleted art for as long as the game wasn't drawing (player report: stones
 * "ready" by the clock still looked mined until tapped).
 *
 * One shared check per scene compares `Date.now()` against every deadline
 * twice a second, and again as soon as the game is visible again.
 */

const CHECK_MS = 500;

type Entry = { at: number; callback: () => void };

type Registry = {
  entries: Set<Entry>;
  check: () => void;
  dispose: () => void;
};

const registries = new WeakMap<Phaser.Scene, Registry>();

const registryFor = (scene: Phaser.Scene): Registry => {
  const existing = registries.get(scene);
  if (existing) return existing;

  const entries = new Set<Entry>();
  const check = () => {
    if (entries.size === 0) return;
    const now = Date.now();
    for (const entry of [...entries]) {
      if (now < entry.at) continue;
      entries.delete(entry);
      entry.callback();
    }
  };
  const event = scene.time.addEvent({
    delay: CHECK_MS,
    loop: true,
    callback: check,
  });
  scene.game.events.on(Phaser.Core.Events.VISIBLE, check);
  const dispose = () => {
    event.remove();
    scene.game.events.off(Phaser.Core.Events.VISIBLE, check);
    entries.clear();
    registries.delete(scene);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dispose);
  scene.events.once(Phaser.Scenes.Events.DESTROY, dispose);

  const registry = { entries, check, dispose };
  registries.set(scene, registry);
  return registry;
};

/**
 * Run `callback` once the wall clock reaches `at` (ms epoch). Returns a
 * cancel function. Fires within ~0.5s of the deadline while the game runs,
 * or on the first check after it resumes.
 */
export const callAtWallTime = (
  scene: Phaser.Scene,
  at: number,
  callback: () => void,
): (() => void) => {
  const registry = registryFor(scene);
  const entry: Entry = { at, callback };
  registry.entries.add(entry);
  return () => {
    registry.entries.delete(entry);
  };
};
