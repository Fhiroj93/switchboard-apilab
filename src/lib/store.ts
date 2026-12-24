import { useSyncExternalStore } from "react";

/** A value that lives outside React, so any component can read it and plain code can change it. */
export class Store<T> {
  private listeners = new Set<() => void>();

  constructor(
    private value: T,
    /** What the server renders, and the first render in the browser. */
    private readonly initial: T = value,
  ) {}

  read = () => this.value;
  readOnServer = () => this.initial;

  write = (next: T) => {
    if (Object.is(next, this.value)) return;
    this.value = next;
    this.listeners.forEach((listener) => listener());
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
}

export const useStore = <T,>(store: Store<T>) => useSyncExternalStore(store.subscribe, store.read, store.readOnServer);
