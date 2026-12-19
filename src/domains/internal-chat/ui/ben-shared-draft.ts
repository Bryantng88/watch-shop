"use client";
import {
  useEffect,
  useMemo,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
type Value = { selected: string; input: string };
const stores = new Map<string, ReturnType<typeof make>>();
let actor = "";
function make(userId: string) {
  let value: Value = { selected: "", input: "" },
    loaded = false;
  const server = value,
    listeners = new Set<() => void>(),
    key = `watchshop:ben:shared-draft:${userId}`;
  const emit = () => listeners.forEach((fn) => fn());
  const set = (field: keyof Value, next: SetStateAction<string>) => {
    value = {
      ...value,
      [field]: typeof next === "function" ? next(value[field]) : next,
    };
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Optional storage. */
    }
    emit();
  };
  return {
    get: () => value,
    server: () => server,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    load() {
      if (loaded) return;
      loaded = true;
      try {
        const stored = JSON.parse(sessionStorage.getItem(key) || "null");
        if (
          stored &&
          typeof stored.input === "string" &&
          typeof stored.selected === "string"
        )
          value = {
            input: stored.input.slice(0, 4000),
            selected: stored.selected.slice(0, 128),
          };
      } catch {
        /* Keep the empty draft. */
      }
      emit();
    },
    setInput: ((next: SetStateAction<string>) =>
      set("input", next)) as Dispatch<SetStateAction<string>>,
    setSelected: ((next: SetStateAction<string>) =>
      set("selected", next)) as Dispatch<SetStateAction<string>>,
    clear() {
      value = { selected: "", input: "" };
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Optional storage. */
      }
      emit();
    },
  };
}
export function useBenSharedDraft(userId: string) {
  const store = useMemo(() => {
    if (typeof window === "undefined") return make(userId);
    if (actor && actor !== userId) {
      for (const s of stores.values()) s.clear();
      stores.clear();
    }
    actor = userId;
    let s = stores.get(userId);
    if (!s) {
      s = make(userId);
      stores.set(userId, s);
    }
    return s;
  }, [userId]);
  const value = useSyncExternalStore(store.subscribe, store.get, store.server);
  useEffect(() => store.load(), [store]);
  return { ...value, setInput: store.setInput, setSelected: store.setSelected };
}
