import { AbilityId, Loadout, WeaponId, WeaponLoadout } from './abilities';

export type GameState =
  | 'MAIN_MENU'
  | 'TITLE_MENU'
  | 'BRIEFING'
  | 'PLAYING'
  | 'DIALOGUE'
  | 'PAUSED'
  | 'EDITOR'
  | 'MISSION_COMPLETE'
  | 'GAME_OVER';

export type EnemyType = 'grunt' | 'trooper' | 'heavy';

export type WeaponKind = WeaponId;

export type PrimeType = 'biotic' | 'fire' | 'cryo';

export interface Vec2 {
  x: number;
  y: number;
}

export interface WallBlock {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  spriteId?: string;
}

export interface CoverBlock {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  spriteId?: string;
}

export type ObjectiveType =
  | 'eliminate'
  | 'clear_area'
  | 'hold_zone'
  | 'extract'
  | 'interact'
  | 'retrieve'
  | 'defend'
  | 'escort'
  | 'investigate'
  | 'sabotage'
  | 'rescue'
  | 'survive'
  | 'reach'
  | 'decide'
  | 'boss_encounter'
  | 'dialogue';

export type WaveTrigger =
  | 'start'
  | 'wave_cleared'
  | 'objective_complete'
  | 'manual';

export type DialogueTrigger =
  | 'start'
  | 'wave_cleared'
  | 'objective_complete'
  | 'manual';

export interface ObjectiveChoice {
  id: string;
  label: string;
  outcomeText?: string;
  triggerWaveId?: string;
  triggerDialogueId?: string;
  scoreBonus?: number;
}

export interface LevelObjective {
  id: string;
  type: ObjectiveType;
  label: string;
  x?: number;
  y?: number;
  radius?: number;
  duration?: number;
  targetCount?: number;
  targetObjectId?: string;
  targetNpcId?: string;
  targetSpawnId?: string;
  targetTag?: string;
  destX?: number;
  destY?: number;
  destRadius?: number;
  bossName?: string;
  bossType?: EnemyType;
  bossHp?: number;
  bossShield?: number;
  bossArmor?: number;
  choices?: ObjectiveChoice[];
  persuasionLabel?: string;
  persuasionSuccessText?: string;
  persuasionSuccessRate?: number;
  dialogueLines?: DialogueLine[];
  onCompleteWaveId?: string;
  onCompleteDialogue?: DialogueLine[];
  spriteId?: string;
}

export type InteractableKind =
  | 'terminal'
  | 'collectible'
  | 'sabotage_target'
  | 'clue';

export interface LevelInteractable {
  id: string;
  kind: InteractableKind;
  label: string;
  x: number;
  y: number;
  radius?: number;
  interactDuration?: number;
  hp?: number;
  clueText?: string;
  objectiveId?: string;
  triggerWaveId?: string;
  triggerDialogue?: DialogueLine[];
  assetKey?: string;
  spriteId?: string;
}

export type NpcRole = 'defend' | 'escort' | 'rescue' | 'dialogue' | 'ally';

export interface LevelNpc {
  id: string;
  name: string;
  role: NpcRole;
  x: number;
  y: number;
  hp: number;
  speed?: number;
  destX?: number;
  destY?: number;
  destRadius?: number;
  objectiveId?: string;
  dialogueLines?: DialogueLine[];
  choices?: ObjectiveChoice[];
  triggerWaveId?: string;
  assetKey?: string;
  spriteId?: string;
}

export interface LevelSpawn {
  id?: string;
  type: EnemyType;
  x: number;
  y: number;
  tag?: string;
  isBoss?: boolean;
  bossName?: string;
  hpOverride?: number;
  shieldOverride?: number;
  armorOverride?: number;
  spriteId?: string;
}

export interface LevelWave {
  id: string;
  trigger: WaveTrigger;
  triggerId?: string;
  spawns: LevelSpawn[];
}

export type FlagValue = boolean | number | string;
export type StoryFlags = Record<string, FlagValue>;

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  portraitUrl?: string;
  worldSpriteUrl?: string;
}

