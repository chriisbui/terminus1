import { RotateCcw, Trash2, Upload } from 'lucide-react';
import { ChangeEvent, useEffect, useState } from 'react';
import {
  clearCustomSprite,
  deleteLibrarySprite,
  exportLevelAssetRefs,
  getCustomSpriteMeta,
  getSpriteLibrary,
  IMAGE_ASSET_SLOTS,
  ImageAssetKey,
  setActiveLevelAssetRefs,
  setCustomSprite,
  subscribeAssetChanges,
  updateCustomSpriteAnimation,
  updateLibrarySprite,
  upsertLibrarySprite,
} from '../game/assets';
import { GameEngine } from '../game/engine';

interface EditorSpritesPanelProps {
  engine: GameEngine;
  onForceSync: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image data'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function EditorSpritesPanel({ engine, onForceSync }: EditorSpritesPanelProps) {
  const [, setTick] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [spriteName, setSpriteName] = useState('');
  const [showSlotDefaults, setShowSlotDefaults] = useState(false);

  const library = getSpriteLibrary();

  useEffect(() => {
    return subscribeAssetChanges(() => {
      setTick((t) => t + 1);
    });
  }, []);

  const syncLevelAssetRefs = () => {
    engine.editorLevel.assets = exportLevelAssetRefs(engine.editorLevel.assets);
    setActiveLevelAssetRefs(engine.editorLevel.assets);
    onForceSync();
  };

  const handleLibraryUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const chosenName = spriteName.trim() || file.name.replace(/\.[^/.]+$/, '');
      await upsertLibrarySprite(chosenName, file.name, dataUrl);
      setSpriteName('');
      onForceSync();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load image file');
    }
  };

  const handleSlotFileChange = async (key: ImageAssetKey, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await setCustomSprite(key, file.name, dataUrl);
      syncLevelAssetRefs();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load image file');
    }
  };

  const handleClearSlot = async (key: ImageAssetKey) => {
    await clearCustomSprite(key);
    syncLevelAssetRefs();
  };

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      {errorMsg && (
        <div className="rounded border border-red-500/50 bg-red-950/60 px-2.5 py-1.5 text-[11px] text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Global Shared Sprite & Tile Library */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-100">
            Sprite & Tile Library ({library.length})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            placeholder="Name (e.g. floor_metal)"
            value={spriteName}
            onChange={(e) => setSpriteName(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 text-xs"
          />
          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Add
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,image/*"
              onChange={handleLibraryUpload}
              className="hidden"
            />
          </label>
        </div>

        {library.length === 0 ? (
          <div className="text-[11px] text-slate-400 py-1">
            No library sprites uploaded yet.
          </div>
        ) : (
          <div className="space-y-2">
            {library.map((sp) => (
              <div
                key={sp.id}
                className="rounded-lg border border-slate-800 bg-slate-950/75 p-2 flex flex-col gap-2"
              >
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded border border-slate-700 bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={sp.dataUrl}
                      alt={sp.id}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-mono-tabular font-semibold text-amber-300 truncate">
                      {sp.id}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{sp.fileName}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${sp.id}`}
                    onClick={() => {
                      void deleteLibrarySprite(sp.id).then(onForceSync);
                    }}
                    className="p-1.5 rounded border border-red-500/40 bg-red-950/40 text-red-300 hover:bg-red-900/50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80 font-mono-tabular">
                  <label className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                    <span>Frames</span>
                    <input
                      type="number"
                      min={1}
                      max={32}
                      value={sp.frames}
                      onChange={(e) => {
                        void updateLibrarySprite(sp.id, {
                          frames: Number(e.target.value) || 1,
                        });
                      }}
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-100 text-right"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                    <span>FPS</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={sp.fps}
                      onChange={(e) => {
                        void updateLibrarySprite(sp.id, {
                          fps: Number(e.target.value) || 8,
                        });
                      }}
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-100 text-right"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Global Slot Overrides */}
      <div className="border-t border-slate-800 pt-2">
        <button
          type="button"
          onClick={() => setShowSlotDefaults((v) => !v)}
          className="w-full flex items-center justify-between py-1 text-left font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          <span>Global Role Fallbacks</span>
          <span className="text-[11px] text-slate-400">{showSlotDefaults ? 'Hide' : 'Show'}</span>
        </button>

        {showSlotDefaults && (
          <div className="mt-2 space-y-2">
            {IMAGE_ASSET_SLOTS.map((slot) => {
              const meta = getCustomSpriteMeta(slot.key);
              return (
                <div
                  key={slot.key}
                  className="rounded-lg border border-slate-800 bg-slate-900/75 p-2 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded border border-slate-700 bg-slate-950 flex items-center justify-center overflow-hidden shrink-0">
                      {meta?.dataUrl ? (
                        <img
                          src={meta.dataUrl}
                          alt={slot.label}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] font-mono-tabular text-slate-500 uppercase">
                          {slot.category.slice(0, 3)}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-100 truncate">{slot.label}</div>
                      <div className="font-mono-tabular text-[10px] text-slate-400 truncate">
                        {meta ? meta.fileName : `key: ${slot.key}`}
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-slate-100 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3 h-3" />
                      {meta ? 'Replace' : 'Upload'}
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.gif,image/*"
                        onChange={(e) => handleSlotFileChange(slot.key, e)}
                        className="hidden"
                      />
                    </label>

                    {meta && (
                      <button
                        type="button"
                        aria-label={`Reset ${slot.label} sprite`}
                        onClick={() => handleClearSlot(slot.key)}
                        className="p-1.5 rounded border border-slate-700 bg-slate-950 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {meta && (
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80 font-mono-tabular">
                      <label className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                        <span>Frames</span>
                        <input
                          type="number"
                          min={1}
                          max={32}
                          value={meta.frames}
                          onChange={(e) => {
                            void updateCustomSpriteAnimation(
                              slot.key,
                              Number(e.target.value) || 1,
                              meta.fps
                            );
                          }}
                          className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-100 text-right"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                        <span>FPS</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={meta.fps}
                          onChange={(e) => {
                            void updateCustomSpriteAnimation(
                              slot.key,
                              meta.frames,
                              Number(e.target.value) || 8
                            );
                          }}
                          className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-100 text-right"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
