import { ABILITY_BY_ID, AbilityId, SCHOOL_META, WEAPON_BY_ID, WeaponId } from '../game/abilities';
import { HudSnapshot } from '../game/types';

interface WeaponHudSlotProps {
  weaponId: WeaponId | null;
  ammo: number;
  maxAmmo: number;
  reloadTimer: number;
  reloadDuration: number;
  isActive: boolean;
}

function WeaponHudSlot({
  weaponId,
  ammo,
  maxAmmo,
  reloadTimer,
  reloadDuration,
  isActive,
}: WeaponHudSlotProps) {
  if (!weaponId) {
    return (
      <div className="flex flex-col w-40 sm:w-48 px-3 py-2 rounded-lg border border-slate-800/70 bg-slate-950/70 backdrop-blur-xs opacity-50">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Empty</span>
        </div>
      </div>
    );
  }

  const def = WEAPON_BY_ID[weaponId];
  const reloading = reloadTimer > 0.01;
  const lowAmmo = !reloading && ammo <= Math.max(1, Math.floor(maxAmmo * 0.25));
  const fillPct = reloading
    ? Math.max(0, Math.min(100, ((reloadDuration - reloadTimer) / reloadDuration) * 100))
    : maxAmmo > 0
    ? (ammo / maxAmmo) * 100
    : 0;

  return (
    <div
      className={`flex flex-col w-40 sm:w-48 px-3 py-2 rounded-lg border backdrop-blur-xs transition-colors ${
        isActive
          ? 'bg-slate-950/85 border-slate-600/80'
          : 'bg-slate-950/65 border-slate-800/70 opacity-85'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className={`font-medium truncate ${isActive ? 'text-white' : 'text-slate-300'}`}
        >
          {def.shortName}
        </span>

        <span
          className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${
            reloading ? 'text-amber-300' : lowAmmo ? 'text-red-400' : 'text-slate-200'
          }`}
        >
          {reloading ? `${reloadTimer.toFixed(1)}s` : `${ammo}/${maxAmmo}`}
        </span>
      </div>

      <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-75 ${
            reloading ? 'bg-amber-400' : lowAmmo ? 'bg-red-400' : ''
          }`}
          style={{
            width: `${fillPct}%`,
            backgroundColor: !reloading && !lowAmmo ? def.color : undefined,
          }}
        />
      </div>
    </div>
  );
}

interface PowerSlotProps {
  hotkey: string;
  abilityId: AbilityId | null;
  cooldown: number;
  hud: HudSnapshot;
}

function PowerSlot({ hotkey, abilityId, cooldown, hud }: PowerSlotProps) {
  if (!abilityId) {
    return (
      <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-800/70 bg-slate-950/65 backdrop-blur-xs min-w-[116px] sm:min-w-[132px] opacity-60">
        <div className="w-7 h-7 rounded flex items-center justify-center font-mono-tabular text-xs font-bold border border-slate-800 text-slate-500 bg-slate-900">
          {hotkey}
        </div>
        <span className="text-xs font-medium text-slate-500">Empty</span>
      </div>
    );
  }

  const def = ABILITY_BY_ID[abilityId];
  const school = SCHOOL_META[def.school];

  let statusLabel = 'Ready';
  let ready = cooldown <= 0.02;
  let pct = 100;

  if (def.usesCharges) {
    ready = hud.grenades > 0;
    statusLabel = `${hud.grenades}/${hud.maxGrenades}`;
    pct = (hud.grenades / hud.maxGrenades) * 100;
  } else {
    if (!ready) {
      statusLabel = `${cooldown.toFixed(1)}s`;
      pct = Math.max(0, Math.min(100, ((def.cooldown - cooldown) / def.cooldown) * 100));
    }
    if (abilityId === 'tactical_cloak' && hud.cloakTimer > 0) {
      statusLabel = `${hud.cloakTimer.toFixed(1)}s`;
    } else if (abilityId === 'adrenaline_rush' && hud.adrenalineTimer > 0) {
      statusLabel = `${hud.adrenalineTimer.toFixed(1)}s`;
    } else if (abilityId === 'combat_drone' && hud.droneTimer > 0) {
      statusLabel = `${hud.droneTimer.toFixed(0)}s`;
    }
  }

  return (
    <div
      className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg border backdrop-blur-xs transition-colors min-w-[126px] sm:min-w-[144px] ${
        ready
          ? 'bg-slate-950/85 border-slate-700/90'
          : 'bg-slate-950/70 border-slate-800/70 opacity-80'
      }`}
    >
      <div
        className={`w-7 h-7 rounded flex items-center justify-center font-mono-tabular text-xs font-bold border shrink-0 ${
          ready ? school.badgeClass : 'border-slate-700 text-slate-400 bg-slate-900'
        }`}
      >
        {hotkey}
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-100 whitespace-nowrap truncate">
            {def.name}
          </span>
          <span className="font-mono-tabular text-[11px] text-slate-300 whitespace-nowrap shrink-0">
            {statusLabel}
          </span>
        </div>
        <div className="mt-1.5 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-[width] duration-75 ${school.barClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function GameplayHud({ hud }: { hud: HudSnapshot }) {
  if (hud.gameState !== 'PLAYING' && hud.gameState !== 'PAUSED') {
    return null;
  }

  const shieldPct = Math.max(0, Math.min(100, (hud.shield / hud.maxShield) * 100));
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* Top Right: Current Objective */}
      {hud.objectiveLabel && (
        <div className="absolute top-4 right-4 sm:top-5 sm:right-5 max-w-xs sm:max-w-sm px-3 py-2 rounded-lg border border-slate-800/80 bg-slate-950/75 backdrop-blur-xs text-xs font-medium text-slate-100">
          {hud.objectiveLabel}
        </div>
      )}

      {/* Bottom Left: Ammo counters and bars */}
      <div className="absolute bottom-4 left-4 sm:bottom-5 sm:left-5 flex flex-col gap-2">
        <WeaponHudSlot
          weaponId={hud.weaponLoadout[0]}
          ammo={hud.weaponAmmo[0]}
          maxAmmo={hud.weaponMaxAmmo[0]}
          reloadTimer={hud.weaponReloadTimers[0]}
          reloadDuration={hud.weaponReloadDurations[0]}
          isActive={hud.activeWeaponSlot === 0}
        />
        <WeaponHudSlot
          weaponId={hud.weaponLoadout[1]}
          ammo={hud.weaponAmmo[1]}
          maxAmmo={hud.weaponMaxAmmo[1]}
          reloadTimer={hud.weaponReloadTimers[1]}
          reloadDuration={hud.weaponReloadDurations[1]}
          isActive={hud.activeWeaponSlot === 1}
        />
      </div>

      {/* Bottom Center: Shield and Health bars (no labels, no numbers) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 sm:bottom-5 w-44 sm:w-64 px-2.5 py-2 rounded-lg border border-slate-800/80 bg-slate-950/75 backdrop-blur-xs flex flex-col gap-1.5">
        <div className="h-2.5 w-full rounded-sm bg-slate-800/90 overflow-hidden">
          <div
            className="h-full bg-sky-400 transition-[width] duration-75"
            style={{ width: `${shieldPct}%` }}
          />
        </div>
        <div className="h-2.5 w-full rounded-sm bg-slate-800/90 overflow-hidden">
          <div
            className="h-full bg-red-500 transition-[width] duration-75"
            style={{ width: `${hpPct}%` }}
          />
        </div>
      </div>

      {/* Bottom Right: Abilities (no detonator/primer label) */}
      <div className="absolute bottom-4 right-4 sm:bottom-5 sm:right-5 flex items-center gap-2">
        <PowerSlot hotkey="Q" abilityId={hud.loadout[0]} cooldown={hud.slotCooldowns[0]} hud={hud} />
        <PowerSlot hotkey="E" abilityId={hud.loadout[1]} cooldown={hud.slotCooldowns[1]} hud={hud} />
        <PowerSlot hotkey="R" abilityId={hud.loadout[2]} cooldown={hud.slotCooldowns[2]} hud={hud} />
      </div>
    </div>
  );
}
