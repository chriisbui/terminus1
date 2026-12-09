import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getLibrarySprite, getSpriteLibrary, subscribeAssetChanges } from '../game/assets';
import { GameEngine } from '../game/engine';
import {
  DialogueTrigger,
  EnemyType,
  InteractableKind,
  NpcRole,
  WaveTrigger,
} from '../game/types';

interface EditorHooksAndInspectorProps {
  engine: GameEngine;
  mode: 'inspector' | 'waves';
  onForceSync: () => void;
}

const WAVE_TRIGGERS: WaveTrigger[] = ['start', 'wave_cleared', 'objective_complete', 'manual'];
const DIALOGUE_TRIGGERS: DialogueTrigger[] = ['start', 'wave_cleared', 'objective_complete', 'manual'];
const INTERACTABLE_KINDS: InteractableKind[] = ['terminal', 'collectible', 'sabotage_target', 'clue'];
const NPC_ROLES: NpcRole[] = ['defend', 'escort', 'rescue', 'dialogue', 'ally'];
const ENEMY_TYPES: EnemyType[] = ['grunt', 'trooper', 'heavy'];

export function EditorHooksAndInspector({
  engine,
  mode,
  onForceSync,
}: EditorHooksAndInspectorProps) {
  const [, setTick] = useState(0);
  useEffect(() => {
    return subscribeAssetChanges(() => setTick((t) => t + 1));
  }, []);

  const level = engine.editorLevel;
  const sel = engine.editorSelected;
  const sprites = getSpriteLibrary();

  const renderSpriteField = (
    value: string | undefined,
    fallbackText: string,
    onChange: (next?: string) => void
  ) => {
    const preview = getLibrarySprite(value);
    return (
      <label className="flex flex-col gap-0.5">
        <span className="text-[11px] text-slate-400">Sprite Override (spriteId)</span>
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded border border-slate-700 bg-slate-950 flex items-center justify-center overflow-hidden shrink-0">
            {preview?.dataUrl ? (
              <img src={preview.dataUrl} alt={preview.id} className="w-full h-full object-contain" />
            ) : (
              <span className="text-[8px] font-mono-tabular text-slate-500">DEF</span>
            )}
          </div>
          <select
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value || undefined)}
            className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100 cursor-pointer"
          >
            <option value="">{fallbackText}</option>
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

  if (mode === 'waves') {
    return (
      <div className="flex flex-col gap-3 text-xs text-slate-200">
        <div className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5 space-y-2">
          <div className="font-semibold text-slate-100">Mission Info</div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-slate-400">Level Title</span>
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
            <span className="text-[11px] text-slate-400">Briefing</span>
            <textarea
              rows={2}
              value={level.briefingText}
              onChange={(e) => {
                engine.updateEditorLevelMeta({ briefingText: e.target.value });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Waves ({level.waves.length})</span>
            <button
              type="button"
              onClick={() => {
                engine.addEditorWave('manual');
                onForceSync();
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Wave
            </button>
          </div>

          {level.waves.map((w) => (
            <div
              key={w.id}
              className="rounded-lg border border-slate-800 bg-slate-900/75 p-2 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    engine.setEditorSpawnWaveId(w.id);
                    engine.setEditorTool('enemy_spawn');
                    onForceSync();
                  }}
                  className={`font-mono-tabular text-[11px] font-semibold truncate cursor-pointer ${
                    engine.editorSpawnWaveId === w.id
                      ? 'text-sky-400'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {w.id} ({w.spawns.length} spawns)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    engine.deleteEditorWave(w.id);
                    onForceSync();
                  }}
                  className="p-1 rounded text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={w.trigger}
                  onChange={(e) => {
                    engine.updateEditorWave(w.id, { trigger: e.target.value as WaveTrigger });
                    onForceSync();
                  }}
                  className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
                >
                  {WAVE_TRIGGERS.map((tr) => (
                    <option key={tr} value={tr}>
                      {tr}
                    </option>
                  ))}
                </select>
                {w.trigger === 'objective_complete' ? (
                  <select
                    value={w.triggerId ?? ''}
                    onChange={(e) => {
                      engine.updateEditorWave(w.id, {
                        triggerId: e.target.value || undefined,
                      });
                      onForceSync();
                    }}
                    className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
                  >
                    <option value="">Any objective</option>
                    {level.objectives.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="px-1.5 py-1 text-[11px] text-slate-400 font-mono-tabular">
                    Click wave ID to place spawns
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t border-slate-800 pt-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">
              Dialogue ({level.dialogue.length})
            </span>
            <button
              type="button"
              onClick={() => {
                engine.addEditorDialogue();
                onForceSync();
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              Add Line
            </button>
          </div>
          {level.dialogue.map((line, idx) => (
            <div
              key={`${line.trigger}-${idx}`}
              className="rounded-lg border border-slate-800 bg-slate-900/75 p-2 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={line.speaker}
                  onChange={(e) => {
                    engine.updateEditorDialogue(idx, { speaker: e.target.value });
                    onForceSync();
                  }}
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
                />
                <select
                  value={line.trigger}
                  onChange={(e) => {
                    engine.updateEditorDialogue(idx, {
                      trigger: e.target.value as DialogueTrigger,
                    });
                    onForceSync();
                  }}
                  className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
                >
                  {DIALOGUE_TRIGGERS.map((tr) => (
                    <option key={tr} value={tr}>
                      {tr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    engine.deleteEditorDialogue(idx);
                    onForceSync();
                  }}
                  className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              {(line.trigger === 'objective_complete' || line.trigger === 'wave_cleared') && (
                <select
                  aria-label="Dialogue trigger target"
                  value={line.triggerId ?? ''}
                  onChange={(e) => {
                    engine.updateEditorDialogue(idx, {
                      triggerId: e.target.value || undefined,
                    });
                    onForceSync();
                  }}
                  className="w-full px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
                >
                  <option value="">
                    {line.trigger === 'objective_complete'
                      ? 'Auto-spread across objectives'
                      : 'Auto-spread across wave clears'}
                  </option>
                  {line.trigger === 'objective_complete'
                    ? level.objectives.map((o) => (
                        <option key={o.id} value={o.id}>
                          Objective: {o.label}
                        </option>
                      ))
                    : level.waves
                        .filter((w) => w.trigger === 'wave_cleared')
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            Wave: {w.id}
                          </option>
                        ))}
                </select>
              )}
              <textarea
                rows={2}
                value={line.text}
                onChange={(e) => {
                  engine.updateEditorDialogue(idx, { text: e.target.value });
                  onForceSync();
                }}
                className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Inspector mode
  if (!sel) {
    return (
      <div className="text-xs text-slate-400 py-4">
        Use the Select tool to click any wall, spawn, interactable, NPC, or objective zone on the map.
      </div>
    );
  }

  if (sel.kind === 'interactable') {
    const item = (level.interactables ?? []).find((i) => i.id === sel.id);
    if (!item) return null;
    const firstTriggerLine = item.triggerDialogue?.[0];
    return (
      <div className="flex flex-col gap-2 text-xs text-slate-200">
        <div className="font-mono-tabular text-[11px] font-bold text-sky-400">
          Interactable · {item.id}
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Kind</span>
          <select
            value={item.kind}
            onChange={(e) => {
              engine.updateEditorInteractable(item.id, {
                kind: e.target.value as InteractableKind,
              });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          >
            {INTERACTABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Label</span>
          <input
            type="text"
            value={item.label}
            onChange={(e) => {
              engine.updateEditorInteractable(item.id, { label: e.target.value });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>
        {renderSpriteField(item.spriteId, 'Default / geometric', (spriteId) => {
          engine.updateEditorInteractable(item.id, { spriteId });
          onForceSync();
        })}
        {item.kind === 'sabotage_target' ? (
          <label className="flex flex-col gap-0.5 font-mono-tabular">
            <span className="text-[11px] text-slate-400">Equipment HP</span>
            <input
              type="number"
              min={20}
              value={item.hp ?? 240}
              onChange={(e) => {
                engine.updateEditorInteractable(item.id, { hp: Number(e.target.value) });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        ) : (
          <label className="flex flex-col gap-0.5 font-mono-tabular">
            <span className="text-[11px] text-slate-400">Interact Duration (s, 0=instant)</span>
            <input
              type="number"
              min={0}
              step={0.2}
              value={item.interactDuration ?? 1}
              onChange={(e) => {
                engine.updateEditorInteractable(item.id, {
                  interactDuration: Number(e.target.value),
                });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        )}
        {item.kind === 'clue' && (
          <label className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">Clue Text</span>
            <input
              type="text"
              value={item.clueText ?? ''}
              onChange={(e) => {
                engine.updateEditorInteractable(item.id, { clueText: e.target.value });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        )}
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Trigger Wave On Complete</span>
          <select
            value={item.triggerWaveId ?? ''}
            onChange={(e) => {
              engine.updateEditorInteractable(item.id, {
                triggerWaveId: e.target.value || undefined,
              });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          >
            <option value="">None</option>
            {level.waves.map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({w.trigger})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Dialogue On Complete</span>
          <input
            type="text"
            placeholder="Optional comms text"
            value={firstTriggerLine?.text ?? ''}
            onChange={(e) => {
              const text = e.target.value;
              engine.updateEditorInteractable(item.id, {
                triggerDialogue: text
                  ? [
                      {
                        trigger: 'manual',
                        speaker: firstTriggerLine?.speaker || 'Vanguard HQ',
                        text,
                      },
                    ]
                  : undefined,
              });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>
      </div>
    );
  }

  if (sel.kind === 'npc') {
    const npc = (level.npcs ?? []).find((n) => n.id === sel.id);
    if (!npc) return null;
    const firstNpcLine = npc.dialogueLines?.[0];
    return (
      <div className="flex flex-col gap-2 text-xs text-slate-200">
        <div className="font-mono-tabular text-[11px] font-bold text-teal-400">
          NPC · {npc.id}
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Name</span>
          <input
            type="text"
            value={npc.name}
            onChange={(e) => {
              engine.updateEditorNpc(npc.id, { name: e.target.value });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>
        {renderSpriteField(npc.spriteId, 'Default NPC / geometric', (spriteId) => {
          engine.updateEditorNpc(npc.id, { spriteId });
          onForceSync();
        })}
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">Role</span>
            <select
              value={npc.role}
              onChange={(e) => {
                engine.updateEditorNpc(npc.id, { role: e.target.value as NpcRole });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            >
              {NPC_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 font-mono-tabular">
            <span className="text-[11px] text-slate-400">Max HP</span>
            <input
              type="number"
              min={50}
              value={npc.hp ?? 220}
              onChange={(e) => {
                engine.updateEditorNpc(npc.id, { hp: Number(e.target.value) });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        </div>
        {(npc.role === 'escort' || npc.role === 'rescue') && (
          <div className="grid grid-cols-2 gap-1.5 font-mono-tabular">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400">Dest X</span>
              <input
                type="number"
                value={Math.round(npc.destX ?? level.width - 180)}
                onChange={(e) => {
                  engine.updateEditorNpc(npc.id, { destX: Number(e.target.value) });
                  onForceSync();
                }}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400">Dest Y</span>
              <input
                type="number"
                value={Math.round(npc.destY ?? npc.y)}
                onChange={(e) => {
                  engine.updateEditorNpc(npc.id, { destY: Number(e.target.value) });
                  onForceSync();
                }}
                className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
              />
            </label>
          </div>
        )}
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Dialogue Line (talk / free)</span>
          <textarea
            rows={2}
            value={firstNpcLine?.text ?? ''}
            onChange={(e) => {
              const text = e.target.value;
              engine.updateEditorNpc(npc.id, {
                dialogueLines: text
                  ? [{ trigger: 'manual', speaker: npc.name, text }]
                  : undefined,
              });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Trigger Wave Hook</span>
          <select
            value={npc.triggerWaveId ?? ''}
            onChange={(e) => {
              engine.updateEditorNpc(npc.id, { triggerWaveId: e.target.value || undefined });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          >
            <option value="">None</option>
            {level.waves.map((w) => (
              <option key={w.id} value={w.id}>
                {w.id} ({w.trigger})
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  }

  if (sel.kind === 'enemy_spawn' && sel.waveId !== undefined && sel.spawnIndex !== undefined) {
    const wave = level.waves.find((w) => w.id === sel.waveId);
    const sp = wave?.spawns[sel.spawnIndex];
    if (!wave || !sp) return null;
    return (
      <div className="flex flex-col gap-2 text-xs text-slate-200">
        <div className="font-mono-tabular text-[11px] font-bold text-red-400">
          Enemy Spawn · {wave.id}
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Archetype</span>
          <select
            value={sp.type}
            onChange={(e) => {
              engine.updateEditorSpawn(wave.id, sel.spawnIndex!, {
                type: e.target.value as EnemyType,
              });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          >
            {ENEMY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">Tag (for targeted eliminate)</span>
          <input
            type="text"
            placeholder="optional tag"
            value={sp.tag ?? ''}
            onChange={(e) => {
              engine.updateEditorSpawn(wave.id, sel.spawnIndex!, {
                tag: e.target.value || undefined,
              });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>
        {renderSpriteField(sp.spriteId, 'Default enemy / geometric', (spriteId) => {
          engine.updateEditorSpawn(wave.id, sel.spawnIndex!, { spriteId });
          onForceSync();
        })}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(sp.isBoss)}
            onChange={(e) => {
              engine.updateEditorSpawn(wave.id, sel.spawnIndex!, {
                isBoss: e.target.checked,
              });
              onForceSync();
            }}
          />
          <span>Boss Unit</span>
        </label>
        {sp.isBoss && (
          <label className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-400">Boss Name</span>
            <input
              type="text"
              value={sp.bossName ?? 'Commander'}
              onChange={(e) => {
                engine.updateEditorSpawn(wave.id, sel.spawnIndex!, {
                  bossName: e.target.value,
                });
                onForceSync();
              }}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            />
          </label>
        )}
      </div>
    );
  }

  if (sel.kind === 'wall') {
    const wall = level.walls.find((w) => w.id === sel.id);
    if (!wall) return null;
    return (
      <div className="flex flex-col gap-2 text-xs text-slate-200">
        <div className="font-mono-tabular text-[11px] font-bold text-sky-400">
          Wall · {wall.id}
        </div>
        <div className="font-mono-tabular text-[11px] text-slate-400">
          {Math.round(wall.x)}, {Math.round(wall.y)} · {Math.round(wall.w)}×{Math.round(wall.h)}
        </div>
        {renderSpriteField(
          wall.spriteId,
          level.wallSpriteId ? `Level default (${level.wallSpriteId})` : 'Level default / geometric',
          (spriteId) => {
            engine.updateEditorWall(wall.id, { spriteId });
            onForceSync();
          }
        )}
      </div>
    );
  }

  if (sel.kind === 'half_cover') {
    const cover = level.halfCover.find((c) => c.id === sel.id);
    if (!cover) return null;
    return (
      <div className="flex flex-col gap-2 text-xs text-slate-200">
        <div className="font-mono-tabular text-[11px] font-bold text-sky-400">
          Half-Cover · {cover.id}
        </div>
        <div className="font-mono-tabular text-[11px] text-slate-400">
          {Math.round(cover.x)}, {Math.round(cover.y)} · {Math.round(cover.w)}×{Math.round(cover.h)}
        </div>
        {renderSpriteField(
          cover.spriteId,
          level.halfCoverSpriteId
            ? `Level default (${level.halfCoverSpriteId})`
            : 'Level default / geometric',
          (spriteId) => {
            engine.updateEditorHalfCover(cover.id, { spriteId });
            onForceSync();
          }
        )}
      </div>
    );
  }

  if (
    sel.kind === 'hold_zone' ||
    sel.kind === 'extract_zone' ||
    sel.kind === 'objective_zone'
  ) {
    const obj = level.objectives.find((o) => o.id === sel.id);
    if (!obj) return null;
    return (
      <div className="flex flex-col gap-2 text-xs text-slate-200">
        <div className="font-mono-tabular text-[11px] font-bold text-emerald-400">
          Objective · {obj.type}
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] text-slate-400">HUD Label</span>
          <input
            type="text"
            value={obj.label}
            onChange={(e) => {
              engine.updateEditorObjective(obj.id, { label: e.target.value });
              onForceSync();
            }}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>
        {renderSpriteField(obj.spriteId, 'Default zone / geometric', (spriteId) => {
          engine.updateEditorObjective(obj.id, { spriteId });
          onForceSync();
        })}
      </div>
    );
  }

  return (
    <div className="text-xs text-slate-300 space-y-1 font-mono-tabular">
      <div className="font-semibold text-sky-400">Selected: {sel.kind}</div>
      <div>ID: {sel.id}</div>
      <div className="text-slate-400">Drag on canvas to move or resize corners.</div>
    </div>
  );
}
