import {
  ArrowDown,
  ArrowUp,
  Flag,
  GitBranch,
  GripVertical,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Waves,
} from 'lucide-react';
import { DragEvent, useEffect, useState } from 'react';
import { getCharacters, resolveCharacter, subscribeCharacters } from '../game/charactersStore';
import { GameEngine } from '../game/engine';
import { OBJECTIVE_TYPE_META } from '../game/levelsData';
import {
  DialogueChoiceOption,
  DialogueLine,
  DialogueTrigger,
  EnemyType,
  FlagValue,
  LevelObjective,
  ObjectiveType,
  StoryFlags,
  WaveTrigger,
} from '../game/types';

interface EditorEventsPanelProps {
  engine: GameEngine;
  onForceSync: () => void;
}

interface DialogueEventGroup {
  groupKey: string;
  eventId: string;
  trigger: DialogueTrigger;
  triggerId?: string;
  indices: number[];
  nodes: DialogueLine[];
}

type TimelineDragItem =
  | { kind: 'dialogue_event'; groupKey: string }
  | { kind: 'objective'; objectiveId: string }
  | { kind: 'wave'; waveId: string };

function makeUniqueId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36).slice(-4)}_${Math.random().toString(36).slice(2, 5)}`;
}

function parseFlagInput(raw: string): FlagValue {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^[+-]\d+(?:\.\d+)?$/.test(trimmed)) return trimmed;
  if (/^(?:>=|<=|>|<)/.test(trimmed)) return trimmed;
  if (trimmed !== '' && !Number.isNaN(Number(trimmed))) return Number(trimmed);
  return trimmed;
}

function FlagMapEditor({
  title,
  flags,
  placeholderKey,
  placeholderValue,
  onChange,
}: {
  title: string;
  flags?: StoryFlags;
  placeholderKey: string;
  placeholderValue: string;
  onChange: (next?: StoryFlags) => void;
}) {
  const entries = Object.entries(flags ?? {});
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  const handleAdd = () => {
    const key = newKey.trim();
    if (!key) return;
    const val = newVal.trim() ? parseFlagInput(newVal) : true;
    onChange({ ...(flags ?? {}), [key]: val });
    setNewKey('');
    setNewVal('');
  };

  return (
    <div className="space-y-1">
      <div className="text-[10px] font-medium text-slate-400">{title}</div>
      {entries.map(([k, v]) => (
        <div key={k} className="flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono-tabular text-[10px] text-sky-300 truncate max-w-[130px]">
            {k}
          </span>
          <input
            type="text"
            value={String(v)}
            onChange={(e) => {
              onChange({ ...(flags ?? {}), [k]: parseFlagInput(e.target.value) });
            }}
            className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono-tabular text-[10px] text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              const copy = { ...(flags ?? {}) };
              delete copy[k];
              onChange(Object.keys(copy).length > 0 ? copy : undefined);
            }}
            className="p-0.5 rounded text-slate-400 hover:text-red-400 cursor-pointer"
            aria-label={`Remove flag ${k}`}
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      ))}
      <div className="flex items-center gap-1">
        <input
          type="text"
          placeholder={placeholderKey}
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono-tabular text-[10px] text-slate-200"
        />
        <input
          type="text"
          placeholder={placeholderValue}
          value={newVal}
          onChange={(e) => setNewVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          className="w-16 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono-tabular text-[10px] text-slate-200"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-medium cursor-pointer"
        >
          + Flag
        </button>
      </div>
    </div>
  );
}

function groupDialogueEvents(lines: DialogueLine[]): DialogueEventGroup[] {
  const groups: DialogueEventGroup[] = [];
  const keyToGroup = new Map<string, DialogueEventGroup>();

  lines.forEach((line, idx) => {
    const key = line.eventId
      ? `ev:${line.eventId}`
      : `tr:${line.trigger}::${line.triggerId ?? ''}`;
    let grp = keyToGroup.get(key);
    if (!grp) {
      grp = {
        groupKey: key,
        eventId: line.eventId ?? `evt_${line.trigger}_${line.triggerId ?? idx}`,
        trigger: line.trigger,
        triggerId: line.triggerId,
        indices: [],
        nodes: [],
      };
      keyToGroup.set(key, grp);
      groups.push(grp);
    }
    grp.indices.push(idx);
    grp.nodes.push(line);
  });

  return groups;
}

export function EditorEventsPanel({ engine, onForceSync }: EditorEventsPanelProps) {
  const [, setTick] = useState(0);
  const [editingEventKey, setEditingEventKey] = useState<string | null>(null);
  const [editingObjectiveId, setEditingObjectiveId] = useState<string | null>(null);
  const [editingWaveId, setEditingWaveId] = useState<string | null>(null);
  const [newObjectiveType, setNewObjectiveType] = useState<ObjectiveType>('interact');
  const [dragItem, setDragItem] = useState<TimelineDragItem | null>(null);
  const [dropZoneId, setDropZoneId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeCharacters(() => setTick((t) => t + 1));
  }, []);

  const level = engine.editorLevel;
  const characters = getCharacters();
  const events = groupDialogueEvents(level.dialogue);

  const allNodeOptions = level.dialogue
    .filter((d): d is DialogueLine & { id: string } => Boolean(d.id))
    .map((d) => ({
      id: d.id,
      preview: `${d.id}: ${(d.text || '').slice(0, 24)}`,
    }));

  const commitEventNodes = (groupKey: string, nextNodes: DialogueLine[]) => {
    const targetIndices = new Set(
      events.find((e) => e.groupKey === groupKey)?.indices ?? []
    );
    if (targetIndices.size === 0) return;

    const updated: DialogueLine[] = [];
    let inserted = false;

    level.dialogue.forEach((line, idx) => {
      if (targetIndices.has(idx)) {
        if (!inserted) {
          updated.push(...nextNodes);
          inserted = true;
        }
      } else {
        updated.push(line);
      }
    });

    if (!inserted) {
      updated.push(...nextNodes);
    }

    engine.replaceEditorDialogue(updated);
    onForceSync();
  };

  const moveDialogueEventToSlot = (
    groupKey: string,
    targetTrigger: DialogueTrigger,
    targetTriggerId?: string,
    beforeEventKey?: string
  ) => {
    const sourceEv = events.find((e) => e.groupKey === groupKey);
    if (!sourceEv) return;

    const sourceIndices = new Set(sourceEv.indices);
    const updatedNodes = sourceEv.nodes.map((n) => ({
      ...n,
      eventId: sourceEv.eventId,
      trigger: targetTrigger,
      triggerId:
        targetTrigger === 'wave_cleared' || targetTrigger === 'objective_complete'
          ? targetTriggerId
          : undefined,
    }));

    const remaining: DialogueLine[] = [];
    level.dialogue.forEach((line, idx) => {
      if (!sourceIndices.has(idx)) {
        remaining.push(line);
      }
    });

    if (beforeEventKey && beforeEventKey !== groupKey) {
      const targetEv = events.find((e) => e.groupKey === beforeEventKey);
      if (targetEv) {
        const firstOrigIdx = Math.min(...targetEv.indices);
        const firstLine = level.dialogue[firstOrigIdx];
        const insertIdx = remaining.indexOf(firstLine);
        if (insertIdx !== -1) {
          remaining.splice(insertIdx, 0, ...updatedNodes);
          engine.replaceEditorDialogue(remaining);
          setEditingEventKey(`ev:${sourceEv.eventId}`);
          onForceSync();
          return;
        }
      }
    }

    remaining.push(...updatedNodes);
    engine.replaceEditorDialogue(remaining);
    setEditingEventKey(`ev:${sourceEv.eventId}`);
    onForceSync();
  };

  const handleAddDialogueEvent = (trigger: DialogueTrigger, triggerId?: string) => {
    const newEventId = makeUniqueId('evt');
    const firstChar = characters[0];
    const newNode: DialogueLine = {
      id: makeUniqueId('node'),
      eventId: newEventId,
      trigger,
      ...(triggerId ? { triggerId } : {}),
      characterId: firstChar?.id,
      speaker: firstChar?.name ?? 'Tactical Ops',
      text: 'New transmission received.',
    };
    engine.replaceEditorDialogue([...level.dialogue, newNode]);
    setEditingEventKey(`ev:${newEventId}`);
    onForceSync();
  };

  const handleDeleteEvent = (groupKey: string) => {
    const targetIndices = new Set(
      events.find((e) => e.groupKey === groupKey)?.indices ?? []
    );
    const next = level.dialogue.filter((_, idx) => !targetIndices.has(idx));
    if (editingEventKey === groupKey) setEditingEventKey(null);
    engine.replaceEditorDialogue(next);
    onForceSync();
  };

  const startDrag = (e: DragEvent, item: TimelineDragItem) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify(item));
    setDragItem(item);
  };

  const endDrag = () => {
    setDragItem(null);
    setDropZoneId(null);
  };

  const handleBucketDrop = (
    e: DragEvent,
    trigger: DialogueTrigger,
    triggerId?: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDropZoneId(null);
    if (!dragItem) return;

    if (dragItem.kind === 'dialogue_event') {
      moveDialogueEventToSlot(dragItem.groupKey, trigger, triggerId);
    } else if (dragItem.kind === 'wave') {
      engine.moveEditorWaveToTrigger(dragItem.waveId, trigger as WaveTrigger, triggerId);
      onForceSync();
    }
    setDragItem(null);
  };

  const renderInlineDialogueEditor = (selectedEvent: DialogueEventGroup) => (
    <div className="mt-2 rounded-lg border border-sky-500/50 bg-[#0B1220] p-2.5 space-y-2.5">
      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-slate-400">Trigger</span>
          <select
            value={selectedEvent.trigger}
            onChange={(e) => {
              const nextTr = e.target.value as DialogueTrigger;
              const nextNodes = selectedEvent.nodes.map((n) => ({
                ...n,
                eventId: selectedEvent.eventId,
                trigger: nextTr,
                triggerId:
                  nextTr === 'wave_cleared' || nextTr === 'objective_complete'
                    ? n.triggerId
                    : undefined,
              }));
              commitEventNodes(selectedEvent.groupKey, nextNodes);
              setEditingEventKey(`ev:${selectedEvent.eventId}`);
            }}
            className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
          >
            <option value="start">start</option>
            <option value="wave_cleared">wave_cleared</option>
            <option value="objective_complete">objective_complete</option>
            <option value="manual">manual</option>
          </select>
        </label>

        {(selectedEvent.trigger === 'objective_complete' ||
          selectedEvent.trigger === 'wave_cleared') && (
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] text-slate-400">Target ID</span>
            <select
              value={selectedEvent.triggerId ?? ''}
              onChange={(e) => {
                const tid = e.target.value || undefined;
                const nextNodes = selectedEvent.nodes.map((n) => ({
                  ...n,
                  eventId: selectedEvent.eventId,
                  triggerId: tid,
                }));
                commitEventNodes(selectedEvent.groupKey, nextNodes);
                setEditingEventKey(`ev:${selectedEvent.eventId}`);
              }}
              className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
            >
              <option value="">Any</option>
              {selectedEvent.trigger === 'objective_complete'
                ? level.objectives.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id}
                    </option>
                  ))
                : level.waves.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.id}
                    </option>
                  ))}
            </select>
          </label>
        )}
      </div>

      <div className="space-y-2">
        {selectedEvent.nodes.map((node, nIdx) => {
          const nodeId = node.id ?? `node_${nIdx + 1}`;
          const updateNode = (patch: Partial<DialogueLine>) => {
            const nextNodes = selectedEvent.nodes.map((item, i) =>
              i === nIdx
                ? { ...item, id: item.id || nodeId, eventId: selectedEvent.eventId, ...patch }
                : { ...item, id: item.id || `node_${i + 1}`, eventId: selectedEvent.eventId }
            );
            commitEventNodes(selectedEvent.groupKey, nextNodes);
            setEditingEventKey(`ev:${selectedEvent.eventId}`);
          };

          const moveNode = (dir: -1 | 1) => {
            const target = nIdx + dir;
            if (target < 0 || target >= selectedEvent.nodes.length) return;
            const copy = [...selectedEvent.nodes];
            const [item] = copy.splice(nIdx, 1);
            copy.splice(target, 0, item);
            commitEventNodes(selectedEvent.groupKey, copy);
          };

          const removeNode = () => {
            const copy = selectedEvent.nodes.filter((_, i) => i !== nIdx);
            if (copy.length === 0) {
              handleDeleteEvent(selectedEvent.groupKey);
            } else {
              commitEventNodes(selectedEvent.groupKey, copy);
            }
          };

          const matchedChar = resolveCharacter(node.characterId, node.speaker);
          const charSelectVal = matchedChar?.id ?? '';

          return (
            <div
              key={`${nodeId}_${nIdx}`}
              className="rounded-lg border border-slate-700/90 bg-slate-900/90 p-2 space-y-2"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="font-mono-tabular text-[10px] text-sky-400 shrink-0">
                    Line #{nIdx + 1}
                  </span>
                  <input
                    type="text"
                    value={node.id ?? ''}
                    placeholder={nodeId}
                    onChange={(e) => updateNode({ id: e.target.value })}
                    className="w-24 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono-tabular text-[10px] text-slate-200"
                  />
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={nIdx === 0}
                    onClick={() => moveNode(-1)}
                    className="p-0.5 rounded text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    aria-label="Move node up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={nIdx === selectedEvent.nodes.length - 1}
                    onClick={() => moveNode(1)}
                    className="p-0.5 rounded text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    aria-label="Move node down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={removeNode}
                    className="p-0.5 rounded text-red-400 hover:text-red-300 cursor-pointer"
                    aria-label="Delete node"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">Speaker</span>
                  <select
                    value={charSelectVal}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const picked = characters.find((c) => c.id === cid);
                      if (picked) {
                        updateNode({ characterId: picked.id, speaker: picked.name });
                      }
                    }}
                    className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
                  >
                    {!charSelectVal && <option value="">Custom ({node.speaker})</option>}
                    {characters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">Next Node</span>
                  <select
                    value={node.nextNodeId ?? ''}
                    onChange={(e) => updateNode({ nextNodeId: e.target.value || undefined })}
                    className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
                  >
                    <option value="">Auto (next line)</option>
                    <option value="__END__">End conversation</option>
                    {allNodeOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.preview}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <textarea
                rows={2}
                value={node.text}
                placeholder="Write dialogue line..."
                onChange={(e) => updateNode({ text: e.target.value })}
                className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-100"
              />

              <div className="grid grid-cols-1 gap-1.5">
                <FlagMapEditor
                  title="Required Flag"
                  flags={node.requiredFlag}
                  placeholderKey="saved_researcher"
                  placeholderValue="true"
                  onChange={(requiredFlag) => updateNode({ requiredFlag })}
                />
                <FlagMapEditor
                  title="Set Flag"
                  flags={node.setFlag}
                  placeholderKey="briefed"
                  placeholderValue="true"
                  onChange={(setFlag) => updateNode({ setFlag })}
                />
              </div>

              <div className="border-t border-slate-800 pt-1.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-amber-300">
                    Choices ({node.choices?.length ?? 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const existing = node.choices ?? [];
                      const nextChoices: DialogueChoiceOption[] = [
                        ...existing,
                        { id: makeUniqueId('ch'), label: `Choice ${existing.length + 1}` },
                      ];
                      updateNode({ choices: nextChoices });
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 hover:bg-amber-500/30 text-[10px] cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    Add Choice
                  </button>
                </div>

                {(node.choices ?? []).map((ch, cIdx) => {
                  const updateChoice = (patch: Partial<DialogueChoiceOption>) => {
                    const nextChoices = (node.choices ?? []).map((item, j) =>
                      j === cIdx ? { ...item, ...patch } : item
                    );
                    updateNode({ choices: nextChoices });
                  };
                  const removeChoice = () => {
                    const nextChoices = (node.choices ?? []).filter((_, j) => j !== cIdx);
                    updateNode({ choices: nextChoices.length > 0 ? nextChoices : undefined });
                  };

                  return (
                    <div
                      key={ch.id}
                      className="rounded border border-slate-800 bg-slate-950/90 p-1.5 space-y-1.5"
                    >
                      <div className="flex items-center gap-1">
                        <span className="font-mono-tabular text-[10px] text-amber-300 w-4 shrink-0">
                          {cIdx + 1}.
                        </span>
                        <input
                          type="text"
                          value={ch.label}
                          placeholder="Response label"
                          onChange={(e) => updateChoice({ label: e.target.value })}
                          className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={removeChoice}
                          className="p-0.5 rounded text-red-400 hover:text-red-300 cursor-pointer"
                          aria-label="Delete choice"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1">
                        <select
                          value={ch.nextNodeId ?? ''}
                          onChange={(e) =>
                            updateChoice({ nextNodeId: e.target.value || undefined })
                          }
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-200"
                        >
                          <option value="">Jump: Auto / End</option>
                          <option value="__END__">End conversation</option>
                          {allNodeOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              -&gt; {opt.preview}
                            </option>
                          ))}
                        </select>

                        <select
                          value={ch.triggerWaveId ?? ''}
                          onChange={(e) =>
                            updateChoice({ triggerWaveId: e.target.value || undefined })
                          }
                          className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-200"
                        >
                          <option value="">No wave trigger</option>
                          {level.waves.map((w) => (
                            <option key={w.id} value={w.id}>
                              Spawn {w.id}
                            </option>
                          ))}
                        </select>
                      </div>

                      <FlagMapEditor
                        title="Set Flag on Choice"
                        flags={ch.setFlag}
                        placeholderKey="renegade_count"
                        placeholderValue="+1"
                        onChange={(setFlag) => updateChoice({ setFlag })}
                      />
                      <FlagMapEditor
                        title="Choice Required Flag"
                        flags={ch.requiredFlag}
                        placeholderKey="saved_researcher"
                        placeholderValue="true"
                        onChange={(requiredFlag) => updateChoice({ requiredFlag })}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          const firstChar = characters[0];
          const nextNode: DialogueLine = {
            id: makeUniqueId('node'),
            eventId: selectedEvent.eventId,
            trigger: selectedEvent.trigger,
            ...(selectedEvent.triggerId ? { triggerId: selectedEvent.triggerId } : {}),
            characterId: firstChar?.id,
            speaker: firstChar?.name ?? 'Tactical Ops',
            text: 'Follow-up transmission.',
          };
          commitEventNodes(selectedEvent.groupKey, [...selectedEvent.nodes, nextNode]);
          setEditingEventKey(`ev:${selectedEvent.eventId}`);
        }}
        className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        Add Dialogue Line
      </button>
    </div>
  );

  const renderDialogueCard = (ev: DialogueEventGroup) => {
    const isEditing = editingEventKey === ev.groupKey;
    const firstNode = ev.nodes[0];
    const char = resolveCharacter(firstNode?.characterId, firstNode?.speaker);
    const choiceCount = ev.nodes.reduce((sum, n) => sum + (n.choices?.length ?? 0), 0);
    const dropKey = `dlg_card:${ev.groupKey}`;

    return (
      <div
        key={ev.groupKey}
        onDragOver={(e) => {
          if (dragItem?.kind === 'dialogue_event' && dragItem.groupKey !== ev.groupKey) {
            e.preventDefault();
            e.stopPropagation();
            setDropZoneId(dropKey);
          }
        }}
        onDragLeave={() => {
          if (dropZoneId === dropKey) setDropZoneId(null);
        }}
        onDrop={(e) => {
          if (dragItem?.kind === 'dialogue_event' && dragItem.groupKey !== ev.groupKey) {
            e.preventDefault();
            e.stopPropagation();
            setDropZoneId(null);
            moveDialogueEventToSlot(dragItem.groupKey, ev.trigger, ev.triggerId, ev.groupKey);
            setDragItem(null);
          }
        }}
        className={`rounded-md border p-1.5 transition-colors ${
          isEditing
            ? 'border-sky-400 bg-sky-950/35'
            : dropZoneId === dropKey
            ? 'border-sky-400 bg-sky-950/50 ring-1 ring-sky-400'
            : 'border-slate-800 bg-slate-950/85'
        }`}
      >
        <div
          draggable
          onDragStart={(e) => startDrag(e, { kind: 'dialogue_event', groupKey: ev.groupKey })}
          onDragEnd={endDrag}
          className="flex items-center justify-between gap-1.5"
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1 cursor-grab active:cursor-grabbing">
            <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <MessageSquare className="w-3 h-3 text-sky-400 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-100">
                <span className="truncate">{char?.name || firstNode?.speaker || 'Dialogue'}</span>
                <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                  {ev.nodes.length}L
                </span>
                {choiceCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300 shrink-0">
                    <GitBranch className="w-2.5 h-2.5" />
                    {choiceCount}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400 truncate">{firstNode?.text}</div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditingEventKey(isEditing ? null : ev.groupKey)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                isEditing
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-sky-300'
              }`}
            >
              <Pencil className="w-2.5 h-2.5" />
              {isEditing ? 'Done' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={() => handleDeleteEvent(ev.groupKey)}
              aria-label="Delete dialogue event"
              className="p-1 rounded border border-red-500/30 bg-red-950/30 text-red-400 hover:bg-red-900/50 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {isEditing && renderInlineDialogueEditor(ev)}
      </div>
    );
  };

  const renderWaveCard = (w: (typeof level.waves)[number]) => {
    const isEditing = editingWaveId === w.id;
    const dropKey = `wave_card:${w.id}`;
    return (
      <div
        key={w.id}
        onDragOver={(e) => {
          if (dragItem?.kind === 'wave' && dragItem.waveId !== w.id) {
            e.preventDefault();
            e.stopPropagation();
            setDropZoneId(dropKey);
          }
        }}
        onDragLeave={() => {
          if (dropZoneId === dropKey) setDropZoneId(null);
        }}
        onDrop={(e) => {
          if (dragItem?.kind === 'wave' && dragItem.waveId !== w.id) {
            e.preventDefault();
            e.stopPropagation();
            setDropZoneId(null);
            engine.moveEditorWaveToTrigger(dragItem.waveId, w.trigger, w.triggerId, w.id);
            setDragItem(null);
            onForceSync();
          }
        }}
        className={`rounded-md border p-1.5 transition-colors ${
          isEditing
            ? 'border-amber-400 bg-amber-950/25'
            : dropZoneId === dropKey
            ? 'border-amber-400 bg-amber-950/40 ring-1 ring-amber-400'
            : 'border-slate-800/90 bg-slate-950/70'
        }`}
      >
        <div
          draggable
          onDragStart={(e) => startDrag(e, { kind: 'wave', waveId: w.id })}
          onDragEnd={endDrag}
          className="flex items-center justify-between gap-1.5"
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1 cursor-grab active:cursor-grabbing text-[10px] text-slate-300">
            <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <Waves className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="font-mono-tabular font-semibold truncate">{w.id}</span>
            <span className="text-slate-400 shrink-0">· {w.spawns.length} enemies</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditingWaveId(isEditing ? null : w.id)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                isEditing
                  ? 'border-amber-400 bg-amber-400 text-slate-950'
                  : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-amber-300'
              }`}
            >
              <Pencil className="w-2.5 h-2.5" />
              {isEditing ? 'Done' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={() => {
                engine.deleteEditorWave(w.id);
                if (editingWaveId === w.id) setEditingWaveId(null);
                onForceSync();
              }}
              aria-label="Delete wave"
              className="p-1 rounded border border-red-500/30 bg-red-950/30 text-red-400 hover:bg-red-900/50 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {isEditing && (
          <div className="mt-2 pt-2 border-t border-slate-800 space-y-2 text-[11px]">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-slate-400">Trigger</span>
                <select
                  value={w.trigger}
                  onChange={(e) => {
                    engine.updateEditorWave(w.id, { trigger: e.target.value as WaveTrigger });
                    onForceSync();
                  }}
                  className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                >
                  <option value="start">start</option>
                  <option value="wave_cleared">wave_cleared</option>
                  <option value="objective_complete">objective_complete</option>
                  <option value="manual">manual</option>
                </select>
              </label>

              {w.trigger === 'objective_complete' && (
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-slate-400">Target Objective</span>
                  <select
                    value={w.triggerId ?? ''}
                    onChange={(e) => {
                      engine.updateEditorWave(w.id, { triggerId: e.target.value || undefined });
                      onForceSync();
                    }}
                    className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
                  >
                    <option value="">Any objective</option>
                    {level.objectives.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="space-y-1 max-h-32 overflow-y-auto">
              {w.spawns.map((sp, sIdx) => (
                <div key={sp.id ?? sIdx} className="flex items-center gap-1">
                  <select
                    value={sp.type}
                    onChange={(e) => {
                      engine.updateEditorSpawn(w.id, sIdx, {
                        type: e.target.value as EnemyType,
                      });
                      onForceSync();
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[10px] text-slate-100"
                  >
                    <option value="grunt">grunt</option>
                    <option value="trooper">trooper</option>
                    <option value="heavy">heavy</option>
                  </select>
                  <input
                    type="text"
                    placeholder="tag"
                    value={sp.tag ?? ''}
                    onChange={(e) => {
                      engine.updateEditorSpawn(w.id, sIdx, {
                        tag: e.target.value || undefined,
                      });
                      onForceSync();
                    }}
                    className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[10px] text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      w.spawns.splice(sIdx, 1);
                      engine.notifyEditorChanged();
                      onForceSync();
                    }}
                    className="p-0.5 text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                engine.setEditorSpawnWaveId(w.id);
                engine.setEditorTool('enemy_spawn');
                onForceSync();
              }}
              className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-[10px] cursor-pointer"
            >
              Place Spawns on Map
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderObjectiveInlineEditor = (obj: LevelObjective) => {
    const updateObj = (patch: Partial<LevelObjective>) => {
      engine.updateEditorObjective(obj.id, patch);
      onForceSync();
    };
    const completeLine = obj.onCompleteDialogue?.[0];

    return (
      <div className="mt-2 pt-2 border-t border-slate-800 space-y-2 text-[11px]">
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] text-slate-400">Event Type</span>
            <select
              value={obj.type}
              onChange={(e) => {
                engine.changeEditorObjectiveType(obj.id, e.target.value as ObjectiveType);
                onForceSync();
              }}
              className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
            >
              {OBJECTIVE_TYPE_META.map((m) => (
                <option key={m.type} value={m.type}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          {(obj.type === 'hold_zone' || obj.type === 'survive' || obj.type === 'defend') && (
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-slate-400">Duration (sec)</span>
              <input
                type="number"
                min={1}
                value={obj.duration ?? 15}
                onChange={(e) => updateObj({ duration: Number(e.target.value) })}
                className="px-1.5 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono-tabular"
              />
            </label>
          )}
        </div>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-slate-400">Event Label / Objective Writing</span>
          <input
            type="text"
            value={obj.label}
            onChange={(e) => updateObj({ label: e.target.value })}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-100"
          />
        </label>

        <div className="space-y-1 rounded border border-slate-800 bg-slate-950/70 p-1.5">
          <span className="block text-[10px] text-slate-400">
            Completion Comms Line (inline)
          </span>
          <div className="grid grid-cols-3 gap-1">
            <select
              value={
                resolveCharacter(completeLine?.characterId, completeLine?.speaker)?.id ?? ''
              }
              onChange={(e) => {
                const picked = characters.find((c) => c.id === e.target.value);
                if (!picked) return;
                updateObj({
                  onCompleteDialogue: [
                    {
                      trigger: 'manual',
                      characterId: picked.id,
                      speaker: picked.name,
                      text: completeLine?.text ?? 'Objective complete.',
                    },
                  ],
                });
              }}
              className="px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-100"
            >
              {!resolveCharacter(completeLine?.characterId, completeLine?.speaker) && (
                <option value="">{completeLine?.speaker ?? 'Vanguard HQ'}</option>
              )}
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Write completion dialogue..."
              value={completeLine?.text ?? ''}
              onChange={(e) => {
                const text = e.target.value;
                updateObj({
                  onCompleteDialogue: text
                    ? [
                        {
                          trigger: 'manual',
                          characterId: completeLine?.characterId,
                          speaker: completeLine?.speaker || 'Vanguard HQ',
                          text,
                        },
                      ]
                    : undefined,
                });
              }}
              className="col-span-2 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-100"
            />
          </div>
        </div>
      </div>
    );
  };

  const startWaves = level.waves.filter((w) => w.trigger === 'start');
  const startEvents = events.filter((e) => e.trigger === 'start');
  const waveClearWaves = level.waves.filter((w) => w.trigger === 'wave_cleared');
  const genericWaveClearEvents = events.filter(
    (e) => e.trigger === 'wave_cleared' && !e.triggerId
  );
  const genericObjEvents = events.filter(
    (e) => e.trigger === 'objective_complete' && !e.triggerId
  );
  const manualEvents = events.filter((e) => e.trigger === 'manual');
  const manualWaves = level.waves.filter((w) => w.trigger === 'manual');

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      {/* Add Objective Event directly to Last Slot */}
      <div className="flex items-center gap-1.5">
        <select
          aria-label="Add timeline event"
          value={newObjectiveType}
          onChange={(e) => setNewObjectiveType(e.target.value as ObjectiveType)}
          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-100"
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
            const added = engine.addEditorObjective(newObjectiveType);
            setEditingObjectiveId(added.id);
            onForceSync();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Event
        </button>
      </div>

      {/* Visual Chronological Trigger Timeline */}
      <div className="relative pl-3 border-l border-slate-700/80 space-y-2.5">
        {/* 1. Level Start */}
        <div
          onDragOver={(e) => {
            if (dragItem?.kind === 'dialogue_event' || dragItem?.kind === 'wave') {
              e.preventDefault();
              setDropZoneId('slot:start');
            }
          }}
          onDragLeave={() => {
            if (dropZoneId === 'slot:start') setDropZoneId(null);
          }}
          onDrop={(e) => handleBucketDrop(e, 'start')}
          className={`relative rounded-lg border p-2 space-y-1.5 transition-colors ${
            dropZoneId === 'slot:start'
              ? 'border-emerald-400 bg-emerald-950/35 ring-1 ring-emerald-400'
              : 'border-slate-800 bg-slate-900/75'
          }`}
        >
          <span className="absolute -left-[17px] top-2.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0B1220]" />
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[11px] text-emerald-300">Level Start</span>
            <button
              type="button"
              onClick={() => handleAddDialogueEvent('start')}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-semibold cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5" />
              Dialogue
            </button>
          </div>
          {startWaves.map(renderWaveCard)}
          {startEvents.map(renderDialogueCard)}
        </div>

        {/* 2. Wave Cleared Triggers */}
        {(waveClearWaves.length > 0 || genericWaveClearEvents.length > 0 || dragItem) && (
          <div
            onDragOver={(e) => {
              if (dragItem?.kind === 'dialogue_event' || dragItem?.kind === 'wave') {
                e.preventDefault();
                setDropZoneId('slot:wave_cleared');
              }
            }}
            onDragLeave={() => {
              if (dropZoneId === 'slot:wave_cleared') setDropZoneId(null);
            }}
            onDrop={(e) => handleBucketDrop(e, 'wave_cleared', waveClearWaves[0]?.id)}
            className={`relative rounded-lg border p-2 space-y-1.5 transition-colors ${
              dropZoneId === 'slot:wave_cleared'
                ? 'border-amber-400 bg-amber-950/35 ring-1 ring-amber-400'
                : 'border-slate-800 bg-slate-900/75'
            }`}
          >
            <span className="absolute -left-[17px] top-2.5 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-[#0B1220]" />
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[11px] text-amber-300">Wave Cleared</span>
              <button
                type="button"
                onClick={() => handleAddDialogueEvent('wave_cleared', waveClearWaves[0]?.id)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-semibold cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                Dialogue
              </button>
            </div>
            {waveClearWaves.map((w) => {
              const attached = events.filter(
                (e) => e.trigger === 'wave_cleared' && e.triggerId === w.id
              );
              return (
                <div key={w.id} className="space-y-1">
                  {renderWaveCard(w)}
                  {attached.map(renderDialogueCard)}
                </div>
              );
            })}
            {genericWaveClearEvents.map(renderDialogueCard)}
          </div>
        )}

        {/* 3. Sequential Objectives & Objective Complete */}
        {level.objectives.map((obj, idx) => {
          const isEditingObj = editingObjectiveId === obj.id;
          const objWaves = level.waves.filter(
            (w) => w.trigger === 'objective_complete' && w.triggerId === obj.id
          );
          const objEvents = events.filter(
            (e) => e.trigger === 'objective_complete' && e.triggerId === obj.id
          );
          const dropKey = `slot:obj:${obj.id}`;

          return (
            <div
              key={obj.id}
              onDragOver={(e) => {
                if (
                  dragItem?.kind === 'dialogue_event' ||
                  dragItem?.kind === 'wave' ||
                  (dragItem?.kind === 'objective' && dragItem.objectiveId !== obj.id)
                ) {
                  e.preventDefault();
                  setDropZoneId(dropKey);
                }
              }}
              onDragLeave={() => {
                if (dropZoneId === dropKey) setDropZoneId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDropZoneId(null);
                if (!dragItem) return;
                if (dragItem.kind === 'objective') {
                  engine.reorderEditorObjective(dragItem.objectiveId, obj.id);
                  onForceSync();
                } else if (dragItem.kind === 'dialogue_event') {
                  moveDialogueEventToSlot(dragItem.groupKey, 'objective_complete', obj.id);
                } else if (dragItem.kind === 'wave') {
                  engine.moveEditorWaveToTrigger(dragItem.waveId, 'objective_complete', obj.id);
                  onForceSync();
                }
                setDragItem(null);
              }}
              className={`relative rounded-lg border p-2 space-y-1.5 transition-colors ${
                dropZoneId === dropKey
                  ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400'
                  : isEditingObj
                  ? 'border-sky-400/80 bg-slate-900'
                  : 'border-slate-800 bg-slate-900/75'
              }`}
            >
              <span className="absolute -left-[17px] top-2.5 w-2.5 h-2.5 rounded-full bg-sky-400 border-2 border-[#0B1220]" />
              <div
                draggable
                onDragStart={(e) => startDrag(e, { kind: 'objective', objectiveId: obj.id })}
                onDragEnd={endDrag}
                className="flex items-center justify-between gap-1.5"
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1 cursor-grab active:cursor-grabbing">
                  <GripVertical className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <Flag className="w-3 h-3 text-sky-400 shrink-0" />
                  <span className="font-semibold text-[11px] text-sky-200 truncate">
                    #{idx + 1} · {obj.label}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingObjectiveId(isEditingObj ? null : obj.id)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                      isEditingObj
                        ? 'border-sky-400 bg-sky-500 text-slate-950'
                        : 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-sky-300'
                    }`}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                    {isEditingObj ? 'Done' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddDialogueEvent('objective_complete', obj.id)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    Dialogue
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.deleteEditorObjective(obj.id);
                      if (editingObjectiveId === obj.id) setEditingObjectiveId(null);
                      onForceSync();
                    }}
                    aria-label="Delete objective event"
                    className="p-1 rounded border border-red-500/30 bg-red-950/30 text-red-400 hover:bg-red-900/50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {isEditingObj && renderObjectiveInlineEditor(obj)}

              {!isEditingObj && obj.onCompleteDialogue && obj.onCompleteDialogue.length > 0 && (
                <div className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/60 border border-slate-800/80 text-[10px] text-slate-300">
                  <span className="truncate">
                    Comms: {obj.onCompleteDialogue[0].speaker}: “{obj.onCompleteDialogue[0].text}”
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingObjectiveId(obj.id)}
                    className="text-sky-400 hover:text-sky-300 font-semibold shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              )}

              {objWaves.map(renderWaveCard)}
              {objEvents.map(renderDialogueCard)}
            </div>
          );
        })}

        {genericObjEvents.length > 0 && (
          <div className="relative rounded-lg border border-slate-800 bg-slate-900/75 p-2 space-y-1.5">
            <span className="absolute -left-[17px] top-2.5 w-2.5 h-2.5 rounded-full bg-sky-500/70 border-2 border-[#0B1220]" />
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[11px] text-slate-300">
                Any Objective Complete
              </span>
              <button
                type="button"
                onClick={() => handleAddDialogueEvent('objective_complete')}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-semibold cursor-pointer"
              >
                <Plus className="w-2.5 h-2.5" />
                Dialogue
              </button>
            </div>
            {genericObjEvents.map(renderDialogueCard)}
          </div>
        )}

        {/* 4. Manual / Choice Hooks */}
        <div
          onDragOver={(e) => {
            if (dragItem?.kind === 'dialogue_event' || dragItem?.kind === 'wave') {
              e.preventDefault();
              setDropZoneId('slot:manual');
            }
          }}
          onDragLeave={() => {
            if (dropZoneId === 'slot:manual') setDropZoneId(null);
          }}
          onDrop={(e) => handleBucketDrop(e, 'manual')}
          className={`relative rounded-lg border p-2 space-y-1.5 transition-colors ${
            dropZoneId === 'slot:manual'
              ? 'border-violet-400 bg-violet-950/35 ring-1 ring-violet-400'
              : 'border-slate-800 bg-slate-900/75'
          }`}
        >
          <span className="absolute -left-[17px] top-2.5 w-2.5 h-2.5 rounded-full bg-violet-400 border-2 border-[#0B1220]" />
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[11px] text-violet-300">Manual / Hooks</span>
            <button
              type="button"
              onClick={() => handleAddDialogueEvent('manual')}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-500 hover:text-slate-950 text-[10px] font-semibold cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5" />
              Dialogue
            </button>
          </div>
          {manualWaves.map(renderWaveCard)}
          {manualEvents.map(renderDialogueCard)}
        </div>
      </div>
    </div>
  );
}
