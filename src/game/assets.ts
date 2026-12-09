import { soundEngine } from './audio';
import { LevelAssetRefs, LibrarySprite } from './types';

/**
 * ============================================================================
 * CENTRAL ASSET CONFIGURATION & IN-EDITOR SPRITE/TEXTURE STORE
 * ============================================================================
 * Supports static paths/URLs in ASSETS.images AND runtime-uploaded local image
 * files (.png, .jpg, .webp, .gif/spritesheet) persisted in IndexedDB
 * (with localStorage fallback for small assets).
 * ============================================================================
 */
export const ASSETS = {
  images: {
    player: '',
    grunt: '',
    trooper: '',
    heavy: '',
    boss: '',
    npc: '',
    floorTile: '',
    wall: '',
    cover: '',
    terminal: '',
    collectible: '',
    sabotage_target: '',
    clue: '',
    objective_zone: '',
  },
  sounds: {
    shoot_primary: '',
    shoot_heavy: '',
    dash: '',
    shield_break: '',
    power_cast: '',
    combo_explosion: '',
    ui_click: '',
  },
} as const;

export type ImageAssetKey = keyof typeof ASSETS.images;
export type SoundAssetKey = keyof typeof ASSETS.sounds;

export interface CustomSpriteMetadata {
  key: ImageAssetKey;
  fileName: string;
  dataUrl: string;
  frames: number;
  fps: number;
  updatedAt: number;
}

export const IMAGE_ASSET_SLOTS: Array<{
  key: ImageAssetKey;
  label: string;
  category: 'Character' | 'Surface' | 'Object';
  hint: string;
}> = [
  { key: 'player', label: 'Player', category: 'Character', hint: 'Rotates toward aim' },
  { key: 'grunt', label: 'Grunt Enemy', category: 'Character', hint: 'Rotates toward aim' },
  { key: 'trooper', label: 'Trooper Enemy', category: 'Character', hint: 'Rotates toward aim' },
  { key: 'heavy', label: 'Heavy Enemy', category: 'Character', hint: 'Rotates toward aim' },
  { key: 'boss', label: 'Boss Enemy', category: 'Character', hint: 'Rotates toward aim' },
  { key: 'npc', label: 'NPCs', category: 'Character', hint: 'Rotates toward aim' },
  { key: 'floorTile', label: 'Floor Tile', category: 'Surface', hint: 'Repeats across arena' },
  { key: 'wall', label: 'Wall Block', category: 'Surface', hint: 'Scales to wall bounds' },
  { key: 'cover', label: 'Half-Cover', category: 'Surface', hint: 'Scales to cover bounds' },
  { key: 'terminal', label: 'Terminal / Switch', category: 'Object', hint: 'Interactable console' },
  { key: 'collectible', label: 'Collectible Item', category: 'Object', hint: 'Data / pickup' },
  { key: 'sabotage_target', label: 'Sabotage Equipment', category: 'Object', hint: 'Destructible target' },
  { key: 'clue', label: 'Clue Point', category: 'Object', hint: 'Investigation node' },
  { key: 'objective_zone', label: 'Zone Decal', category: 'Object', hint: 'Optional zone overlay' },
];

interface ImageRecord {
  src: string;
  img: HTMLImageElement | null;
  ready: boolean;
  failed: boolean;
}

const imageCache = new Map<string, ImageRecord>();
const customSprites = new Map<ImageAssetKey, CustomSpriteMetadata>();
const spriteLibrary = new Map<string, LibrarySprite>();
const activeLevelAssetRefs: LevelAssetRefs = {};
let cachedFloorPattern: { src: string; pattern: CanvasPattern | null } | null = null;
const assetListeners = new Set<() => void>();

const IDB_DB_NAME = 'vanguard_arena_assets_db';
const IDB_DB_VERSION = 2;
const IDB_STORE_NAME = 'sprites';
const IDB_LIBRARY_STORE_NAME = 'sprite_library';
const LS_FALLBACK_KEY = 'vanguard_arena_custom_sprites_v1';
const LS_LIBRARY_FALLBACK_KEY = 'vanguard_arena_sprite_library_v1';

function notifyAssetListeners() {
  assetListeners.forEach((fn) => fn());
}

