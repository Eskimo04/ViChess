import type { StateStorage } from 'zustand/middleware';

const memory = new Map<string, string>();

const local = (): globalThis.Storage | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

export const kvStorage: StateStorage = {
  getItem: (key) => local()?.getItem(key) ?? memory.get(key) ?? null,
  setItem: (key, value) => {
    const storage = local();
    if (storage) storage.setItem(key, value);
    else memory.set(key, value);
  },
  removeItem: (key) => {
    local()?.removeItem(key);
    memory.delete(key);
  },
};
