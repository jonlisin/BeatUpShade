// The status line is the only piece of UI that changes on almost every action
// (dragging a mask, syncing a shortcut, a failed save). Keeping it in the app's
// React state would re-render the whole window — every glass card, the preview,
// both sliders — dozens of times per second. An external store lets just the one
// <p> subscribe, so a status change costs a single text node update.

import { useSyncExternalStore } from "react";

type Listener = () => void;

let current = "就绪";
const listeners = new Set<Listener>();

export const statusStore = {
  get: (): string => current,
  set: (next: string): void => {
    if (next === current) return;
    current = next;
    for (const listener of listeners) listener();
  },
  subscribe: (listener: Listener): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Subscribe to the status text without re-rendering the surrounding tree. */
export function useStatusText(): string {
  return useSyncExternalStore(statusStore.subscribe, statusStore.get, statusStore.get);
}
