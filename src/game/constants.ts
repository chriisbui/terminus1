import { CoverBlock, EnemyType } from './types';

export const VIEWPORT_WIDTH = 1200;
export const VIEWPORT_HEIGHT = 720;
export const CAMERA_ZOOM = 1.25;

export const ARENA_WIDTH = 1920;
export const ARENA_HEIGHT = 1200;

export const PLAYER_CONFIG = {
  radius: 16,
  maxHp: 100,
  maxShield: 100,
  moveSpeed: 265,
  crouchSpeed: 150,
  dashSpeed: 760,
  dashDuration: 0.16,
  dashCooldown: 1.35,
  shieldRegenDelay: 3.0,
  shieldRegenRate: 34,
  coverProximity: 28,
} as const;

export const WEAPONS = {
  rifle: {
    name: 'M-8 Avenger',
    role: 'Anti-Shield',
    fireInterval: 0.088,
    projectileSpeed: 980,
    spread: 0.048,
    crouchSpreadMult: 0.55,
    damage: 14,
    shieldMult: 1.85,
    armorMult: 0.5,
    healthMult: 1.0,
    radius: 3.5,
    color: '#7DD3FC',
  },
  shotgun: {
    name: 'M-300 Claymore',
    role: 'Anti-Armor',
    fireInterval: 0.62,
    pellets: 5,
    projectileSpeed: 860,
    spread: 0.15,
    damage: 22,
    shieldMult: 0.6,
    armorMult: 2.15,
    healthMult: 1.0,
    radius: 4.5,
    color: '#FDE047',
  },
} as const;

export const POWERS = {
  overload: {
    cooldown: 4.2,
    targetRadius: 150,
    arcRange: 225,
    maxArcTargets: 3,
    primaryShieldDamage: 240,
    arcShieldDamage: 180,
    healthDamage: 18,
    stunDuration: 0.9,
    color: '#22D3EE',
  },
  singularity: {
    cooldown: 6.0,
    duration: 3.0,
    radius: 112,
    primedLingeringSeconds: 1.6,
    color: '#818CF8',
  },
  throwPower: {
    cooldown: 2.8,
    speed: 1080,
    radius: 14,
    impactDamage: 38,
    knockbackSpeed: 640,
    wallSlamDamage: 30,
    explosionRadius: 175,
    explosionDamage: 155,
    explosionKnockback: 720,
    color: '#A855F7',
  },
  warp: {
    cooldown: 4.5,
    speed: 440,
    radius: 15,
    impactDamage: 48,
    armorMult: 2.0,
    dotDuration: 4.0,
    dotDamagePerTick: 10,
    primeDuration: 4.5,
    color: '#C084FC',
  },
  bioticCharge: {
    cooldown: 5.0,
    targetRange: 520,
    duration: 0.15,
    impactDamage: 65,
    aoeRadius: 92,
    knockbackSpeed: 540,
    color: '#A855F7',
  },
  nova: {
    cooldown: 1.5,
    radius: 155,
    maxDamage: 120,
    minDamage: 42,
    knockbackSpeed: 680,
    color: '#D8B4FE',
  },
  shockwave: {
    cooldown: 4.8,
    stepDistance: 72,
    stepInterval: 0.065,
    maxSteps: 6,
    blastRadius: 56,
    damage: 54,
    knockbackSpeed: 520,
    knockdownDuration: 1.1,
    color: '#A855F7',
  },
  incinerate: {
    cooldown: 4.0,
    speed: 880,
    radius: 12,
    impactDamage: 42,
    armorMult: 2.25,
    burnDuration: 3.6,
    burnDamagePerTick: 11,
    primeDuration: 4.2,
    color: '#FB923C',
  },
  cryoBlast: {
    cooldown: 4.2,
    speed: 840,
    radius: 12,
    impactDamage: 24,
    freezeDuration: 3.0,
    primeDuration: 4.0,
    color: '#67E8F9',
  },
  tacticalCloak: {
    cooldown: 7.5,
    duration: 4.0,
    damageBonusMult: 2.0,
    color: '#FB923C',
  },
  combatDrone: {
    cooldown: 8.5,
    duration: 13.0,
    maxHp: 110,
    fireInterval: 0.55,
    boltDamage: 12,
    boltSpeed: 740,
    aggroRadius: 250,
    color: '#F59E0B',
  },
  concussiveShot: {
    cooldown: 3.2,
    speed: 1240,
    radius: 10,
    damage: 52,
    knockbackSpeed: 560,
    knockdownDuration: 1.35,
    color: '#F87171',
  },
  adrenalineRush: {
    cooldown: 8.0,
    duration: 4.0,
    enemyTimeScale: 0.36,
    fireRateMult: 1.55,
    weaponDamageMult: 1.45,
    color: '#EF4444',
  },
  fragGrenade: {
    maxCharges: 3,
    speed: 620,
    fuseDuration: 1.05,
    blastRadius: 150,
    damage: 135,
    knockbackSpeed: 580,
    color: '#EF4444',
  },
  omniBlade: {
    cooldown: 2.6,
    range: 104,
    arcHalfAngle: 0.95,
    damage: 85,
    armorMult: 2.2,
    knockbackSpeed: 480,
    color: '#FB7185',
  },
} as const;

