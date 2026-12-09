export type AbilitySchool = 'biotics' | 'tech' | 'combat';

export type AbilityId =
  // Biotics (Purple)
  | 'singularity'
  | 'throw'
  | 'warp'
  | 'biotic_charge'
  | 'nova'
  | 'shockwave'
  // Tech (Orange)
  | 'overload'
  | 'incinerate'
  | 'cryo_blast'
  | 'tactical_cloak'
  | 'combat_drone'
  // Combat / Soldier (Red)
  | 'concussive_shot'
  | 'adrenaline_rush'
  | 'frag_grenade'
  | 'omni_blade';

export type WeaponId = 'pistol' | 'smg' | 'assault_rifle' | 'sniper' | 'shotgun';

export type WeaponLoadout = [WeaponId | null, WeaponId | null];

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  shortName: string;
  role: string;
  fireInterval: number;
  pellets: number;
  projectileSpeed: number;
  spread: number;
  crouchSpreadMult: number;
  damage: number;
  shieldMult: number;
  armorMult: number;
  healthMult: number;
  radius: number;
  life: number;
  clipSize: number;
  reloadTime: number;
  color: string;
  shake: number;
  summary: string;
}

export const WEAPON_CATALOG: WeaponDefinition[] = [
  {
    id: 'pistol',
    name: 'Heavy Pistol',
    shortName: 'Pistol',
    role: 'Precision · Balanced',
    fireInterval: 0.24,
    pellets: 1,
    projectileSpeed: 1080,
    spread: 0.018,
    crouchSpreadMult: 0.45,
    damage: 32,
    shieldMult: 1.15,
    armorMult: 1.35,
    healthMult: 1.15,
    radius: 4,
    life: 1.25,
    clipSize: 10,
    reloadTime: 0.95,
    color: '#E2E8F0',
    shake: 1.4,
    summary: 'Accurate sidearm with solid armor punch and fast reload.',
  },
  {
    id: 'smg',
    name: 'SMG',
    shortName: 'SMG',
    role: 'Anti-Shield',
    fireInterval: 0.056,
    pellets: 1,
    projectileSpeed: 920,
    spread: 0.09,
    crouchSpreadMult: 0.6,
    damage: 9,
    shieldMult: 2.1,
    armorMult: 0.45,
    healthMult: 0.95,
    radius: 3,
    life: 0.95,
    clipSize: 36,
    reloadTime: 1.1,
    color: '#38BDF8',
    shake: 0.4,
    summary: 'Ultra-fast rate of fire that melts Blue Shields at close-mid range.',
  },
  {
    id: 'assault_rifle',
    name: 'Assault Rifle',
    shortName: 'Assault Rifle',
    role: 'Anti-Shield · Versatile',
    fireInterval: 0.09,
    pellets: 1,
    projectileSpeed: 1000,
    spread: 0.045,
    crouchSpreadMult: 0.55,
    damage: 15,
    shieldMult: 1.75,
    armorMult: 0.65,
    healthMult: 1.05,
    radius: 3.5,
    life: 1.2,
    clipSize: 28,
    reloadTime: 1.25,
    color: '#7DD3FC',
    shake: 0.6,
    summary: 'Controllable automatic rifle strong against Shields and Health.',
  },
  {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortName: 'Sniper',
    role: 'Anti-Armor · Long Range',
    fireInterval: 0.78,
    pellets: 1,
    projectileSpeed: 1650,
    spread: 0.004,
    crouchSpreadMult: 0.25,
    damage: 94,
    shieldMult: 1.05,
    armorMult: 2.35,
    healthMult: 1.2,
    radius: 4.5,
    life: 1.35,
    clipSize: 4,
    reloadTime: 1.6,
    color: '#FDE047',
    shake: 3.6,
    summary: 'High-velocity precision slug that punches through Yellow Armor.',
  },
  {
    id: 'shotgun',
    name: 'Shotgun',
    shortName: 'Shotgun',
    role: 'Anti-Armor · Close Burst',
    fireInterval: 0.62,
    pellets: 6,
    projectileSpeed: 860,
    spread: 0.165,
    crouchSpreadMult: 0.78,
    damage: 20,
    shieldMult: 0.65,
    armorMult: 2.15,
    healthMult: 1.0,
    radius: 4.2,
    life: 0.68,
    clipSize: 5,
    reloadTime: 1.5,
    color: '#FACC15',
    shake: 3.4,
    summary: '6-pellet heavy blast that shreds Yellow Armor up close.',
  },
];

