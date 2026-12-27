import { useSyncExternalStore } from "react";

let isOpen = false;
const listeners = new Set<() => void>();

const setOpen = (open: boolean) => {
  isOpen = open;
  listeners.forEach((listener) => listener());
};

export const openYearInReview = () => setOpen(true);
export const closeYearInReview = () => setOpen(false);

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);

  return () => {
    listeners.delete(onChange);
  };
};

/**
 * Whether the full-screen Year in Review is showing. It sits on top of the
 * game rather than on its own route, so opening and closing it doesn't
 * unmount (and reload) the farm.
 */
export const useYearInReviewOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => isOpen,
    () => false,
  );
