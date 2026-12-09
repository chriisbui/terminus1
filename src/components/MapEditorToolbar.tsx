import {
  Bomb,
  Check,
  Code2,
  Copy,
  Crosshair,
  Database,
  Flag,
  Grid,
  Home,
  Image,
  ListChecks,
  Map as MapIcon,
  MessageSquare,
  MousePointer,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  User,
  UserCheck,
  Users,
  Wand2,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSpriteLibrary, subscribeAssetChanges } from '../game/assets';
import { GameEngine } from '../game/engine';
import { getLevels, isBuiltInLevel, subscribeLevels } from '../game/levelsStore';
import { EditorTool, EnemyType, NpcRole, WaveTrigger } from '../game/types';
import {
  AiPromptMode,
  EditorAiGeneratorModal,
  EditorErrorToast,
} from './EditorAiGeneratorModal';
import { EditorCharactersPanel } from './EditorCharactersPanel';
import { EditorEventsPanel } from './EditorEventsPanel';
import { EditorHooksAndInspector } from './EditorHooksAndInspector';
import { EditorLevelPanel } from './EditorLevelPanel';
import { EditorObjectivesPanel } from './EditorObjectivesPanel';
import { EditorSpritesPanel } from './EditorSpritesPanel';

interface MapEditorToolbarProps {
  engine: GameEngine;
  onExit: () => void;
  onMainMenu: () => void;
  onTestLevel: () => void;
  onForceSync: () => void;
}

type DrawerTab =
  | 'level'
  | 'objectives'
  | 'waves'
  | 'events'
  | 'characters'
  | 'inspector'
  | 'sprites'
  | null;

const TOOLS: Array<{ id: EditorTool; label: string; icon: typeof MousePointer }> = [
  { id: 'select', label: 'Select', icon: MousePointer },
  { id: 'wall', label: 'Wall', icon: Square },
  { id: 'half_cover', label: 'Cover', icon: Shield },
  { id: 'player_start', label: 'Start', icon: User },
  { id: 'enemy_spawn', label: 'Enemy', icon: Crosshair },
  { id: 'hold_zone', label: 'Hold', icon: Flag },
  { id: 'extract_zone', label: 'Extract', icon: Flag },
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'collectible', label: 'Data', icon: Database },
  { id: 'sabotage_target', label: 'Sabotage', icon: Bomb },
  { id: 'clue', label: 'Clue', icon: Search },
  { id: 'npc', label: 'NPC', icon: Users },
];

const SPRITE_BRUSH_TOOLS = new Set<EditorTool>([
  'wall',
  'half_cover',
  'enemy_spawn',
  'hold_zone',
  'extract_zone',
  'terminal',
  'collectible',
  'sabotage_target',
  'clue',
  'npc',
]);

const ENEMY_TYPES: EnemyType[] = ['grunt', 'trooper', 'heavy'];
const TRIGGERS: WaveTrigger[] = ['start', 'wave_cleared', 'objective_complete', 'manual'];
const NPC_ROLES: NpcRole[] = ['defend', 'escort', 'rescue', 'dialogue', 'ally'];