export const WEAPON_BY_ID: Record<WeaponId, WeaponDefinition> = Object.fromEntries(
  WEAPON_CATALOG.map((w) => [w.id, w])
) as Record<WeaponId, WeaponDefinition>;

export const DEFAULT_WEAPON_LOADOUT: WeaponLoadout = ['assault_rifle', 'shotgun'];

export type ComboRole = 'Primer' | 'Detonator' | 'Primer & Detonator' | 'Utility';

export interface AbilityDefinition {
  id: AbilityId;
  name: string;
  school: AbilitySchool;
  role: ComboRole;
  cooldown: number; // 0 if charge-based (Frag Grenade)
  usesCharges?: boolean;
  maxCharges?: number;
  summary: string;
}

export const ABILITY_CATALOG: AbilityDefinition[] = [
  // Biotics (Purple)
  {
    id: 'singularity',
    name: 'Singularity',
    school: 'biotics',
    role: 'Primer',
    cooldown: 6.0,
    summary: 'Creates a 3s gravity field that lifts and primes bare enemies.',
  },
  {
    id: 'throw',
    name: 'Throw',
    school: 'biotics',
    role: 'Detonator',
    cooldown: 2.8,
    summary: 'Fast force orb that knocks enemies back and detonates primed targets.',
  },
  {
    id: 'warp',
    name: 'Warp',
    school: 'biotics',
    role: 'Primer & Detonator',
    cooldown: 4.5,
    summary: 'Slow tracking orb that eats Yellow Armor, primes targets, or detonates.',
  },
  {
    id: 'biotic_charge',
    name: 'Biotic Charge',
    school: 'biotics',
    role: 'Detonator',
    cooldown: 5.0,
    summary: 'Dashes into targeted enemy, refilling 100% Shields and detonating.',
  },
  {
    id: 'nova',
    name: 'Nova',
    school: 'biotics',
    role: 'Detonator',
    cooldown: 1.5,
    summary: 'Expends your Shields to unleash a heavy close-range blast and detonate.',
  },
  {
    id: 'shockwave',
    name: 'Shockwave',
    school: 'biotics',
    role: 'Detonator',
    cooldown: 4.8,
    summary: 'Cascading line of ground blasts that knocks down and detonates in a lane.',
  },

  // Tech (Orange)
  {
    id: 'overload',
    name: 'Overload',
    school: 'tech',
    role: 'Detonator',
    cooldown: 4.2,
    summary: 'Instantly strips Blue Shields, arcs to nearby foes, and detonates.',
  },
  {
    id: 'incinerate',
    name: 'Incinerate',
    school: 'tech',
    role: 'Primer',
    cooldown: 4.0,
    summary: 'Fast fireball that melts Yellow Armor, burns over time, and Fire Primes.',
  },
  {
    id: 'cryo_blast',
    name: 'Cryo Blast',
    school: 'tech',
    role: 'Primer',
    cooldown: 4.2,
    summary: 'Ice projectile that freezes bare enemies for 3s and Cryo Primes.',
  },
  {
    id: 'tactical_cloak',
    name: 'Tactical Cloak',
    school: 'tech',
    role: 'Utility',
    cooldown: 7.5,
    summary: 'Turns invisible for 4s; your next shot or power deals +100% damage.',
  },
  {
    id: 'combat_drone',
    name: 'Combat Drone',
    school: 'tech',
    role: 'Utility',
    cooldown: 8.5,
    summary: 'Spawns a floating turret that distracts enemies and zaps with shock bolts.',
  },

  // Combat / Soldier (Red)
  {
    id: 'concussive_shot',
    name: 'Concussive Shot',
    school: 'combat',
    role: 'Detonator',
    cooldown: 3.2,
    summary: 'High-velocity round that knocks down unshielded foes and detonates.',
  },
  {
    id: 'adrenaline_rush',
    name: 'Adrenaline Rush',
    school: 'combat',
    role: 'Utility',
    cooldown: 8.0,
    summary: 'Slows enemies and incoming fire while boosting your weapon speed & damage.',
  },
  {
    id: 'frag_grenade',
    name: 'Frag Grenade',
    school: 'combat',
    role: 'Detonator',
    cooldown: 0,
    usesCharges: true,
    maxCharges: 3,
    summary: 'Bouncing explosive that hits around cover and detonates (3 grenades/wave).',
  },
  {
    id: 'omni_blade',
    name: 'Omni-Blade',
    school: 'combat',
    role: 'Detonator',
    cooldown: 2.6,
    summary: 'Fast close-range slash dealing heavy Yellow Armor damage and detonating.',
  },
];