export function subscribeAssetChanges(cb: () => void): () => void {
  assetListeners.add(cb);
  return () => {
    assetListeners.delete(cb);
  };
}

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_DB_NAME, IDB_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
        db.createObjectStore(IDB_STORE_NAME, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(IDB_LIBRARY_STORE_NAME)) {
        db.createObjectStore(IDB_LIBRARY_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function saveSpriteToStorage(entry: CustomSpriteMetadata): Promise<void> {
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage for smaller sprites if IndexedDB is unavailable
    try {
      const all: Record<string, CustomSpriteMetadata> = {};
      customSprites.forEach((v, k) => {
        all[k] = v;
      });
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(all));
    } catch {
      // Ignore quota errors cleanly
    }
  }
}

async function deleteSpriteFromStorage(key: ImageAssetKey): Promise<void> {
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CustomSpriteMetadata>;
        delete parsed[key];
        localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(parsed));
      }
    } catch {
      // Ignore
    }
  }
}

function syncLibraryToLocalStorageFallback() {
  try {
    const all: LibrarySprite[] = [];
    spriteLibrary.forEach((v) => all.push(v));
    localStorage.setItem(LS_LIBRARY_FALLBACK_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota errors cleanly
  }
}

async function saveLibrarySpriteToStorage(entry: LibrarySprite): Promise<void> {
  syncLibraryToLocalStorageFallback();
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_LIBRARY_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_LIBRARY_STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already written to localStorage
  }
}

async function deleteLibrarySpriteFromStorage(id: string): Promise<void> {
  syncLibraryToLocalStorageFallback();
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_LIBRARY_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_LIBRARY_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already updated
  }
}

