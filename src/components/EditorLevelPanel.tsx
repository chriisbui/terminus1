import { useEffect, useState } from 'react';
import { getLibrarySprite, getSpriteLibrary, subscribeAssetChanges } from '../game/assets';
import { GameEngine } from '../game/engine';

interface EditorLevelPanelProps {
  engine: GameEngine;
  onForceSync: () => void;
  onOpenSpritesTab: () => void;
}

export function EditorLevelPanel({
  engine,
  onForceSync,
  onOpenSpritesTab,
}: EditorLevelPanelProps) {
  const [, setTick] = useState(0);
  const level = engine.editorLevel;
  const sprites = getSpriteLibrary();

  useEffect(() => {
    return subscribeAssetChanges(() => setTick((t) => t + 1));
  }, []);

  const renderSpriteSelector = (
    label: string,
    value: string | undefined,
    fallbackLabel: string,
    onChange: (next?: string) => void
  ) => {
    const preview = getLibrarySprite(value);
    return (
      <label className="flex flex-col gap-1">
        <span className="text-[11px] text-slate-400">{label}</span>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded border border-slate-700 bg-slate-950 flex items-center justify-center overflow-hidden shrink-0">
            {preview?.dataUrl ? (
              <img
                src={preview.dataUrl}
                alt={preview.name}
                className="w-full h-full object-contain"
              />
            ) : (
              <span className="text-[9px] font-mono-tabular text-slate-500">DEF</span>
            )}
          </div>
          <select
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100 text-xs cursor-pointer"
          >
            <option value="">{fallbackLabel}</option>
            {sprites.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.id} ({sp.fileName})
              </option>
            ))}
          </select>
        </div>
      </label>
    );
  };

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-100">Level Metadata</span>
          <span className="font-mono-tabular text-[10px] text-slate-400">{level.id}</span>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">Title</span>
          <input
            type="text"
            value={level.title}
            onChange={(e) => {
              engine.updateEditorLevelMeta({ title: e.target.value });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-slate-400">Briefing Text</span>
          <textarea
            rows={3}
            value={level.briefingText}
            onChange={(e) => {
              engine.updateEditorLevelMeta({ briefingText: e.target.value });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>

        <div className="grid grid-cols-2 gap-2 font-mono-tabular">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">Width (px)</span>
            <input
              type="number"
              min={800}
              max={4000}
              step={40}
              value={level.width}
              onChange={(e) => {
                engine.updateEditorLevelMeta({ width: Number(e.target.value) });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">Height (px)</span>
            <input
              type="number"
              min={600}
              max={3000}
              step={40}
              value={level.height}
              onChange={(e) => {
                engine.updateEditorLevelMeta({ height: Number(e.target.value) });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-100">Level Surface & Default Sprites</span>
          <button
            type="button"
            onClick={onOpenSpritesTab}
            className="text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            Manage Library
          </button>
        </div>

        {renderSpriteSelector(
          'Floor Tile (floorSpriteId)',
          level.floorSpriteId,
          'Default tactical grid',
          (floorSpriteId) => {
            engine.updateEditorLevelMeta({ floorSpriteId });
            onForceSync();
          }
        )}

        {renderSpriteSelector(
          'Default Wall (wallSpriteId)',
          level.wallSpriteId,
          'Default wall geometry',
          (wallSpriteId) => {
            engine.updateEditorLevelMeta({ wallSpriteId });
            onForceSync();
          }
        )}

        {renderSpriteSelector(
          'Default Half-Cover (halfCoverSpriteId)',
          level.halfCoverSpriteId,
          'Default cover geometry',
          (halfCoverSpriteId) => {
            engine.updateEditorLevelMeta({ halfCoverSpriteId });
            onForceSync();
          }
        )}
      </div>
    </div>
  );
}
