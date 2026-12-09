import { Home, Play, Volume2, VolumeX, Wrench, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ABILITY_BY_ID,
  ABILITY_CATALOG,
  AbilityId,
  AbilitySchool,
  LOADOUT_PRESETS,
  Loadout,
  SCHOOL_META,
  WEAPON_BY_ID,
  WEAPON_CATALOG,
  WeaponId,
  WeaponLoadout,
} from '../game/abilities';
import { playSound } from '../game/assets';
import { getLevels, subscribeLevels } from '../game/levelsStore';
import { HudSnapshot } from '../game/types';

interface GameOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  weaponLoadout: WeaponLoadout;
  loadout: Loadout;
  selectedLevelIndex: number;
  onSelectLevel: (idx: number) => void;
  onChangeWeaponLoadout: (next: WeaponLoadout) => void;
  onChangeLoadout: (next: Loadout) => void;
  onPlayFromMainMenu: () => void;
  onReturnToMainMenu: () => void;
  onEnterDevMode: () => void;
  onStartBriefing: () => void;
  onDeployMission: () => void;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onOpenLoadout: () => void;
  onToggleMute: () => void;
}

const POWER_KEYS = ['Q', 'E', 'R'] as const;
const WEAPON_KEYS = ['LMB', 'RMB'] as const;
const SCHOOLS: AbilitySchool[] = ['biotics', 'tech', 'combat'];