export async function hydratePersistedSprites(): Promise<void> {
  // Hydrate small localStorage library cache first if present
  try {
    const rawLib = localStorage.getItem(LS_LIBRARY_FALLBACK_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib) as LibrarySprite[];
      for (const row of parsed) {
        if (row && row.id && row.dataUrl) {
          spriteLibrary.set(row.id, {
            ...row,
            frames: Math.max(1, row.frames || 1),
            fps: Math.max(1, row.fps || 8),
          });
          ensureImageSrcLoaded(`lib:${row.id}`, row.dataUrl);
        }
      }
    }
  } catch {
    // Ignore
  }

  try {
    const db = await openAssetDb();
    const rows = await new Promise<CustomSpriteMetadata[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as CustomSpriteMetadata[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    const libRows = await new Promise<LibrarySprite[]>((resolve, reject) => {
      if (!db.objectStoreNames.contains(IDB_LIBRARY_STORE_NAME)) {
        resolve([]);
        return;
      }
      const tx = db.transaction(IDB_LIBRARY_STORE_NAME, 'readonly');
      const req = tx.objectStore(IDB_LIBRARY_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as LibrarySprite[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    for (const row of rows) {
      if (row && row.key && row.dataUrl) {
        customSprites.set(row.key, {
          ...row,
          frames: Math.max(1, row.frames || 1),
          fps: Math.max(1, row.fps || 8),
        });
        ensureImageSrcLoaded(row.key, row.dataUrl);
      }
    }
    for (const row of libRows) {
      if (row && row.id && row.dataUrl) {
        spriteLibrary.set(row.id, {
          ...row,
          frames: Math.max(1, row.frames || 1),
          fps: Math.max(1, row.fps || 8),
        });
        ensureImageSrcLoaded(`lib:${row.id}`, row.dataUrl);
      }
    }

    if (rows.length > 0 || libRows.length > 0) {
      cachedFloorPattern = null;
      notifyAssetListeners();
    }
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CustomSpriteMetadata>;
        for (const row of Object.values(parsed)) {
          if (row && row.key && row.dataUrl) {
            customSprites.set(row.key, row);
            ensureImageSrcLoaded(row.key, row.dataUrl);
          }
        }
        cachedFloorPattern = null;
        notifyAssetListeners();
      }
    } catch {
      // Ignore
    }
  }
}

export function setActiveLevelAssetRefs(refs?: LevelAssetRefs) {
  (Object.keys(activeLevelAssetRefs) as ImageAssetKey[]).forEach((k) => {
    delete activeLevelAssetRefs[k];
  });
  if (refs) {
    (Object.keys(refs) as ImageAssetKey[]).forEach((k) => {
      const val = refs[k];
      if (val) activeLevelAssetRefs[k] = val;
    });
  }
  cachedFloorPattern = null;
}

export async function setCustomSprite(
  key: ImageAssetKey,
  fileName: string,
  dataUrl: string,
  frames = 1,
  fps = 8
): Promise<void> {
  const entry: CustomSpriteMetadata = {
    key,
    fileName,
    dataUrl,
    frames: Math.max(1, Math.round(frames)),
    fps: Math.max(1, Math.round(fps)),
    updatedAt: Date.now(),
  };
  customSprites.set(key, entry);
  ensureImageSrcLoaded(key, dataUrl);
  if (key === 'floorTile') cachedFloorPattern = null;
  await saveSpriteToStorage(entry);
  notifyAssetListeners();
}

export async function updateCustomSpriteAnimation(
  key: ImageAssetKey,
  frames: number,
  fps: number
): Promise<void> {
  const existing = customSprites.get(key);
  if (!existing) return;
  const updated: CustomSpriteMetadata = {
    ...existing,
    frames: Math.max(1, Math.round(frames)),
    fps: Math.max(1, Math.round(fps)),
    updatedAt: Date.now(),
  };
  customSprites.set(key, updated);
  await saveSpriteToStorage(updated);
  notifyAssetListeners();
}

export async function clearCustomSprite(key: ImageAssetKey): Promise<void> {
  customSprites.delete(key);
  imageCache.delete(key);
  if (key === 'floorTile') cachedFloorPattern = null;
  await deleteSpriteFromStorage(key);
  notifyAssetListeners();
}

export function getCustomSpriteMeta(key: ImageAssetKey): CustomSpriteMetadata | null {
  return customSprites.get(key) ?? null;
}

export function exportLevelAssetRefs(existing?: LevelAssetRefs): LevelAssetRefs {
  const out: LevelAssetRefs = { ...(existing ?? {}) };
  customSprites.forEach((meta, key) => {
    out[key] = `custom:${key}:${meta.fileName}`;
  });
  return out;
}

// ============================================================================
// GLOBAL SPRITE & TILE LIBRARY
// ============================================================================

export function sanitizeSpriteId(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `sprite_${Date.now().toString(36)}`;
}

export function getSpriteLibrary(): LibrarySprite[] {
  return Array.from(spriteLibrary.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function getLibrarySprite(id?: string): LibrarySprite | null {
  if (!id) return null;
  return spriteLibrary.get(id) ?? null;
}

export async function upsertLibrarySprite(
  rawName: string,
  fileName: string,
  dataUrl: string,
  frames = 1,
  fps = 8
): Promise<LibrarySprite> {
  const id = sanitizeSpriteId(rawName || fileName);
  const entry: LibrarySprite = {
    id,
    name: rawName.trim() || id,
    fileName,
    dataUrl,
    frames: Math.max(1, Math.round(frames)),
    fps: Math.max(1, Math.round(fps)),
    updatedAt: Date.now(),
  };
  spriteLibrary.set(id, entry);
  ensureImageSrcLoaded(`lib:${id}`, dataUrl);
  cachedFloorPattern = null;
  await saveLibrarySpriteToStorage(entry);
  notifyAssetListeners();
  return entry;
}

export async function updateLibrarySprite(
  id: string,
  patch: Partial<Pick<LibrarySprite, 'name' | 'frames' | 'fps'>>
): Promise<void> {
  const existing = spriteLibrary.get(id);
  if (!existing) return;
  const updated: LibrarySprite = {
    ...existing,
    name: patch.name !== undefined ? patch.name : existing.name,
    frames: patch.frames !== undefined ? Math.max(1, Math.round(patch.frames)) : existing.frames,
    fps: patch.fps !== undefined ? Math.max(1, Math.round(patch.fps)) : existing.fps,
    updatedAt: Date.now(),
  };
  spriteLibrary.set(id, updated);
  await saveLibrarySpriteToStorage(updated);
  notifyAssetListeners();
}

export async function deleteLibrarySprite(id: string): Promise<void> {
  spriteLibrary.delete(id);
  imageCache.delete(`lib:${id}`);
  cachedFloorPattern = null;
  await deleteLibrarySpriteFromStorage(id);
  notifyAssetListeners();
}

function resolveAssetSource(key: ImageAssetKey): string {
  const uploaded = customSprites.get(key);
  if (uploaded?.dataUrl) return uploaded.dataUrl;

  const levelRef = activeLevelAssetRefs[key]?.trim();
  if (levelRef) {
    if (levelRef.startsWith('custom:')) {
      // Custom ref pointing to local persisted sprite (if missing in storage, falls back to ASSETS or geometry)
      const parts = levelRef.split(':');
      const refKey = parts[1] as ImageAssetKey | undefined;
      if (refKey && customSprites.get(refKey)?.dataUrl) {
        return customSprites.get(refKey)!.dataUrl;
      }
    } else {
      return levelRef;
    }
  }

  return ASSETS.images[key]?.trim() ?? '';
}

function ensureImageSrcLoaded(cacheKey: string, src: string): ImageRecord {
  const existing = imageCache.get(cacheKey);
  if (existing && existing.src === src) {
    return existing;
  }

  if (!src || typeof Image === 'undefined') {
    const emptyRecord: ImageRecord = { src, img: null, ready: false, failed: false };
    imageCache.set(cacheKey, emptyRecord);
    return emptyRecord;
  }

  const img = new Image();
  const record: ImageRecord = { src, img, ready: false, failed: false };
  img.onload = () => {
    record.ready = img.naturalWidth > 0 && img.naturalHeight > 0;
  };
  img.onerror = () => {
    record.failed = true;
    record.ready = false;
  };
  img.src = src;
  imageCache.set(cacheKey, record);
  return record;
}

/** Preloads all configured image assets + persisted custom sprites once at startup. */
export function preloadImageAssets() {
  (Object.keys(ASSETS.images) as ImageAssetKey[]).forEach((key) => {
    ensureImageSrcLoaded(key, resolveAssetSource(key));
  });
  void hydratePersistedSprites();
}

/**
 * Returns the loaded HTMLImageElement for a given key, or null if the path is
 * empty or failed to load (triggering automatic geometric shape fallback).
 */
export function getImageAsset(key: ImageAssetKey): HTMLImageElement | null {
  const src = resolveAssetSource(key);
  if (!src) return null;
  const rec = ensureImageSrcLoaded(key, src);
  if (!rec.ready || rec.failed || !rec.img || !rec.img.complete || rec.img.naturalWidth === 0) {
    return null;
  }
  return rec.img;
}

/**
 * Draws an image asset (supporting horizontal spritesheets if frames > 1).
 * Returns true if drawn, false if asset unavailable (caller falls back to vector shape).
 */
export function drawSpriteAsset(
  ctx: CanvasRenderingContext2D,
  key: ImageAssetKey,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  timeElapsed = 0
): boolean {
  const img = getImageAsset(key);
  if (!img) return false;
  const meta = customSprites.get(key);
  const frames = meta?.frames && meta.frames > 1 ? meta.frames : 1;
  if (frames > 1) {
    const fps = meta?.fps ?? 8;
    const frameIndex = Math.floor(timeElapsed * fps) % frames;
    const fw = img.naturalWidth / frames;
    const fh = img.naturalHeight;
    ctx.drawImage(img, frameIndex * fw, 0, fw, fh, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  return true;
}

export function getLibraryImage(spriteId?: string): { img: HTMLImageElement; meta: LibrarySprite } | null {
  if (!spriteId) return null;
  const meta = spriteLibrary.get(spriteId);
  if (!meta?.dataUrl) return null;
  const rec = ensureImageSrcLoaded(`lib:${spriteId}`, meta.dataUrl);
  if (!rec.ready || rec.failed || !rec.img || !rec.img.complete || rec.img.naturalWidth === 0) {
    return null;
  }
  return { img: rec.img, meta };
}

export function drawLibrarySprite(
  ctx: CanvasRenderingContext2D,
  spriteId: string | undefined,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  timeElapsed = 0
): boolean {
  if (!spriteId) return false;
  const resolved = getLibraryImage(spriteId);
  if (!resolved) return false;
  const { img, meta } = resolved;
  const frames = meta.frames > 1 ? meta.frames : 1;
  if (frames > 1) {
    const fps = meta.fps || 8;
    const frameIndex = Math.floor(timeElapsed * fps) % frames;
    const fw = img.naturalWidth / frames;
    const fh = img.naturalHeight;
    ctx.drawImage(img, frameIndex * fw, 0, fw, fh, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, dx, dy, dw, dh);
  }
  return true;
}

/**
 * Returns a repeating CanvasPattern for floorTile if loaded, or null to fall
 * back to the tactical grid floor.
 */
export function getFloorTilePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const img = getImageAsset('floorTile');
  if (!img) {
    cachedFloorPattern = null;
    return null;
  }
  const src = resolveAssetSource('floorTile');
  if (cachedFloorPattern && cachedFloorPattern.src === src) {
    return cachedFloorPattern.pattern;
  }
  const pattern = ctx.createPattern(img, 'repeat');
  cachedFloorPattern = { src, pattern };
  return pattern;
}

export function getFloorPatternForSpriteId(
  ctx: CanvasRenderingContext2D,
  floorSpriteId?: string
): CanvasPattern | null {
  if (floorSpriteId) {
    const lib = getLibraryImage(floorSpriteId);
    if (lib) {
      const cacheKey = `lib:${floorSpriteId}:${lib.meta.updatedAt}`;
      if (cachedFloorPattern && cachedFloorPattern.src === cacheKey) {
        return cachedFloorPattern.pattern;
      }
      const pattern = ctx.createPattern(lib.img, 'repeat');
      cachedFloorPattern = { src: cacheKey, pattern };
      return pattern;
    }
  }
  return getFloorTilePattern(ctx);
}

// ============================================================================
// AUDIO BUFFER CACHE + PLAYSOUND HELPER
// ============================================================================

interface SoundBufferRecord {
  src: string;
  buffer: AudioBuffer | null;
  loading: boolean;
  failed: boolean;
}

const soundBufferCache = new Map<SoundAssetKey, SoundBufferRecord>();

function triggerSoundBufferLoad(key: SoundAssetKey) {
  const src = ASSETS.sounds[key]?.trim() ?? '';
  if (!src) return;
  const existing = soundBufferCache.get(key);
  if (existing && existing.src === src) return;

  const ctx = soundEngine.getContext();
  if (!ctx) return;

  const record: SoundBufferRecord = { src, buffer: null, loading: true, failed: false };
  soundBufferCache.set(key, record);

  fetch(src)
    .then((res) => {
      if (!res.ok) throw new Error('Audio fetch failed');
      return res.arrayBuffer();
    })
    .then((arr) => ctx.decodeAudioData(arr))
    .then((decoded) => {
      record.buffer = decoded;
      record.loading = false;
    })
    .catch(() => {
      record.failed = true;
      record.loading = false;
    });
}

export function playSound(name: SoundAssetKey, variant?: string) {
  if (soundEngine.isMuted()) return;

  const src = ASSETS.sounds[name]?.trim() ?? '';
  const pitch = 0.95 + Math.random() * 0.1;

  if (src) {
    triggerSoundBufferLoad(name);
    const rec = soundBufferCache.get(name);
    const ctx = soundEngine.getContext();
    if (rec && rec.buffer && ctx) {
      const source = ctx.createBufferSource();
      source.buffer = rec.buffer;
      source.playbackRate.value = pitch;
      const gain = ctx.createGain();
      gain.gain.value = 0.55;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      return;
    }
  }

  switch (name) {
    case 'shoot_primary':
      if (variant === 'smg') soundEngine.playSmg(pitch);
      else if (variant === 'pistol') soundEngine.playPistol(pitch);
      else soundEngine.playRifle(pitch);
      break;
    case 'shoot_heavy':
      if (variant === 'sniper') soundEngine.playSniper(pitch);
      else soundEngine.playShotgun(pitch);
      break;
    case 'dash':
      soundEngine.playDash(pitch);
      break;
    case 'shield_break':
      soundEngine.playShieldBreak(pitch);
      break;
    case 'power_cast':
      soundEngine.playPowerByVariant(variant, pitch);
      break;
    case 'combo_explosion':
      soundEngine.playBioticExplosion(pitch);
      break;
    case 'ui_click':
      soundEngine.playUiClick(pitch);
      break;
  }
}
