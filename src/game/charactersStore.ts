import {
  CHARACTERS_DATA,
  cloneCharacterDef,
  createBlankCharacter,
} from './charactersData';
import { CharacterDef } from './types';

const LS_CHARACTERS_KEY = 'vanguard_arena_characters_v1';
const IDB_CHARACTERS_DB = 'vanguard_arena_characters_db';
const IDB_CHARACTERS_STORE = 'characters_state';
const IDB_RECORD_KEY = 'all_characters';

const BUILT_IN_CHAR_IDS = new Set(CHARACTERS_DATA.map((c) => c.id));
const characterListeners = new Set<() => void>();

function notifyCharacterListeners() {
  characterListeners.forEach((fn) => fn());
}

export function subscribeCharacters(cb: () => void): () => void {
  characterListeners.add(cb);
  return () => {
    characterListeners.delete(cb);
  };
}

function mergeWithBuiltIns(saved: CharacterDef[] | null | undefined): CharacterDef[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return CHARACTERS_DATA.map((c) => cloneCharacterDef(c));
  }

  const byId = new Map<string, CharacterDef>();
  for (const ch of saved) {
    if (ch && typeof ch.id === 'string' && ch.id.trim()) {
      byId.set(ch.id, cloneCharacterDef(ch));
    }
  }

  const merged: CharacterDef[] = [];
  const usedIds = new Set<string>();

  for (const builtIn of CHARACTERS_DATA) {
    const override = byId.get(builtIn.id);
    merged.push(override ? cloneCharacterDef(override) : cloneCharacterDef(builtIn));
    usedIds.add(builtIn.id);
  }

  for (const ch of saved) {
    if (ch && typeof ch.id === 'string' && ch.id.trim() && !usedIds.has(ch.id)) {
      merged.push(cloneCharacterDef(ch));
      usedIds.add(ch.id);
    }
  }

  return merged;
}

function loadCharactersSyncFromLocalStorage(): CharacterDef[] {
  try {
    if (typeof localStorage === 'undefined') {
      return CHARACTERS_DATA.map((c) => cloneCharacterDef(c));
    }
    const raw = localStorage.getItem(LS_CHARACTERS_KEY);
    if (!raw) {
      return CHARACTERS_DATA.map((c) => cloneCharacterDef(c));
    }
    const parsed = JSON.parse(raw) as CharacterDef[];
    return mergeWithBuiltIns(parsed);
  } catch {
    return CHARACTERS_DATA.map((c) => cloneCharacterDef(c));
  }
}

let runtimeCharacters: CharacterDef[] = loadCharactersSyncFromLocalStorage();

function openCharactersDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_CHARACTERS_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_CHARACTERS_STORE)) {
        db.createObjectStore(IDB_CHARACTERS_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open characters IndexedDB'));
  });
}

async function persistCharacters(chars: CharacterDef[]): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_CHARACTERS_KEY, JSON.stringify(chars));
    }
  } catch {
    // Ignore localStorage quota errors (IndexedDB handles large base64 portraits)
  }

  try {
    const db = await openCharactersDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_CHARACTERS_STORE, 'readwrite');
      tx.objectStore(IDB_CHARACTERS_STORE).put({ key: IDB_RECORD_KEY, characters: chars });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already written to localStorage
  }
}

export async function hydratePersistedCharacters(): Promise<void> {
  try {
    const db = await openCharactersDb();
    const record = await new Promise<{ key: string; characters: CharacterDef[] } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(IDB_CHARACTERS_STORE, 'readonly');
        const req = tx.objectStore(IDB_CHARACTERS_STORE).get(IDB_RECORD_KEY);
        req.onsuccess = () =>
          resolve(req.result as { key: string; characters: CharacterDef[] } | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();

    if (record && Array.isArray(record.characters) && record.characters.length > 0) {
      runtimeCharacters = mergeWithBuiltIns(record.characters);
      notifyCharacterListeners();
    }
  } catch {
    // Already hydrated synchronously from localStorage or CHARACTERS_DATA
  }
}

export function getCharacters(): CharacterDef[] {
  return runtimeCharacters;
}

export function isBuiltInCharacter(id: string): boolean {
  return BUILT_IN_CHAR_IDS.has(id);
}

export function resolveCharacter(characterId?: string, speakerName?: string): CharacterDef | null {
  if (characterId) {
    const byId = runtimeCharacters.find((c) => c.id === characterId);
    if (byId) return byId;
  }
  if (speakerName) {
    const normalized = speakerName.trim().toLowerCase();
    const byName = runtimeCharacters.find(
      (c) => c.name.trim().toLowerCase() === normalized || c.id.toLowerCase() === normalized
    );
    if (byName) return byName;
  }
  return null;
}

export function saveCharacterInStore(char: CharacterDef, previousId?: string): void {
  const copy = cloneCharacterDef(char);
  const lookupId = previousId || copy.id;
  const idx = runtimeCharacters.findIndex((c) => c.id === lookupId);
  if (idx !== -1) {
    runtimeCharacters = runtimeCharacters.map((c, i) => (i === idx ? copy : c));
  } else {
    runtimeCharacters = [...runtimeCharacters, copy];
  }
  void persistCharacters(runtimeCharacters);
  notifyCharacterListeners();
}

export function createNewCharacterInStore(): CharacterDef {
  const blank = createBlankCharacter(runtimeCharacters.length);
  runtimeCharacters = [...runtimeCharacters, cloneCharacterDef(blank)];
  void persistCharacters(runtimeCharacters);
  notifyCharacterListeners();
  return cloneCharacterDef(blank);
}

export function deleteCharacterFromStore(id: string): boolean {
  if (isBuiltInCharacter(id)) return false;
  const next = runtimeCharacters.filter((c) => c.id !== id);
  if (next.length === runtimeCharacters.length) return false;
  runtimeCharacters = next;
  void persistCharacters(runtimeCharacters);
  notifyCharacterListeners();
  return true;
}

export function resetBuiltInCharacterInStore(id: string): CharacterDef | null {
  const def = CHARACTERS_DATA.find((c) => c.id === id);
  if (!def) return null;
  const fresh = cloneCharacterDef(def);
  runtimeCharacters = runtimeCharacters.map((c) => (c.id === id ? fresh : c));
  void persistCharacters(runtimeCharacters);
  notifyCharacterListeners();
  return cloneCharacterDef(fresh);
}

export function exportFullCharactersCode(): string {
  const serialized = JSON.stringify(runtimeCharacters, null, 2);
  return `import { CharacterDef } from './types';\n\nexport const CHARACTERS_DATA: CharacterDef[] = ${serialized};\n`;
}
