import type { PaintColour } from "features/game/types/paint";

/** A paint colour, or the eraser that takes paint off. */
export type PaintBrush = PaintColour | "eraser";

/**
 * The brush the player has picked in landscaping's Paint tab. While one is
 * set, presses on the map paint (or erase) collectibles instead of selecting
 * them. Shared by the quick panel (React) and the landscaping controller
 * (Phaser), so it lives outside both.
 */
let colour: PaintBrush | null = null;
const listeners = new Set<() => void>();

export const paintBrush = {
  get: (): PaintBrush | null => colour,
  set: (next: PaintBrush | null) => {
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
