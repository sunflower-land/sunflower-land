import type { PaintColour } from "features/game/types/paint";

/**
 * The paint colour the player has picked in landscaping's Paint tab. While
 * one is set, presses on the map paint collectibles instead of selecting
 * them. Shared by the quick panel (React) and the landscaping controller
 * (Phaser), so it lives outside both.
 */
let colour: PaintColour | null = null;
const listeners = new Set<() => void>();

export const paintBrush = {
  get: (): PaintColour | null => colour,
  set: (next: PaintColour | null) => {
    if (next === colour) return;
    colour = next;
    listeners.forEach((listener) => listener());
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
