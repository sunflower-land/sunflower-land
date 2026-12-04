import { useEffect } from "react";

/**
 * How many Modal primitives are open right now, for non-React code that
 * behaves differently behind one: the Phaser farm steps at a lower rate
 * while a modal covers it [farmEngine/core/framePacer.ts].
 */
let openCount = 0;
const listeners = new Set<(count: number) => void>();

const emit = () => listeners.forEach((listener) => listener(openCount));

export const openModals = {
  get: () => openCount,
  subscribe(listener: (count: number) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Count this modal as open while `show` is true and it is mounted. */
export function useCountOpenModal(show: boolean) {
  useEffect(() => {
    if (!show) return;
    openCount += 1;
    emit();
    return () => {
      openCount -= 1;
      emit();
    };
  }, [show]);
}