export interface DialogueChoiceOption {
  id: string;
  label: string;
  nextNodeId?: string;
  setFlag?: StoryFlags;
  requiredFlag?: StoryFlags;
  outcomeText?: string;
  triggerWaveId?: string;
  scoreBonus?: number;
  isPersuasion?: boolean;
  successRate?: number;
}

export interface DialogueLine {
  id?: string;
  eventId?: string;
  trigger: DialogueTrigger;
  triggerId?: string;
  characterId?: string;
  speaker: string;
  text: string;
  nextNodeId?: string;
  requiredFlag?: StoryFlags;
  setFlag?: StoryFlags;
  choices?: DialogueChoiceOption[];
}

export interface LevelAssetRefs {
  player?: string;
  grunt?: string;
  trooper?: string;
  heavy?: string;
  boss?: string;
  npc?: string;
  floorTile?: string;
  wall?: string;
  cover?: string;
  terminal?: string;
  collectible?: string;
  sabotage_target?: string;
  clue?: string;
  objective_zone?: string;
}

export interface LibrarySprite {
  id: string;
  name: string;
  fileName: string;
  dataUrl: string;
  frames: number;
  fps: number;
  updatedAt: number;
}

export interface LevelData {
  id: string;
  title: string;
  briefingText: string;
  width: number;
  height: number;
  playerStart: Vec2;
  walls: WallBlock[];
  halfCover: CoverBlock[];
  objectives: LevelObjective[];
  waves: LevelWave[];
  dialogue: DialogueLine[];
  interactables?: LevelInteractable[];
  npcs?: LevelNpc[];
  assets?: LevelAssetRefs;
  floorSpriteId?: string;
  wallSpriteId?: string;
  halfCoverSpriteId?: string;
}

export type EditorTool =
  | 'select'
  | 'wall'
  | 'half_cover'
  | 'player_start'
  | 'enemy_spawn'
  | 'hold_zone'
  | 'extract_zone'
  | 'terminal'
  | 'collectible'
  | 'sabotage_target'
  | 'clue'
  | 'npc';

export type EditorEntityKind =
  | 'wall'
  | 'half_cover'
  | 'player_start'
  | 'enemy_spawn'
  | 'hold_zone'
  | 'extract_zone'
  | 'objective_zone'
  | 'interactable'
  | 'npc';

export interface EditorSelectedRef {
  kind: EditorEntityKind;
  id: string;
  waveId?: string;
  spawnIndex?: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldRegenDelay: number;
  crouching: boolean;
  inCover: boolean;
  coverBlockId: string | null;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashDir: Vec2;
  chargeActive: boolean;
  chargeTargetId: number | null;
  chargeTimer: number;
  chargeStartPos: Vec2;
  chargeDestPos: Vec2;
  weaponCooldowns: [number, number];
  weaponAmmo: [number, number];
  weaponReloadTimers: [number, number];
  abilityCooldowns: Record<AbilityId, number>;
  grenades: number;
  maxGrenades: number;
  cloakTimer: number;
  adrenalineTimer: number;
  invulnTimer: number;
  hitFlash: number;
  muzzleFlash: number;
  activeWeapon: WeaponKind;
  activeWeaponSlot: 0 | 1;
  afterimages: Array<{ x: number; y: number; alpha: number; color?: string }>;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  spawnId?: string;
  tag?: string;
  isBoss?: boolean;
  bossName?: string;
  spriteId?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockVx: number;
  knockVy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armor: number;
  maxArmor: number;
  speed: number;
  fireTimer: number;
  burstRemaining: number;
  burstInterval: number;
  stunTimer: number;
  knockdownTimer: number;
  freezeTimer: number;
  chillTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  warpDotTimer: number;
  warpDotTickTimer: number;
  primeType: PrimeType | null;
  primedTimer: number;
  liftedById: number | null;
  liftAngle: number;
  hitFlash: number;
  strafeDir: number;
  strafeTimer: number;
  wallSlamArmed: boolean;
}

