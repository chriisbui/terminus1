import { Check, Copy, Plus, Radio, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { ChangeEvent, useEffect, useState } from 'react';
import {
  createNewCharacterInStore,
  deleteCharacterFromStore,
  exportFullCharactersCode,
  getCharacters,
  isBuiltInCharacter,
  resetBuiltInCharacterInStore,
  saveCharacterInStore,
  subscribeCharacters,
} from '../game/charactersStore';
import { CharacterDef } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function EditorCharactersPanel() {
  const [, setTick] = useState(0);
  const characters = getCharacters();
  const [selectedId, setSelectedId] = useState<string>(() => characters[0]?.id ?? '');
  const [idDraft, setIdDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    return subscribeCharacters(() => setTick((t) => t + 1));
  }, []);

  const selected: CharacterDef | undefined =
    characters.find((c) => c.id === selectedId) ?? characters[0];

  useEffect(() => {
    if (selected) {
      setIdDraft(selected.id);
    }
  }, [selected?.id]);

  const updateSelected = (patch: Partial<CharacterDef>) => {
    if (!selected) return;
    saveCharacterInStore({ ...selected, ...patch });
  };

  const handlePortraitUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selected) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      updateSelected({ portraitUrl: dataUrl });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load portrait');
    }
  };

  const handleCommitId = () => {
    if (!selected || isBuiltInCharacter(selected.id)) return;
    const clean = idDraft
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!clean || clean === selected.id) {
      setIdDraft(selected.id);
      return;
    }
    if (characters.some((c) => c.id === clean)) {
      setErrorMsg(`ID "${clean}" already exists.`);
      setIdDraft(selected.id);
      return;
    }
    setErrorMsg(null);
    const oldId = selected.id;
    saveCharacterInStore({ ...selected, id: clean }, oldId);
    setSelectedId(clean);
  };

  const handleExportCode = async () => {
    try {
      await navigator.clipboard.writeText(exportFullCharactersCode());
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setErrorMsg('Clipboard unavailable.');
    }
  };

  const builtIn = selected ? isBuiltInCharacter(selected.id) : false;

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-100">
          Characters ({characters.length})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportCode}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] cursor-pointer"
          >
            {copiedCode ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            {copiedCode ? 'Copied' : 'Export'}
          </button>
          <button
            type="button"
            onClick={() => {
              const created = createNewCharacterInStore();
              setSelectedId(created.id);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            New Character
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded border border-red-500/50 bg-red-950/60 px-2.5 py-1.5 text-[11px] text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Character Roster Selector */}
      <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
        {characters.map((ch) => {
          const active = selected?.id === ch.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setSelectedId(ch.id);
                setErrorMsg(null);
              }}
              className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                active
                  ? 'border-sky-400 bg-sky-950/50 text-white'
                  : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-700'
              }`}
            >
              <CharacterAvatar character={ch} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[11px] truncate">{ch.name}</div>
                <div className="text-[10px] text-slate-400 truncate">{ch.role}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Character Editor */}
      {selected && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-100 truncate">{selected.name}</span>
            <div className="flex items-center gap-1">
              {builtIn ? (
                <button
                  type="button"
                  onClick={() => {
                    resetBuiltInCharacterInStore(selected.id);
                    setErrorMsg(null);
                  }}
                  title="Reset built-in character"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-700 bg-slate-950 text-slate-300 hover:text-white text-[11px] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const remaining = characters.filter((c) => c.id !== selected.id);
                    deleteCharacterFromStore(selected.id);
                    setSelectedId(remaining[0]?.id ?? '');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-500/40 bg-red-950/50 text-red-300 hover:bg-red-900/60 text-[11px] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-0.5">
              <span className="text-[11px] text-slate-400">ID</span>
              <input
                type="text"
                value={idDraft}
                disabled={builtIn}
                onChange={(e) => setIdDraft(e.target.value)}
                onBlur={handleCommitId}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono-tabular disabled:opacity-60"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <span className="text-[11px] text-slate-400">Role</span>
              <input
                type="text"
                list="vanguard-char-roles"
                value={selected.role}
                onChange={(e) => updateSelected({ role: e.target.value })}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
              />
              <datalist id="vanguard-char-roles">
                <option value="Command" />
                <option value="Squadmate" />
                <option value="Mercenary" />
                <option value="Informant" />
                <option value="Scientist" />
                <option value="Civilian" />
              </datalist>
            </label>
          </div>

          <label className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">Display Name</span>
            <input
              type="text"
              value={selected.name}
              onChange={(e) => updateSelected({ name: e.target.value })}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>

          {/* Portrait Upload / Path */}
          <div className="space-y-1.5">
            <span className="block text-[11px] text-slate-400">Portrait (PNG / JPG / WEBP)</span>
            <div className="flex items-center gap-2">
              <CharacterAvatar character={selected} size="lg" />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] cursor-pointer">
                    <Upload className="w-3 h-3" />
                    Upload Portrait
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                      onChange={handlePortraitUpload}
                      className="hidden"
                    />
                  </label>
                  {selected.portraitUrl && (
                    <button
                      type="button"
                      onClick={() => updateSelected({ portraitUrl: undefined })}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-950 text-slate-300 hover:text-white text-[11px] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Or asset path (/assets/...)"
                  value={
                    selected.portraitUrl?.startsWith('data:')
                      ? '(uploaded image)'
                      : selected.portraitUrl ?? ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val !== '(uploaded image)') {
                      updateSelected({ portraitUrl: val || undefined });
                    }
                  }}
                  className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-[11px]"
                />
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">World Sprite Path (Optional)</span>
            <input
              type="text"
              placeholder="Reserved for in-level spawning"
              value={selected.worldSpriteUrl ?? ''}
              onChange={(e) => updateSelected({ worldSpriteUrl: e.target.value || undefined })}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-200 text-[11px]"
            />
          </label>

          {/* Live Dialogue Box Preview */}
          <div className="pt-1">
            <div className="text-[11px] text-slate-400 mb-1">Dialogue Box Preview</div>
            <div className="rounded-xl border border-sky-500/50 bg-[#0B1220] px-3.5 py-3 shadow-lg">
              <div className="flex items-start gap-3">
                <CharacterAvatar character={selected} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{selected.name || 'Unnamed'}</span>
                    {selected.role && (
                      <span className="text-slate-400 font-normal truncate">
                        · {selected.role}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-100 leading-relaxed">
                    Comms check complete. Standing by for mission orders.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