export const ENEMY_ARCHETYPES: Record<
  EnemyType,
  {
    label: string;
    radius: number;
    hp: number;
    shield: number;
    armor: number;
    speed: number;
    preferredDist: number;
    fireCooldown: number;
    burstCount: number;
    burstInterval: number;
    projectileSpeed: number;
    projectileDamage: number;
    scoreValue: number;
    bodyColor: string;
    accentColor: string;
  }
> = {
  grunt: {
    label: 'Grunt',
    radius: 14,
    hp: 85,
    shield: 0,
    armor: 0,
    speed: 130,
    preferredDist: 170,
    fireCooldown: 1.65,
    burstCount: 1,
    burstInterval: 0.14,
    projectileSpeed: 420,
    projectileDamage: 12,
    scoreValue: 100,
    bodyColor: '#DC2626',
    accentColor: '#FCA5A5',
  },
  trooper: {
    label: 'Trooper',
    radius: 17,
    hp: 80,
    shield: 120,
    armor: 0,
    speed: 98,
    preferredDist: 280,
    fireCooldown: 1.9,
    burstCount: 3,
    burstInterval: 0.13,
    projectileSpeed: 490,
    projectileDamage: 11,
    scoreValue: 180,
    bodyColor: '#1D4ED8',
    accentColor: '#38BDF8',
  },
  heavy: {
    label: 'Heavy',
    radius: 22,
    hp: 135,
    shield: 0,
    armor: 175,
    speed: 62,
    preferredDist: 210,
    fireCooldown: 2.25,
    burstCount: 1,
    burstInterval: 0.1,
    projectileSpeed: 390,
    projectileDamage: 18,
    scoreValue: 260,
    bodyColor: '#B45309',
    accentColor: '#FACC15',
  },
};

export const ARENA_COVERS: CoverBlock[] = [
  // Central tactical courtyard blocks
  { id: 'c_center_w', x: 740, y: 500, w: 46, h: 200 },
  { id: 'c_center_e', x: 1134, y: 500, w: 46, h: 200 },
  { id: 'c_center_n', x: 870, y: 390, w: 180, h: 42 },
  { id: 'c_center_s', x: 870, y: 768, w: 180, h: 42 },

  // Mid-lane flanking cover
  { id: 'c_mid_nw', x: 470, y: 310, w: 130, h: 40 },
  { id: 'c_mid_ne', x: 1320, y: 310, w: 130, h: 40 },
  { id: 'c_mid_sw', x: 470, y: 850, w: 130, h: 40 },
  { id: 'c_mid_se', x: 1320, y: 850, w: 130, h: 40 },

  // Outer wing vertical barriers
  { id: 'c_far_w', x: 260, y: 510, w: 44, h: 180 },
  { id: 'c_far_e', x: 1616, y: 510, w: 44, h: 180 },

  // Outer quadrant blocks
  { id: 'c_outer_n', x: 880, y: 175, w: 160, h: 40 },
  { id: 'c_outer_s', x: 880, y: 985, w: 160, h: 40 },
];

export const COLORS = {
  bg: '#0C121C',
  grid: '#162032',
  wallBorder: '#334155',
  wallFill: '#0F172A',
  wallTop: '#1E293B',
  wallStroke: '#64748B',
  coverFill: '#1E293B',
  coverTop: '#293548',
  coverStroke: '#475569',
  health: '#EF4444',
  shield: '#38BDF8',
  armor: '#FACC15',
  tech: '#22D3EE',
  biotic: '#818CF8',
  detonate: '#C084FC',
  fire: '#FB923C',
  cryo: '#67E8F9',
  combat: '#EF4444',
} as const;