export interface RuntimeInteractable {
  id: string;
  kind: InteractableKind;
  label: string;
  x: number;
  y: number;
  radius: number;
  interactDuration: number;
  progress: number;
  completed: boolean;
  hp: number;
  maxHp: number;
  hitFlash: number;
  clueText?: string;
  objectiveId?: string;
  triggerWaveId?: string;
  triggerDialogue?: DialogueLine[];
  assetKey?: string;
  spriteId?: string;
}

export interface RuntimeNpc {
  id: string;
  name: string;
  role: NpcRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  speed: number;
  hitFlash: number;
  destX?: number;
  destY?: number;
  destRadius: number;
  freed: boolean;
  reachedDest: boolean;
  interacted: boolean;
  objectiveId?: string;
  dialogueLines?: DialogueLine[];
  choices?: ObjectiveChoice[];
  triggerWaveId?: string;
  assetKey?: string;
  spriteId?: string;
}

export interface Bullet {
  id: number;
  fromPlayer: boolean;
  weapon: WeaponKind | 'enemy_bolt' | 'enemy_heavy' | 'drone_bolt';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  shieldMult: number;
  armorMult: number;
  healthMult: number;
  color: string;
  life: number;
  ignoredCoverId: string | null;
  ignoreCoverDist: number;
  trail: Vec2[];
}

export interface SingularityField {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxDuration: number;
  pulsePhase: number;
}

export interface PowerProjectile {
  id: number;
  kind: 'throw' | 'warp' | 'incinerate' | 'cryo_blast' | 'concussive_shot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  damageMult: number;
  targetId: number | null;
  life: number;
  trail: Vec2[];
}

export interface FragGrenadeEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fuseTimer: number;
  damageMult: number;
  bounces: number;
  trail: Vec2[];
}

export interface CombatDroneEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
  fireTimer: number;
  orbitAngle: number;
}

export interface ShockwaveStep {
  x: number;
  y: number;
  dx: number;
  dy: number;
  stepIndex: number;
  maxSteps: number;
  stepTimer: number;
  damageMult: number;
}

export interface MeleeSlashFx {
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  drag: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface LightningArc {
  points: Vec2[];
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface ActiveChoicePrompt {
  title: string;
  description: string;
  sourceKind: 'objective' | 'npc';
  sourceId: string;
  choices: DialogueChoiceOption[];
}

export interface HudSnapshot {
  gameState: GameState;
  levelIndex: number;
  levelId: string;
  levelTitle: string;
  briefingText: string;
  hasNextLevel: boolean;
  objectiveType: ObjectiveType | null;
  objectiveLabel: string;
  objectiveProgress: number;
  objectiveTarget: number;
  objectiveUnit: 'time' | 'count' | 'hp' | 'none';
  insideZone: boolean;
  nearbyInteractLabel: string | null;
  nearbyInteractProgress: number;
  activeDialogue: DialogueLine | null;
  dialogueRemaining: number;
  activeChoicePrompt: ActiveChoicePrompt | null;
  storyFlags: StoryFlags;
  failReason: string | null;
  wave: number;
  waveState: 'ACTIVE' | 'INTERMISSION';
  waveTimer: number;
  enemiesRemaining: number;
  score: number;
  kills: number;
  combos: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  crouching: boolean;
  inCover: boolean;
  dashCooldown: number;
  dashMaxCooldown: number;
  weaponLoadout: WeaponLoadout;
  weaponAmmo: [number, number];
  weaponMaxAmmo: [number, number];
  weaponReloadTimers: [number, number];
  weaponReloadDurations: [number, number];
  activeWeaponSlot: 0 | 1;
  loadout: Loadout;
  slotCooldowns: [number, number, number];
  grenades: number;
  maxGrenades: number;
  cloakTimer: number;
  adrenalineTimer: number;
  droneTimer: number;
  activeWeapon: WeaponKind;
  comboBannerTimer: number;
}

export interface InputState {
  keys: Set<string>;
  mouseX: number;
  mouseY: number;
  mouseLeftDown: boolean;
  mouseRightDown: boolean;
}
