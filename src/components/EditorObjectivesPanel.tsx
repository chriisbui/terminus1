import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSpriteLibrary, subscribeAssetChanges } from '../game/assets';
import { GameEngine } from '../game/engine';
import { OBJECTIVE_TYPE_META } from '../game/levelsData';
import { EnemyType, LevelObjective, ObjectiveChoice, ObjectiveType } from '../game/types';

interface EditorObjectivesPanelProps {
  engine: GameEngine;
  onForceSync: () => void;
}

const ZONE_TYPES = new Set<ObjectiveType>([
  'hold_zone',
  'extract',
  'reach',
  'defend',
  'investigate',
]);

export function EditorObjectivesPanel({ engine, onForceSync }: EditorObjectivesPanelProps) {
  const [newType, setNewType] = useState<ObjectiveType>('interact');
  const [, setTick] = useState(0);
  useEffect(() => {
    return subscribeAssetChanges(() => setTick((t) => t + 1));
  }, []);

  const level = engine.editorLevel;
  const objectives = level.objectives;
  const interactables = level.interactables ?? [];
  const npcs = level.npcs ?? [];
  const waves = level.waves;
  const sprites = getSpriteLibrary();

  const updateObj = (id: string, patch: Partial<LevelObjective>) => {
    engine.updateEditorObjective(id, patch);
    onForceSync();
  };

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <div className="flex items-center gap-1.5">
        <select
          aria-label="New objective type"
          value={newType}
          onChange={(e) => setNewType(e.target.value as ObjectiveType)}
          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
        >
          {OBJECTIVE_TYPE_META.map((m) => (
            <option key={m.type} value={m.type}>
              {m.label} ({m.type})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            engine.addEditorObjective(newType);
            onForceSync();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </div>

      <div className="space-y-2.5">
        {objectives.map((obj, idx) => {
          const hasZone = ZONE_TYPES.has(obj.type);
          const firstDialogue = obj.dialogueLines?.[0];
          const firstCompleteDialogue = obj.onCompleteDialogue?.[0];

          return (
            <div
              key={obj.id}
              className="rounded-lg border border-slate-800 bg-slate-900/75 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-[11px] font-bold text-sky-400">
                  #{idx + 1} · {obj.id}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      engine.moveEditorObjective(obj.id, -1);
                      onForceSync();
                    }}
                    aria-label="Move objective up"
                    className="p-1 rounded border border-slate-800 bg-slate-950 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === objectives.length - 1}
                    onClick={() => {
                      engine.moveEditorObjective(obj.id, 1);
                      onForceSync();
                    }}
                    aria-label="Move objective down"
                    className="p-1 rounded border border-slate-800 bg-slate-950 text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.deleteEditorObjective(obj.id);
                      onForceSync();
                    }}
                    aria-label="Delete objective"
                    className="p-1 rounded border border-red-500/40 bg-red-950/50 text-red-300 hover:bg-red-900/60 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Type</span>
                  <select
                    value={obj.type}
                    onChange={(e) => {
                      engine.changeEditorObjectiveType(obj.id, e.target.value as ObjectiveType);
                      onForceSync();
                    }}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  >
                    {OBJECTIVE_TYPE_META.map((m) => (
                      <option key={m.type} value={m.type}>
                        {m.label} ({m.type})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">HUD Label</span>
                  <input
                    type="text"
                    value={obj.label}
                    onChange={(e) => updateObj(obj.id, { label: e.target.value })}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </label>
              </div>

              {(hasZone || obj.type === 'boss_encounter') && (
                <div className="grid grid-cols-3 gap-1.5 font-mono-tabular">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">X</span>
                    <input
                      type="number"
                      value={Math.round(obj.x ?? level.width / 2)}
                      onChange={(e) => updateObj(obj.id, { x: Number(e.target.value) })}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">Y</span>
                    <input
                      type="number"
                      value={Math.round(obj.y ?? level.height / 2)}
                      onChange={(e) => updateObj(obj.id, { y: Number(e.target.value) })}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  {obj.type !== 'boss_encounter' && (
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Radius</span>
                      <input
                        type="number"
                        min={40}
                        max={300}
                        value={Math.round(obj.radius ?? 100)}
                        onChange={(e) => updateObj(obj.id, { radius: Number(e.target.value) })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                  )}
                </div>
              )}

              {(hasZone || obj.type === 'boss_encounter') && (
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">Sprite Override (spriteId)</span>
                  <select
                    value={obj.spriteId ?? ''}
                    onChange={(e) =>
                      updateObj(obj.id, { spriteId: e.target.value || undefined })
                    }
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  >
                    <option value="">Default / geometric</option>
                    {sprites.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.id} ({sp.fileName})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(obj.type === 'hold_zone' || obj.type === 'survive' || obj.type === 'defend') && (
                <label className="flex flex-col gap-0.5 font-mono-tabular">
                  <span className="text-[11px] text-slate-400">Duration (sec)</span>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={obj.duration ?? 15}
                    onChange={(e) => updateObj(obj.id, { duration: Number(e.target.value) })}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  />
                </label>
              )}

              {(obj.type === 'eliminate' ||
                obj.type === 'interact' ||
                obj.type === 'retrieve' ||
                obj.type === 'sabotage' ||
                obj.type === 'investigate') && (
                <div className="grid grid-cols-2 gap-1.5 font-mono-tabular">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">
                      Target Count {obj.type === 'eliminate' ? '(0=all)' : ''}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={obj.targetCount ?? (obj.type === 'eliminate' ? 0 : 1)}
                      onChange={(e) => updateObj(obj.id, { targetCount: Number(e.target.value) })}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  {obj.type === 'eliminate' && (
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Enemy Tag Filter</span>
                      <input
                        type="text"
                        placeholder="optional tag"
                        value={obj.targetTag ?? ''}
                        onChange={(e) =>
                          updateObj(obj.id, { targetTag: e.target.value || undefined })
                        }
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                  )}
                </div>
              )}

              {(obj.type === 'interact' ||
                obj.type === 'retrieve' ||
                obj.type === 'sabotage' ||
                obj.type === 'investigate') && (
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">Specific Object (optional)</span>
                  <select
                    value={obj.targetObjectId ?? ''}
                    onChange={(e) =>
                      updateObj(obj.id, { targetObjectId: e.target.value || undefined })
                    }
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  >
                    <option value="">Any matching kind</option>
                    {interactables.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label} ({item.kind})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(obj.type === 'defend' ||
                obj.type === 'escort' ||
                obj.type === 'rescue' ||
                obj.type === 'dialogue') && (
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">Target NPC (optional)</span>
                  <select
                    value={obj.targetNpcId ?? ''}
                    onChange={(e) => updateObj(obj.id, { targetNpcId: e.target.value || undefined })}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  >
                    <option value="">Auto-match by role</option>
                    {npcs.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.role})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(obj.type === 'escort' || obj.type === 'rescue') && (
                <div className="grid grid-cols-3 gap-1.5 font-mono-tabular">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">Dest X</span>
                    <input
                      type="number"
                      value={Math.round(obj.destX ?? level.width - 180)}
                      onChange={(e) => updateObj(obj.id, { destX: Number(e.target.value) })}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">Dest Y</span>
                    <input
                      type="number"
                      value={Math.round(obj.destY ?? level.height / 2)}
                      onChange={(e) => updateObj(obj.id, { destY: Number(e.target.value) })}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">Radius</span>
                    <input
                      type="number"
                      min={40}
                      max={260}
                      value={Math.round(obj.destRadius ?? 100)}
                      onChange={(e) => updateObj(obj.id, { destRadius: Number(e.target.value) })}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                </div>
              )}

              {obj.type === 'boss_encounter' && (
                <div className="space-y-1.5 border-t border-slate-800 pt-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Boss Name</span>
                      <input
                        type="text"
                        value={obj.bossName ?? 'Commander'}
                        onChange={(e) => updateObj(obj.id, { bossName: e.target.value })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Archetype</span>
                      <select
                        value={obj.bossType ?? 'heavy'}
                        onChange={(e) => updateObj(obj.id, { bossType: e.target.value as EnemyType })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      >
                        <option value="heavy">heavy</option>
                        <option value="trooper">trooper</option>
                        <option value="grunt">grunt</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 font-mono-tabular">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">HP</span>
                      <input
                        type="number"
                        min={50}
                        value={obj.bossHp ?? 520}
                        onChange={(e) => updateObj(obj.id, { bossHp: Number(e.target.value) })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Shield</span>
                      <input
                        type="number"
                        min={0}
                        value={obj.bossShield ?? 240}
                        onChange={(e) => updateObj(obj.id, { bossShield: Number(e.target.value) })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Armor</span>
                      <input
                        type="number"
                        min={0}
                        value={obj.bossArmor ?? 220}
                        onChange={(e) => updateObj(obj.id, { bossArmor: Number(e.target.value) })}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                  </div>
                </div>
              )}

              {obj.type === 'decide' && (
                <div className="space-y-1.5 border-t border-slate-800 pt-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300">Decision Choices</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next: ObjectiveChoice[] = [
                          ...(obj.choices ?? []),
                          {
                            id: `ch_${Date.now().toString(36)}`,
                            label: 'New Choice',
                          },
                        ];
                        updateObj(obj.id, { choices: next });
                      }}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] cursor-pointer"
                    >
                      + Choice
                    </button>
                  </div>
                  {(obj.choices ?? []).map((ch, cIdx) => (
                    <div
                      key={ch.id}
                      className="rounded bg-slate-950 border border-slate-800 p-1.5 space-y-1"
                    >
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={ch.label}
                          onChange={(e) => {
                            const next = [...(obj.choices ?? [])];
                            next[cIdx] = { ...ch, label: e.target.value };
                            updateObj(obj.id, { choices: next });
                          }}
                          className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = (obj.choices ?? []).filter((_, i) => i !== cIdx);
                            updateObj(obj.id, { choices: next });
                          }}
                          className="p-1 text-red-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <select
                          value={ch.triggerWaveId ?? ''}
                          onChange={(e) => {
                            const next = [...(obj.choices ?? [])];
                            next[cIdx] = { ...ch, triggerWaveId: e.target.value || undefined };
                            updateObj(obj.id, { choices: next });
                          }}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                        >
                          <option value="">No wave hook</option>
                          {waves.map((w) => (
                            <option key={w.id} value={w.id}>
                              Wave: {w.id}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="Outcome response"
                          value={ch.outcomeText ?? ''}
                          onChange={(e) => {
                            const next = [...(obj.choices ?? [])];
                            next[cIdx] = { ...ch, outcomeText: e.target.value || undefined };
                            updateObj(obj.id, { choices: next });
                          }}
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {obj.type === 'dialogue' && (
                <div className="space-y-1.5 border-t border-slate-800 pt-1.5">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">Speaker</span>
                    <input
                      type="text"
                      value={firstDialogue?.speaker ?? 'Informant'}
                      onChange={(e) => {
                        const lines = [...(obj.dialogueLines ?? [])];
                        if (lines.length === 0) {
                          lines.push({
                            trigger: 'manual',
                            speaker: e.target.value,
                            text: 'Speak with the contact.',
                          });
                        } else {
                          lines[0] = { ...lines[0], speaker: e.target.value };
                        }
                        updateObj(obj.id, { dialogueLines: lines });
                      }}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400">Dialogue Line</span>
                    <textarea
                      rows={2}
                      value={firstDialogue?.text ?? ''}
                      onChange={(e) => {
                        const lines = [...(obj.dialogueLines ?? [])];
                        if (lines.length === 0) {
                          lines.push({
                            trigger: 'manual',
                            speaker: 'Informant',
                            text: e.target.value,
                          });
                        } else {
                          lines[0] = { ...lines[0], text: e.target.value };
                        }
                        updateObj(obj.id, { dialogueLines: lines });
                      }}
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-slate-400">Persuasion Choice (opt)</span>
                      <input
                        type="text"
                        placeholder="e.g. Convince guard"
                        value={obj.persuasionLabel ?? ''}
                        onChange={(e) =>
                          updateObj(obj.id, { persuasionLabel: e.target.value || undefined })
                        }
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 font-mono-tabular">
                      <span className="text-[10px] text-slate-400">Success Rate (0-1)</span>
                      <input
                        type="number"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={obj.persuasionSuccessRate ?? 0.75}
                        onChange={(e) =>
                          updateObj(obj.id, { persuasionSuccessRate: Number(e.target.value) })
                        }
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Completion Wave & Dialogue Hooks */}
              <div className="border-t border-slate-800 pt-1.5 space-y-1.5">
                <div className="text-[10px] font-semibold text-slate-400">Completion Hooks</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label="Trigger wave on completion"
                    value={obj.onCompleteWaveId ?? ''}
                    onChange={(e) =>
                      updateObj(obj.id, { onCompleteWaveId: e.target.value || undefined })
                    }
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
                  >
                    <option value="">No wave on complete</option>
                    {waves.map((w) => (
                      <option key={w.id} value={w.id}>
                        Wave: {w.id} ({w.trigger})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Completion dialogue"
                    value={firstCompleteDialogue?.text ?? ''}
                    onChange={(e) => {
                      const text = e.target.value;
                      updateObj(obj.id, {
                        onCompleteDialogue: text
                          ? [
                              {
                                trigger: 'manual',
                                speaker: firstCompleteDialogue?.speaker || 'Vanguard HQ',
                                text,
                              },
                            ]
                          : undefined,
                      });
                    }}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