export const ABILITY_BY_ID: Record<AbilityId, AbilityDefinition> = Object.fromEntries(
  ABILITY_CATALOG.map((a) => [a.id, a])
) as Record<AbilityId, AbilityDefinition>;

export const SCHOOL_META: Record<
  AbilitySchool,
  {
    label: string;
    subtitle: string;
    hex: string;
    badgeClass: string;
    borderActiveClass: string;
    barClass: string;
  }
> = {
  biotics: {
    label: 'Biotics',
    subtitle: 'Physics & Crowd Control',
    hex: '#A855F7',
    badgeClass: 'border-purple-400/70 text-purple-300 bg-purple-950/60',
    borderActiveClass: 'border-purple-500/80 bg-purple-950/35',
    barClass: 'bg-purple-400',
  },
  tech: {
    label: 'Tech',
    subtitle: 'Elemental & Hacking',
    hex: '#FB923C',
    badgeClass: 'border-orange-400/70 text-orange-300 bg-orange-950/60',
    borderActiveClass: 'border-orange-500/80 bg-orange-950/35',
    barClass: 'bg-orange-400',
  },
  combat: {
    label: 'Combat',
    subtitle: 'Guns & Explosives',
    hex: '#EF4444',
    badgeClass: 'border-red-400/70 text-red-300 bg-red-950/60',
    borderActiveClass: 'border-red-500/80 bg-red-950/35',
    barClass: 'bg-red-400',
  },
};

export type Loadout = [AbilityId | null, AbilityId | null, AbilityId | null];

export const DEFAULT_LOADOUT: Loadout = ['overload', 'singularity', 'throw'];

export const LOADOUT_PRESETS: Array<{
  name: string;
  weapons: WeaponLoadout;
  loadout: Loadout;
}> = [
  { name: 'Classic', weapons: ['assault_rifle', 'shotgun'], loadout: ['overload', 'singularity', 'throw'] },
  { name: 'Vanguard', weapons: ['smg', 'shotgun'], loadout: ['biotic_charge', 'nova', 'omni_blade'] },
  { name: 'Adept', weapons: ['pistol', 'smg'], loadout: ['singularity', 'warp', 'shockwave'] },
  { name: 'Engineer', weapons: ['pistol', 'assault_rifle'], loadout: ['overload', 'incinerate', 'combat_drone'] },
  { name: 'Infiltrator', weapons: ['smg', 'sniper'], loadout: ['tactical_cloak', 'cryo_blast', 'concussive_shot'] },
  { name: 'Soldier', weapons: ['assault_rifle', 'sniper'], loadout: ['adrenaline_rush', 'concussive_shot', 'frag_grenade'] },
];
