/**
 * Art-mode only: expose the world's Phaser game to measurement scripts.
 *
 * - `window.__worldGame`: the world's `Phaser.Game`.
 * - `window.__worldScene`: the world scene (a scene with players) that is
 *   running right now, or undefined.
 *
 * A build that talks to the API never sets either. The synthetic crowd room
 * clears its own `window.__worldCrowd` when the MMO leaves it [fakeRoom.ts].
 */
import type { Game } from "phaser";
import { CONFIG } from "lib/config";

type DevWindow = Window & {
  __worldGame?: Game;
  __worldScene?: Phaser.Scene;
  __worldCrowd?: { stop(): void };
};

export function exposeWorldDevHooks(game: Game) {
  if (CONFIG.API_URL) return;

  const devWindow = window as DevWindow;
  devWindow.__worldGame = game;

  if (!Object.getOwnPropertyDescriptor(devWindow, "__worldScene")) {
    Object.defineProperty(devWindow, "__worldScene", {
      configurable: true,
      get: () =>
        devWindow.__worldGame?.scene
          .getScenes(true)
          .find((scene) => "playerEntities" in scene),
    });
  }
}

export function clearWorldDevHooks(game: Game) {
  if (CONFIG.API_URL) return;

  const devWindow = window as DevWindow;
  if (devWindow.__worldGame === game) devWindow.__worldGame = undefined;
  // The synthetic crowd belongs to the MMO room, not to this game: the room
  // can outlive Phaser (e.g. a Forbidden scene), and stops itself on leave.
}
