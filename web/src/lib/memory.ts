import { useSyncExternalStore } from "react";

/** 分頁記憶體暫存。站內換頁時保留，重新整理或關閉分頁即消失。 */
export function memoryStore<T>(empty: () => T) {
  let state = empty();
  const listeners = new Set<() => void>();
  const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
  const get = () => state;
  return {
    get,
    set(next: T) { state = next; listeners.forEach(fn => fn()); },
    clear() { state = empty(); listeners.forEach(fn => fn()); },
    use: () => useSyncExternalStore(subscribe, get),
    isBlank: (value: T) => JSON.stringify(value) === JSON.stringify(empty()),
  };
}