export function GameOverlay({
  hud,
  muted,
  weaponLoadout,
  loadout,
  selectedLevelIndex,
  onSelectLevel,
  onChangeWeaponLoadout,
  onChangeLoadout,
  onPlayFromMainMenu,
  onReturnToMainMenu,
  onEnterDevMode,
  onStartBriefing,
  onDeployMission,
  onResume,
  onRestart,
  onNextLevel,
  onOpenLoadout,
  onToggleMute,
}: GameOverlayProps) {
  const [activeWeaponSlot, setActiveWeaponSlot] = useState<0 | 1>(0);
  const [activePowerSlot, setActivePowerSlot] = useState<0 | 1 | 2>(0);
  const [, setLevelsTick] = useState(0);

  useEffect(() => {
    return subscribeLevels(() => setLevelsTick((t) => t + 1));
  }, []);

  const levels = getLevels();

  if (
    hud.gameState === 'PLAYING' ||
    hud.gameState === 'DIALOGUE' ||
    hud.gameState === 'EDITOR'
  ) {
    return null;
  }

  const handleToggleWeapon = (id: WeaponId) => {
    playSound('ui_click');
    const existingIdx = weaponLoadout.indexOf(id);
    if (existingIdx !== -1) {
      const next: WeaponLoadout = [...weaponLoadout];
      next[existingIdx] = null;
      onChangeWeaponLoadout(next);
      setActiveWeaponSlot(existingIdx as 0 | 1);
      return;
    }

    const next: WeaponLoadout = [...weaponLoadout];
    const emptyIdx = next.indexOf(null);
    const targetIdx =
      next[activeWeaponSlot] === null
        ? activeWeaponSlot
        : emptyIdx !== -1
        ? (emptyIdx as 0 | 1)
        : activeWeaponSlot;
    next[targetIdx] = id;
    onChangeWeaponLoadout(next);

    const nextEmpty = next.indexOf(null);
    if (nextEmpty !== -1) {
      setActiveWeaponSlot(nextEmpty as 0 | 1);
    } else {
      setActiveWeaponSlot(((targetIdx + 1) % 2) as 0 | 1);
    }
  };

  const handleClearWeaponSlot = (idx: 0 | 1) => {
    playSound('ui_click');
    const next: WeaponLoadout = [...weaponLoadout];
    next[idx] = null;
    onChangeWeaponLoadout(next);
    setActiveWeaponSlot(idx);
  };

  const handleToggleAbility = (id: AbilityId) => {
    playSound('ui_click');
    const existingIdx = loadout.indexOf(id);
    if (existingIdx !== -1) {
      const next: Loadout = [...loadout];
      next[existingIdx] = null;
      onChangeLoadout(next);
      setActivePowerSlot(existingIdx as 0 | 1 | 2);
      return;
    }

    const next: Loadout = [...loadout];
    const emptyIdx = next.indexOf(null);
    const targetIdx =
      next[activePowerSlot] === null
        ? activePowerSlot
        : emptyIdx !== -1
        ? (emptyIdx as 0 | 1 | 2)
        : activePowerSlot;
    next[targetIdx] = id;
    onChangeLoadout(next);

    const nextEmpty = next.indexOf(null);
    if (nextEmpty !== -1) {
      setActivePowerSlot(nextEmpty as 0 | 1 | 2);
    } else {
      setActivePowerSlot(((targetIdx + 1) % 3) as 0 | 1 | 2);
    }
  };

  const handleClearPowerSlot = (idx: 0 | 1 | 2) => {
    playSound('ui_click');
    const next: Loadout = [...loadout];
    next[idx] = null;
    onChangeLoadout(next);
    setActivePowerSlot(idx);
  };

  if (hud.gameState === 'MAIN_MENU') {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-6">
        <div className="w-full max-w-sm rounded-xl border border-slate-700/80 bg-[#0F172A]/95 p-8 shadow-2xl flex flex-col items-center text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Vanguard Arena
          </h1>

          <div className="mt-7 w-full flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                playSound('ui_click');
                onPlayFromMainMenu();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-base transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play
            </button>

            <button
              type="button"
              onClick={() => {
                playSound('ui_click');
                onEnterDevMode();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 hover:border-slate-600 text-slate-200 font-medium text-sm transition-colors cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
              Dev Mode
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.gameState === 'TITLE_MENU') {
    const selectedWeaponsCount = weaponLoadout.filter(Boolean).length;
    const selectedPowersCount = loadout.filter(Boolean).length;
    const canDeploy = selectedWeaponsCount === 2;

    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/84 backdrop-blur-xs p-2.5 sm:p-4">
        <div className="w-full max-w-5xl max-h-full flex flex-col rounded-xl border border-slate-700/80 bg-[#0F172A] shadow-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex flex-col gap-3 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                  Vanguard Arena
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  WASD Move · Space Dash · Shift Cover · F Reload · LMB/RMB Weapons · Q/E/R Powers
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                  {LOADOUT_PRESETS.map((preset) => {
                    const isActive =
                      preset.weapons[0] === weaponLoadout[0] &&
                      preset.weapons[1] === weaponLoadout[1] &&
                      preset.loadout[0] === loadout[0] &&
                      preset.loadout[1] === loadout[1] &&
                      preset.loadout[2] === loadout[2];
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          playSound('ui_click');
                          onChangeWeaponLoadout([...preset.weapons]);
                          onChangeLoadout([...preset.loadout]);
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playSound('ui_click');
                    onReturnToMainMenu();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  Main Menu
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {([0, 1] as const).map((idx) => {
                const wid = weaponLoadout[idx];
                const def = wid ? WEAPON_BY_ID[wid] : null;
                const isFocused = activeWeaponSlot === idx;

                return (
                  <div
                    key={WEAPON_KEYS[idx]}
                    onClick={() => setActiveWeaponSlot(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setActiveWeaponSlot(idx);
                    }}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                      isFocused
                        ? 'border-sky-400 bg-slate-900'
                        : def
                        ? 'border-slate-700 bg-slate-900/90'
                        : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded font-mono-tabular text-[10px] font-bold border border-slate-700 bg-slate-950 shrink-0"
                        style={{ color: def ? def.color : '#94A3B8' }}
                      >
                        {WEAPON_KEYS[idx]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {def ? def.shortName : 'Pick weapon'}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate font-mono-tabular">
                          {def ? `${def.clipSize} rd · ${def.reloadTime.toFixed(1)}s` : 'Empty'}
                        </div>
                      </div>
                    </div>

                    {def && (
                      <button
                        type="button"
                        aria-label={`Clear ${WEAPON_KEYS[idx]} weapon`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClearWeaponSlot(idx);
                        }}
                        className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              {([0, 1, 2] as const).map((idx) => {
                const id = loadout[idx];
                const def = id ? ABILITY_BY_ID[id] : null;
                const school = def ? SCHOOL_META[def.school] : null;
                const isFocused = activePowerSlot === idx;

                return (
                  <div
                    key={POWER_KEYS[idx]}
                    onClick={() => setActivePowerSlot(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setActivePowerSlot(idx);
                    }}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                      isFocused
                        ? 'border-sky-400 bg-slate-900'
                        : def && school
                        ? school.borderActiveClass
                        : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded flex items-center justify-center font-mono-tabular text-xs font-bold border shrink-0 ${
                          school ? school.badgeClass : 'border-slate-700 text-slate-400 bg-slate-950'
                        }`}
                      >
                        {POWER_KEYS[idx]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {def ? def.name : 'Pick ability'}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {def ? def.role : 'Empty'}
                        </div>
                      </div>
                    </div>

                    {def && (
                      <button
                        type="button"
                        aria-label={`Clear ${POWER_KEYS[idx]} power`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClearPowerSlot(idx);
                        }}
                        className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-4">
            <div>
              <div className="flex items-baseline justify-between border-b border-slate-800 pb-1.5 mb-2.5">
                <span className="font-display text-sm font-semibold text-slate-100">
                  Weapons (Select 2 of 5)
                </span>
                <span className="text-[11px] text-slate-400">
                  Left-Click & Right-Click triggers · Clip reload with F
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {WEAPON_CATALOG.map((weapon) => {
                  const slotIdx = weaponLoadout.indexOf(weapon.id);
                  const equipped = slotIdx !== -1;

                  return (
                    <button
                      key={weapon.id}
                      type="button"
                      onClick={() => handleToggleWeapon(weapon.id)}
                      className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        equipped
                          ? 'border-sky-500/80 bg-sky-950/30'
                          : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold whitespace-nowrap"
                          style={{ color: weapon.color }}
                        >
                          {weapon.shortName}
                        </span>
                        {equipped && (
                          <span className="px-1.5 py-0.5 rounded font-mono-tabular text-[10px] font-bold border border-sky-400/70 text-sky-300 bg-sky-950/60">
                            {WEAPON_KEYS[slotIdx]}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400">
                        {weapon.clipSize} rd · {weapon.reloadTime.toFixed(1)}s reload
                      </div>
                      <div className="mt-1 text-[11px] text-slate-300 leading-snug">
                        <span className="text-slate-400">{weapon.role}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SCHOOLS.map((schoolKey) => {
                const meta = SCHOOL_META[schoolKey];
                const abilities = ABILITY_CATALOG.filter((a) => a.school === schoolKey);

                return (
                  <div key={schoolKey} className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between border-b border-slate-800 pb-1.5">
                      <span
                        className="font-display text-sm font-semibold"
                        style={{ color: meta.hex }}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400">{meta.subtitle}</span>
                    </div>

                    <div className="flex flex-col gap-2">
                      {abilities.map((ability) => {
                        const slotIdx = loadout.indexOf(ability.id);
                        const equipped = slotIdx !== -1;

                        return (
                          <button
                            key={ability.id}
                            type="button"
                            onClick={() => handleToggleAbility(ability.id)}
                            className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                              equipped
                                ? meta.borderActiveClass
                                : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-900'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                                {ability.name}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono-tabular text-[11px] text-slate-400">
                                  {ability.usesCharges
                                    ? `${ability.maxCharges} charges`
                                    : `${ability.cooldown.toFixed(1)}s`}
                                </span>
                                {equipped && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10px] font-bold border ${meta.badgeClass}`}
                                  >
                                    {POWER_KEYS[slotIdx]}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-300/90">
                              <span className="text-slate-400">{ability.role}</span>
                              <span className="text-slate-600 mx-1">·</span>
                              <span>{ability.summary}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-5 py-3 border-t border-slate-800 bg-[#0B111E] flex flex-wrap items-center justify-between gap-4 shrink-0">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <span className="font-mono-tabular text-slate-400">
                Weapons <strong className={canDeploy ? 'text-slate-100' : 'text-amber-300'}>{selectedWeaponsCount}/2</strong>
              </span>
              <span className="text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-slate-400">
                Powers <strong className="text-slate-100">{selectedPowersCount}/3</strong>
              </span>
              <span className="text-slate-700" aria-hidden="true">
                ·
              </span>
              <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800">
                {levels.map((lvl, idx) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      playSound('ui_click');
                      onSelectLevel(idx);
                    }}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedLevelIndex === idx
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lvl.title}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={!canDeploy}
              onClick={() => {
                playSound('ui_click');
                onStartBriefing();
              }}
              className={`px-6 py-2 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap shrink-0 ${
                canDeploy
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {canDeploy ? 'Mission Briefing' : 'Select 2 Weapons'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.gameState === 'BRIEFING') {
    const level = levels[selectedLevelIndex] ?? levels[0];
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/82 backdrop-blur-xs p-4">
        <div className="w-full max-w-xl rounded-xl border border-slate-700 bg-[#0F172A] p-7 shadow-2xl">
          <div className="text-xs font-mono-tabular text-sky-400 font-semibold">
            Mission Briefing
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            {hud.levelTitle}
          </h2>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            {hud.briefingText}
          </p>

          <div className="mt-5 border-y border-slate-800 py-3.5 space-y-1.5">
            <div className="text-xs font-semibold text-slate-400">Primary Objectives</div>
            {level.objectives.map((obj, idx) => (
              <div key={obj.id} className="text-sm text-slate-200 font-mono-tabular">
                0{idx + 1}. {obj.label}
                {obj.type === 'hold_zone' || obj.type === 'survive' || obj.type === 'defend'
                  ? ` (${obj.duration ?? 15}s)`
                  : (obj.targetCount ?? 0) > 0
                  ? ` (${obj.targetCount})`
                  : obj.type === 'boss_encounter' && obj.bossName
                  ? ` (${obj.bossName})`
                  : ''}
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                playSound('ui_click');
                onOpenLoadout();
              }}
              className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Change Loadout
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('ui_click');
                onDeployMission();
              }}
              className="px-7 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Deploy
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.gameState === 'PAUSED') {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
        <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#0F172A] p-6 shadow-2xl text-center">
          <h2 className="font-display text-2xl font-bold text-white">Mission Paused</h2>
          <p className="mt-1 text-xs text-slate-400 font-mono-tabular">
            {hud.levelTitle} · Score {hud.score}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onOpenLoadout}
              className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Change Loadout
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.gameState === 'MISSION_COMPLETE') {
    return (
      <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
        <div className="w-full max-w-md rounded-xl border border-emerald-500/50 bg-[#0F172A] p-7 shadow-2xl">
          <div className="text-xs font-mono-tabular text-emerald-400 font-semibold">
            Extraction Successful
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">Mission Complete</h2>
          <p className="mt-1 text-sm text-slate-400">{hud.levelTitle} cleared.</p>

          <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-800 py-4 font-mono-tabular">
            <div>
              <div className="text-xs text-slate-400">Score</div>
              <div className="text-xl font-bold text-white">{hud.score}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Kills</div>
              <div className="text-lg font-semibold text-slate-200">{hud.kills}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Combos</div>
              <div className="text-lg font-semibold text-purple-300">{hud.combos}</div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLoadout}
              className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Loadout
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Replay
            </button>
            {hud.hasNextLevel && (
              <button
                type="button"
                onClick={() => {
                  playSound('ui_click');
                  onNextLevel();
                }}
                className="flex-1 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next Mission
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0F172A] p-7 shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-white">Mission Failed</h2>
        <p className="mt-1 text-sm text-slate-400">
          {hud.failReason || `Overwhelmed in ${hud.levelTitle} (Wave ${hud.wave}).`}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-800 py-4 font-mono-tabular">
          <div>
            <div className="text-xs text-slate-400">Final Score</div>
            <div className="text-xl font-bold text-white">{hud.score}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Wave Reached</div>
            <div className="text-xl font-bold text-sky-400">{hud.wave}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Hostiles Defeated</div>
            <div className="text-lg font-semibold text-slate-200">{hud.kills}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Combo Explosions</div>
            <div className="text-lg font-semibold text-purple-300">{hud.combos}</div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenLoadout}
            className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Change Loadout
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}
