import { useSyncExternalStore } from "react";
import type { NPCName } from "lib/npcs";

/**
 * The delivery the player chose to be guided to. Client-only: it lives in
 * memory, so a reload or leaving the target's scene drops it.
 */
export type DeliveryNavigation = {
  orderId: string;
  npc: NPCName;
};

let current: DeliveryNavigation | undefined;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

export const getDeliveryNavigation = () => current;

/** Starting a new one replaces any delivery already being navigated to. */
export const startDeliveryNavigation = (navigation: DeliveryNavigation) => {
  current = navigation;
  notify();
};

export const cancelDeliveryNavigation = () => {
  if (!current) return;
  current = undefined;
  notify();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDeliveryNavigation = () =>
  useSyncExternalStore(subscribe, getDeliveryNavigation);
