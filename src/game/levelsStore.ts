import { cloneLevelData, createBlankLevel, LEVELS_DATA } from './levelsData';
import { LevelData } from './types';

const LS_LEVELS_KEY = 'vanguard_arena_levels_v1';
const IDB_LEVELS_DB = 'vanguard_arena_levels_db';
const IDB_LEVELS_STORE = 'levels_state';
const IDB_RECORD_KEY = 'all_levels';

const BUILT_IN_IDS = new Set(LEVELS_DATA.map((l) => l.id));
const levelListeners = new Set<() => void>();

function notifyLevelListeners() {
  levelListeners.forEach((fn) => fn());
}

export function subscribeLevels(cb: () => void): () => void {
  levelListeners.add(cb);
  return () => {
    levelListeners.delete(cb);
  };
}

function mergeWithBuiltIns(saved: LevelData[] | null | undefined): LevelData[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return LEVELS_DATA.map((l) => cloneLevelData(l));
  }

  const byId = new Map<string, LevelData>();
  for (const lvl of saved) {
    if (lvl && typeof lvl.id === 'string') {
      byId.set(lvl.id, cloneLevelData(lvl));
    }
  }

  const merged: LevelData[] = [];
  const usedIds = new Set<string>();

  for (const builtIn of LEVELS_DATA) {
    const override = byId.get(builtIn.id);
    merged.push(override ? cloneLevelData(override) : cloneLevelData(builtIn));
    usedIds.add(builtIn.id);
  }

  for (const lvl of saved) {
    if (lvl && typeof lvl.id === 'string' && !usedIds.has(lvl.id)) {
      merged.push(cloneLevelData(lvl));
      usedIds.add(lvl.id);
    }
  }

  return merged;
}

function loadLevelsSyncFromLocalStorage(): LevelData[] {
  try {
    if (typeof localStorage === 'undefined') {
      return LEVELS_DATA.map((l) => cloneLevelData(l));
    }
    const raw = localStorage.getItem(LS_LEVELS_KEY);
    if (!raw) {
      return LEVELS_DATA.map((l) => cloneLevelData(l));
    }
    const parsed = JSON.parse(raw) as LevelData[];
    return mergeWithBuiltIns(parsed);
  } catch {
    return LEVELS_DATA.map((l) => cloneLevelData(l));
  }
}

let runtimeLevels: LevelData[] = loadLevelsSyncFromLocalStorage();

function openLevelsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_LEVELS_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_LEVELS_STORE)) {
        db.createObjectStore(IDB_LEVELS_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open levels IndexedDB'));
  });
}

async function persistLevels(levels: LevelData[]): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_LEVELS_KEY, JSON.stringify(levels));
    }
  } catch {
    // Ignore localStorage errors cleanly
  }

  try {
    const db = await openLevelsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_LEVELS_STORE, 'readwrite');
      tx.objectStore(IDB_LEVELS_STORE).put({ key: IDB_RECORD_KEY, levels });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already written to localStorage
  }
}

export async function hydratePersistedLevels(): Promise<void> {
  try {
    const db = await openLevelsDb();
    const record = await new Promise<{ key: string; levels: LevelData[] } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(IDB_LEVELS_STORE, 'readonly');
        const req = tx.objectStore(IDB_LEVELS_STORE).get(IDB_RECORD_KEY);
        req.onsuccess = () =>
          resolve(req.result as { key: string; levels: LevelData[] } | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();

    if (record && Array.isArray(record.levels) && record.levels.length > 0) {
      const hasLocal =
        typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(LS_LEVELS_KEY));
      if (!hasLocal) {
        runtimeLevels = mergeWithBuiltIns(record.levels);
        notifyLevelListeners();
      }
    }
  } catch {
    // Already hydrated synchronously from localStorage or LEVELS_DATA
  }
}

export function getLevels(): LevelData[] {
  return runtimeLevels;
}

export function isBuiltInLevel(id: string): boolean {
  return BUILT_IN_IDS.has(id);
}

export function saveLevelInStore(level: LevelData): void {
  const copy = cloneLevelData(level);
  const idx = runtimeLevels.findIndex((l) => l.id === copy.id);
  if (idx !== -1) {
    runtimeLevels = runtimeLevels.map((l, i) => (i === idx ? copy : l));
  } else {
    runtimeLevels = [...runtimeLevels, copy];
  }
  void persistLevels(runtimeLevels);
  notifyLevelListeners();
}

export function createNewLevelInStore(): LevelData {
  const blank = createBlankLevel();
  const num = runtimeLevels.length + 1;
  const padded = String(num).padStart(2, '0');
  blank.id = `level_${num}_${Date.now().toString(36).slice(-4)}`;
  blank.title = `${padded} · Custom Arena`;
  runtimeLevels = [...runtimeLevels, cloneLevelData(blank)];
  void persistLevels(runtimeLevels);
  notifyLevelListeners();
  return cloneLevelData(blank);
}

export function deleteLevelFromStore(id: string): boolean {
  if (isBuiltInLevel(id)) return false;
  const next = runtimeLevels.filter((l) => l.id !== id);
  if (next.length === 0 || next.length === runtimeLevels.length) return false;
  runtimeLevels = next;
  void persistLevels(runtimeLevels);
  notifyLevelListeners();
  return true;
}

export function resetBuiltInLevelInStore(id: string): LevelData | null {
  const def = LEVELS_DATA.find((l) => l.id === id);
  if (!def) return null;
  const fresh = cloneLevelData(def);
  runtimeLevels = runtimeLevels.map((l) => (l.id === id ? fresh : l));
  void persistLevels(runtimeLevels);
  notifyLevelListeners();
  return cloneLevelData(fresh);
}

export function exportFullLevelsCode(): string {
  const serialized = JSON.stringify(runtimeLevels, null, 2);
  return `export const LEVELS_DATA: LevelData[] = ${serialized};\n`;
}