export function MapEditorToolbar({
  engine,
  onExit,
  onMainMenu,
  onTestLevel,
  onForceSync,
}: MapEditorToolbarProps) {
  const [copiedMode, setCopiedMode] = useState<'json' | 'full' | null>(null);
  const [exportedModal, setExportedModal] = useState<{ title: string; content: string } | null>(
    null
  );
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('level');
  const [aiModalMode, setAiModalMode] = useState<AiPromptMode | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [, setSyncTick] = useState(0);

  useEffect(() => {
    const unsubLevels = subscribeLevels(() => setSyncTick((t) => t + 1));
    const unsubAssets = subscribeAssetChanges(() => setSyncTick((t) => t + 1));
    return () => {
      unsubLevels();
      unsubAssets();
    };
  }, []);

  const levels = getLevels();
  const currentLevelIdx = Math.max(
    0,
    levels.findIndex((l) => l.id === engine.editorLevel.id)
  );
  const currentIsBuiltIn = isBuiltInLevel(engine.editorLevel.id);
  const sprites = getSpriteLibrary();

  const handleExportJson = async () => {
    const json = engine.exportEditorLevelJson();
    try {
      await navigator.clipboard.writeText(json);
      setCopiedMode('json');
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      setExportedModal({ title: 'Exported Level JSON', content: json });
    }
  };

  const handleExportFullCode = async () => {
    const code = engine.exportFullLevelsCodeString();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedMode('full');
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      setExportedModal({ title: 'Full LEVELS_DATA Code (levelsData.ts)', content: code });
    }
  };

  const toggleTab = (tab: Exclude<DrawerTab, null>) => {
    setDrawerTab((prev) => (prev === tab ? null : tab));
  };

  return (
    <>
      {/* Top Toolbar */}
      <div className="absolute top-2.5 inset-x-2.5 z-30 flex flex-col gap-1.5 rounded-xl border border-slate-700/90 bg-[#0B1220]/95 backdrop-blur-xs px-2.5 py-2 shadow-xl">
        {/* Row 1: Level Manager + Drawer Tabs + Export / Test / Main Menu */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Level Manager */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Select level to edit"
              value={currentLevelIdx}
              onChange={(e) => {
                engine.loadLevelIntoEditor(Number(e.target.value));
                onForceSync();
              }}
              className="max-w-[210px] px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-[11px] font-medium text-slate-100 cursor-pointer"
            >
              {levels.map((lvl, idx) => (
                <option key={lvl.id} value={idx}>
                  {lvl.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                engine.createNewEditorLevel();
                setDrawerTab('level');
                onForceSync();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Level
            </button>

            <button
              type="button"
              onClick={() => setAiModalMode('create')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-violet-500/60 bg-violet-950/60 hover:bg-violet-900/70 text-violet-200 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Generate from Prompt
            </button>

            <button
              type="button"
              onClick={() => setAiModalMode('edit')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/60 bg-sky-950/60 hover:bg-sky-900/70 text-sky-200 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Edit via Prompt
            </button>

            <button
              type="button"
              title={currentIsBuiltIn ? 'Reset level to default' : 'Delete custom level'}
              aria-label={currentIsBuiltIn ? 'Reset level to default' : 'Delete custom level'}
              onClick={() => {
                engine.deleteOrResetEditorLevel();
                onForceSync();
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentIsBuiltIn ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  Delete
                </>
              )}
            </button>
          </div>

          {/* Drawer Tabs & Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 border-r border-slate-800 pr-1.5">
              <button
                type="button"
                onClick={() => toggleTab('level')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'level'
                    ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                Level
              </button>
              <button
                type="button"
                onClick={() => toggleTab('objectives')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'objectives'
                    ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                Objectives
              </button>
              <button
                type="button"
                onClick={() => toggleTab('waves')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'waves'
                    ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                Waves
              </button>
              <button
                type="button"
                onClick={() => toggleTab('events')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'events'
                    ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Events &amp; Dialogue
              </button>
              <button
                type="button"
                onClick={() => toggleTab('characters')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'characters'
                    ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Characters
              </button>
              <button
                type="button"
                onClick={() => toggleTab('inspector')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'inspector'
                    ? 'border-sky-400 bg-sky-950/60 text-sky-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Inspector
              </button>
              <button
                type="button"
                onClick={() => toggleTab('sprites')}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  drawerTab === 'sprites'
                    ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                <Image className="w-3.5 h-3.5" />
                Sprites
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportFullCode}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/50 bg-sky-950/50 hover:bg-sky-900/60 text-sky-200 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMode === 'full' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Code2 className="w-3.5 h-3.5" />
              )}
              {copiedMode === 'full' ? 'Copied Code' : 'Export Full Levels Code'}
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMode === 'json' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedMode === 'json' ? 'Copied' : 'JSON'}
            </button>

            <button
              type="button"
              onClick={onTestLevel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Test
            </button>

            <button
              type="button"
              onClick={onMainMenu}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Main Menu
            </button>

            <button
              type="button"
              onClick={onExit}
              aria-label="Close Dev Mode"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Row 2: Placement Tools & Snap */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {TOOLS.map((tool) => {
              const Icon = tool.icon;
              const active = engine.editorTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    engine.setEditorTool(tool.id);
                    onForceSync();
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tool.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900 overflow-hidden">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => {
                  engine.setEditorZoom(engine.editorZoom / 1.2);
                  onForceSync();
                }}
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Reset camera zoom & pan"
                onClick={() => {
                  engine.resetEditorCamera();
                  onForceSync();
                }}
                className="px-1.5 py-1 text-[11px] font-mono-tabular text-slate-200 hover:bg-slate-800 border-x border-slate-800 cursor-pointer"
              >
                {Math.round(engine.editorZoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => {
                  engine.setEditorZoom(engine.editorZoom * 1.2);
                  onForceSync();
                }}
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                engine.setEditorSnapGrid(!engine.editorSnapGrid);
                onForceSync();
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                engine.editorSnapGrid
                  ? 'border-sky-500/70 bg-sky-950/50 text-sky-300'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              Snap
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Side Configuration Drawer */}
      {drawerTab && (
        <aside
          className={`absolute right-2.5 top-[98px] bottom-[48px] z-30 w-80 ${
            drawerTab === 'events' || drawerTab === 'characters' ? 'sm:w-[440px]' : 'sm:w-96'
          } flex flex-col rounded-xl border border-slate-700/90 bg-[#0B1220]/95 backdrop-blur-xs shadow-2xl overflow-hidden`}
        >
          <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between shrink-0">
            <span className="font-display text-xs font-semibold text-white">
              {drawerTab === 'level'
                ? 'Level Settings & Defaults'
                : drawerTab === 'objectives'
                ? 'Objectives Editor'
                : drawerTab === 'waves'
                ? 'Waves & Dialogue Hooks'
                : drawerTab === 'events'
                ? 'Events & Dialogue Timeline'
                : drawerTab === 'characters'
                ? 'Character Registry'
                : drawerTab === 'inspector'
                ? 'Selected Object'
                : 'Sprite & Tile Library'}
            </span>
            <button
              type="button"
              onClick={() => setDrawerTab(null)}
              aria-label="Close panel"
              className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {drawerTab === 'level' && (
              <EditorLevelPanel
                engine={engine}
                onForceSync={onForceSync}
                onOpenSpritesTab={() => setDrawerTab('sprites')}
              />
            )}
            {drawerTab === 'objectives' && (
              <EditorObjectivesPanel engine={engine} onForceSync={onForceSync} />
            )}
            {drawerTab === 'waves' && (
              <EditorHooksAndInspector engine={engine} mode="waves" onForceSync={onForceSync} />
            )}
            {drawerTab === 'events' && (
              <EditorEventsPanel engine={engine} onForceSync={onForceSync} />
            )}
            {drawerTab === 'characters' && <EditorCharactersPanel />}
            {drawerTab === 'inspector' && (
              <EditorHooksAndInspector
                engine={engine}
                mode="inspector"
                onForceSync={onForceSync}
              />
            )}
            {drawerTab === 'sprites' && (
              <EditorSpritesPanel engine={engine} onForceSync={onForceSync} />
            )}
          </div>
        </aside>
      )}

      {/* Bottom Context Bar */}
      <div className="absolute bottom-2.5 inset-x-2.5 z-30 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1220]/90 px-3 py-1.5 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          {SPRITE_BRUSH_TOOLS.has(engine.editorTool) && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Sprite:</span>
              <select
                aria-label="Placement sprite"
                value={engine.editorBrushSpriteId ?? ''}
                onChange={(e) => {
                  engine.setEditorBrushSpriteId(e.target.value || undefined);
                  onForceSync();
                }}
                className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 text-xs cursor-pointer"
              >
                <option value="">Default / geometric</option>
                {sprites.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.id}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(engine.editorTool === 'enemy_spawn' || engine.editorSelected?.kind === 'enemy_spawn') && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">Enemy:</span>
              <div className="flex items-center gap-1">
                {ENEMY_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      engine.setEditorSpawnType(t);
                      onForceSync();
                    }}
                    className={`px-2 py-0.5 rounded text-xs capitalize cursor-pointer ${
                      engine.editorSpawnType === t
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Trigger:</span>
              <select
                aria-label="Spawn wave trigger"
                value={engine.editorSpawnTrigger}
                onChange={(e) => {
                  engine.setEditorSpawnTrigger(e.target.value as WaveTrigger);
                  onForceSync();
                }}
                className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 text-xs cursor-pointer"
              >
                {TRIGGERS.map((tr) => (
                  <option key={tr} value={tr}>
                    {tr}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(engine.editorTool === 'npc' || engine.editorSelected?.kind === 'npc') && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">NPC Role:</span>
              {NPC_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    engine.setEditorNpcRole(role);
                    onForceSync();
                  }}
                  className={`px-2 py-0.5 rounded text-xs capitalize cursor-pointer ${
                    engine.editorNpcRole === role
                      ? 'bg-teal-600 text-white font-semibold'
                      : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          )}

          {engine.editorSelected && engine.editorSelected.kind !== 'player_start' && (
            <button
              type="button"
              onClick={() => {
                engine.deleteSelectedEditorObject();
                onForceSync();
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/60 border border-red-500/50 text-red-300 hover:bg-red-900/60 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Selected
            </button>
          )}
        </div>

        <span className="text-slate-400 font-mono-tabular">
          Scroll to zoom · Middle-drag to pan · Drag corners to resize · Right-click deletes
        </span>
      </div>

      {/* Fallback Modal if clipboard API is unavailable */}
      {exportedModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0F172A] p-4 shadow-2xl flex flex-col gap-3 max-h-[85%]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">
                {exportedModal.title}
              </h3>
              <button
                type="button"
                onClick={() => setExportedModal(null)}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              readOnly
              value={exportedModal.content}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-h-[280px] w-full rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono-tabular text-xs text-slate-200"
            />
          </div>
        </div>
      )}
      {aiModalMode && (
        <EditorAiGeneratorModal
          engine={engine}
          initialMode={aiModalMode}
          onClose={() => setAiModalMode(null)}
          onGenerated={() => {
            setDrawerTab('level');
            onForceSync();
          }}
          onErrorToast={(msg) => {
            setErrorToast(msg);
            setTimeout(() => {
              setErrorToast((prev) => (prev === msg ? null : prev));
            }, 6000);
          }}
        />
      )}

      {errorToast && (
        <EditorErrorToast
          message={errorToast}
          onDismiss={() => setErrorToast(null)}
        />
      )}
    </>
  );
}
