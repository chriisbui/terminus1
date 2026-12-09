import { AlertCircle, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { getSpriteLibrary, playSound } from '../game/assets';
import { GameEngine } from '../game/engine';
import { LevelData } from '../game/types';

export type AiPromptMode = 'create' | 'edit';

interface EditorAiGeneratorModalProps {
  engine: GameEngine;
  initialMode?: AiPromptMode;
  onClose: () => void;
  onGenerated: () => void;
  onErrorToast: (message: string) => void;
}

export function EditorAiGeneratorModal({
  engine,
  initialMode = 'create',
  onClose,
  onGenerated,
  onErrorToast,
}: EditorAiGeneratorModalProps) {
  const [mode, setMode] = useState<AiPromptMode>(initialMode);
  const [prompt, setPrompt] = useState('');
  const [applyMode, setApplyMode] = useState<'replace' | 'new'>('new');
  const [loading, setLoading] = useState(false);

  const spriteIds = getSpriteLibrary().map((s) => s.id);
  const currentLevel = engine.editorLevel;

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      onErrorToast(
        mode === 'edit'
          ? 'Describe the edits to apply before submitting.'
          : 'Describe the mission before generating.'
      );
      return;
    }

    playSound('ui_click');
    setLoading(true);
    try {
      const res = await fetch('/api/dev/generate-level', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'edit'
            ? {
                mode: 'edit',
                prompt: trimmed,
                currentLevel,
                spriteIds,
              }
            : {
                mode: 'create',
                prompt: trimmed,
                spriteIds,
              }
        ),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        level?: LevelData;
        error?: string;
      };

      if (!res.ok || !payload.level) {
        throw new Error(payload.error || `Request failed (${res.status}).`);
      }

      engine.applyGeneratedLevelToEditor(
        payload.level,
        mode === 'edit' ? 'replace' : applyMode
      );
      onGenerated();
      onClose();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to process level prompt.';
      onErrorToast(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0F172A] p-5 shadow-2xl flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            {mode === 'edit' ? (
              <Wand2 className="w-4 h-4 text-sky-400" />
            ) : (
              <Sparkles className="w-4 h-4 text-violet-400" />
            )}
            <h3 className="font-display text-sm font-semibold text-white">
              {mode === 'edit' ? 'Edit Level via Prompt' : 'Generate from Prompt'}
            </h3>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Close AI Level Prompt"
            className="p-1 rounded text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-950 border border-slate-800">
          <button
            type="button"
            disabled={loading}
            onClick={() => setMode('create')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'create'
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Generate New
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => setMode('edit')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === 'edit'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Edit Current
          </button>
        </div>

        {mode === 'edit' && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs text-slate-300 flex items-center justify-between gap-2">
            <span className="truncate font-medium text-slate-100">{currentLevel.title}</span>
            <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
              {currentLevel.width}×{currentLevel.height}
            </span>
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-300">
            {mode === 'edit' ? 'Edit Instructions' : 'Mission Description'}
          </span>
          <textarea
            rows={5}
            value={prompt}
            disabled={loading}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              mode === 'edit'
                ? 'Describe changes to layout, corridors, cover, objectives, enemy waves, or dialogue...'
                : 'Describe arena layout, corridors & open spaces, cover density, objective types, enemy pacing, and story tone...'
            }
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />
        </label>

        {mode === 'create' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-300">Target</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setApplyMode('new')}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  applyMode === 'new'
                    ? 'border-violet-400 bg-violet-950/60 text-violet-100'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                Create as New Level
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => setApplyMode('replace')}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  applyMode === 'replace'
                    ? 'border-violet-400 bg-violet-950/60 text-violet-100'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                Replace Current Level
              </button>
            </div>
          </div>
        )}

        {spriteIds.length > 0 && (
          <div className="text-[11px] font-mono-tabular text-slate-400">
            Sprite Library available: {spriteIds.join(', ')}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-800">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium disabled:opacity-40 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || !prompt.trim()}
            onClick={handleSubmit}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
              mode === 'edit'
                ? 'bg-sky-400 hover:bg-sky-300'
                : 'bg-violet-500 hover:bg-violet-400'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {mode === 'edit' ? 'Applying Edits...' : 'Generating...'}
              </>
            ) : mode === 'edit' ? (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                Apply Edits
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate Level
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EditorErrorToast({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="absolute bottom-14 right-4 z-50 max-w-sm flex items-start gap-2.5 rounded-lg border border-red-500/60 bg-red-950/95 px-3.5 py-2.5 text-xs text-red-100 shadow-2xl"
    >
      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
      <span className="flex-1 leading-snug">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="p-0.5 rounded text-red-300 hover:text-white cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
