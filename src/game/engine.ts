import {
  ABILITY_BY_ID,
  AbilityId,
  DEFAULT_LOADOUT,
  DEFAULT_WEAPON_LOADOUT,
  Loadout,
  WEAPON_BY_ID,
  WeaponId,
  WeaponLoadout,
} from './abilities';
import {
  drawLibrarySprite,
  drawSpriteAsset,
  exportLevelAssetRefs,
  getFloorPatternForSpriteId,
  ImageAssetKey,
  playSound,
  preloadImageAssets,
  setActiveLevelAssetRefs,
} from './assets';
import { soundEngine } from './audio';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  CAMERA_ZOOM,
  COLORS,
  ENEMY_ARCHETYPES,
  PLAYER_CONFIG,
  POWERS,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
} from './constants';
import {
  cloneLevelData,
  createDefaultInteractable,
  createDefaultNpc,
  createDefaultObjective,
} from './levelsData';
import {
  createNewLevelInStore,
  deleteLevelFromStore,
  exportFullLevelsCode,
  getLevels,
  isBuiltInLevel,
  resetBuiltInLevelInStore,
  saveLevelInStore,
} from './levelsStore';
import {
  ActiveChoicePrompt,
  Bullet,
  CombatDroneEntity,
  CoverBlock,
  DialogueChoiceOption,
  DialogueLine,
  EditorSelectedRef,
  EditorTool,
  Enemy,
  EnemyType,
  FloatingText,
  FragGrenadeEntity,
  GameState,
  HudSnapshot,
  InputState,
  InteractableKind,
  LevelData,
  LevelInteractable,
  LevelNpc,
  LevelObjective,
  LevelSpawn,
  LightningArc,
  MeleeSlashFx,
  NpcRole,
  ObjectiveType,
  Particle,
  Player,
  PowerProjectile,
  PrimeType,
  RuntimeInteractable,
  RuntimeNpc,
  Shockwave,
  ShockwaveStep,
  SingularityField,
  StoryFlags,
  Vec2,
  WallBlock,
  WaveTrigger,
} from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function normalizeAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

interface RectBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function circleIntersectsRect(cx: number, cy: number, r: number, rect: RectBox): boolean {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function normalizeAngleRad(a: number): number {
  let out = a;
  while (out >= Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function rayIntersectsRect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  rect: { x: number; y: number; w: number; h: number }
): number | null {
  let tmin = 0;
  let tmax = Infinity;

  if (Math.abs(dx) < 1e-8) {
    if (ox < rect.x || ox > rect.x + rect.w) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (rect.x - ox) * inv;
    let t2 = (rect.x + rect.w - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < rect.y || oy > rect.y + rect.h) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (rect.y - oy) * inv;
    let t2 = (rect.y + rect.h - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin;
}

function resolveCircleRect(
  cx: number,
  cy: number,
  r: number,
  rect: RectBox
): { x: number; y: number; collided: boolean; nx: number; ny: number } {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) {
    return { x: cx, y: cy, collided: false, nx: 0, ny: 0 };
  }

  if (distSq > 0.0001) {
    const d = Math.sqrt(distSq);
    const nx = dx / d;
    const ny = dy / d;
    const overlap = r - d;
    return {
      x: cx + nx * overlap,
      y: cy + ny * overlap,
      collided: true,
      nx,
      ny,
    };
  }

  const leftPen = cx - rect.x;
  const rightPen = rect.x + rect.w - cx;
  const topPen = cy - rect.y;
  const bottomPen = rect.y + rect.h - cy;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

  if (minPen === leftPen) return { x: rect.x - r, y: cy, collided: true, nx: -1, ny: 0 };
  if (minPen === rightPen) return { x: rect.x + rect.w + r, y: cy, collided: true, nx: 1, ny: 0 };
  if (minPen === topPen) return { x: cx, y: rect.y - r, collided: true, nx: 0, ny: -1 };
  return { x: cx, y: rect.y + rect.h + r, collided: true, nx: 0, ny: 1 };
}

function nearestCover(cx: number, cy: number, maxDist: number, covers: CoverBlock[]): CoverBlock | null {
  let best: CoverBlock | null = null;
  let bestDist = maxDist;
  for (const c of covers) {
    const closestX = clamp(cx, c.x, c.x + c.w);
    const closestY = clamp(cy, c.y, c.y + c.h);
    const d = Math.hypot(cx - closestX, cy - closestY);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

function buildJaggedLightning(x1: number, y1: number, x2: number, y2: number): Vec2[] {
  const pts: Vec2[] = [{ x: x1, y: y1 }];
  const segments = 6;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const jitter = (Math.random() - 0.5) * Math.min(28, len * 0.16);
    pts.push({
      x: x1 + dx * t + nx * jitter,
      y: y1 + dy * t + ny * jitter,
    });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}

function createEmptyCooldowns(): Record<AbilityId, number> {
  return {
    singularity: 0,
    throw: 0,
    warp: 0,
    biotic_charge: 0,
    nova: 0,
    shockwave: 0,
    overload: 0,
    incinerate: 0,
    cryo_blast: 0,
    tactical_cloak: 0,
    combat_drone: 0,
    concussive_shot: 0,
    adrenaline_rush: 0,
    frag_grenade: 0,
    omni_blade: 0,
  };
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'radius';

export class GameEngine {
  public gameState: GameState = 'MAIN_MENU';
  public preEditorState: GameState = 'MAIN_MENU';
  public viewportWidth = VIEWPORT_WIDTH;
  public viewportHeight = VIEWPORT_HEIGHT;
  public loadout: Loadout = [...DEFAULT_LOADOUT];
  public weaponLoadout: WeaponLoadout = [...DEFAULT_WEAPON_LOADOUT];

  // Active data-driven level state
  public levelIndex = 0;
  public activeLevel: LevelData = cloneLevelData(getLevels()[0]);
  public isTestingCustomLevel = false;

  // Objective & Wave & Dialogue state
  private objectiveIndex = 0;
  private holdZoneProgress = 0;
  private insideZone = false;
  private holdReinforceTimer = 2.0;
  private objectiveKillsStart = 0;
  private activeBossId: number | null = null;
  private triggeredWaveIds = new Set<string>();
  private triggeredDialogueIndices = new Set<number>();
  private dialogueEventQueue: DialogueLine[][] = [];
  private activeSequence: DialogueLine[] = [];
  private activeSequenceCursor = 0;
  private activeSequenceBranched = false;
  private activeDialogue: DialogueLine | null = null;
  private activeChoicePrompt: ActiveChoicePrompt | null = null;
  private storyFlags: StoryFlags = {};
  private pendingMissionComplete = false;
  private failReason: string | null = null;

  // Entities
  public player: Player;
  public enemies: Enemy[] = [];
  public interactables: RuntimeInteractable[] = [];
  public npcs: RuntimeNpc[] = [];
  private activeChannelTargetId: string | null = null;
  private nearbyInteractTarget: {
    kind: 'interactable' | 'npc';
    id: string;
    label: string;
    progress: number;
  } | null = null;
  public bullets: Bullet[] = [];
  public singularities: SingularityField[] = [];
  public powerProjectiles: PowerProjectile[] = [];
  public grenades: FragGrenadeEntity[] = [];
  public drone: CombatDroneEntity | null = null;
  public shockwaveSteps: ShockwaveStep[] = [];
  public meleeSlashes: MeleeSlashFx[] = [];
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public lightningArcs: LightningArc[] = [];
  public floatingTexts: FloatingText[] = [];

  public wave = 1;
  public waveState: 'ACTIVE' | 'INTERMISSION' = 'ACTIVE';
  public waveTimer = 0;
  private spawnQueue: LevelSpawn[] = [];
  private spawnTickTimer = 0;

  public score = 0;
  public kills = 0;
  public combos = 0;
  public comboBannerTimer = 0;

  private nextId = 1;
  private screenShake = 0;
  private timeElapsed = 0;
  private pendingChargeBonus = 1.0;
  public camera = { x: 0, y: 0, zoom: CAMERA_ZOOM };

  // Built-in Dev Mode Map Editor State
  public editorLevel: LevelData = cloneLevelData(getLevels()[0]);
  public editorTool: EditorTool = 'select';
  public editorSnapGrid = true;
  public editorGridSize = 20;
  public editorSpawnType: EnemyType = 'grunt';
  public editorSpawnTrigger: WaveTrigger = 'start';
  public editorSpawnWaveId: string | null = null;
  public editorInteractableKind: InteractableKind = 'terminal';
  public editorNpcRole: NpcRole = 'defend';
  public editorBrushSpriteId: string | undefined = undefined;
  public editorSelected: EditorSelectedRef | null = null;
  public editorZoom = 1.0;
  public editorPanX = 0;
  public editorPanY = 0;
  private editorDragMode:
    | null
    | { type: 'move'; startWorld: Vec2; origX: number; origY: number }
    | { type: 'create_rect'; kind: 'wall' | 'half_cover'; startWorld: Vec2; curWorld: Vec2 }
    | { type: 'resize'; handle: ResizeHandle; origRect: { x: number; y: number; w: number; h: number } }
    | { type: 'pan'; startView: Vec2; origPanX: number; origPanY: number } = null;
  private editorVersion = 0;
  private onEditorMutate?: () => void;

  constructor() {
    preloadImageAssets();
    setActiveLevelAssetRefs(this.activeLevel.assets);
    this.player = this.createInitialPlayer();
    this.centerCameraOnPlayer();
    this.setupAmbientPreview();
  }

  public setOnEditorMutate(cb: () => void) {
    this.onEditorMutate = cb;
  }

  public getEditorVersion(): number {
    return this.editorVersion;
  }

  private notifyEditorMutate() {
    this.editorVersion++;
    if (this.gameState === 'EDITOR') {
      saveLevelInStore(this.editorLevel);
      if (this.activeLevel.id === this.editorLevel.id) {
        this.activeLevel = cloneLevelData(this.editorLevel);
      }
    }
    this.onEditorMutate?.();
  }

  private get arenaWidth(): number {
    return this.activeLevel.width || ARENA_WIDTH;
  }

  private get arenaHeight(): number {
    return this.activeLevel.height || ARENA_HEIGHT;
  }

  private get activeWalls(): WallBlock[] {
    return this.gameState === 'EDITOR' ? this.editorLevel.walls : this.activeLevel.walls;
  }

  private get activeHalfCover(): CoverBlock[] {
    return this.gameState === 'EDITOR' ? this.editorLevel.halfCover : this.activeLevel.halfCover;
  }

  public viewToWorld(viewX: number, viewY: number): Vec2 {
    return {
      x: this.camera.x + viewX / this.camera.zoom,
      y: this.camera.y + viewY / this.camera.zoom,
    };
  }

  public setViewportSize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    this.viewportWidth = width;
    this.viewportHeight = height;
    if (this.gameState !== 'PLAYING') {
      this.centerCameraOnPlayer();
    }
  }

  private getEditorBaseScale(lw: number, lh: number): number {
    const padding = 24;
    const scaleX = Math.max(0.1, (this.viewportWidth - padding * 2) / lw);
    const scaleY = Math.max(0.1, (this.viewportHeight - padding * 2) / lh);
    return Math.min(scaleX, scaleY);
  }

  private getEditorTransform() {
    const lw = this.editorLevel.width || ARENA_WIDTH;
    const lh = this.editorLevel.height || ARENA_HEIGHT;
    const baseScale = this.getEditorBaseScale(lw, lh);
    const zoom = baseScale * this.editorZoom;
    const offsetX = (this.viewportWidth - lw * zoom) / 2 + this.editorPanX;
    const offsetY = (this.viewportHeight - lh * zoom) / 2 + this.editorPanY;
    return { zoom, offsetX, offsetY, lw, lh };
  }

  public onEditorWheel(viewX: number, viewY: number, deltaY: number) {
    if (this.gameState !== 'EDITOR') return;
    const lw = this.editorLevel.width || ARENA_WIDTH;
    const lh = this.editorLevel.height || ARENA_HEIGHT;
    const before = this.viewToEditorWorld(viewX, viewY);
    const factor = deltaY < 0 ? 1.12 : 1 / 1.12;
    this.editorZoom = clamp(this.editorZoom * factor, 0.35, 5.0);
    const nextZoom = this.getEditorBaseScale(lw, lh) * this.editorZoom;
    const baseOffX = (this.viewportWidth - lw * nextZoom) / 2;
    const baseOffY = (this.viewportHeight - lh * nextZoom) / 2;
    this.editorPanX = viewX - baseOffX - before.x * nextZoom;
    this.editorPanY = viewY - baseOffY - before.y * nextZoom;
    this.onEditorMutate?.();
  }

  public setEditorZoom(nextZoom: number) {
    if (this.gameState !== 'EDITOR') return;
    const lw = this.editorLevel.width || ARENA_WIDTH;
    const lh = this.editorLevel.height || ARENA_HEIGHT;
    const cx = this.viewportWidth / 2;
    const cy = this.viewportHeight / 2;
    const before = this.viewToEditorWorld(cx, cy);
    this.editorZoom = clamp(nextZoom, 0.35, 5.0);
    const scaled = this.getEditorBaseScale(lw, lh) * this.editorZoom;
    const baseOffX = (this.viewportWidth - lw * scaled) / 2;
    const baseOffY = (this.viewportHeight - lh * scaled) / 2;
    this.editorPanX = cx - baseOffX - before.x * scaled;
    this.editorPanY = cy - baseOffY - before.y * scaled;
    this.onEditorMutate?.();
  }

  public resetEditorCamera() {
    this.editorZoom = 1.0;
    this.editorPanX = 0;
    this.editorPanY = 0;
    this.onEditorMutate?.();
  }

  public viewToEditorWorld(viewX: number, viewY: number): Vec2 {
    const t = this.getEditorTransform();
    return {
      x: (viewX - t.offsetX) / t.zoom,
      y: (viewY - t.offsetY) / t.zoom,
    };
  }

  private snapValue(val: number): number {
    if (!this.editorSnapGrid) return Math.round(val);
    return Math.round(val / this.editorGridSize) * this.editorGridSize;
  }

  private centerCameraOnPlayer() {
    const viewW = this.viewportWidth / this.camera.zoom;
    const viewH = this.viewportHeight / this.camera.zoom;
    this.camera.x =
      viewW >= this.arenaWidth
        ? (this.arenaWidth - viewW) / 2
        : clamp(this.player.x - viewW / 2, 0, this.arenaWidth - viewW);
    this.camera.y =
      viewH >= this.arenaHeight
        ? (this.arenaHeight - viewH) / 2
        : clamp(this.player.y - viewH / 2, 0, this.arenaHeight - viewH);
  }

  private updateCamera(dt: number, input: InputState) {
    const viewW = this.viewportWidth / this.camera.zoom;
    const viewH = this.viewportHeight / this.camera.zoom;

    const offsetScreenX = (input.mouseX - this.viewportWidth / 2) / (this.viewportWidth / 2);
    const offsetScreenY = (input.mouseY - this.viewportHeight / 2) / (this.viewportHeight / 2);
    const lookAheadMax = 68;
    const lookX = clamp(offsetScreenX, -1, 1) * lookAheadMax;
    const lookY = clamp(offsetScreenY, -1, 1) * lookAheadMax;

    const targetX =
      viewW >= this.arenaWidth
        ? (this.arenaWidth - viewW) / 2
        : clamp(this.player.x + lookX - viewW / 2, 0, this.arenaWidth - viewW);
    const targetY =
      viewH >= this.arenaHeight
        ? (this.arenaHeight - viewH) / 2
        : clamp(this.player.y + lookY - viewH / 2, 0, this.arenaHeight - viewH);

    const smooth = 1 - Math.exp(-10 * dt);
    this.camera.x += (targetX - this.camera.x) * smooth;
    this.camera.y += (targetY - this.camera.y) * smooth;
  }

  public setLoadout(loadout: Loadout) {
    this.loadout = [...loadout];
  }

  public setWeaponLoadout(weapons: WeaponLoadout) {
    this.weaponLoadout = [...weapons];
  }

  public syncFromLevelsStore() {
    const levels = getLevels();
    this.levelIndex = clamp(this.levelIndex, 0, levels.length - 1);
    const current = levels[this.levelIndex];
    if (current && this.gameState !== 'PLAYING' && this.gameState !== 'EDITOR') {
      this.activeLevel = cloneLevelData(current);
      this.editorLevel = cloneLevelData(current);
      setActiveLevelAssetRefs(this.activeLevel.assets);
      this.player = this.createInitialPlayer();
      this.centerCameraOnPlayer();
      this.setupAmbientPreview();
    }
  }

  public selectLevel(index: number) {
    const levels = getLevels();
    const clampedIdx = clamp(index, 0, levels.length - 1);
    this.levelIndex = clampedIdx;
    this.activeLevel = cloneLevelData(levels[clampedIdx]);
    this.editorLevel = cloneLevelData(levels[clampedIdx]);
    setActiveLevelAssetRefs(this.activeLevel.assets);
    this.isTestingCustomLevel = false;
    this.player = this.createInitialPlayer();
    this.centerCameraOnPlayer();
    this.setupAmbientPreview();
  }

  public openBriefing() {
    const levels = getLevels();
    const idx = clamp(this.levelIndex, 0, levels.length - 1);
    this.levelIndex = idx;
    this.activeLevel = cloneLevelData(levels[idx]);
    setActiveLevelAssetRefs(this.activeLevel.assets);
    this.isTestingCustomLevel = false;
    this.player = this.createInitialPlayer();
    this.centerCameraOnPlayer();
    this.gameState = 'BRIEFING';
  }

  public returnToMainMenu() {
    if (this.gameState === 'EDITOR') {
      saveLevelInStore(this.editorLevel);
      this.editorDragMode = null;
    }
    this.gameState = 'MAIN_MENU';
    this.activeDialogue = null;
    this.dialogueEventQueue = [];
    this.activeSequence = [];
    this.activeSequenceCursor = 0;
    this.activeSequenceBranched = false;
    this.activeChoicePrompt = null;
    this.storyFlags = {};
    this.pendingMissionComplete = false;
    this.failReason = null;
    this.interactables = [];
    this.npcs = [];
    this.nearbyInteractTarget = null;
    this.activeChannelTargetId = null;
    const levels = getLevels();
    this.levelIndex = clamp(this.levelIndex, 0, levels.length - 1);
    this.activeLevel = cloneLevelData(levels[this.levelIndex]);
    setActiveLevelAssetRefs(this.activeLevel.assets);
    this.player = this.createInitialPlayer();
    this.centerCameraOnPlayer();
    this.clearTransientEntities();
    this.setupAmbientPreview();
  }

  public returnToLoadoutMenu() {
    this.gameState = 'TITLE_MENU';
    this.activeDialogue = null;
    this.dialogueEventQueue = [];
    this.activeSequence = [];
    this.activeSequenceCursor = 0;
    this.activeSequenceBranched = false;
    this.activeChoicePrompt = null;
    this.pendingMissionComplete = false;
    this.failReason = null;
    this.interactables = [];
    this.npcs = [];
    this.nearbyInteractTarget = null;
    this.activeChannelTargetId = null;
    setActiveLevelAssetRefs(this.activeLevel.assets);
    this.player = this.createInitialPlayer();
    this.centerCameraOnPlayer();
    this.clearTransientEntities();
    this.setupAmbientPreview();
  }

  private clearTransientEntities() {
    this.bullets = [];
    this.singularities = [];
    this.powerProjectiles = [];
    this.grenades = [];
    this.drone = null;
    this.shockwaveSteps = [];
    this.meleeSlashes = [];
    this.particles = [];
    this.shockwaves = [];
    this.lightningArcs = [];
    this.floatingTexts = [];
  }

  private createInitialPlayer(): Player {
    const w0 = this.weaponLoadout[0] ? WEAPON_BY_ID[this.weaponLoadout[0]] : null;
    const w1 = this.weaponLoadout[1] ? WEAPON_BY_ID[this.weaponLoadout[1]] : null;
    const start = this.activeLevel.playerStart ?? { x: this.arenaWidth / 2, y: this.arenaHeight / 2 };
    return {
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      radius: PLAYER_CONFIG.radius,
      aimAngle: 0,
      hp: PLAYER_CONFIG.maxHp,
      maxHp: PLAYER_CONFIG.maxHp,
      shield: PLAYER_CONFIG.maxShield,
      maxShield: PLAYER_CONFIG.maxShield,
      shieldRegenDelay: 0,
      crouching: false,
      inCover: false,
      coverBlockId: null,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: PLAYER_CONFIG.dashCooldown,
      dashDir: { x: 1, y: 0 },
      chargeActive: false,
      chargeTargetId: null,
      chargeTimer: 0,
      chargeStartPos: { x: 0, y: 0 },
      chargeDestPos: { x: 0, y: 0 },
      weaponCooldowns: [0, 0],
      weaponAmmo: [w0 ? w0.clipSize : 0, w1 ? w1.clipSize : 0],
      weaponReloadTimers: [0, 0],
      abilityCooldowns: createEmptyCooldowns(),
      grenades: POWERS.fragGrenade.maxCharges,
      maxGrenades: POWERS.fragGrenade.maxCharges,
      cloakTimer: 0,
      adrenalineTimer: 0,
      invulnTimer: 0,
      hitFlash: 0,
      muzzleFlash: 0,
      activeWeapon: w0 ? w0.id : 'assault_rifle',
      activeWeaponSlot: 0,
      afterimages: [],
    };
  }

  private setupAmbientPreview() {
    const spawns = this.activeLevel.waves[0]?.spawns ?? [];
    if (spawns.length > 0) {
      this.enemies = spawns.slice(0, 3).map((s) => this.createEnemy(s.type, s.x, s.y));
    } else {
      const cx = this.arenaWidth / 2;
      const cy = this.arenaHeight / 2;
      this.enemies = [
        this.createEnemy('trooper', cx - 220, cy - 120),
        this.createEnemy('grunt', cx + 220, cy - 110),
        this.createEnemy('heavy', cx + 210, cy + 135),
      ];
    }
  }

  public startNewGame(preserveActiveLevel = false) {
    if (!preserveActiveLevel && !this.isTestingCustomLevel) {
      const levels = getLevels();
      this.levelIndex = clamp(this.levelIndex, 0, levels.length - 1);
      this.activeLevel = cloneLevelData(levels[this.levelIndex]);
    }
    setActiveLevelAssetRefs(this.activeLevel.assets);
    this.player = this.createInitialPlayer();
    this.centerCameraOnPlayer();
    this.enemies = [];
    this.clearTransientEntities();
    this.initLevelRuntimeEntities();

    this.wave = 1;
    this.waveState = 'ACTIVE';
    this.waveTimer = 0;
    this.spawnQueue = [];
    this.spawnTickTimer = 0;
    this.objectiveIndex = 0;
    this.holdZoneProgress = 0;
    this.insideZone = false;
    this.holdReinforceTimer = 2.2;
    this.objectiveKillsStart = 0;
    this.activeBossId = null;
    this.triggeredWaveIds.clear();
    this.triggeredDialogueIndices.clear();
    this.dialogueEventQueue = [];
    this.activeSequence = [];
    this.activeSequenceCursor = 0;
    this.activeSequenceBranched = false;
    this.activeDialogue = null;
    this.activeChoicePrompt = null;
    this.pendingMissionComplete = false;
    this.failReason = null;
    this.activeChannelTargetId = null;
    this.nearbyInteractTarget = null;

    this.score = 0;
    this.kills = 0;
    this.combos = 0;
    this.comboBannerTimer = 0;
    this.screenShake = 0;
    this.gameState = 'PLAYING';

    this.fireTrigger('start');
    this.onObjectiveActivated();
  }

  private initLevelRuntimeEntities() {
    this.interactables = (this.activeLevel.interactables ?? []).map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.label,
      x: item.x,
      y: item.y,
      radius: item.radius ?? 40,
      interactDuration: item.interactDuration ?? (item.kind === 'collectible' ? 0 : 1.4),
      progress: 0,
      completed: false,
      hp: item.hp ?? 180,
      maxHp: item.hp ?? 180,
      hitFlash: 0,
      clueText: item.clueText,
      objectiveId: item.objectiveId,
      triggerWaveId: item.triggerWaveId,
      triggerDialogue: item.triggerDialogue,
      assetKey: item.assetKey,
      spriteId: item.spriteId,
    }));

    this.npcs = (this.activeLevel.npcs ?? []).map((npc) => ({
      id: npc.id,
      name: npc.name,
      role: npc.role,
      x: npc.x,
      y: npc.y,
      vx: 0,
      vy: 0,
      radius: 16,
      aimAngle: 0,
      hp: npc.hp ?? 250,
      maxHp: npc.hp ?? 250,
      speed: npc.speed ?? 145,
      hitFlash: 0,
      destX: npc.destX,
      destY: npc.destY,
      destRadius: npc.destRadius ?? 100,
      freed: npc.role !== 'rescue',
      reachedDest: false,
      interacted: false,
      objectiveId: npc.objectiveId,
      dialogueLines: npc.dialogueLines,
      choices: npc.choices,
      triggerWaveId: npc.triggerWaveId,
      assetKey: npc.assetKey,
      spriteId: npc.spriteId,
    }));
  }

  public advanceToNextLevel() {
    const levels = getLevels();
    if (this.levelIndex + 1 < levels.length) {
      this.selectLevel(this.levelIndex + 1);
      this.openBriefing();
    } else {
      this.returnToLoadoutMenu();
    }
  }

  public togglePause() {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
    } else if (this.gameState === 'PAUSED') {
      this.gameState = 'PLAYING';
    }
  }

  // ============================================================================
  // WAVE TRIGGER & DIALOGUE QUEUE SYSTEM
  // ============================================================================

  private fireTrigger(
    trigger: 'start' | 'wave_cleared' | 'objective_complete',
    triggerId?: string
  ) {
    let activatedWaveId: string | undefined;

    if (trigger === 'start') {
      const startWaves = this.activeLevel.waves.filter((w) => w.trigger === 'start');
      for (const w of startWaves) {
        if (!this.triggeredWaveIds.has(w.id)) {
          this.triggeredWaveIds.add(w.id);
          this.enqueueWaveSpawns(w.spawns);
        }
      }
    } else if (trigger === 'wave_cleared') {
      const nextWave = this.activeLevel.waves.find(
        (w) =>
          w.trigger === 'wave_cleared' &&
          !this.triggeredWaveIds.has(w.id) &&
          (!w.triggerId || !triggerId || w.triggerId === triggerId)
      );
      if (nextWave) {
        activatedWaveId = nextWave.id;
        this.triggeredWaveIds.add(nextWave.id);
        this.wave += 1;
        this.enqueueWaveSpawns(nextWave.spawns);
      }
    } else if (trigger === 'objective_complete') {
      const objWaves = this.activeLevel.waves.filter(
        (w) =>
          w.trigger === 'objective_complete' &&
          !this.triggeredWaveIds.has(w.id) &&
          (!w.triggerId || w.triggerId === triggerId)
      );
      for (const w of objWaves) {
        this.triggeredWaveIds.add(w.id);
        this.wave += 1;
        this.enqueueWaveSpawns(w.spawns);
      }
    }

    const linesToEnqueue: DialogueLine[] = [];
    const dialogueList = this.activeLevel.dialogue;

    if (trigger === 'start') {
      dialogueList.forEach((d, idx) => {
        if (d.trigger === 'start' && !this.triggeredDialogueIndices.has(idx)) {
          this.triggeredDialogueIndices.add(idx);
          linesToEnqueue.push(d);
        }
      });
    } else if (trigger === 'wave_cleared') {
      const targeted: number[] = [];
      const untargeted: number[] = [];
      dialogueList.forEach((d, idx) => {
        if (d.trigger !== 'wave_cleared' || this.triggeredDialogueIndices.has(idx)) return;
        if (d.triggerId) {
          if (activatedWaveId && d.triggerId === activatedWaveId) targeted.push(idx);
        } else {
          untargeted.push(idx);
        }
      });
      for (const idx of targeted) {
        this.triggeredDialogueIndices.add(idx);
        linesToEnqueue.push(dialogueList[idx]);
      }
      if (untargeted.length > 0 && targeted.length === 0) {
        const remainingWaveClears =
          this.activeLevel.waves.filter(
            (w) => w.trigger === 'wave_cleared' && !this.triggeredWaveIds.has(w.id)
          ).length + (activatedWaveId ? 1 : 0);
        const takeCount =
          remainingWaveClears <= 1
            ? untargeted.length
            : Math.min(untargeted.length, Math.max(1, Math.floor(untargeted.length / remainingWaveClears)));
        for (let i = 0; i < takeCount; i++) {
          const idx = untargeted[i];
          this.triggeredDialogueIndices.add(idx);
          linesToEnqueue.push(dialogueList[idx]);
        }
      }
    } else if (trigger === 'objective_complete') {
      const targeted: number[] = [];
      const untargeted: number[] = [];
      dialogueList.forEach((d, idx) => {
        if (d.trigger !== 'objective_complete' || this.triggeredDialogueIndices.has(idx)) return;
        if (d.triggerId) {
          if (triggerId && d.triggerId === triggerId) targeted.push(idx);
        } else {
          untargeted.push(idx);
        }
      });
      for (const idx of targeted) {
        this.triggeredDialogueIndices.add(idx);
        linesToEnqueue.push(dialogueList[idx]);
      }
      if (untargeted.length > 0 && targeted.length === 0) {
        const transitionsLeft = Math.max(1, this.activeLevel.objectives.length - this.objectiveIndex);
        const takeCount =
          transitionsLeft <= 1
            ? untargeted.length
            : Math.min(untargeted.length, Math.max(1, Math.floor(untargeted.length / transitionsLeft)));
        for (let i = 0; i < takeCount; i++) {
          const idx = untargeted[i];
          this.triggeredDialogueIndices.add(idx);
          linesToEnqueue.push(dialogueList[idx]);
        }
      }
    }

    if (linesToEnqueue.length > 0) {
      const grouped: DialogueLine[][] = [];
      const keyToGroup = new Map<string, DialogueLine[]>();
      for (const line of linesToEnqueue) {
        const key = line.eventId ? `ev:${line.eventId}` : `tr:${line.trigger}::${line.triggerId ?? ''}`;
        let bucket = keyToGroup.get(key);
        if (!bucket) {
          bucket = [];
          keyToGroup.set(key, bucket);
          grouped.push(bucket);
        }
        bucket.push(line);
      }
      for (const group of grouped) {
        this.enqueueDialogueLines(group);
      }
    }
  }

  public getStoryFlags(): StoryFlags {
    return { ...this.storyFlags };
  }

  public resetStoryFlags() {
    this.storyFlags = {};
  }

  public evaluateRequiredFlags(req?: StoryFlags): boolean {
    if (!req) return true;
    const entries = Object.entries(req);
    if (entries.length === 0) return true;
    for (const [key, expected] of entries) {
      const cur = this.storyFlags[key];
      if (typeof expected === 'boolean') {
        if (expected === true && cur !== true) return false;
        if (expected === false && cur === true) return false;
      } else if (typeof expected === 'number') {
        if (Number(cur ?? 0) !== expected) return false;
      } else if (typeof expected === 'string') {
        const expr = expected.trim();
        const cmp = expr.match(/^(>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/);
        if (cmp) {
          const rhs = Number(cmp[2]);
          const lhs = Number(cur ?? 0);
          if (cmp[1] === '>=' && !(lhs >= rhs)) return false;
          if (cmp[1] === '<=' && !(lhs <= rhs)) return false;
          if (cmp[1] === '>' && !(lhs > rhs)) return false;
          if (cmp[1] === '<' && !(lhs < rhs)) return false;
        } else if (expr === 'true') {
          if (cur !== true) return false;
        } else if (expr === 'false') {
          if (cur === true) return false;
        } else if (String(cur ?? '') !== expr) {
          return false;
        }
      }
    }
    return true;
  }

  private applySetFlags(setFlag?: StoryFlags) {
    if (!setFlag) return;
    for (const [key, val] of Object.entries(setFlag)) {
      if (!key) continue;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        const deltaMatch = trimmed.match(/^([+-])\s*(\d+(?:\.\d+)?)$/);
        if (deltaMatch) {
          const prev = Number(this.storyFlags[key] ?? 0);
          const delta = (deltaMatch[1] === '-' ? -1 : 1) * Number(deltaMatch[2]);
          this.storyFlags[key] = prev + delta;
        } else if (trimmed === 'true') {
          this.storyFlags[key] = true;
        } else if (trimmed === 'false') {
          this.storyFlags[key] = false;
        } else if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
          this.storyFlags[key] = Number(trimmed);
        } else {
          this.storyFlags[key] = trimmed;
        }
      } else if (typeof val === 'boolean' || typeof val === 'number') {
        this.storyFlags[key] = val;
      }
    }
  }

  public triggerWaveById(waveId?: string) {
    if (!waveId) return;
    const wave = this.activeLevel.waves.find((w) => w.id === waveId);
    if (!wave || this.triggeredWaveIds.has(wave.id)) return;
    this.triggeredWaveIds.add(wave.id);
    this.wave += 1;
    this.enqueueWaveSpawns(wave.spawns);
    this.addFloatingText(this.player.x, this.player.y - 44, 'REINFORCEMENTS INBOUND', '#FBBF24', 1.0);
  }

  private enqueueWaveSpawns(spawns: LevelSpawn[]) {
    for (const sp of spawns) {
      this.spawnQueue.push({ ...sp });
    }
    const immediate = Math.min(4, this.spawnQueue.length);
    for (let i = 0; i < immediate; i++) {
      const next = this.spawnQueue.shift();
      if (next) this.spawnEnemyAtCoords(next.type, next.x, next.y, next);
    }
    this.spawnTickTimer = 0.85;
  }

  private enqueueDialogueLines(lines: DialogueLine[]) {
    if (lines.length === 0) return;
    this.dialogueEventQueue.push([...lines]);
    if (!this.activeDialogue && !this.activeChoicePrompt) {
      this.startNextQueuedDialogueSequence();
    }
  }

  private startNextQueuedDialogueSequence(): boolean {
    while (this.dialogueEventQueue.length > 0) {
      const seq = this.dialogueEventQueue.shift()!;
      const firstIdx = seq.findIndex((node) => this.evaluateRequiredFlags(node.requiredFlag));
      if (firstIdx === -1) continue;
      this.activeSequence = seq;
      this.activeSequenceCursor = firstIdx;
      this.activeSequenceBranched = false;
      this.activateDialogueNode(seq[firstIdx]);
      if (this.gameState === 'PLAYING') {
        this.gameState = 'DIALOGUE';
      }
      return true;
    }
    return false;
  }

  private activateDialogueNode(node: DialogueLine) {
    this.activeDialogue = node;
    this.applySetFlags(node.setFlag);
  }

  private findNextValidLinearIndex(startIdx: number): number {
    for (let i = startIdx; i < this.activeSequence.length; i++) {
      if (this.evaluateRequiredFlags(this.activeSequence[i].requiredFlag)) {
        return i;
      }
    }
    return -1;
  }

  private jumpToDialogueNodeId(targetId: string): boolean {
    if (!targetId || targetId === '__END__') return false;
    const seqIdx = this.activeSequence.findIndex((n) => n.id === targetId);
    if (seqIdx !== -1 && this.evaluateRequiredFlags(this.activeSequence[seqIdx].requiredFlag)) {
      this.activeSequenceCursor = seqIdx;
      this.activeSequenceBranched = true;
      this.activateDialogueNode(this.activeSequence[seqIdx]);
      return true;
    }
    const globalIdx = this.activeLevel.dialogue.findIndex((n) => n.id === targetId);
    if (
      globalIdx !== -1 &&
      this.evaluateRequiredFlags(this.activeLevel.dialogue[globalIdx].requiredFlag)
    ) {
      this.activeSequence = this.activeLevel.dialogue;
      this.activeSequenceCursor = globalIdx;
      this.activeSequenceBranched = true;
      this.activateDialogueNode(this.activeLevel.dialogue[globalIdx]);
      return true;
    }
    return false;
  }

  private finishDialogueSequences() {
    this.activeDialogue = null;
    this.activeSequence = [];
    this.activeSequenceCursor = 0;
    this.activeSequenceBranched = false;

    const currentObj = this.activeLevel.objectives[this.objectiveIndex];
    if (
      currentObj &&
      (currentObj.type === 'dialogue' || currentObj.type === 'decide') &&
      !this.activeChoicePrompt
    ) {
      if (currentObj.type === 'decide' && !currentObj.targetObjectId && !currentObj.targetNpcId) {
        this.openObjectiveChoiceModal(currentObj);
        return;
      }
      if (currentObj.type === 'dialogue' && !currentObj.targetNpcId) {
        if (currentObj.persuasionLabel) {
          this.openObjectiveChoiceModal(currentObj);
          return;
        }
        this.completeCurrentObjective();
        if (this.activeDialogue || this.activeChoicePrompt) {
          this.gameState = 'DIALOGUE';
          return;
        }
        if (this.pendingMissionComplete) {
          this.pendingMissionComplete = false;
          this.gameState = 'MISSION_COMPLETE';
          return;
        }
        if ((this.gameState as GameState) !== 'MISSION_COMPLETE') {
          this.gameState = 'PLAYING';
        }
        return;
      }
    }
    if (this.pendingMissionComplete) {
      this.pendingMissionComplete = false;
      this.gameState = 'MISSION_COMPLETE';
    } else {
      this.gameState = 'PLAYING';
    }
  }

  public advanceDialogue() {
    if (this.gameState !== 'DIALOGUE') return;
    if (this.activeChoicePrompt) return;

    if (this.activeDialogue) {
      const visibleChoices = (this.activeDialogue.choices ?? []).filter((c) =>
        this.evaluateRequiredFlags(c.requiredFlag)
      );
      if (visibleChoices.length > 0) {
        return;
      }
    }

    playSound('ui_click');

    if (this.activeDialogue?.nextNodeId) {
      if (this.activeDialogue.nextNodeId === '__END__') {
        this.activeDialogue = null;
        this.activeSequence = [];
        this.activeSequenceCursor = 0;
        this.activeSequenceBranched = false;
        if (!this.startNextQueuedDialogueSequence()) {
          this.finishDialogueSequences();
        }
        return;
      }
      if (this.jumpToDialogueNodeId(this.activeDialogue.nextNodeId)) {
        return;
      }
    }

    if (!this.activeSequenceBranched) {
      const nextIdx = this.findNextValidLinearIndex(this.activeSequenceCursor + 1);
      if (nextIdx !== -1) {
        this.activeSequenceCursor = nextIdx;
        this.activateDialogueNode(this.activeSequence[nextIdx]);
        return;
      }
    }

    this.activeDialogue = null;
    this.activeSequence = [];
    this.activeSequenceCursor = 0;
    this.activeSequenceBranched = false;
    if (!this.startNextQueuedDialogueSequence()) {
      this.finishDialogueSequences();
    }
  }

  public chooseDialogueOption(choiceId: string) {
    if (this.activeChoicePrompt) {
      this.resolveChoice(choiceId);
      return;
    }
    if (!this.activeDialogue) return;

    const visibleChoices = (this.activeDialogue.choices ?? []).filter((c) =>
      this.evaluateRequiredFlags(c.requiredFlag)
    );
    const choice = visibleChoices.find((c) => c.id === choiceId);
    if (!choice) return;

    playSound('ui_click');

    if (choice.isPersuasion) {
      const rate = choice.successRate ?? 0.75;
      const ok = Math.random() <= rate;
      this.addFloatingText(
        this.player.x,
        this.player.y - 42,
        ok ? 'PERSUASION SUCCESS' : 'INTIMIDATION FALLBACK',
        ok ? '#34D399' : '#FBBF24',
        1.05
      );
    }
    if (choice.setFlag) {
      this.applySetFlags(choice.setFlag);
    }
    if (choice.scoreBonus) {
      this.score += choice.scoreBonus;
    }
    if (choice.outcomeText) {
      this.addFloatingText(this.player.x, this.player.y - 26, choice.outcomeText, '#7DD3FC', 0.95);
    }
    if (choice.triggerWaveId) {
      this.triggerWaveById(choice.triggerWaveId);
    }

    const nextTargetId = choice.nextNodeId ?? this.activeDialogue.nextNodeId;
    if (nextTargetId && nextTargetId !== '__END__') {
      if (this.jumpToDialogueNodeId(nextTargetId)) {
        return;
      }
    } else if (!nextTargetId && !this.activeSequenceBranched) {
      const nextIdx = this.findNextValidLinearIndex(this.activeSequenceCursor + 1);
      if (nextIdx !== -1) {
        this.activeSequenceCursor = nextIdx;
        this.activateDialogueNode(this.activeSequence[nextIdx]);
        return;
      }
    }

    this.activeDialogue = null;
    this.activeSequence = [];
    this.activeSequenceCursor = 0;
    this.activeSequenceBranched = false;
    if (!this.startNextQueuedDialogueSequence()) {
      this.finishDialogueSequences();
    }
  }

  public chooseDialogueOptionByIndex(index: number) {
    if (index < 0) return;
    if (this.activeChoicePrompt) {
      const choice = this.activeChoicePrompt.choices[index];
      if (choice) this.resolveChoice(choice.id);
      return;
    }
    if (!this.activeDialogue) return;
    const visibleChoices = (this.activeDialogue.choices ?? []).filter((c) =>
      this.evaluateRequiredFlags(c.requiredFlag)
    );
    const choice = visibleChoices[index];
    if (choice) this.chooseDialogueOption(choice.id);
  }

  public resolveChoice(choiceId: string) {
    if (!this.activeChoicePrompt) return;
    playSound('ui_click');
    const prompt = this.activeChoicePrompt;
    const choice = prompt.choices.find((c) => c.id === choiceId);
    this.activeChoicePrompt = null;

    if (choice) {
      if (choice.isPersuasion) {
        const rate = choice.successRate ?? 0.75;
        const ok = Math.random() <= rate;
        this.addFloatingText(
          this.player.x,
          this.player.y - 42,
          ok ? 'PERSUASION SUCCESS' : 'INTIMIDATION FALLBACK',
          ok ? '#34D399' : '#FBBF24',
          1.05
        );
      }
      if (choice.setFlag) {
        this.applySetFlags(choice.setFlag);
      }
      if (choice.scoreBonus) {
        this.score += choice.scoreBonus;
      }
      if (choice.outcomeText) {
        this.addFloatingText(this.player.x, this.player.y - 26, choice.outcomeText, '#7DD3FC', 0.95);
      }
      if (choice.triggerWaveId) {
        this.triggerWaveById(choice.triggerWaveId);
      }
    }

    if (prompt.sourceKind === 'npc') {
      const npc = this.npcs.find((n) => n.id === prompt.sourceId);
      if (npc) npc.interacted = true;
    }

    const curObj = this.activeLevel.objectives[this.objectiveIndex];
    if (
      curObj &&
      (curObj.type === 'decide' || curObj.type === 'dialogue') &&
      (prompt.sourceKind === 'objective' || curObj.targetNpcId === prompt.sourceId)
    ) {
      this.gameState = 'PLAYING';
      this.completeCurrentObjective();
    } else {
      this.gameState = this.pendingMissionComplete ? 'MISSION_COMPLETE' : 'PLAYING';
      this.pendingMissionComplete = false;
    }
  }

  private spawnEnemyAtCoords(type: EnemyType, rawX: number, rawY: number, spawnMeta?: LevelSpawn): Enemy {
    const arch = ENEMY_ARCHETYPES[type];
    const margin = arch.radius + 16;
    let x = clamp(rawX, margin, this.arenaWidth - margin);
    let y = clamp(rawY, margin, this.arenaHeight - margin);

    for (const wall of this.activeLevel.walls) {
      const res = resolveCircleRect(x, y, arch.radius + 4, wall);
      if (res.collided) {
        x = res.x;
        y = res.y;
      }
    }

    const enemy = this.createEnemy(type, x, y, spawnMeta);
    this.enemies.push(enemy);
    this.spawnBurst(x, y, arch.accentColor, 8, 90);
    return enemy;
  }

  private spawnPerimeterFallback(type: EnemyType) {
    const margin = 48;
    const arch = ENEMY_ARCHETYPES[type];
    let x = margin;
    let y = margin;
    for (let attempt = 0; attempt < 20; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const d = 400 + Math.random() * 240;
      const cx = clamp(this.player.x + Math.cos(ang) * d, margin, this.arenaWidth - margin);
      const cy = clamp(this.player.y + Math.sin(ang) * d, margin, this.arenaHeight - margin);
      if (dist(cx, cy, this.player.x, this.player.y) < 300) continue;
      const blocked =
        this.activeLevel.walls.some((w) => circleIntersectsRect(cx, cy, arch.radius + 6, w)) ||
        this.activeLevel.halfCover.some((c) => circleIntersectsRect(cx, cy, arch.radius + 6, c));
      if (!blocked) {
        x = cx;
        y = cy;
        break;
      }
    }
    this.spawnEnemyAtCoords(type, x, y);
  }

  private createEnemy(type: EnemyType, x: number, y: number, spawnMeta?: LevelSpawn): Enemy {
    const arch = ENEMY_ARCHETYPES[type];
    const isBoss = Boolean(spawnMeta?.isBoss);
    const hp = spawnMeta?.hpOverride ?? (isBoss ? arch.hp * 3.5 : arch.hp);
    const shield = spawnMeta?.shieldOverride ?? (isBoss ? Math.max(180, arch.shield * 1.5) : arch.shield);
    const armor = spawnMeta?.armorOverride ?? (isBoss ? Math.max(220, arch.armor * 1.5) : arch.armor);
    return {
      id: this.nextId++,
      type,
      spawnId: spawnMeta?.id,
      tag: spawnMeta?.tag,
      isBoss,
      bossName: spawnMeta?.bossName,
      spriteId: spawnMeta?.spriteId,
      x,
      y,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      radius: isBoss ? Math.round(arch.radius * 1.38) : arch.radius,
      aimAngle: Math.atan2(this.player.y - y, this.player.x - x),
      hp,
      maxHp: hp,
      shield,
      maxShield: shield,
      armor,
      maxArmor: armor,
      speed: isBoss ? arch.speed * 0.92 : arch.speed,
      fireTimer: 0.9 + Math.random() * 0.9,
      burstRemaining: 0,
      burstInterval: 0,
      stunTimer: 0,
      knockdownTimer: 0,
      freezeTimer: 0,
      chillTimer: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      warpDotTimer: 0,
      warpDotTickTimer: 0,
      primeType: null,
      primedTimer: 0,
      liftedById: null,
      liftAngle: Math.random() * Math.PI * 2,
      hitFlash: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1.5 + Math.random() * 1.5,
      wallSlamArmed: false,
    };
  }

  // ============================================================================
  // COMBAT ACTIONS & ABILITIES (UNCHANGED CORE MECHANICS)
  // ============================================================================

  private consumeCloakBonus(): number {
    const p = this.player;
    if (p.cloakTimer > 0) {
      p.cloakTimer = 0;
      this.addFloatingText(p.x, p.y - 34, 'CLOAK AMBUSH +100%', '#FB923C', 0.95);
      this.spawnBurst(p.x, p.y, '#FB923C', 10, 120);
      return POWERS.tacticalCloak.damageBonusMult;
    }
    return 1.0;
  }

  public triggerDash(input: InputState) {
    if (this.gameState !== 'PLAYING') return;
    const p = this.player;
    if (p.dashCooldown > 0 || p.dashTimer > 0 || p.chargeActive) return;

    let dx = 0;
    let dy = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) dy -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) dy += 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) dx -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.aimAngle);
      dy = Math.sin(p.aimAngle);
    } else {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
    }

    p.dashDir = { x: dx, y: dy };
    p.dashTimer = PLAYER_CONFIG.dashDuration;
    p.dashCooldown = PLAYER_CONFIG.dashCooldown;
    p.invulnTimer = Math.max(p.invulnTimer, PLAYER_CONFIG.dashDuration + 0.06);
    playSound('dash');
    this.spawnBurst(p.x, p.y, '#38BDF8', 10, 140);
  }

  public triggerReload(slot?: 0 | 1) {
    if (this.gameState !== 'PLAYING') return;
    const slots: Array<0 | 1> = slot !== undefined ? [slot] : [0, 1];
    let started = false;
    for (const s of slots) {
      const wid = this.weaponLoadout[s];
      if (!wid) continue;
      const def = WEAPON_BY_ID[wid];
      if (this.player.weaponReloadTimers[s] <= 0 && this.player.weaponAmmo[s] < def.clipSize) {
        this.player.weaponReloadTimers[s] = def.reloadTime;
        started = true;
      }
    }
    if (started) {
      soundEngine.playReloadStart();
    }
  }

  public triggerSlot(slotIndex: 0 | 1 | 2, viewMouseX: number, viewMouseY: number) {
    if (this.gameState !== 'PLAYING') return;
    const abilityId = this.loadout[slotIndex];
    if (!abilityId) return;
    const worldPos = this.viewToWorld(viewMouseX, viewMouseY);
    this.triggerAbility(abilityId, worldPos.x, worldPos.y);
  }

  public triggerAbility(id: AbilityId, mouseX: number, mouseY: number) {
    if (this.gameState !== 'PLAYING') return;
    const p = this.player;
    const def = ABILITY_BY_ID[id];

    if (def.usesCharges) {
      if (id === 'frag_grenade' && p.grenades <= 0) {
        this.addFloatingText(p.x, p.y - 30, 'NO GRENADES', '#F87171', 0.85);
        return;
      }
    } else if (p.abilityCooldowns[id] > 0) {
      return;
    }

    switch (id) {
      case 'overload':
        this.castOverload(mouseX, mouseY);
        break;
      case 'singularity':
        this.castSingularity(mouseX, mouseY);
        break;
      case 'throw':
        this.castProjectilePower('throw', mouseX, mouseY, POWERS.throwPower.speed, POWERS.throwPower.radius, POWERS.throwPower.cooldown);
        playSound('power_cast', 'throw');
        break;
      case 'warp':
        this.castProjectilePower('warp', mouseX, mouseY, POWERS.warp.speed, POWERS.warp.radius, POWERS.warp.cooldown);
        playSound('power_cast', 'warp');
        break;
      case 'biotic_charge':
        this.castBioticCharge(mouseX, mouseY);
        break;
      case 'nova':
        this.castNova();
        break;
      case 'shockwave':
        this.castShockwave(mouseX, mouseY);
        break;
      case 'incinerate':
        this.castProjectilePower('incinerate', mouseX, mouseY, POWERS.incinerate.speed, POWERS.incinerate.radius, POWERS.incinerate.cooldown);
        playSound('power_cast', 'incinerate');
        break;
      case 'cryo_blast':
        this.castProjectilePower('cryo_blast', mouseX, mouseY, POWERS.cryoBlast.speed, POWERS.cryoBlast.radius, POWERS.cryoBlast.cooldown);
        playSound('power_cast', 'cryo_blast');
        break;
      case 'tactical_cloak':
        this.castTacticalCloak();
        break;
      case 'combat_drone':
        this.castCombatDrone(mouseX, mouseY);
        break;
      case 'concussive_shot':
        this.castProjectilePower('concussive_shot', mouseX, mouseY, POWERS.concussiveShot.speed, POWERS.concussiveShot.radius, POWERS.concussiveShot.cooldown);
        playSound('power_cast', 'concussive_shot');
        break;
      case 'adrenaline_rush':
        this.castAdrenalineRush();
        break;
      case 'frag_grenade':
        this.castFragGrenade(mouseX, mouseY);
        break;
      case 'omni_blade':
        this.castOmniBlade(mouseX, mouseY);
        break;
    }
  }

  private findTargetNearCursor(mouseX: number, mouseY: number, preferredRadius: number, fallbackRadius: number): Enemy | null {
    let primary: Enemy | null = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      const dCursor = dist(e.x, e.y, mouseX, mouseY);
      if (dCursor <= preferredRadius && dCursor < bestScore) {
        bestScore = dCursor;
        primary = e;
      }
    }

    if (!primary) {
      for (const e of this.enemies) {
        const dCursor = dist(e.x, e.y, mouseX, mouseY);
        if (dCursor <= fallbackRadius && dCursor < bestScore) {
          bestScore = dCursor;
          primary = e;
        }
      }
    }

    return primary;
  }

  private castOverload(mouseX: number, mouseY: number) {
    const p = this.player;
    if (this.enemies.length === 0) return;

    const primary = this.findTargetNearCursor(mouseX, mouseY, POWERS.overload.targetRadius, 380);
    if (!primary) return;

    const dmgMult = this.consumeCloakBonus();
    p.abilityCooldowns.overload = POWERS.overload.cooldown;
    playSound('power_cast', 'overload');
    this.screenShake = Math.max(this.screenShake, 4);

    this.lightningArcs.push({
      points: buildJaggedLightning(p.x, p.y, primary.x, primary.y),
      color: COLORS.tech,
      life: 0.24,
      maxLife: 0.24,
    });

    this.applyOverloadHit(
      primary,
      POWERS.overload.primaryShieldDamage * dmgMult,
      POWERS.overload.healthDamage * dmgMult,
      POWERS.overload.stunDuration
    );
    this.addFloatingText(primary.x, primary.y - 28, 'OVERLOAD', COLORS.tech, 1.0);

    const nearby = this.enemies
      .filter((e) => e.id !== primary.id && dist(e.x, e.y, primary.x, primary.y) <= POWERS.overload.arcRange)
      .sort((a, b) => dist(a.x, a.y, primary.x, primary.y) - dist(b.x, b.y, primary.x, primary.y))
      .slice(0, POWERS.overload.maxArcTargets);

    for (const chainTarget of nearby) {
      this.lightningArcs.push({
        points: buildJaggedLightning(primary.x, primary.y, chainTarget.x, chainTarget.y),
        color: '#67E8F9',
        life: 0.22,
        maxLife: 0.22,
      });
      this.applyOverloadHit(
        chainTarget,
        POWERS.overload.arcShieldDamage * dmgMult,
        Math.round(POWERS.overload.healthDamage * 0.75 * dmgMult),
        POWERS.overload.stunDuration * 0.75
      );
    }

    this.cleanupDeadEnemies();
  }

  private applyOverloadHit(enemy: Enemy, shieldDamage: number, healthDamage: number, stunSec: number) {
    enemy.hitFlash = 0.16;
    enemy.stunTimer = Math.max(enemy.stunTimer, stunSec);
    this.spawnBurst(enemy.x, enemy.y, COLORS.tech, 14, 180);

    if (enemy.primedTimer > 0 && (enemy.primeType === 'fire' || enemy.primeType === 'cryo')) {
      this.triggerComboExplosion(enemy, 1.0);
      return;
    }

    if (enemy.shield > 0) {
      const prevShield = enemy.shield;
      enemy.shield = Math.max(0, enemy.shield - shieldDamage);
      if (prevShield > 0 && enemy.shield === 0) {
        playSound('shield_break');
        this.addFloatingText(enemy.x, enemy.y - 42, 'SHIELD STRIPPED', COLORS.shield, 0.95);
        this.shockwaves.push({
          x: enemy.x,
          y: enemy.y,
          radius: 10,
          maxRadius: 48,
          color: COLORS.shield,
          lineWidth: 3,
          life: 0.25,
          maxLife: 0.25,
        });
      }
      enemy.hp = Math.max(0, enemy.hp - Math.round(healthDamage * 0.5));
    } else if (enemy.armor > 0) {
      enemy.armor = Math.max(0, enemy.armor - Math.round(healthDamage * 0.7));
    } else {
      enemy.hp = Math.max(0, enemy.hp - healthDamage);
    }
  }

  private castSingularity(mouseX: number, mouseY: number) {
    const p = this.player;
    const tx = clamp(mouseX, 70, this.arenaWidth - 70);
    const ty = clamp(mouseY, 70, this.arenaHeight - 70);

    p.abilityCooldowns.singularity = POWERS.singularity.cooldown;
    playSound('power_cast', 'singularity');

    this.singularities.push({
      id: this.nextId++,
      x: tx,
      y: ty,
      radius: POWERS.singularity.radius,
      timer: POWERS.singularity.duration,
      maxDuration: POWERS.singularity.duration,
      pulsePhase: 0,
    });

    this.shockwaves.push({
      x: tx,
      y: ty,
      radius: 14,
      maxRadius: POWERS.singularity.radius,
      color: COLORS.biotic,
      lineWidth: 2.5,
      life: 0.32,
      maxLife: 0.32,
    });
    this.spawnBurst(tx, ty, COLORS.biotic, 16, 120);
  }

  private castProjectilePower(
    kind: PowerProjectile['kind'],
    mouseX: number,
    mouseY: number,
    speed: number,
    radius: number,
    cooldown: number
  ) {
    const p = this.player;
    const dmgMult = this.consumeCloakBonus();
    p.abilityCooldowns[kind === 'throw' ? 'throw' : kind] = cooldown;

    const angle = Math.atan2(mouseY - p.y, mouseX - p.x);
    const spawnDist = p.radius + 10;

    let targetId: number | null = null;
    if (kind === 'warp') {
      const target = this.findTargetNearCursor(mouseX, mouseY, 180, 420);
      if (target) targetId = target.id;
    }

    this.powerProjectiles.push({
      id: this.nextId++,
      kind,
      x: p.x + Math.cos(angle) * spawnDist,
      y: p.y + Math.sin(angle) * spawnDist,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      speed,
      damageMult: dmgMult,
      targetId,
      life: kind === 'warp' ? 3.2 : 1.5,
      trail: [],
    });
  }

  private castBioticCharge(mouseX: number, mouseY: number) {
    const p = this.player;
    const target = this.findTargetNearCursor(mouseX, mouseY, 160, POWERS.bioticCharge.targetRange);

    if (!target || dist(p.x, p.y, target.x, target.y) > POWERS.bioticCharge.targetRange) {
      this.addFloatingText(p.x, p.y - 30, 'NO TARGET IN RANGE', '#C084FC', 0.85);
      return;
    }

    const dmgMult = this.consumeCloakBonus();
    p.abilityCooldowns.biotic_charge = POWERS.bioticCharge.cooldown;
    p.chargeActive = true;
    p.chargeTargetId = target.id;
    p.chargeTimer = POWERS.bioticCharge.duration;
    p.chargeStartPos = { x: p.x, y: p.y };
    const ang = Math.atan2(target.y - p.y, target.x - p.x);
    p.chargeDestPos = {
      x: clamp(target.x - Math.cos(ang) * (p.radius + target.radius + 4), 26, this.arenaWidth - 26),
      y: clamp(target.y - Math.sin(ang) * (p.radius + target.radius + 4), 26, this.arenaHeight - 26),
    };
    p.invulnTimer = Math.max(p.invulnTimer, POWERS.bioticCharge.duration + 0.25);
    p.dashTimer = 0;

    this.pendingChargeBonus = dmgMult;
    playSound('power_cast', 'biotic_charge');
    this.spawnBurst(p.x, p.y, '#C084FC', 14, 180);
  }

  private finishBioticCharge() {
    const p = this.player;
    p.chargeActive = false;
    const bonus = this.pendingChargeBonus;
    this.pendingChargeBonus = 1.0;

    p.shield = p.maxShield;
    p.shieldRegenDelay = 0;
    this.screenShake = Math.max(this.screenShake, 7);

    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 12,
      maxRadius: POWERS.bioticCharge.aoeRadius,
      color: '#C084FC',
      lineWidth: 4,
      life: 0.28,
      maxLife: 0.28,
    });
    this.spawnBurst(p.x, p.y, '#E9D5FF', 20, 240);
    this.addFloatingText(p.x, p.y - 34, 'SHIELDS 100%', COLORS.shield, 0.95);

    const primary = this.enemies.find((e) => e.id === p.chargeTargetId);
    if (primary && primary.primedTimer > 0) {
      this.triggerComboExplosion(primary, bonus);
    }

    for (const e of this.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d <= POWERS.bioticCharge.aoeRadius + e.radius) {
        const ang = d > 1 ? Math.atan2(e.y - p.y, e.x - p.x) : Math.random() * Math.PI * 2;
        this.applyDamageToEnemy(e, POWERS.bioticCharge.impactDamage * bonus, 1.1, 1.1, 1.1);
        e.knockVx += Math.cos(ang) * POWERS.bioticCharge.knockbackSpeed;
        e.knockVy += Math.sin(ang) * POWERS.bioticCharge.knockbackSpeed;
        e.stunTimer = Math.max(e.stunTimer, 0.7);
        e.wallSlamArmed = true;
        if (e.primedTimer > 0 && e.id !== primary?.id) {
          this.triggerComboExplosion(e, bonus);
        }
      }
    }

    this.cleanupDeadEnemies();
  }

  private castNova() {
    const p = this.player;
    if (p.shield <= 1) {
      this.addFloatingText(p.x, p.y - 30, 'NEED SHIELDS FOR NOVA', '#C084FC', 0.85);
      return;
    }

    const dmgMult = this.consumeCloakBonus();
    const shieldFraction = clamp(p.shield / p.maxShield, 0.2, 1.0);
    p.shield = 0;
    p.shieldRegenDelay = PLAYER_CONFIG.shieldRegenDelay * 0.7;
    p.abilityCooldowns.nova = POWERS.nova.cooldown;
    p.invulnTimer = Math.max(p.invulnTimer, 0.28);

    playSound('power_cast', 'nova');
    this.screenShake = Math.max(this.screenShake, 8.5);

    const baseDamage =
      (POWERS.nova.minDamage + (POWERS.nova.maxDamage - POWERS.nova.minDamage) * shieldFraction) *
      dmgMult;

    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 16,
      maxRadius: POWERS.nova.radius,
      color: '#D8B4FE',
      lineWidth: 5,
      life: 0.34,
      maxLife: 0.34,
    });
    this.spawnBurst(p.x, p.y, '#C084FC', 28, 300);

    const primedHit: Enemy[] = [];
    for (const e of this.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d <= POWERS.nova.radius + e.radius) {
        if (e.primedTimer > 0) primedHit.push(e);
        this.applyDamageToEnemy(e, baseDamage, 1.3, 1.15, 1.1);
        const ang = d > 1 ? Math.atan2(e.y - p.y, e.x - p.x) : Math.random() * Math.PI * 2;
        e.knockVx += Math.cos(ang) * POWERS.nova.knockbackSpeed;
        e.knockVy += Math.sin(ang) * POWERS.nova.knockbackSpeed;
        e.stunTimer = Math.max(e.stunTimer, 0.75);
        e.wallSlamArmed = true;
      }
    }

    for (const primed of primedHit) {
      if (primed.hp > 0 && primed.primedTimer > 0) {
        this.triggerComboExplosion(primed, dmgMult);
      }
    }

    this.cleanupDeadEnemies();
  }

  private castShockwave(mouseX: number, mouseY: number) {
    const p = this.player;
    const dmgMult = this.consumeCloakBonus();
    p.abilityCooldowns.shockwave = POWERS.shockwave.cooldown;

    const ang = Math.atan2(mouseY - p.y, mouseX - p.x);
    this.shockwaveSteps.push({
      x: p.x + Math.cos(ang) * 44,
      y: p.y + Math.sin(ang) * 44,
      dx: Math.cos(ang),
      dy: Math.sin(ang),
      stepIndex: 0,
      maxSteps: POWERS.shockwave.maxSteps,
      stepTimer: 0,
      damageMult: dmgMult,
    });
  }

  private castTacticalCloak() {
    const p = this.player;
    p.abilityCooldowns.tactical_cloak = POWERS.tacticalCloak.cooldown;
    p.cloakTimer = POWERS.tacticalCloak.duration;
    playSound('power_cast', 'tactical_cloak');
    this.spawnBurst(p.x, p.y, '#FB923C', 14, 110);
    this.addFloatingText(p.x, p.y - 32, 'CLOAKED (+100% NEXT)', '#FDBA74', 0.95);
  }

  private castCombatDrone(mouseX: number, mouseY: number) {
    const p = this.player;
    p.abilityCooldowns.combat_drone = POWERS.combatDrone.cooldown;
    playSound('power_cast', 'combat_drone');

    const ang = Math.atan2(mouseY - p.y, mouseX - p.x);
    const spawnX = clamp(p.x + Math.cos(ang) * 46, 36, this.arenaWidth - 36);
    const spawnY = clamp(p.y + Math.sin(ang) * 46, 36, this.arenaHeight - 36);

    this.drone = {
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      radius: 12,
      hp: POWERS.combatDrone.maxHp,
      maxHp: POWERS.combatDrone.maxHp,
      life: POWERS.combatDrone.duration,
      maxLife: POWERS.combatDrone.duration,
      fireTimer: 0.25,
      orbitAngle: 0,
    };

    this.spawnBurst(spawnX, spawnY, '#F59E0B', 14, 130);
    this.addFloatingText(spawnX, spawnY - 24, 'COMBAT DRONE', '#FBBF24', 0.9);
  }

  private castAdrenalineRush() {
    const p = this.player;
    p.abilityCooldowns.adrenaline_rush = POWERS.adrenalineRush.cooldown;
    p.adrenalineTimer = POWERS.adrenalineRush.duration;
    playSound('power_cast', 'adrenaline_rush');
    this.spawnBurst(p.x, p.y, '#EF4444', 16, 160);
    this.addFloatingText(p.x, p.y - 32, 'ADRENALINE RUSH', '#FCA5A5', 1.0);
  }

  private castFragGrenade(mouseX: number, mouseY: number) {
    const p = this.player;
    if (p.grenades <= 0) return;

    const dmgMult = this.consumeCloakBonus();
    p.grenades -= 1;
    playSound('power_cast', 'frag_grenade');

    const ang = Math.atan2(mouseY - p.y, mouseX - p.x);
    const targetDist = clamp(dist(p.x, p.y, mouseX, mouseY), 90, 460);
    const speed = clamp(targetDist / (POWERS.fragGrenade.fuseDuration * 0.72), 340, POWERS.fragGrenade.speed);

    this.grenades.push({
      id: this.nextId++,
      x: p.x + Math.cos(ang) * (p.radius + 8),
      y: p.y + Math.sin(ang) * (p.radius + 8),
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: 7,
      fuseTimer: POWERS.fragGrenade.fuseDuration,
      damageMult: dmgMult,
      bounces: 0,
      trail: [],
    });
  }

  private castOmniBlade(mouseX: number, mouseY: number) {
    const p = this.player;
    const dmgMult = this.consumeCloakBonus();
    p.abilityCooldowns.omni_blade = POWERS.omniBlade.cooldown;

    const slashAngle = Math.atan2(mouseY - p.y, mouseX - p.x);
    p.aimAngle = slashAngle;
    playSound('power_cast', 'omni_blade');
    this.screenShake = Math.max(this.screenShake, 4.5);

    this.meleeSlashes.push({
      x: p.x,
      y: p.y,
      angle: slashAngle,
      radius: POWERS.omniBlade.range,
      life: 0.18,
      maxLife: 0.18,
    });

    const primedHit: Enemy[] = [];
    for (const e of this.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d <= POWERS.omniBlade.range + e.radius) {
        const angToE = Math.atan2(e.y - p.y, e.x - p.x);
        if (Math.abs(normalizeAngleDiff(angToE, slashAngle)) <= POWERS.omniBlade.arcHalfAngle || d < p.radius + e.radius + 14) {
          if (e.primedTimer > 0) primedHit.push(e);
          this.applyDamageToEnemy(e, POWERS.omniBlade.damage * dmgMult, 0.9, POWERS.omniBlade.armorMult, 1.15);
          e.knockVx += Math.cos(angToE) * POWERS.omniBlade.knockbackSpeed;
          e.knockVy += Math.sin(angToE) * POWERS.omniBlade.knockbackSpeed;
          e.stunTimer = Math.max(e.stunTimer, 0.55);
          e.wallSlamArmed = true;
          this.spawnBurst(e.x, e.y, '#FB923C', 10, 160);
        }
      }
    }

    for (const item of this.interactables) {
      if (!item.completed && item.kind === 'sabotage_target') {
        if (dist(p.x, p.y, item.x, item.y) <= POWERS.omniBlade.range + item.radius * 0.6) {
          this.damageSabotageTarget(item, POWERS.omniBlade.damage * dmgMult);
        }
      }
    }

    for (const primed of primedHit) {
      if (primed.hp > 0 && primed.primedTimer > 0) {
        this.triggerComboExplosion(primed, dmgMult);
      }
    }

    this.cleanupDeadEnemies();
  }

  // ============================================================================
  // MAIN SIMULATION LOOP
  // ============================================================================

  public update(dt: number, input: InputState) {
    const safeDt = Math.min(dt, 0.05);
    this.timeElapsed += safeDt;

    if (this.gameState !== 'PLAYING') {
      return;
    }

    this.screenShake = Math.max(0, this.screenShake - safeDt * 28);
    this.comboBannerTimer = Math.max(0, this.comboBannerTimer - safeDt);

    const enemyTimeScale = this.player.adrenalineTimer > 0 ? POWERS.adrenalineRush.enemyTimeScale : 1.0;
    const enemyDt = safeDt * enemyTimeScale;

    this.updatePlayer(safeDt, input);
    this.updateCamera(safeDt, input);
    this.updateWeapons(safeDt, input);
    this.updateSingularities(safeDt);
    this.updatePowerProjectiles(safeDt);
    this.updateGrenades(safeDt);
    this.updateShockwaveSteps(safeDt);
    this.updateCombatDrone(safeDt);
    this.updateBullets(safeDt, enemyDt);
    this.updateEnemies(enemyDt, safeDt);
    this.updateInteractablesAndNpcs(safeDt, input);
    this.updateEffects(safeDt);
    this.updateWavesAndObjectives(safeDt);
  }

  private updatePlayer(dt: number, input: InputState) {
    const p = this.player;
    const worldMouse = this.viewToWorld(input.mouseX, input.mouseY);

    p.aimAngle = Math.atan2(worldMouse.y - p.y, worldMouse.x - p.x);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.weaponCooldowns[0] = Math.max(0, p.weaponCooldowns[0] - dt);
    p.weaponCooldowns[1] = Math.max(0, p.weaponCooldowns[1] - dt);

    for (const s of [0, 1] as const) {
      const wid = this.weaponLoadout[s];
      if (wid && p.weaponReloadTimers[s] > 0) {
        p.weaponReloadTimers[s] -= dt;
        if (p.weaponReloadTimers[s] <= 0) {
          p.weaponReloadTimers[s] = 0;
          p.weaponAmmo[s] = WEAPON_BY_ID[wid].clipSize;
          soundEngine.playReloadComplete();
        }
      }
    }

    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    p.cloakTimer = Math.max(0, p.cloakTimer - dt);
    p.adrenalineTimer = Math.max(0, p.adrenalineTimer - dt);

    for (const key of Object.keys(p.abilityCooldowns) as AbilityId[]) {
      if (p.abilityCooldowns[key] > 0) {
        p.abilityCooldowns[key] = Math.max(0, p.abilityCooldowns[key] - dt);
      }
    }

    if (p.shieldRegenDelay > 0) {
      p.shieldRegenDelay = Math.max(0, p.shieldRegenDelay - dt);
    } else if (p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + PLAYER_CONFIG.shieldRegenRate * dt);
    }

    p.crouching = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.keys.has('KeyC');

    if (p.chargeActive) {
      p.chargeTimer -= dt;
      const t = 1 - clamp(p.chargeTimer / POWERS.bioticCharge.duration, 0, 1);
      p.x = p.chargeStartPos.x + (p.chargeDestPos.x - p.chargeStartPos.x) * t;
      p.y = p.chargeStartPos.y + (p.chargeDestPos.y - p.chargeStartPos.y) * t;
      p.afterimages.push({ x: p.x, y: p.y, alpha: 0.75, color: '#C084FC' });
      if (p.chargeTimer <= 0) {
        this.finishBioticCharge();
      }
    } else if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDir.x * PLAYER_CONFIG.dashSpeed;
      p.vy = p.dashDir.y * PLAYER_CONFIG.dashSpeed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.afterimages.push({ x: p.x, y: p.y, alpha: 0.55, color: '#38BDF8' });
    } else {
      let mx = 0;
      let my = 0;
      if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
      if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
      if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
      if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;

      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        mx /= len;
        my /= len;
      }

      const speed = p.crouching ? PLAYER_CONFIG.crouchSpeed : PLAYER_CONFIG.moveSpeed;
      p.vx = mx * speed;
      p.vy = my * speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    p.x = clamp(p.x, p.radius + 14, this.arenaWidth - p.radius - 14);
    p.y = clamp(p.y, p.radius + 14, this.arenaHeight - p.radius - 14);

    // Walls ALWAYS block movement (even during dash or charge)
    for (const wall of this.activeLevel.walls) {
      const res = resolveCircleRect(p.x, p.y, p.radius, wall);
      p.x = res.x;
      p.y = res.y;
    }

    // Half-Cover blocks walking movement, but can be dashed/charged past!
    if (!p.chargeActive && p.dashTimer <= 0) {
      for (const cover of this.activeLevel.halfCover) {
        const res = resolveCircleRect(p.x, p.y, p.radius, cover);
        p.x = res.x;
        p.y = res.y;
      }
    }

    const adjCover = nearestCover(p.x, p.y, p.radius + PLAYER_CONFIG.coverProximity, this.activeLevel.halfCover);
    p.coverBlockId = adjCover ? adjCover.id : null;
    p.inCover = Boolean(adjCover);

    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 3.4;
      if (p.afterimages[i].alpha <= 0) {
        p.afterimages.splice(i, 1);
      }
    }
  }

  private playWeaponSound(id: WeaponId) {
    if (id === 'sniper' || id === 'shotgun') {
      playSound('shoot_heavy', id);
    } else {
      playSound('shoot_primary', id);
    }
  }

  private fireWeaponSlot(slot: 0 | 1) {
    const p = this.player;
    const weaponId = this.weaponLoadout[slot];
    if (!weaponId) return;

    const def = WEAPON_BY_ID[weaponId];

    if (p.weaponAmmo[slot] <= 0) {
      if (p.weaponReloadTimers[slot] <= 0) {
        p.weaponReloadTimers[slot] = def.reloadTime;
        soundEngine.playReloadStart();
      }
      return;
    }

    if (p.weaponReloadTimers[slot] > 0 || p.weaponCooldowns[slot] > 0) {
      return;
    }

    const adrSpeedMult = p.adrenalineTimer > 0 ? POWERS.adrenalineRush.fireRateMult : 1.0;
    const adrDmgMult = p.adrenalineTimer > 0 ? POWERS.adrenalineRush.weaponDamageMult : 1.0;
    const cloakMult = this.consumeCloakBonus();
    const totalDmgMult = adrDmgMult * cloakMult;

    p.activeWeapon = def.id;
    p.activeWeaponSlot = slot;
    p.weaponCooldowns[slot] = def.fireInterval / adrSpeedMult;
    p.weaponAmmo[slot] -= 1;
    p.muzzleFlash = def.pellets > 1 || def.id === 'sniper' ? 0.08 : 0.05;
    if (def.shake > 0.8) {
      this.screenShake = Math.max(this.screenShake, def.shake);
    }
    this.playWeaponSound(def.id);

    const muzzleX = p.x + Math.cos(p.aimAngle) * (p.radius + 9);
    const muzzleY = p.y + Math.sin(p.aimAngle) * (p.radius + 9);
    const spreadBase = def.spread * (p.crouching ? def.crouchSpreadMult : 1.0);

    for (let i = 0; i < def.pellets; i++) {
      let shotAngle = p.aimAngle;
      if (def.pellets > 1) {
        const offsetRatio = (i / (def.pellets - 1) - 0.5) * 2;
        shotAngle += offsetRatio * spreadBase + (Math.random() - 0.5) * 0.04;
      } else {
        shotAngle += (Math.random() - 0.5) * 2 * spreadBase;
      }

      this.bullets.push({
        id: this.nextId++,
        fromPlayer: true,
        weapon: def.id,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(shotAngle) * def.projectileSpeed,
        vy: Math.sin(shotAngle) * def.projectileSpeed,
        radius: def.radius,
        damage: def.damage * totalDmgMult,
        shieldMult: def.shieldMult,
        armorMult: def.armorMult,
        healthMult: def.healthMult,
        color: cloakMult > 1 ? '#FB923C' : def.color,
        life: def.life,
        ignoredCoverId: p.coverBlockId,
        ignoreCoverDist: p.coverBlockId ? 76 : 0,
        trail: [],
      });
    }

    if (p.weaponAmmo[slot] <= 0) {
      p.weaponReloadTimers[slot] = def.reloadTime;
      soundEngine.playReloadStart();
    }
  }

  private updateWeapons(_dt: number, input: InputState) {
    const p = this.player;
    if (p.dashTimer > 0 || p.chargeActive) return;

    if (input.mouseRightDown) {
      this.fireWeaponSlot(1);
    }
    if (input.mouseLeftDown) {
      this.fireWeaponSlot(0);
    }
  }

  private updateSingularities(dt: number) {
    for (let i = this.singularities.length - 1; i >= 0; i--) {
      const s = this.singularities[i];
      s.timer -= dt;
      s.pulsePhase += dt * 5.2;

      if (Math.random() < 0.45) {
        const ang = Math.random() * Math.PI * 2;
        const r = s.radius * (0.4 + Math.random() * 0.55);
        this.particles.push({
          x: s.x + Math.cos(ang) * r,
          y: s.y + Math.sin(ang) * r,
          vx: -Math.sin(ang) * 70 - Math.cos(ang) * 35,
          vy: Math.cos(ang) * 70 - Math.sin(ang) * 35,
          radius: 2 + Math.random() * 2,
          color: Math.random() < 0.5 ? COLORS.biotic : '#C4B5FD',
          alpha: 0.9,
          life: 0.35,
          maxLife: 0.35,
          drag: 0.96,
        });
      }

      if (s.timer <= 0) {
        for (const e of this.enemies) {
          if (e.liftedById === s.id) {
            e.liftedById = null;
            e.primeType = 'biotic';
            e.primedTimer = Math.max(e.primedTimer, POWERS.singularity.primedLingeringSeconds);
          }
        }
        this.singularities.splice(i, 1);
      }
    }
  }

  private updatePowerProjectiles(dt: number) {
    for (let i = this.powerProjectiles.length - 1; i >= 0; i--) {
      const proj = this.powerProjectiles[i];
      proj.trail.push({ x: proj.x, y: proj.y });
      if (proj.trail.length > 8) proj.trail.shift();

      if (proj.kind === 'warp') {
        let target = proj.targetId ? this.enemies.find((e) => e.id === proj.targetId) : undefined;
        if (!target && this.enemies.length > 0) {
          target = this.enemies.reduce((best, cur) =>
            dist(proj.x, proj.y, cur.x, cur.y) < dist(proj.x, proj.y, best.x, best.y) ? cur : best
          );
          proj.targetId = target.id;
        }
        if (target) {
          const desired = Math.atan2(target.y - proj.y, target.x - proj.x);
          const curAng = Math.atan2(proj.vy, proj.vx);
          const diff = normalizeAngleDiff(desired, curAng);
          const turn = clamp(diff, -2.9 * dt, 2.9 * dt);
          const nextAng = curAng + turn;
          proj.vx = Math.cos(nextAng) * proj.speed;
          proj.vy = Math.sin(nextAng) * proj.speed;
        }
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;

      let removeProj = false;
      const fxColor =
        proj.kind === 'incinerate'
          ? COLORS.fire
          : proj.kind === 'cryo_blast'
          ? COLORS.cryo
          : proj.kind === 'concussive_shot'
          ? COLORS.combat
          : COLORS.detonate;

      if (proj.x < 14 || proj.x > this.arenaWidth - 14 || proj.y < 14 || proj.y > this.arenaHeight - 14) {
        this.spawnBurst(proj.x, proj.y, fxColor, 10, 140);
        removeProj = true;
      }

      // Walls always block power projectiles
      if (!removeProj) {
        for (const wall of this.activeLevel.walls) {
          if (circleIntersectsRect(proj.x, proj.y, proj.radius * 0.7, wall)) {
            this.spawnBurst(proj.x, proj.y, fxColor, 10, 140);
            removeProj = true;
            break;
          }
        }
      }

      // Half-cover stops direct projectiles unless fired closely over cover
      if (!removeProj && (proj.kind === 'concussive_shot' || proj.kind === 'incinerate' || proj.kind === 'cryo_blast')) {
        if (dist(proj.x, proj.y, this.player.x, this.player.y) > 74) {
          for (const cover of this.activeLevel.halfCover) {
            if (circleIntersectsRect(proj.x, proj.y, proj.radius * 0.65, cover)) {
              this.spawnBurst(proj.x, proj.y, fxColor, 8, 120);
              removeProj = true;
              break;
            }
          }
        }
      }

      if (!removeProj) {
        for (const enemy of this.enemies) {
          if (dist(proj.x, proj.y, enemy.x, enemy.y) <= proj.radius + enemy.radius + 4) {
            this.handlePowerProjectileImpact(proj, enemy);
            removeProj = true;
            break;
          }
        }
      }

      if (removeProj || proj.life <= 0) {
        this.powerProjectiles.splice(i, 1);
      }
    }
  }

  private handlePowerProjectileImpact(proj: PowerProjectile, target: Enemy) {
    const speed = Math.hypot(proj.vx, proj.vy) || 1;
    const dirX = proj.vx / speed;
    const dirY = proj.vy / speed;
    const m = proj.damageMult;

    if (proj.kind === 'throw') {
      if (target.primedTimer > 0) {
        this.triggerComboExplosion(target, m);
        return;
      }
      this.applyDamageToEnemy(target, POWERS.throwPower.impactDamage * m, 0.85, 0.85, 1.0);
      target.knockVx += dirX * POWERS.throwPower.knockbackSpeed;
      target.knockVy += dirY * POWERS.throwPower.knockbackSpeed;
      target.stunTimer = Math.max(target.stunTimer, 0.55);
      target.wallSlamArmed = true;
      target.liftedById = null;
      this.spawnBurst(target.x, target.y, COLORS.detonate, 14, 170);
      this.shockwaves.push({
        x: target.x,
        y: target.y,
        radius: 8,
        maxRadius: 46,
        color: COLORS.detonate,
        lineWidth: 2.5,
        life: 0.22,
        maxLife: 0.22,
      });
    } else if (proj.kind === 'warp') {
      if (target.primedTimer > 0) {
        this.applyDamageToEnemy(target, POWERS.warp.impactDamage * 0.65 * m, 1.0, POWERS.warp.armorMult, 1.0);
        this.triggerComboExplosion(target, m);
      } else {
        this.applyDamageToEnemy(target, POWERS.warp.impactDamage * m, 1.0, POWERS.warp.armorMult, 1.0);
        target.warpDotTimer = POWERS.warp.dotDuration;
        target.warpDotTickTimer = 0.5;
        target.primeType = 'biotic';
        target.primedTimer = POWERS.warp.primeDuration;
        this.addFloatingText(target.x, target.y - 30, 'WARP PRIMED', COLORS.detonate, 0.9);
        this.spawnBurst(target.x, target.y, COLORS.detonate, 16, 170);
      }
    } else if (proj.kind === 'incinerate') {
      this.applyDamageToEnemy(target, POWERS.incinerate.impactDamage * m, 0.7, POWERS.incinerate.armorMult, 1.1);
      target.burnTimer = POWERS.incinerate.burnDuration;
      target.burnTickTimer = 0.45;
      target.freezeTimer = 0;
      target.primeType = 'fire';
      target.primedTimer = POWERS.incinerate.primeDuration;
      this.addFloatingText(target.x, target.y - 30, 'FIRE PRIMED', COLORS.fire, 0.9);
      this.spawnBurst(target.x, target.y, COLORS.fire, 18, 190);
      this.shockwaves.push({
        x: target.x,
        y: target.y,
        radius: 8,
        maxRadius: 44,
        color: COLORS.fire,
        lineWidth: 3,
        life: 0.22,
        maxLife: 0.22,
      });
    } else if (proj.kind === 'cryo_blast') {
      this.applyDamageToEnemy(target, POWERS.cryoBlast.impactDamage * m, 0.75, 0.85, 1.0);
      if (target.shield <= 0 && target.armor <= 0) {
        target.freezeTimer = POWERS.cryoBlast.freezeDuration;
        target.primeType = 'cryo';
        target.primedTimer = POWERS.cryoBlast.primeDuration;
        this.addFloatingText(target.x, target.y - 30, 'CRYO FROZEN', COLORS.cryo, 0.9);
      } else {
        target.chillTimer = 2.5;
        this.addFloatingText(target.x, target.y - 30, 'CHILLED', COLORS.cryo, 0.8);
      }
      this.spawnBurst(target.x, target.y, COLORS.cryo, 16, 160);
    } else if (proj.kind === 'concussive_shot') {
      if (target.primedTimer > 0) {
        this.applyDamageToEnemy(target, POWERS.concussiveShot.damage * 0.65 * m, 1.15, 0.85, 1.0);
        this.triggerComboExplosion(target, m);
      } else {
        this.applyDamageToEnemy(target, POWERS.concussiveShot.damage * m, 1.25, 0.85, 1.05);
        if (target.shield <= 0) {
          target.knockVx += dirX * POWERS.concussiveShot.knockbackSpeed;
          target.knockVy += dirY * POWERS.concussiveShot.knockbackSpeed;
          target.knockdownTimer = Math.max(target.knockdownTimer, POWERS.concussiveShot.knockdownDuration);
          target.wallSlamArmed = true;
          this.addFloatingText(target.x, target.y - 28, 'KNOCKDOWN', '#FCA5A5', 0.85);
        }
        this.spawnBurst(target.x, target.y, COLORS.combat, 14, 170);
      }
    }

    this.cleanupDeadEnemies();
  }

  private updateGrenades(dt: number) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.trail.push({ x: g.x, y: g.y });
      if (g.trail.length > 6) g.trail.shift();

      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= Math.pow(0.45, dt);
      g.vy *= Math.pow(0.45, dt);
      g.fuseTimer -= dt;

      if (g.x < 16 + g.radius) {
        g.x = 16 + g.radius;
        g.vx = Math.abs(g.vx) * 0.78;
        soundEngine.playGrenadeBounce();
      } else if (g.x > this.arenaWidth - 16 - g.radius) {
        g.x = this.arenaWidth - 16 - g.radius;
        g.vx = -Math.abs(g.vx) * 0.78;
        soundEngine.playGrenadeBounce();
      }
      if (g.y < 16 + g.radius) {
        g.y = 16 + g.radius;
        g.vy = Math.abs(g.vy) * 0.78;
        soundEngine.playGrenadeBounce();
      } else if (g.y > this.arenaHeight - 16 - g.radius) {
        g.y = this.arenaHeight - 16 - g.radius;
        g.vy = -Math.abs(g.vy) * 0.78;
        soundEngine.playGrenadeBounce();
      }

      const obstacles: RectBox[] = [...this.activeLevel.walls, ...this.activeLevel.halfCover];
      for (const block of obstacles) {
        const res = resolveCircleRect(g.x, g.y, g.radius, block);
        if (res.collided) {
          g.x = res.x;
          g.y = res.y;
          const dot = g.vx * res.nx + g.vy * res.ny;
          if (dot < 0) {
            g.vx -= 1.75 * dot * res.nx;
            g.vy -= 1.75 * dot * res.ny;
            soundEngine.playGrenadeBounce();
          }
        }
      }

      let proximityHit = false;
      if (g.fuseTimer < POWERS.fragGrenade.fuseDuration - 0.25) {
        for (const e of this.enemies) {
          if (dist(g.x, g.y, e.x, e.y) <= e.radius + 20) {
            proximityHit = true;
            break;
          }
        }
      }

      if (g.fuseTimer <= 0 || proximityHit) {
        this.detonateFragGrenade(g);
        this.grenades.splice(i, 1);
      }
    }
  }

  private detonateFragGrenade(g: FragGrenadeEntity) {
    soundEngine.playGrenadeExplosion();
    this.screenShake = Math.max(this.screenShake, 9.5);

    this.shockwaves.push({
      x: g.x,
      y: g.y,
      radius: 14,
      maxRadius: POWERS.fragGrenade.blastRadius,
      color: '#EF4444',
      lineWidth: 4.5,
      life: 0.32,
      maxLife: 0.32,
    });
    this.spawnBurst(g.x, g.y, '#FCA5A5', 24, 300);
    this.spawnBurst(g.x, g.y, '#F97316', 18, 220);

    const primedHit: Enemy[] = [];
    for (const e of this.enemies) {
      const d = dist(g.x, g.y, e.x, e.y);
      if (d <= POWERS.fragGrenade.blastRadius + e.radius) {
        if (e.primedTimer > 0) primedHit.push(e);
        const falloff = 1 - (d / (POWERS.fragGrenade.blastRadius + e.radius)) * 0.45;
        this.applyDamageToEnemy(
          e,
          POWERS.fragGrenade.damage * falloff * g.damageMult,
          1.0,
          1.35,
          1.15
        );
        const ang = d > 1 ? Math.atan2(e.y - g.y, e.x - g.x) : Math.random() * Math.PI * 2;
        e.knockVx += Math.cos(ang) * POWERS.fragGrenade.knockbackSpeed * falloff;
        e.knockVy += Math.sin(ang) * POWERS.fragGrenade.knockbackSpeed * falloff;
        e.stunTimer = Math.max(e.stunTimer, 0.6);
        e.wallSlamArmed = true;
      }
    }

    for (const item of this.interactables) {
      if (!item.completed && item.kind === 'sabotage_target') {
        const d = dist(g.x, g.y, item.x, item.y);
        if (d <= POWERS.fragGrenade.blastRadius + item.radius * 0.6) {
          this.damageSabotageTarget(item, POWERS.fragGrenade.damage * g.damageMult);
        }
      }
    }

    for (const primed of primedHit) {
      if (primed.hp > 0 && primed.primedTimer > 0) {
        this.triggerComboExplosion(primed, g.damageMult);
      }
    }

    this.cleanupDeadEnemies();
  }

  private updateShockwaveSteps(dt: number) {
    for (let i = this.shockwaveSteps.length - 1; i >= 0; i--) {
      const sw = this.shockwaveSteps[i];
      sw.stepTimer -= dt;
      if (sw.stepTimer <= 0) {
        const bx = sw.x + sw.dx * sw.stepIndex * POWERS.shockwave.stepDistance;
        const by = sw.y + sw.dy * sw.stepIndex * POWERS.shockwave.stepDistance;

        if (bx < 16 || bx > this.arenaWidth - 16 || by < 16 || by > this.arenaHeight - 16) {
          this.shockwaveSteps.splice(i, 1);
          continue;
        }

        playSound('power_cast', 'shockwave');
        this.screenShake = Math.max(this.screenShake, 3.5);
        this.shockwaves.push({
          x: bx,
          y: by,
          radius: 10,
          maxRadius: POWERS.shockwave.blastRadius,
          color: '#A855F7',
          lineWidth: 3.5,
          life: 0.28,
          maxLife: 0.28,
        });
        this.spawnBurst(bx, by, '#C084FC', 12, 180);

        const primedHit: Enemy[] = [];
        for (const e of this.enemies) {
          const d = dist(bx, by, e.x, e.y);
          if (d <= POWERS.shockwave.blastRadius + e.radius) {
            if (e.primedTimer > 0) primedHit.push(e);
            this.applyDamageToEnemy(e, POWERS.shockwave.damage * sw.damageMult, 0.9, 1.0, 1.05);
            if (e.shield <= 0) {
              const ang = d > 1 ? Math.atan2(e.y - by, e.x - bx) : Math.atan2(sw.dy, sw.dx);
              e.knockVx += Math.cos(ang) * POWERS.shockwave.knockbackSpeed;
              e.knockVy += Math.sin(ang) * POWERS.shockwave.knockbackSpeed;
              e.knockdownTimer = Math.max(e.knockdownTimer, POWERS.shockwave.knockdownDuration);
              e.wallSlamArmed = true;
            }
          }
        }

        for (const primed of primedHit) {
          if (primed.hp > 0 && primed.primedTimer > 0) {
            this.triggerComboExplosion(primed, sw.damageMult);
          }
        }

        this.cleanupDeadEnemies();
        sw.stepIndex += 1;
        sw.stepTimer = POWERS.shockwave.stepInterval;
        if (sw.stepIndex >= sw.maxSteps) {
          this.shockwaveSteps.splice(i, 1);
        }
      }
    }
  }

  private updateCombatDrone(dt: number) {
    if (!this.drone) return;
    const d = this.drone;
    d.life -= dt;
    d.orbitAngle += dt * 2.2;

    if (d.life <= 0 || d.hp <= 0) {
      this.spawnBurst(d.x, d.y, '#F59E0B', 14, 150);
      this.drone = null;
      return;
    }

    let targetEnemy: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      const ed = dist(d.x, d.y, e.x, e.y);
      if (ed < bestD) {
        bestD = ed;
        targetEnemy = e;
      }
    }

    let desiredX = this.player.x + Math.cos(d.orbitAngle) * 58;
    let desiredY = this.player.y + Math.sin(d.orbitAngle) * 58;

    if (targetEnemy && bestD < 360) {
      const ang = Math.atan2(d.y - targetEnemy.y, d.x - targetEnemy.x);
      desiredX = targetEnemy.x + Math.cos(ang + 0.4) * 105;
      desiredY = targetEnemy.y + Math.sin(ang + 0.4) * 105;
    }

    d.x += (clamp(desiredX, 28, this.arenaWidth - 28) - d.x) * Math.min(1, dt * 3.5);
    d.y += (clamp(desiredY, 28, this.arenaHeight - 28) - d.y) * Math.min(1, dt * 3.5);

    d.fireTimer -= dt;
    if (d.fireTimer <= 0 && targetEnemy && bestD <= 340) {
      d.fireTimer = POWERS.combatDrone.fireInterval;
      const aim = Math.atan2(targetEnemy.y - d.y, targetEnemy.x - d.x);
      soundEngine.playDroneZap();
      this.bullets.push({
        id: this.nextId++,
        fromPlayer: true,
        weapon: 'drone_bolt',
        x: d.x + Math.cos(aim) * 14,
        y: d.y + Math.sin(aim) * 14,
        vx: Math.cos(aim) * POWERS.combatDrone.boltSpeed,
        vy: Math.sin(aim) * POWERS.combatDrone.boltSpeed,
        radius: 3.2,
        damage: POWERS.combatDrone.boltDamage,
        shieldMult: 1.35,
        armorMult: 0.85,
        healthMult: 1.0,
        color: '#FBBF24',
        life: 0.85,
        ignoredCoverId: null,
        ignoreCoverDist: 0,
        trail: [],
      });
    }
  }

  private triggerComboExplosion(epicenterEnemy: Enemy, bonusMult = 1.0) {
    const cx = epicenterEnemy.x;
    const cy = epicenterEnemy.y;
    const primeKind: PrimeType = epicenterEnemy.primeType ?? 'biotic';
    const radius = POWERS.throwPower.explosionRadius;

    epicenterEnemy.primedTimer = 0;
    epicenterEnemy.primeType = null;
    epicenterEnemy.liftedById = null;
    this.combos += 1;
    this.comboBannerTimer = 2.0;
    this.score += 150;

    playSound('combo_explosion');
    this.screenShake = Math.max(this.screenShake, 11);

    let primaryColor = '#C084FC';
    let secondaryColor = '#818CF8';
    let label = 'BIOTIC EXPLOSION!';
    let baseDmg: number = POWERS.throwPower.explosionDamage;
    let shieldMult = 1.25;
    let armorMult = 1.25;

    if (primeKind === 'fire') {
      primaryColor = '#FB923C';
      secondaryColor = '#EF4444';
      label = 'FIRE EXPLOSION!';
      baseDmg = 150;
      shieldMult = 0.9;
      armorMult = 1.75;
    } else if (primeKind === 'cryo') {
      primaryColor = '#67E8F9';
      secondaryColor = '#E0F2FE';
      label = 'CRYO EXPLOSION!';
      baseDmg = 135;
      shieldMult = 1.25;
      armorMult = 1.1;
    }

    this.shockwaves.push({
      x: cx,
      y: cy,
      radius: 14,
      maxRadius: radius,
      color: primaryColor,
      lineWidth: 5,
      life: 0.38,
      maxLife: 0.38,
    });
    this.shockwaves.push({
      x: cx,
      y: cy,
      radius: 6,
      maxRadius: radius * 0.72,
      color: secondaryColor,
      lineWidth: 3,
      life: 0.28,
      maxLife: 0.28,
    });

    this.spawnBurst(cx, cy, primaryColor, 22, 340);
    this.spawnBurst(cx, cy, secondaryColor, 22, 260);
    this.addFloatingText(cx, cy - 38, label, primaryColor, 1.25);

    for (const enemy of this.enemies) {
      const d = dist(cx, cy, enemy.x, enemy.y);
      if (d <= radius + enemy.radius) {
        const falloff = 1 - (d / (radius + enemy.radius)) * 0.4;
        const dmg = Math.round(baseDmg * falloff * bonusMult);
        this.applyDamageToEnemy(enemy, dmg, shieldMult, armorMult, 1.15);

        const pushAngle = d > 2 ? Math.atan2(enemy.y - cy, enemy.x - cx) : Math.random() * Math.PI * 2;
        const launchSpeed = POWERS.throwPower.explosionKnockback * falloff;
        enemy.knockVx += Math.cos(pushAngle) * launchSpeed;
        enemy.knockVy += Math.sin(pushAngle) * launchSpeed;
        enemy.stunTimer = Math.max(enemy.stunTimer, 0.85);
        enemy.liftedById = null;
        enemy.primedTimer = 0;
        enemy.primeType = null;
        enemy.wallSlamArmed = true;

        if (primeKind === 'fire') {
          enemy.burnTimer = Math.max(enemy.burnTimer, 2.5);
          enemy.burnTickTimer = 0.4;
        } else if (primeKind === 'cryo') {
          if (enemy.shield <= 0 && enemy.armor <= 0) {
            enemy.freezeTimer = Math.max(enemy.freezeTimer, 2.0);
          } else {
            enemy.chillTimer = Math.max(enemy.chillTimer, 2.8);
          }
        }
      }
    }

    this.cleanupDeadEnemies();
  }

  private updateBullets(playerDt: number, enemyDt: number) {
    const p = this.player;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const dt = b.fromPlayer ? playerDt : enemyDt;

      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 4) b.trail.shift();

      const stepX = b.vx * dt;
      const stepY = b.vy * dt;
      b.x += stepX;
      b.y += stepY;
      b.life -= dt;
      if (b.ignoreCoverDist > 0) {
        b.ignoreCoverDist -= Math.hypot(stepX, stepY);
        if (b.ignoreCoverDist <= 0) {
          b.ignoredCoverId = null;
        }
      }

      let hit = false;

      if (b.x < 12 || b.x > this.arenaWidth - 12 || b.y < 12 || b.y > this.arenaHeight - 12) {
        this.spawnBurst(b.x, b.y, b.color, 4, 80);
        hit = true;
      }

      // Walls unconditionally block ALL bullets
      if (!hit) {
        for (const wall of this.activeLevel.walls) {
          if (circleIntersectsRect(b.x, b.y, b.radius, wall)) {
            this.spawnBurst(b.x, b.y, '#64748B', 5, 85);
            hit = true;
            break;
          }
        }
      }

      // Half-Cover blocks bullets unless fired closely from adjacent cover
      if (!hit) {
        for (const cover of this.activeLevel.halfCover) {
          if (b.ignoredCoverId === cover.id) continue;
          if (circleIntersectsRect(b.x, b.y, b.radius, cover)) {
            this.spawnBurst(b.x, b.y, '#94A3B8', 4, 70);
            hit = true;
            break;
          }
        }
      }

      if (!hit && b.fromPlayer) {
        for (const enemy of this.enemies) {
          if (dist(b.x, b.y, enemy.x, enemy.y) <= b.radius + enemy.radius) {
            this.applyDamageToEnemy(enemy, b.damage, b.shieldMult, b.armorMult, b.healthMult);
            this.spawnBurst(b.x, b.y, b.color, 5, 110);
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (const item of this.interactables) {
            if (!item.completed && item.kind === 'sabotage_target') {
              if (dist(b.x, b.y, item.x, item.y) <= b.radius + 22) {
                this.damageSabotageTarget(item, b.damage * b.armorMult);
                this.spawnBurst(b.x, b.y, '#FACC15', 5, 110);
                hit = true;
                break;
              }
            }
          }
        }
      } else if (!hit && !b.fromPlayer) {
        if (this.drone && dist(b.x, b.y, this.drone.x, this.drone.y) <= b.radius + this.drone.radius) {
          this.drone.hp -= b.damage;
          this.spawnBurst(b.x, b.y, '#FBBF24', 5, 100);
          hit = true;
        } else {
          for (const npc of this.npcs) {
            if (npc.hp > 0 && (npc.role === 'defend' || npc.role === 'escort' || npc.role === 'ally' || (npc.role === 'rescue' && npc.freed))) {
              if (dist(b.x, b.y, npc.x, npc.y) <= b.radius + npc.radius) {
                this.applyDamageToNpc(npc, b.damage);
                hit = true;
                break;
              }
            }
          }
        }
        if (!hit) {
          const effectiveRadius = p.crouching && p.inCover ? p.radius * 0.72 : p.radius;
          if (dist(b.x, b.y, p.x, p.y) <= b.radius + effectiveRadius) {
            if (p.crouching && p.inCover && Math.random() < 0.35) {
              this.spawnBurst(b.x, b.y, '#38BDF8', 5, 85);
              this.addFloatingText(p.x, p.y - 26, 'COVER BLOCK', '#94A3B8', 0.8);
            } else {
              this.applyDamageToPlayer(b.damage);
              this.spawnBurst(b.x, b.y, '#EF4444', 6, 120);
            }
            hit = true;
          }
        }
      }

      if (hit || b.life <= 0) {
        this.bullets.splice(i, 1);
      }
    }

    this.cleanupDeadEnemies();
  }

  private applyDamageToEnemy(
    enemy: Enemy,
    baseDamage: number,
    shieldMult: number,
    armorMult: number,
    healthMult: number
  ) {
    enemy.hitFlash = 0.09;
    const freezeBonus = enemy.freezeTimer > 0 ? 1.25 : 1.0;
    let remaining = baseDamage * freezeBonus;

    if (enemy.shield > 0) {
      const eff = remaining * shieldMult;
      if (eff >= enemy.shield) {
        const overflow = (eff - enemy.shield) / shieldMult;
        enemy.shield = 0;
        playSound('shield_break');
        this.addFloatingText(enemy.x, enemy.y - 32, 'SHIELD DOWN', COLORS.shield, 0.9);
        this.spawnBurst(enemy.x, enemy.y, COLORS.shield, 12, 160);
        remaining = overflow;
      } else {
        enemy.shield -= eff;
        return;
      }
    }

    if (remaining > 0 && enemy.armor > 0) {
      const eff = remaining * armorMult;
      if (eff >= enemy.armor) {
        const overflow = (eff - enemy.armor) / armorMult;
        enemy.armor = 0;
        soundEngine.playArmorBreak();
        this.addFloatingText(enemy.x, enemy.y - 32, 'ARMOR BROKEN', COLORS.armor, 0.95);
        this.spawnBurst(enemy.x, enemy.y, COLORS.armor, 14, 170);
        remaining = overflow;
      } else {
        enemy.armor -= eff;
        return;
      }
    }

    if (remaining > 0) {
      enemy.hp = Math.max(0, enemy.hp - remaining * healthMult);
    }
  }

  private applyDamageToPlayer(amount: number) {
    const p = this.player;
    if (p.invulnTimer > 0) return;

    p.shieldRegenDelay = PLAYER_CONFIG.shieldRegenDelay;
    p.hitFlash = 0.14;
    this.screenShake = Math.max(this.screenShake, 4.5);
    soundEngine.playPlayerHit();

    if (p.shield > 0) {
      if (amount >= p.shield) {
        const overflow = amount - p.shield;
        p.shield = 0;
        p.hp = Math.max(0, p.hp - overflow);
        playSound('shield_break');
      } else {
        p.shield -= amount;
      }
    } else {
      p.hp = Math.max(0, p.hp - amount);
    }

    if (p.hp <= 0) {
      p.hp = 0;
      this.gameState = 'GAME_OVER';
      this.spawnBurst(p.x, p.y, '#EF4444', 28, 220);
    }
  }

  private cleanupDeadEnemies() {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        const arch = ENEMY_ARCHETYPES[e.type];
        this.kills += 1;
        this.score += arch.scoreValue;
        this.spawnBurst(e.x, e.y, arch.accentColor, 16, 170);
        this.enemies.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number, realDt: number) {
    const p = this.player;

    for (const e of this.enemies) {
      e.hitFlash = Math.max(0, e.hitFlash - realDt);
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.knockdownTimer = Math.max(0, e.knockdownTimer - dt);
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      e.chillTimer = Math.max(0, e.chillTimer - dt);
      e.primedTimer = Math.max(0, e.primedTimer - dt);
      if (e.primedTimer <= 0) e.primeType = null;

      if (e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer = 0.45;
          this.applyDamageToEnemy(e, POWERS.incinerate.burnDamagePerTick, 0.5, 1.8, 1.15);
          this.spawnBurst(e.x, e.y, COLORS.fire, 3, 55);
        }
      }

      if (e.warpDotTimer > 0) {
        e.warpDotTimer = Math.max(0, e.warpDotTimer - dt);
        e.warpDotTickTimer -= dt;
        if (e.warpDotTickTimer <= 0) {
          e.warpDotTickTimer = 0.5;
          this.applyDamageToEnemy(e, POWERS.warp.dotDamagePerTick, 1.0, 1.85, 1.1);
          this.spawnBurst(e.x, e.y, COLORS.detonate, 3, 50);
        }
      }

      let inActiveSingularity: SingularityField | null = null;
      for (const s of this.singularities) {
        if (dist(e.x, e.y, s.x, s.y) <= s.radius + e.radius * 0.4) {
          inActiveSingularity = s;
          break;
        }
      }

      const canBeLifted = e.shield <= 0 && e.armor <= 0 && e.freezeTimer <= 0;

      if (inActiveSingularity && canBeLifted) {
        e.liftedById = inActiveSingularity.id;
        e.primeType = 'biotic';
        e.primedTimer = Math.max(e.primedTimer, POWERS.singularity.primedLingeringSeconds);
        e.liftAngle += dt * 3.4;

        const targetOrbitX = inActiveSingularity.x + Math.cos(e.liftAngle) * 22;
        const targetOrbitY = inActiveSingularity.y + Math.sin(e.liftAngle) * 22;
        e.x += (targetOrbitX - e.x) * Math.min(1, dt * 6);
        e.y += (targetOrbitY - e.y) * Math.min(1, dt * 6);
        e.vx = 0;
        e.vy = 0;
      } else {
        if (e.liftedById !== null) {
          e.liftedById = null;
        }

        const knockSpeed = Math.hypot(e.knockVx, e.knockVy);
        if (knockSpeed > 25) {
          e.x += e.knockVx * dt;
          e.y += e.knockVy * dt;
          const drag = Math.pow(0.06, dt);
          e.knockVx *= drag;
          e.knockVy *= drag;
        } else {
          e.knockVx = 0;
          e.knockVy = 0;
          e.wallSlamArmed = false;
        }

        const incapacitated = e.stunTimer > 0 || e.knockdownTimer > 0 || e.freezeTimer > 0;
        if (!incapacitated && knockSpeed < 120) {
          let targetX = p.x;
          let targetY = p.y;
          let hasVisibleTarget = p.cloakTimer <= 0;

          if (this.drone && (p.cloakTimer > 0 || dist(e.x, e.y, this.drone.x, this.drone.y) <= POWERS.combatDrone.aggroRadius)) {
            targetX = this.drone.x;
            targetY = this.drone.y;
            hasVisibleTarget = true;
          } else {
            for (const npc of this.npcs) {
              if (npc.hp > 0 && (npc.role === 'defend' || npc.role === 'escort' || (npc.role === 'rescue' && npc.freed))) {
                const dNpc = dist(e.x, e.y, npc.x, npc.y);
                const dPlayer = dist(e.x, e.y, p.x, p.y);
                if (dNpc < 380 && (p.cloakTimer > 0 || dNpc < dPlayer * 0.85)) {
                  targetX = npc.x;
                  targetY = npc.y;
                  hasVisibleTarget = true;
                  break;
                }
              }
            }
          }

          const arch = ENEMY_ARCHETYPES[e.type];
          const chillMult = e.chillTimer > 0 ? 0.55 : 1.0;
          const singMult = inActiveSingularity ? 0.72 : 1.0;
          const slowMult = chillMult * singMult;

          e.strafeTimer -= dt;
          if (e.strafeTimer <= 0) {
            e.strafeDir *= -1;
            e.strafeTimer = 1.4 + Math.random() * 1.4;
          }

          if (!hasVisibleTarget) {
            e.aimAngle += e.strafeDir * dt * 0.9;
            e.vx = Math.cos(e.aimAngle) * e.speed * 0.35;
            e.vy = Math.sin(e.aimAngle) * e.speed * 0.35;
            e.x += e.vx * dt;
            e.y += e.vy * dt;
          } else {
            const toTargetX = targetX - e.x;
            const toTargetY = targetY - e.y;
            const d = Math.hypot(toTargetX, toTargetY) || 1;
            e.aimAngle = Math.atan2(toTargetY, toTargetX);

            let moveX = 0;
            let moveY = 0;
            const nx = toTargetX / d;
            const ny = toTargetY / d;
            const px = -ny * e.strafeDir;
            const py = nx * e.strafeDir;

            if (d > arch.preferredDist + 35) {
              moveX = nx + px * 0.35;
              moveY = ny + py * 0.35;
            } else if (d < arch.preferredDist - 45 && e.type !== 'grunt') {
              moveX = -nx * 0.6 + px * 0.7;
              moveY = -ny * 0.6 + py * 0.7;
            } else {
              moveX = px;
              moveY = py;
            }

            const mLen = Math.hypot(moveX, moveY) || 1;
            e.vx = (moveX / mLen) * e.speed * slowMult;
            e.vy = (moveY / mLen) * e.speed * slowMult;
            e.x += e.vx * dt;
            e.y += e.vy * dt;

            this.updateEnemyFiring(e, dt);
          }
        }
      }

      let slammed = false;
      if (e.x < e.radius + 14) {
        e.x = e.radius + 14;
        slammed = true;
      } else if (e.x > this.arenaWidth - e.radius - 14) {
        e.x = this.arenaWidth - e.radius - 14;
        slammed = true;
      }
      if (e.y < e.radius + 14) {
        e.y = e.radius + 14;
        slammed = true;
      } else if (e.y > this.arenaHeight - e.radius - 14) {
        e.y = this.arenaHeight - e.radius - 14;
        slammed = true;
      }

      for (const wall of this.activeLevel.walls) {
        const res = resolveCircleRect(e.x, e.y, e.radius, wall);
        if (res.collided) {
          e.x = res.x;
          e.y = res.y;
          slammed = true;
        }
      }

      for (const cover of this.activeLevel.halfCover) {
        const res = resolveCircleRect(e.x, e.y, e.radius, cover);
        if (res.collided) {
          e.x = res.x;
          e.y = res.y;
          slammed = true;
        }
      }

      if (slammed && e.wallSlamArmed && Math.hypot(e.knockVx, e.knockVy) > 190) {
        e.wallSlamArmed = false;
        e.knockVx *= -0.2;
        e.knockVy *= -0.2;
        this.applyDamageToEnemy(e, POWERS.throwPower.wallSlamDamage, 1.0, 1.0, 1.0);
        this.addFloatingText(e.x, e.y - 30, 'WALL SLAM', '#E2E8F0', 0.88);
        this.spawnBurst(e.x, e.y, '#CBD5E1', 8, 120);
      }
    }

    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        if (a.liftedById && b.liftedById) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const minDist = a.radius + b.radius + 4;
        if (d < minDist) {
          const push = (minDist - d) * 0.5;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
        }
      }
    }

    this.cleanupDeadEnemies();
  }

  private updateEnemyFiring(e: Enemy, dt: number) {
    const arch = ENEMY_ARCHETYPES[e.type];

    if (e.burstRemaining > 0) {
      e.burstInterval -= dt;
      if (e.burstInterval <= 0) {
        this.fireEnemyShot(e);
        e.burstRemaining -= 1;
        e.burstInterval = arch.burstInterval;
      }
      return;
    }

    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer = arch.fireCooldown + (Math.random() - 0.5) * 0.35;
      if (e.type === 'heavy') {
        for (const offset of [-0.14, 0, 0.14]) {
          this.fireEnemyShot(e, offset);
        }
      } else {
        this.fireEnemyShot(e);
        if (arch.burstCount > 1) {
          e.burstRemaining = arch.burstCount - 1;
          e.burstInterval = arch.burstInterval;
        }
      }
    }
  }

  private fireEnemyShot(e: Enemy, angleOffset = 0) {
    const arch = ENEMY_ARCHETYPES[e.type];
    const spread = (Math.random() - 0.5) * 0.07;
    const ang = e.aimAngle + angleOffset + spread;
    const mx = e.x + Math.cos(ang) * (e.radius + 6);
    const my = e.y + Math.sin(ang) * (e.radius + 6);
    const adjCover = nearestCover(e.x, e.y, e.radius + 16, this.activeLevel.halfCover);

    this.bullets.push({
      id: this.nextId++,
      fromPlayer: false,
      weapon: e.type === 'heavy' ? 'enemy_heavy' : 'enemy_bolt',
      x: mx,
      y: my,
      vx: Math.cos(ang) * arch.projectileSpeed,
      vy: Math.sin(ang) * arch.projectileSpeed,
      radius: e.type === 'heavy' ? 5 : 4,
      damage: arch.projectileDamage,
      shieldMult: 1,
      armorMult: 1,
      healthMult: 1,
      color: e.type === 'heavy' ? '#FBBF24' : '#FB7185',
      life: 2.4,
      ignoredCoverId: adjCover ? adjCover.id : null,
      ignoreCoverDist: adjCover ? 54 : 0,
      trail: [],
    });
  }

  private updateEffects(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const d = Math.pow(pt.drag, dt * 60);
      pt.vx *= d;
      pt.vy *= d;
      pt.life -= dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = sw.maxRadius * (0.15 + 0.85 * (1 - Math.pow(1 - t, 2)));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.meleeSlashes.length - 1; i >= 0; i--) {
      this.meleeSlashes[i].life -= dt;
      if (this.meleeSlashes[i].life <= 0) this.meleeSlashes.splice(i, 1);
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= dt;
      if (arc.life <= 0) this.lightningArcs.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  // ============================================================================
  // INTERACTABLES, NPCS & EXPANDED OBJECTIVES
  // ============================================================================

  public triggerInteract() {
    if (this.gameState !== 'PLAYING') return;
    const target = this.findNearestInteractTarget();
    if (!target) return;

    if (target.kind === 'interactable') {
      const item = this.interactables.find((i) => i.id === target.id);
      if (!item || item.completed) return;
      if (item.interactDuration <= 0.05) {
        this.completeInteractable(item);
      } else {
        this.activeChannelTargetId = item.id;
      }
    } else {
      const npc = this.npcs.find((n) => n.id === target.id);
      if (!npc) return;
      this.interactWithNpc(npc);
    }
  }

  private findNearestInteractTarget(): {
    kind: 'interactable' | 'npc';
    id: string;
    label: string;
    progress: number;
  } | null {
    const p = this.player;
    let bestDist = Infinity;
    let best: { kind: 'interactable' | 'npc'; id: string; label: string; progress: number } | null = null;

    for (const item of this.interactables) {
      if (item.completed) continue;
      const d = dist(p.x, p.y, item.x, item.y);
      if (d <= item.radius + 26 && d < bestDist && this.hasPointLineOfSight(p.x, p.y, item.x, item.y)) {
        bestDist = d;
        const pct = item.interactDuration > 0 ? clamp(item.progress / item.interactDuration, 0, 1) : 0;
        const verb =
          item.kind === 'terminal'
            ? 'Activate'
            : item.kind === 'collectible'
            ? 'Collect'
            : item.kind === 'sabotage_target'
            ? 'Disable'
            : 'Inspect';
        best = { kind: 'interactable', id: item.id, label: `[G] ${verb} ${item.label}`, progress: pct };
      }
    }

    for (const npc of this.npcs) {
      if (npc.hp <= 0) continue;
      const canInteract =
        (npc.role === 'rescue' && !npc.freed) ||
        npc.role === 'dialogue' ||
        (!npc.interacted && ((npc.dialogueLines && npc.dialogueLines.length > 0) || (npc.choices && npc.choices.length > 0)));
      if (!canInteract) continue;
      const d = dist(p.x, p.y, npc.x, npc.y);
      if (d <= 68 && d < bestDist && this.hasPointLineOfSight(p.x, p.y, npc.x, npc.y)) {
        bestDist = d;
        const verb = npc.role === 'rescue' && !npc.freed ? 'Rescue' : 'Speak with';
        best = { kind: 'npc', id: npc.id, label: `[G] ${verb} ${npc.name}`, progress: 0 };
      }
    }

    return best;
  }

  private damageSabotageTarget(item: RuntimeInteractable, damage: number) {
    if (item.completed) return;
    item.hitFlash = 0.12;
    item.hp = Math.max(0, item.hp - damage);
    if (item.hp <= 0) {
      this.shockwaves.push({
        x: item.x,
        y: item.y,
        radius: 10,
        maxRadius: 95,
        color: '#FACC15',
        lineWidth: 4,
        life: 0.3,
        maxLife: 0.3,
      });
      this.spawnBurst(item.x, item.y, '#FB923C', 22, 240);
      this.screenShake = Math.max(this.screenShake, 6);
      this.completeInteractable(item);
    }
  }

  private completeInteractable(item: RuntimeInteractable) {
    if (item.completed) return;
    item.completed = true;
    item.progress = item.interactDuration;
    this.activeChannelTargetId = null;
    this.score += 120;
    soundEngine.playWaveClear();

    const color =
      item.kind === 'collectible'
        ? '#38BDF8'
        : item.kind === 'sabotage_target'
        ? '#FB923C'
        : item.kind === 'clue'
        ? '#A78BFA'
        : '#34D399';
    this.spawnBurst(item.x, item.y, color, 14, 150);

    const statusText =
      item.kind === 'collectible'
        ? `COLLECTED: ${item.label}`
        : item.kind === 'sabotage_target'
        ? `SABOTAGED: ${item.label}`
        : item.kind === 'clue'
        ? `CLUE: ${item.clueText || item.label}`
        : `ACTIVATED: ${item.label}`;
    this.addFloatingText(item.x, item.y - 28, statusText, color, 0.95);

    if (item.triggerWaveId) {
      this.triggerWaveById(item.triggerWaveId);
    }
    if (item.triggerDialogue && item.triggerDialogue.length > 0) {
      this.enqueueDialogueLines(item.triggerDialogue);
    }
  }

  private interactWithNpc(npc: RuntimeNpc) {
    if (npc.role === 'rescue' && !npc.freed) {
      npc.freed = true;
      npc.interacted = true;
      soundEngine.playWaveClear();
      this.score += 150;
      this.spawnBurst(npc.x, npc.y, '#34D399', 14, 140);
      this.addFloatingText(npc.x, npc.y - 30, `${npc.name} FREED`, '#34D399', 1.0);
      if (npc.triggerWaveId) this.triggerWaveById(npc.triggerWaveId);
      if (npc.dialogueLines && npc.dialogueLines.length > 0) {
        this.enqueueDialogueLines(npc.dialogueLines);
      }
      return;
    }

    if (npc.choices && npc.choices.length > 0) {
      this.activeChoicePrompt = {
        title: npc.name,
        description: npc.dialogueLines?.[0]?.text ?? `Choose how to respond to ${npc.name}.`,
        sourceKind: 'npc',
        sourceId: npc.id,
        choices: npc.choices,
      };
      this.gameState = 'DIALOGUE';
      return;
    }

    if (npc.dialogueLines && npc.dialogueLines.length > 0) {
      npc.interacted = true;
      if (npc.triggerWaveId) this.triggerWaveById(npc.triggerWaveId);
      this.enqueueDialogueLines(npc.dialogueLines);
      return;
    }

    npc.interacted = true;
    this.addFloatingText(npc.x, npc.y - 28, `${npc.name}: ACKNOWLEDGED`, '#7DD3FC', 0.9);
  }

  private applyDamageToNpc(npc: RuntimeNpc, amount: number) {
    if (npc.hp <= 0) return;
    npc.hitFlash = 0.14;
    npc.hp = Math.max(0, npc.hp - amount);
    this.spawnBurst(npc.x, npc.y, '#FCA5A5', 5, 90);

    if (npc.hp <= 0) {
      this.spawnBurst(npc.x, npc.y, '#EF4444', 20, 180);
      const curObj = this.activeLevel.objectives[this.objectiveIndex];
      const protectsNpc =
        curObj &&
        (curObj.type === 'defend' || curObj.type === 'escort' || curObj.type === 'rescue') &&
        (!curObj.targetNpcId || curObj.targetNpcId === npc.id);
      if (protectsNpc || npc.role === 'defend' || npc.role === 'escort') {
        this.failReason = `${npc.name} was killed in action.`;
        this.gameState = 'GAME_OVER';
      }
    }
  }

  private updateInteractablesAndNpcs(dt: number, input: InputState) {
    const p = this.player;
    const holdingInteract = input.keys.has('KeyG');

    for (const item of this.interactables) {
      item.hitFlash = Math.max(0, item.hitFlash - dt);
      if (item.completed) continue;

      const d = dist(p.x, p.y, item.x, item.y);
      if (item.kind === 'collectible' && d <= p.radius + item.radius * 0.75) {
        this.completeInteractable(item);
        continue;
      }

      const channelingThis = this.activeChannelTargetId === item.id || (holdingInteract && d <= item.radius + 26);
      if (channelingThis && d <= item.radius + 38) {
        item.progress += dt;
        if (item.progress >= item.interactDuration) {
          this.completeInteractable(item);
        }
      } else if (!holdingInteract && this.activeChannelTargetId !== item.id) {
        item.progress = Math.max(0, item.progress - dt * 0.8);
      } else if (d > item.radius + 38 && this.activeChannelTargetId === item.id) {
        this.activeChannelTargetId = null;
      }
    }

    for (const npc of this.npcs) {
      npc.hitFlash = Math.max(0, npc.hitFlash - dt);
      if (npc.hp <= 0) continue;

      if (npc.role === 'escort' || (npc.role === 'rescue' && npc.freed)) {
        const curObj = this.activeLevel.objectives[this.objectiveIndex];
        const destX = npc.destX ?? curObj?.destX ?? this.arenaWidth - 200;
        const destY = npc.destY ?? curObj?.destY ?? this.arenaHeight / 2;
        const destR = npc.destRadius ?? curObj?.destRadius ?? 100;
        const dToDest = dist(npc.x, npc.y, destX, destY);

        if (dToDest <= destR) {
          npc.reachedDest = true;
          npc.vx = 0;
          npc.vy = 0;
        } else if (dist(npc.x, npc.y, p.x, p.y) <= 270) {
          const ang = Math.atan2(destY - npc.y, destX - npc.x);
          npc.aimAngle = ang;
          npc.vx = Math.cos(ang) * npc.speed;
          npc.vy = Math.sin(ang) * npc.speed;
          npc.x += npc.vx * dt;
          npc.y += npc.vy * dt;
        } else {
          npc.vx = 0;
          npc.vy = 0;
        }
      } else if (npc.role === 'ally') {
        const dPlayer = dist(npc.x, npc.y, p.x, p.y);
        if (dPlayer > 110) {
          const ang = Math.atan2(p.y - npc.y, p.x - npc.x);
          npc.aimAngle = ang;
          npc.x += Math.cos(ang) * npc.speed * dt;
          npc.y += Math.sin(ang) * npc.speed * dt;
        }
        // Ally fires occasional support shots at nearest enemy
        if (this.enemies.length > 0 && Math.random() < dt * 1.4) {
          const nearest = this.enemies.reduce((best, cur) =>
            dist(npc.x, npc.y, cur.x, cur.y) < dist(npc.x, npc.y, best.x, best.y) ? cur : best
          );
          if (dist(npc.x, npc.y, nearest.x, nearest.y) < 360) {
            const ang = Math.atan2(nearest.y - npc.y, nearest.x - npc.x);
            npc.aimAngle = ang;
            this.bullets.push({
              id: this.nextId++,
              fromPlayer: true,
              weapon: 'drone_bolt',
              x: npc.x + Math.cos(ang) * 18,
              y: npc.y + Math.sin(ang) * 18,
              vx: Math.cos(ang) * 720,
              vy: Math.sin(ang) * 720,
              radius: 3.2,
              damage: 10,
              shieldMult: 1.1,
              armorMult: 1.0,
              healthMult: 1.0,
              color: '#34D399',
              life: 0.9,
              ignoredCoverId: null,
              ignoreCoverDist: 0,
              trail: [],
            });
          }
        }
      }

      npc.x = clamp(npc.x, npc.radius + 16, this.arenaWidth - npc.radius - 16);
      npc.y = clamp(npc.y, npc.radius + 16, this.arenaHeight - npc.radius - 16);
      for (const wall of this.activeLevel.walls) {
        const res = resolveCircleRect(npc.x, npc.y, npc.radius, wall);
        npc.x = res.x;
        npc.y = res.y;
      }
      for (const cover of this.activeLevel.halfCover) {
        const res = resolveCircleRect(npc.x, npc.y, npc.radius, cover);
        npc.x = res.x;
        npc.y = res.y;
      }
    }

    this.nearbyInteractTarget = this.findNearestInteractTarget();
  }

  private onObjectiveActivated() {
    const obj = this.activeLevel.objectives[this.objectiveIndex];
    if (!obj) return;
    this.holdZoneProgress = 0;
    this.insideZone = false;
    this.objectiveKillsStart = this.kills;
    this.activeBossId = null;

    if (obj.type === 'boss_encounter') {
      const existingBoss = this.enemies.find(
        (e) => e.isBoss || (obj.targetSpawnId && e.spawnId === obj.targetSpawnId)
      );
      if (existingBoss) {
        existingBoss.isBoss = true;
        existingBoss.bossName = obj.bossName ?? existingBoss.bossName ?? 'Commander';
        this.activeBossId = existingBoss.id;
      } else {
        const bx = obj.x ?? Math.round(this.arenaWidth * 0.72);
        const by = obj.y ?? Math.round(this.arenaHeight / 2);
        const boss = this.spawnEnemyAtCoords(obj.bossType ?? 'heavy', bx, by, {
          id: obj.targetSpawnId || `boss_${obj.id}`,
          type: obj.bossType ?? 'heavy',
          x: bx,
          y: by,
          isBoss: true,
          bossName: obj.bossName ?? 'Commander Vex',
          hpOverride: obj.bossHp ?? 420,
          shieldOverride: obj.bossShield ?? 240,
          armorOverride: obj.bossArmor ?? 320,
        });
        this.activeBossId = boss.id;
        this.addFloatingText(boss.x, boss.y - 44, `${boss.bossName} ENGAGED`, '#F87171', 1.2);
      }
    } else if (obj.type === 'decide') {
      if (!obj.targetObjectId && !obj.targetNpcId) {
        if (!this.activeDialogue && this.dialogueEventQueue.length === 0) {
          this.openObjectiveChoiceModal(obj);
        }
      }
    } else if (obj.type === 'dialogue') {
      if (!obj.targetNpcId) {
        if (obj.dialogueLines && obj.dialogueLines.length > 0) {
          this.enqueueDialogueLines(obj.dialogueLines);
        } else if (!this.activeDialogue && this.dialogueEventQueue.length === 0) {
          this.openObjectiveChoiceModal(obj);
        }
      }
    }
  }

  private openObjectiveChoiceModal(obj: LevelObjective) {
    const choices: DialogueChoiceOption[] = [];
    if (obj.choices && obj.choices.length > 0) {
      for (const c of obj.choices) {
        choices.push({
          id: c.id,
          label: c.label,
          outcomeText: c.outcomeText,
          triggerWaveId: c.triggerWaveId,
          scoreBonus: c.scoreBonus,
        });
      }
    } else if (obj.persuasionLabel) {
      choices.push({
        id: 'persuade',
        label: obj.persuasionLabel,
        outcomeText: obj.persuasionSuccessText ?? 'Persuasion successful.',
        isPersuasion: true,
        successRate: obj.persuasionSuccessRate ?? 0.75,
        scoreBonus: 200,
      });
      choices.push({
        id: 'proceed',
        label: 'Continue mission without deal',
        outcomeText: 'Moving out.',
        scoreBonus: 50,
      });
    } else {
      choices.push({
        id: 'confirm',
        label: 'Proceed',
        outcomeText: 'Directive confirmed.',
        scoreBonus: 100,
      });
    }

    this.activeChoicePrompt = {
      title: obj.label,
      description:
        obj.type === 'decide'
          ? 'Select a tactical decision to continue.'
          : 'Complete dialogue or persuasion check.',
      sourceKind: 'objective',
      sourceId: obj.id,
      choices,
    };
    this.gameState = 'DIALOGUE';
  }

  private spawnHoldOrSurviveReinforcement() {
    this.holdReinforceTimer = 2.8;
    const allSpawns = this.activeLevel.waves.flatMap((w) => w.spawns);
    if (allSpawns.length > 0) {
      for (let k = 0; k < 2; k++) {
        const pick = allSpawns[Math.floor(Math.random() * allSpawns.length)];
        this.spawnEnemyAtCoords(pick.type, pick.x, pick.y, pick);
      }
    } else {
      this.spawnPerimeterFallback('grunt');
      this.spawnPerimeterFallback('trooper');
    }
  }

  private getMatchingInteractables(obj: LevelObjective, kind: InteractableKind): RuntimeInteractable[] {
    if (obj.targetObjectId) {
      return this.interactables.filter((i) => i.id === obj.targetObjectId);
    }
    const linked = this.interactables.filter((i) => i.objectiveId === obj.id && i.kind === kind);
    if (linked.length > 0) return linked;
    return this.interactables.filter((i) => i.kind === kind);
  }

  private updateWavesAndObjectives(dt: number) {
    // 1. Drain current wave spawn queue
    if (this.waveState === 'ACTIVE') {
      if (this.spawnQueue.length > 0) {
        this.spawnTickTimer -= dt;
        if (this.spawnTickTimer <= 0 && this.enemies.length < 10) {
          const nextSpawn = this.spawnQueue.shift();
          if (nextSpawn) this.spawnEnemyAtCoords(nextSpawn.type, nextSpawn.x, nextSpawn.y, nextSpawn);
          this.spawnTickTimer = 0.95;
        }
      } else if (this.enemies.length === 0) {
        const hasPendingWaveCleared = this.activeLevel.waves.some(
          (w) => w.trigger === 'wave_cleared' && !this.triggeredWaveIds.has(w.id)
        );
        if (hasPendingWaveCleared) {
          this.waveState = 'INTERMISSION';
          this.waveTimer = 2.0;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
          this.player.shield = this.player.maxShield;
          this.player.grenades = Math.min(this.player.maxGrenades, this.player.grenades + 2);
          soundEngine.playWaveClear();
          this.addFloatingText(this.player.x, this.player.y - 38, `WAVE ${this.wave} CLEARED`, '#34D399', 1.15);
        }
      }
    } else {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.waveState = 'ACTIVE';
        this.fireTrigger('wave_cleared');
      }
    }

    // 2. Evaluate active Objective
    const currentObj = this.activeLevel.objectives[this.objectiveIndex];
    if (!currentObj) {
      this.completeMission();
      return;
    }

    this.insideZone = false;
    const hasPendingWaves = this.activeLevel.waves.some(
      (w) => (w.trigger === 'start' || w.trigger === 'wave_cleared') && !this.triggeredWaveIds.has(w.id)
    );

    switch (currentObj.type) {
      case 'eliminate': {
        if (currentObj.targetSpawnId) {
          const stillQueued = this.spawnQueue.some((s) => s.id === currentObj.targetSpawnId);
          const stillAlive = this.enemies.some((e) => e.spawnId === currentObj.targetSpawnId);
          if (!hasPendingWaves && !stillQueued && !stillAlive) {
            this.completeCurrentObjective();
          }
        } else if (currentObj.targetTag) {
          const tag = currentObj.targetTag;
          const stillQueued = this.spawnQueue.some((s) => s.tag === tag);
          const stillAlive = this.enemies.some((e) => e.tag === tag);
          if (!hasPendingWaves && !stillQueued && !stillAlive) {
            this.completeCurrentObjective();
          }
        } else if ((currentObj.targetCount ?? 0) > 0) {
          if (this.kills - this.objectiveKillsStart >= (currentObj.targetCount ?? 1)) {
            this.completeCurrentObjective();
          }
        } else {
          if (!hasPendingWaves && this.spawnQueue.length === 0 && this.enemies.length === 0) {
            this.completeCurrentObjective();
          }
        }
        break;
      }

      case 'clear_area': {
        if (!hasPendingWaves && this.spawnQueue.length === 0 && this.enemies.length === 0) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'hold_zone': {
        const zx = currentObj.x ?? this.arenaWidth / 2;
        const zy = currentObj.y ?? this.arenaHeight / 2;
        const zr = currentObj.radius ?? 120;
        const targetDur = currentObj.duration ?? 15;

        if (dist(this.player.x, this.player.y, zx, zy) <= zr) {
          this.insideZone = true;
          this.holdZoneProgress = Math.min(targetDur, this.holdZoneProgress + dt);
        }

        if (!hasPendingWaves && this.spawnQueue.length === 0 && this.enemies.length <= 1 && this.holdZoneProgress < targetDur) {
          this.holdReinforceTimer -= dt;
          if (this.holdReinforceTimer <= 0) this.spawnHoldOrSurviveReinforcement();
        }

        if (this.holdZoneProgress >= targetDur) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'survive': {
        const targetDur = currentObj.duration ?? 25;
        this.holdZoneProgress = Math.min(targetDur, this.holdZoneProgress + dt);
        if (!hasPendingWaves && this.spawnQueue.length === 0 && this.enemies.length <= 2 && this.holdZoneProgress < targetDur) {
          this.holdReinforceTimer -= dt;
          if (this.holdReinforceTimer <= 0) this.spawnHoldOrSurviveReinforcement();
        }
        if (this.holdZoneProgress >= targetDur) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'defend': {
        const targetDur = currentObj.duration ?? 20;
        const defendNpc = currentObj.targetNpcId
          ? this.npcs.find((n) => n.id === currentObj.targetNpcId)
          : this.npcs.find((n) => n.role === 'defend');
        if (defendNpc && defendNpc.hp <= 0) {
          this.failReason = `${defendNpc.name} was defeated.`;
          this.gameState = 'GAME_OVER';
          return;
        }
        const zx = defendNpc ? defendNpc.x : currentObj.x ?? this.arenaWidth / 2;
        const zy = defendNpc ? defendNpc.y : currentObj.y ?? this.arenaHeight / 2;
        const zr = currentObj.radius ?? 140;
        if (dist(this.player.x, this.player.y, zx, zy) <= zr) {
          this.insideZone = true;
        }
        this.holdZoneProgress = Math.min(targetDur, this.holdZoneProgress + dt);
        if (!hasPendingWaves && this.spawnQueue.length === 0 && this.enemies.length <= 1 && this.holdZoneProgress < targetDur) {
          this.holdReinforceTimer -= dt;
          if (this.holdReinforceTimer <= 0) this.spawnHoldOrSurviveReinforcement();
        }
        if (this.holdZoneProgress >= targetDur) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'extract':
      case 'reach': {
        const zx = currentObj.x ?? this.arenaWidth - 180;
        const zy = currentObj.y ?? 200;
        const zr = currentObj.radius ?? 90;
        if (dist(this.player.x, this.player.y, zx, zy) <= zr) {
          this.insideZone = true;
          this.completeCurrentObjective();
        }
        break;
      }

      case 'interact': {
        const list = this.getMatchingInteractables(currentObj, 'terminal');
        const targetCount = currentObj.targetCount ?? Math.max(1, list.length);
        const done = list.filter((i) => i.completed).length;
        if (list.length > 0 && done >= Math.min(targetCount, list.length)) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'retrieve': {
        const list = this.getMatchingInteractables(currentObj, 'collectible');
        const targetCount = currentObj.targetCount ?? Math.max(1, list.length);
        const done = list.filter((i) => i.completed).length;
        if (list.length > 0 && done >= Math.min(targetCount, list.length)) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'sabotage': {
        const list = this.getMatchingInteractables(currentObj, 'sabotage_target');
        const targetCount = currentObj.targetCount ?? Math.max(1, list.length);
        const done = list.filter((i) => i.completed).length;
        if (list.length > 0 && done >= Math.min(targetCount, list.length)) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'investigate': {
        const list = this.getMatchingInteractables(currentObj, 'clue');
        const targetCount = currentObj.targetCount ?? Math.max(1, list.length);
        const done = list.filter((i) => i.completed).length;
        if (list.length > 0 && done >= Math.min(targetCount, list.length)) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'escort': {
        const npc = currentObj.targetNpcId
          ? this.npcs.find((n) => n.id === currentObj.targetNpcId)
          : this.npcs.find((n) => n.role === 'escort');
        if (!npc) break;
        if (npc.hp <= 0) {
          this.failReason = `${npc.name} was killed during escort.`;
          this.gameState = 'GAME_OVER';
          return;
        }
        const destX = currentObj.destX ?? npc.destX ?? this.arenaWidth - 200;
        const destY = currentObj.destY ?? npc.destY ?? this.arenaHeight / 2;
        const destR = currentObj.destRadius ?? npc.destRadius ?? 100;
        if (npc.reachedDest || dist(npc.x, npc.y, destX, destY) <= destR) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'rescue': {
        const npc = currentObj.targetNpcId
          ? this.npcs.find((n) => n.id === currentObj.targetNpcId)
          : this.npcs.find((n) => n.role === 'rescue');
        if (!npc) break;
        if (npc.hp <= 0) {
          this.failReason = `${npc.name} did not survive rescue.`;
          this.gameState = 'GAME_OVER';
          return;
        }
        if (npc.freed) {
          const destX = currentObj.destX ?? npc.destX;
          const destY = currentObj.destY ?? npc.destY;
          const destR = currentObj.destRadius ?? npc.destRadius ?? 100;
          if (destX === undefined || destY === undefined) {
            this.completeCurrentObjective();
          } else if (npc.reachedDest || dist(npc.x, npc.y, destX, destY) <= destR) {
            this.completeCurrentObjective();
          }
        }
        break;
      }

      case 'boss_encounter': {
        const bossAlive = this.enemies.some((e) => e.id === this.activeBossId || e.isBoss);
        if (!bossAlive) {
          this.completeCurrentObjective();
        }
        break;
      }

      case 'decide': {
        if (currentObj.targetObjectId) {
          const item = this.interactables.find((i) => i.id === currentObj.targetObjectId);
          if (item?.completed && !this.activeChoicePrompt) {
            this.openObjectiveChoiceModal(currentObj);
          }
        }
        break;
      }

      case 'dialogue': {
        if (currentObj.targetNpcId) {
          const npc = this.npcs.find((n) => n.id === currentObj.targetNpcId);
          if (npc?.interacted && !this.activeDialogue && !this.activeChoicePrompt) {
            this.completeCurrentObjective();
          }
        }
        break;
      }
    }
  }

  private completeCurrentObjective() {
    const completed = this.activeLevel.objectives[this.objectiveIndex];
    this.objectiveIndex += 1;
    this.holdZoneProgress = 0;
    this.insideZone = false;

    if (completed) {
      soundEngine.playWaveClear();
      this.score += 300;
      this.addFloatingText(this.player.x, this.player.y - 42, 'OBJECTIVE COMPLETE', '#34D399', 1.15);
      if (completed.onCompleteWaveId) {
        this.triggerWaveById(completed.onCompleteWaveId);
      }
      if (completed.onCompleteDialogue && completed.onCompleteDialogue.length > 0) {
        this.enqueueDialogueLines(completed.onCompleteDialogue);
      }
    }

    if (this.objectiveIndex >= this.activeLevel.objectives.length) {
      this.completeMission();
    } else {
      this.waveState = 'ACTIVE';
      this.fireTrigger('objective_complete', completed?.id);
      this.onObjectiveActivated();
    }
  }

  private completeMission() {
    this.score += 500;
    soundEngine.playWaveClear();
    if (this.gameState === 'DIALOGUE') {
      this.pendingMissionComplete = true;
    } else {
      this.gameState = 'MISSION_COMPLETE';
    }
  }

  // ============================================================================
  // BUILT-IN DEV MODE MAP EDITOR
  // ============================================================================

  public toggleDevMode() {
    playSound('ui_click');
    if (this.gameState === 'EDITOR') {
      this.exitDevMode();
    } else {
      this.enterDevMode();
    }
  }

  public enterDevMode() {
    if (this.gameState === 'EDITOR') return;
    this.preEditorState = this.gameState === 'DIALOGUE' ? 'PLAYING' : this.gameState;
    const levels = getLevels();
    const matchIdx = levels.findIndex((l) => l.id === this.activeLevel.id);
    if (matchIdx !== -1) {
      this.levelIndex = matchIdx;
      this.editorLevel = cloneLevelData(levels[matchIdx]);
    } else {
      this.editorLevel = cloneLevelData(this.activeLevel);
    }
    setActiveLevelAssetRefs(this.editorLevel.assets);
    this.editorSelected = null;
    this.editorDragMode = null;
    this.editorZoom = 1.0;
    this.editorPanX = 0;
    this.editorPanY = 0;
    this.gameState = 'EDITOR';
    this.notifyEditorMutate();
  }

  public exitDevMode() {
    if (this.gameState !== 'EDITOR') return;
    saveLevelInStore(this.editorLevel);
    this.editorDragMode = null;
    setActiveLevelAssetRefs(this.activeLevel.assets);
    if (
      this.preEditorState === 'PLAYING' ||
      this.preEditorState === 'PAUSED' ||
      this.preEditorState === 'MAIN_MENU'
    ) {
      this.gameState = this.preEditorState;
    } else {
      this.gameState = 'TITLE_MENU';
    }
  }

  public loadLevelIntoEditor(indexOrBlank: number | 'blank') {
    playSound('ui_click');
    if (indexOrBlank === 'blank') {
      this.createNewEditorLevel();
      return;
    }
    const levels = getLevels();
    this.levelIndex = clamp(indexOrBlank, 0, levels.length - 1);
    this.editorLevel = cloneLevelData(levels[this.levelIndex]);
    this.activeLevel = cloneLevelData(this.editorLevel);
    setActiveLevelAssetRefs(this.editorLevel.assets);
    this.editorSelected = null;
    this.editorDragMode = null;
    this.editorZoom = 1.0;
    this.editorPanX = 0;
    this.editorPanY = 0;
    this.notifyEditorMutate();
  }

  public createNewEditorLevel() {
    playSound('ui_click');
    const created = createNewLevelInStore();
    const levels = getLevels();
    const idx = levels.findIndex((l) => l.id === created.id);
    this.levelIndex = idx !== -1 ? idx : levels.length - 1;
    this.editorLevel = cloneLevelData(created);
    this.activeLevel = cloneLevelData(created);
    setActiveLevelAssetRefs(this.editorLevel.assets);
    this.editorSelected = null;
    this.editorDragMode = null;
    this.editorZoom = 1.0;
    this.editorPanX = 0;
    this.editorPanY = 0;
    this.notifyEditorMutate();
  }

  public applyGeneratedLevelToEditor(generated: LevelData, mode: 'replace' | 'new') {
    playSound('ui_click');
    const next = cloneLevelData(generated);
    if (mode === 'replace') {
      next.id = this.editorLevel.id;
      if ((!next.assets || Object.keys(next.assets).length === 0) && this.editorLevel.assets) {
        next.assets = { ...this.editorLevel.assets };
      }
      saveLevelInStore(next);
      this.editorLevel = cloneLevelData(next);
      this.activeLevel = cloneLevelData(next);
    } else {
      const existingIds = new Set(getLevels().map((l) => l.id));
      const baseId = next.id || 'level_ai';
      if (existingIds.has(baseId) || isBuiltInLevel(baseId)) {
        next.id = `${baseId}_${Date.now().toString(36).slice(-4)}`;
      }
      saveLevelInStore(next);
      const levels = getLevels();
      const idx = levels.findIndex((l) => l.id === next.id);
      this.levelIndex = idx !== -1 ? idx : levels.length - 1;
      this.editorLevel = cloneLevelData(next);
      this.activeLevel = cloneLevelData(next);
    }
    setActiveLevelAssetRefs(this.editorLevel.assets);
    this.editorSelected = null;
    this.editorDragMode = null;
    this.editorZoom = 1.0;
    this.editorPanX = 0;
    this.editorPanY = 0;
    this.notifyEditorMutate();
  }

  public deleteOrResetEditorLevel() {
    playSound('ui_click');
    const currentId = this.editorLevel.id;
    if (isBuiltInLevel(currentId)) {
      const reset = resetBuiltInLevelInStore(currentId);
      if (reset) {
        this.editorLevel = cloneLevelData(reset);
        this.activeLevel = cloneLevelData(reset);
      }
    } else {
      const deleted = deleteLevelFromStore(currentId);
      if (deleted) {
        const levels = getLevels();
        this.levelIndex = clamp(this.levelIndex - 1, 0, levels.length - 1);
        this.editorLevel = cloneLevelData(levels[this.levelIndex]);
        this.activeLevel = cloneLevelData(this.editorLevel);
      }
    }
    setActiveLevelAssetRefs(this.editorLevel.assets);
    this.editorSelected = null;
    this.editorDragMode = null;
    this.notifyEditorMutate();
  }

  public testEditorLevel() {
    playSound('ui_click');
    this.normalizeEditorObjectives();
    this.editorLevel.assets = exportLevelAssetRefs(this.editorLevel.assets);
    saveLevelInStore(this.editorLevel);
    this.activeLevel = cloneLevelData(this.editorLevel);
    this.isTestingCustomLevel = true;
    this.startNewGame(true);
  }

  public exportEditorLevelJson(): string {
    this.normalizeEditorObjectives();
    this.editorLevel.assets = exportLevelAssetRefs(this.editorLevel.assets);
    saveLevelInStore(this.editorLevel);
    return JSON.stringify(this.editorLevel, null, 2);
  }

  public exportFullLevelsCodeString(): string {
    this.normalizeEditorObjectives();
    this.editorLevel.assets = exportLevelAssetRefs(this.editorLevel.assets);
    saveLevelInStore(this.editorLevel);
    return exportFullLevelsCode();
  }

  private normalizeEditorObjectives() {
    if (this.editorLevel.objectives.length === 0) {
      this.editorLevel.objectives.push(createDefaultObjective('clear_area', this.editorLevel.width, this.editorLevel.height));
    }
  }

  public setEditorTool(tool: EditorTool) {
    playSound('ui_click');
    this.editorTool = tool;
    this.editorDragMode = null;
    this.notifyEditorMutate();
  }

  public setEditorBrushSpriteId(spriteId?: string) {
    this.editorBrushSpriteId = spriteId || undefined;
    this.notifyEditorMutate();
  }

  public setEditorSnapGrid(snap: boolean) {
    playSound('ui_click');
    this.editorSnapGrid = snap;
    this.notifyEditorMutate();
  }

  public setEditorSpawnType(type: EnemyType) {
    playSound('ui_click');
    this.editorSpawnType = type;
    if (this.editorSelected?.kind === 'enemy_spawn' && this.editorSelected.waveId !== undefined && this.editorSelected.spawnIndex !== undefined) {
      const w = this.editorLevel.waves.find((wv) => wv.id === this.editorSelected!.waveId);
      const sp = w?.spawns[this.editorSelected.spawnIndex];
      if (sp) sp.type = type;
    }
    this.notifyEditorMutate();
  }

  public setEditorSpawnTrigger(trigger: WaveTrigger) {
    playSound('ui_click');
    this.editorSpawnTrigger = trigger;
    this.editorSpawnWaveId = null;
    this.notifyEditorMutate();
  }

  public setEditorSpawnWaveId(waveId: string | null) {
    playSound('ui_click');
    this.editorSpawnWaveId = waveId;
    if (waveId) {
      const w = this.editorLevel.waves.find((wv) => wv.id === waveId);
      if (w) this.editorSpawnTrigger = w.trigger;
    }
    this.notifyEditorMutate();
  }

  public setEditorNpcRole(role: NpcRole) {
    playSound('ui_click');
    this.editorNpcRole = role;
    if (this.editorSelected?.kind === 'npc') {
      const npc = (this.editorLevel.npcs ?? []).find((n) => n.id === this.editorSelected!.id);
      if (npc) npc.role = role;
    }
    this.notifyEditorMutate();
  }

  public setEditorSelected(ref: EditorSelectedRef | null) {
    this.editorSelected = ref;
    this.notifyEditorMutate();
  }

  public updateEditorLevelMeta(patch: {
    title?: string;
    briefingText?: string;
    width?: number;
    height?: number;
    floorSpriteId?: string;
    wallSpriteId?: string;
    halfCoverSpriteId?: string;
  }) {
    const nextPatch = { ...patch };
    if (nextPatch.width !== undefined) {
      nextPatch.width = clamp(Math.round(nextPatch.width) || 1920, 800, 4000);
    }
    if (nextPatch.height !== undefined) {
      nextPatch.height = clamp(Math.round(nextPatch.height) || 1200, 600, 3000);
    }
    Object.assign(this.editorLevel, nextPatch);
    this.notifyEditorMutate();
  }

  public addEditorWave(trigger: WaveTrigger = 'manual') {
    playSound('ui_click');
    const id = `wave_${Date.now().toString(36)}`;
    this.editorLevel.waves.push({
      id,
      trigger,
      spawns: [],
    });
    this.editorSpawnWaveId = id;
    this.editorSpawnTrigger = trigger;
    this.notifyEditorMutate();
    return id;
  }

  public updateEditorWave(
    id: string,
    patch: { trigger?: WaveTrigger; triggerId?: string }
  ) {
    const w = this.editorLevel.waves.find((wv) => wv.id === id);
    if (!w) return;
    Object.assign(w, patch);
    this.notifyEditorMutate();
  }

  public deleteEditorWave(id: string) {
    this.editorLevel.waves = this.editorLevel.waves.filter((w) => w.id !== id);
    if (this.editorSpawnWaveId === id) this.editorSpawnWaveId = null;
    if (this.editorSelected?.waveId === id) this.editorSelected = null;
    this.notifyEditorMutate();
  }

  public addEditorDialogue() {
    playSound('ui_click');
    this.editorLevel.dialogue.push({
      trigger: 'start',
      speaker: 'Vanguard HQ',
      text: 'New transmission received.',
    });
    this.notifyEditorMutate();
  }

  public updateEditorDialogue(index: number, patch: Partial<LevelData['dialogue'][number]>) {
    const d = this.editorLevel.dialogue[index];
    if (!d) return;
    Object.assign(d, patch);
    this.notifyEditorMutate();
  }

  public deleteEditorDialogue(index: number) {
    this.editorLevel.dialogue.splice(index, 1);
    this.notifyEditorMutate();
  }

  public replaceEditorDialogue(nextDialogue: DialogueLine[]) {
    this.editorLevel.dialogue = nextDialogue.map((d) => ({
      ...d,
      ...(d.requiredFlag ? { requiredFlag: { ...d.requiredFlag } } : {}),
      ...(d.setFlag ? { setFlag: { ...d.setFlag } } : {}),
      ...(d.choices
        ? {
            choices: d.choices.map((c) => ({
              ...c,
              ...(c.requiredFlag ? { requiredFlag: { ...c.requiredFlag } } : {}),
              ...(c.setFlag ? { setFlag: { ...c.setFlag } } : {}),
            })),
          }
        : {}),
    }));
    saveLevelInStore(this.editorLevel);
    if (this.activeLevel.id === this.editorLevel.id) {
      this.activeLevel = cloneLevelData(this.editorLevel);
    }
    this.notifyEditorMutate();
  }

  public addEditorObjective(type: ObjectiveType) {
    playSound('ui_click');
    const obj = createDefaultObjective(type, this.editorLevel.width, this.editorLevel.height);
    this.editorLevel.objectives.push(obj);
    this.notifyEditorMutate();
    return obj;
  }

  public updateEditorObjective(id: string, patch: Partial<LevelObjective>) {
    const obj = this.editorLevel.objectives.find((o) => o.id === id);
    if (!obj) return;
    Object.assign(obj, patch);
    this.notifyEditorMutate();
  }

  public changeEditorObjectiveType(id: string, nextType: ObjectiveType) {
    const idx = this.editorLevel.objectives.findIndex((o) => o.id === id);
    if (idx === -1) return;
    const prev = this.editorLevel.objectives[idx];
    const fresh = createDefaultObjective(nextType, this.editorLevel.width, this.editorLevel.height);
    fresh.id = prev.id;
    this.editorLevel.objectives[idx] = fresh;
    this.notifyEditorMutate();
  }

  public deleteEditorObjective(id: string) {
    this.editorLevel.objectives = this.editorLevel.objectives.filter((o) => o.id !== id);
    if (this.editorSelected?.id === id) this.editorSelected = null;
    this.notifyEditorMutate();
  }

  public moveEditorObjective(id: string, dir: -1 | 1) {
    const idx = this.editorLevel.objectives.findIndex((o) => o.id === id);
    if (idx === -1) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= this.editorLevel.objectives.length) return;
    const [item] = this.editorLevel.objectives.splice(idx, 1);
    this.editorLevel.objectives.splice(nextIdx, 0, item);
    this.notifyEditorMutate();
  }

  public reorderEditorObjective(fromId: string, toId: string) {
    if (fromId === toId) return;
    const fromIdx = this.editorLevel.objectives.findIndex((o) => o.id === fromId);
    const toIdx = this.editorLevel.objectives.findIndex((o) => o.id === toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [item] = this.editorLevel.objectives.splice(fromIdx, 1);
    this.editorLevel.objectives.splice(toIdx, 0, item);
    this.notifyEditorMutate();
  }

  public moveEditorWaveToTrigger(
    waveId: string,
    trigger: WaveTrigger,
    triggerId?: string,
    beforeWaveId?: string
  ) {
    const fromIdx = this.editorLevel.waves.findIndex((w) => w.id === waveId);
    if (fromIdx === -1) return;
    const wave = this.editorLevel.waves[fromIdx];
    wave.trigger = trigger;
    wave.triggerId =
      trigger === 'wave_cleared' || trigger === 'objective_complete' ? triggerId : undefined;
    if (beforeWaveId && beforeWaveId !== waveId) {
      const [moved] = this.editorLevel.waves.splice(fromIdx, 1);
      const targetIdx = this.editorLevel.waves.findIndex((w) => w.id === beforeWaveId);
      if (targetIdx !== -1) {
        this.editorLevel.waves.splice(targetIdx, 0, moved);
      } else {
        this.editorLevel.waves.push(moved);
      }
    }
    this.notifyEditorMutate();
  }

  public updateEditorWall(id: string, patch: Partial<WallBlock>) {
    const w = this.editorLevel.walls.find((x) => x.id === id);
    if (!w) return;
    Object.assign(w, patch);
    this.notifyEditorMutate();
  }

  public updateEditorHalfCover(id: string, patch: Partial<CoverBlock>) {
    const c = this.editorLevel.halfCover.find((x) => x.id === id);
    if (!c) return;
    Object.assign(c, patch);
    this.notifyEditorMutate();
  }

  public updateEditorInteractable(id: string, patch: Partial<LevelInteractable>) {
    const list = this.editorLevel.interactables ?? [];
    const item = list.find((i) => i.id === id);
    if (!item) return;
    Object.assign(item, patch);
    this.notifyEditorMutate();
  }

  public updateEditorNpc(id: string, patch: Partial<LevelNpc>) {
    const list = this.editorLevel.npcs ?? [];
    const npc = list.find((n) => n.id === id);
    if (!npc) return;
    Object.assign(npc, patch);
    this.notifyEditorMutate();
  }

  public updateEditorSpawn(waveId: string, spawnIndex: number, patch: Partial<LevelSpawn>) {
    const w = this.editorLevel.waves.find((wv) => wv.id === waveId);
    const sp = w?.spawns[spawnIndex];
    if (!sp) return;
    Object.assign(sp, patch);
    this.notifyEditorMutate();
  }

  public notifyEditorChanged() {
    this.notifyEditorMutate();
  }

  public deleteSelectedEditorObject() {
    if (!this.editorSelected) return;
    const sel = this.editorSelected;
    if (sel.kind === 'wall') {
      this.editorLevel.walls = this.editorLevel.walls.filter((w) => w.id !== sel.id);
    } else if (sel.kind === 'half_cover') {
      this.editorLevel.halfCover = this.editorLevel.halfCover.filter((c) => c.id !== sel.id);
    } else if (sel.kind === 'enemy_spawn' && sel.waveId !== undefined && sel.spawnIndex !== undefined) {
      const w = this.editorLevel.waves.find((wv) => wv.id === sel.waveId);
      if (w) {
        w.spawns.splice(sel.spawnIndex, 1);
      }
    } else if (sel.kind === 'hold_zone' || sel.kind === 'extract_zone' || sel.kind === 'objective_zone') {
      this.editorLevel.objectives = this.editorLevel.objectives.filter((o) => o.id !== sel.id);
    } else if (sel.kind === 'interactable') {
      this.editorLevel.interactables = (this.editorLevel.interactables ?? []).filter((i) => i.id !== sel.id);
      this.editorLevel.objectives = this.editorLevel.objectives.filter((o) => o.targetObjectId !== sel.id);
    } else if (sel.kind === 'npc') {
      this.editorLevel.npcs = (this.editorLevel.npcs ?? []).filter((n) => n.id !== sel.id);
      this.editorLevel.objectives = this.editorLevel.objectives.filter((o) => o.targetNpcId !== sel.id);
    }
    this.editorSelected = null;
    this.notifyEditorMutate();
  }

  public onEditorMouseDown(viewX: number, viewY: number, button: number) {
    if (this.gameState !== 'EDITOR') return;

    // Middle-click (scroll wheel click) pans the editor camera
    if (button === 1) {
      this.editorDragMode = {
        type: 'pan',
        startView: { x: viewX, y: viewY },
        origPanX: this.editorPanX,
        origPanY: this.editorPanY,
      };
      return;
    }

    const rawWorld = this.viewToEditorWorld(viewX, viewY);
    const lw = this.editorLevel.width || ARENA_WIDTH;
    const lh = this.editorLevel.height || ARENA_HEIGHT;
    const wx = clamp(rawWorld.x, 0, lw);
    const wy = clamp(rawWorld.y, 0, lh);

    // Right-click deletes object under cursor
    if (button === 2) {
      this.deleteEditorObjectAt(wx, wy);
      return;
    }

    if (button !== 0) return;

    const sx = clamp(this.snapValue(wx), 20, lw - 20);
    const sy = clamp(this.snapValue(wy), 20, lh - 20);

    if (this.editorTool === 'select') {
      // 1. Check resize handles on currently selected object
      const handle = this.hitTestSelectedHandle(wx, wy);
      if (handle && this.editorSelected) {
        const rect = this.getSelectedRectOrZone();
        if (rect) {
          this.editorDragMode = { type: 'resize', handle, origRect: rect };
          return;
        }
      }

      // 2. Hit test all objects
      const hit = this.hitTestEditorObject(wx, wy);
      this.editorSelected = hit;
      if (hit) {
        const pos = this.getRefPosition(hit);
        this.editorDragMode = {
          type: 'move',
          startWorld: { x: wx, y: wy },
          origX: pos.x,
          origY: pos.y,
        };
      }
      this.notifyEditorMutate();
      return;
    }

    if (this.editorTool === 'wall' || this.editorTool === 'half_cover') {
      this.editorDragMode = {
        type: 'create_rect',
        kind: this.editorTool,
        startWorld: { x: sx, y: sy },
        curWorld: { x: sx, y: sy },
      };
      return;
    }

    if (this.editorTool === 'player_start') {
      this.editorLevel.playerStart = { x: sx, y: sy };
      this.editorSelected = { kind: 'player_start', id: 'player_start' };
      this.notifyEditorMutate();
      return;
    }

    if (this.editorTool === 'enemy_spawn') {
      let wave =
        (this.editorSpawnWaveId
          ? this.editorLevel.waves.find((w) => w.id === this.editorSpawnWaveId)
          : undefined) ??
        this.editorLevel.waves.find((w) => w.trigger === this.editorSpawnTrigger);
      if (!wave) {
        wave = {
          id: `wave_${this.editorSpawnTrigger}_${Date.now().toString(36)}`,
          trigger: this.editorSpawnTrigger,
          spawns: [],
        };
        this.editorLevel.waves.push(wave);
      }
      const spId = `sp_${Date.now().toString(36)}_${wave.spawns.length}`;
      wave.spawns.push({
        id: spId,
        type: this.editorSpawnType,
        x: sx,
        y: sy,
        spriteId: this.editorBrushSpriteId,
      });
      this.editorSelected = {
        kind: 'enemy_spawn',
        id: spId,
        waveId: wave.id,
        spawnIndex: wave.spawns.length - 1,
      };
      this.notifyEditorMutate();
      return;
    }

    if (this.editorTool === 'hold_zone') {
      let holdObj = this.editorLevel.objectives.find((o) => o.type === 'hold_zone');
      if (!holdObj) {
        holdObj = {
          id: `obj_hold_${Date.now().toString(36).slice(-4)}`,
          type: 'hold_zone',
          label: 'Hold the target zone',
          x: sx,
          y: sy,
          radius: 120,
          duration: 15,
          spriteId: this.editorBrushSpriteId,
        };
        this.editorLevel.objectives.push(holdObj);
      } else {
        holdObj.x = sx;
        holdObj.y = sy;
        if (this.editorBrushSpriteId) holdObj.spriteId = this.editorBrushSpriteId;
      }
      this.editorSelected = { kind: 'hold_zone', id: holdObj.id };
      this.notifyEditorMutate();
      return;
    }

    if (this.editorTool === 'extract_zone') {
      let extObj = this.editorLevel.objectives.find((o) => o.type === 'extract');
      if (!extObj) {
        extObj = createDefaultObjective('extract', lw, lh);
        extObj.x = sx;
        extObj.y = sy;
        extObj.spriteId = this.editorBrushSpriteId;
        this.editorLevel.objectives.push(extObj);
      } else {
        extObj.x = sx;
        extObj.y = sy;
        if (this.editorBrushSpriteId) extObj.spriteId = this.editorBrushSpriteId;
      }
      this.editorSelected = { kind: 'extract_zone', id: extObj.id };
      this.notifyEditorMutate();
      return;
    }

    if (
      this.editorTool === 'terminal' ||
      this.editorTool === 'collectible' ||
      this.editorTool === 'sabotage_target' ||
      this.editorTool === 'clue'
    ) {
      if (!this.editorLevel.interactables) this.editorLevel.interactables = [];
      const item = createDefaultInteractable(this.editorTool, sx, sy);
      if (this.editorBrushSpriteId) item.spriteId = this.editorBrushSpriteId;
      const objType: ObjectiveType =
        this.editorTool === 'terminal'
          ? 'interact'
          : this.editorTool === 'collectible'
          ? 'retrieve'
          : this.editorTool === 'sabotage_target'
          ? 'sabotage'
          : 'investigate';
      const objId = `obj_${objType}_${Date.now().toString(36).slice(-4)}`;
      const objLabel =
        this.editorTool === 'terminal'
          ? `Activate ${item.label}`
          : this.editorTool === 'collectible'
          ? `Retrieve ${item.label}`
          : this.editorTool === 'sabotage_target'
          ? `Destroy ${item.label}`
          : `Investigate ${item.label}`;
      item.objectiveId = objId;
      this.editorLevel.interactables.push(item);
      this.editorLevel.objectives.push({
        id: objId,
        type: objType,
        label: objLabel,
        targetCount: 1,
        targetObjectId: item.id,
      });
      this.editorSelected = { kind: 'interactable', id: item.id };
      this.notifyEditorMutate();
      return;
    }

    if (this.editorTool === 'npc') {
      if (!this.editorLevel.npcs) this.editorLevel.npcs = [];
      const npc = createDefaultNpc(this.editorNpcRole, sx, sy, lw);
      if (this.editorBrushSpriteId) npc.spriteId = this.editorBrushSpriteId;
      this.editorLevel.npcs.push(npc);
      if (npc.role !== 'ally') {
        const objType: ObjectiveType = npc.role;
        const objId = `obj_${objType}_${Date.now().toString(36).slice(-4)}`;
        const objLabel =
          npc.role === 'defend'
            ? `Defend ${npc.name}`
            : npc.role === 'escort'
            ? `Escort ${npc.name}`
            : npc.role === 'rescue'
            ? `Rescue ${npc.name}`
            : `Speak with ${npc.name}`;
        npc.objectiveId = objId;
        this.editorLevel.objectives.push({
          id: objId,
          type: objType,
          label: objLabel,
          targetNpcId: npc.id,
          ...(npc.role === 'defend' ? { duration: 20, x: npc.x, y: npc.y, radius: 140 } : {}),
          ...(npc.destX !== undefined && npc.destY !== undefined
            ? { destX: npc.destX, destY: npc.destY, destRadius: npc.destRadius ?? 100 }
            : {}),
        });
      }
      this.editorSelected = { kind: 'npc', id: npc.id };
      this.notifyEditorMutate();
    }
  }

  public onEditorMouseMove(viewX: number, viewY: number) {
    if (this.gameState !== 'EDITOR' || !this.editorDragMode) return;
    if (this.editorDragMode.type === 'pan') {
      this.editorPanX = this.editorDragMode.origPanX + (viewX - this.editorDragMode.startView.x);
      this.editorPanY = this.editorDragMode.origPanY + (viewY - this.editorDragMode.startView.y);
      return;
    }
    const rawWorld = this.viewToEditorWorld(viewX, viewY);
    const lw = this.editorLevel.width || ARENA_WIDTH;
    const lh = this.editorLevel.height || ARENA_HEIGHT;
    const wx = clamp(rawWorld.x, 0, lw);
    const wy = clamp(rawWorld.y, 0, lh);

    if (this.editorDragMode.type === 'create_rect') {
      this.editorDragMode.curWorld = {
        x: clamp(this.snapValue(wx), 0, lw),
        y: clamp(this.snapValue(wy), 0, lh),
      };
      return;
    }

    if (this.editorDragMode.type === 'move' && this.editorSelected) {
      const dx = wx - this.editorDragMode.startWorld.x;
      const dy = wy - this.editorDragMode.startWorld.y;
      const nx = clamp(this.snapValue(this.editorDragMode.origX + dx), 20, lw - 20);
      const ny = clamp(this.snapValue(this.editorDragMode.origY + dy), 20, lh - 20);
      this.setRefPosition(this.editorSelected, nx, ny);
      return;
    }

    if (this.editorDragMode.type === 'resize' && this.editorSelected) {
      const { handle, origRect } = this.editorDragMode;
      const sx = clamp(this.snapValue(wx), 0, lw);
      const sy = clamp(this.snapValue(wy), 0, lh);

      if (handle === 'radius') {
        const obj = this.editorLevel.objectives.find((o) => o.id === this.editorSelected!.id);
        if (obj) {
          const cx = obj.x ?? lw / 2;
          const cy = obj.y ?? lh / 2;
          obj.radius = clamp(Math.round(dist(cx, cy, wx, wy) / 10) * 10, 50, 260);
        }
        return;
      }

      let x = origRect.x;
      let y = origRect.y;
      let w = origRect.w;
      let h = origRect.h;
      const minSize = 20;

      if (handle === 'nw') {
        const right = origRect.x + origRect.w;
        const bottom = origRect.y + origRect.h;
        x = Math.min(sx, right - minSize);
        y = Math.min(sy, bottom - minSize);
        w = right - x;
        h = bottom - y;
      } else if (handle === 'ne') {
        const bottom = origRect.y + origRect.h;
        w = Math.max(minSize, sx - origRect.x);
        y = Math.min(sy, bottom - minSize);
        h = bottom - y;
      } else if (handle === 'sw') {
        const right = origRect.x + origRect.w;
        x = Math.min(sx, right - minSize);
        w = right - x;
        h = Math.max(minSize, sy - origRect.y);
      } else if (handle === 'se') {
        w = Math.max(minSize, sx - origRect.x);
        h = Math.max(minSize, sy - origRect.y);
      }

      const list =
        this.editorSelected.kind === 'wall' ? this.editorLevel.walls : this.editorLevel.halfCover;
      const target = list.find((item) => item.id === this.editorSelected!.id);
      if (target) {
        target.x = x;
        target.y = y;
        target.w = w;
        target.h = h;
      }
    }
  }

  public onEditorMouseUp(_viewX: number, _viewY: number, button: number) {
    if (this.gameState !== 'EDITOR' || !this.editorDragMode) return;
    if (this.editorDragMode.type === 'pan') {
      if (button === 1 || button === 0) {
        this.editorDragMode = null;
      }
      return;
    }
    if (button !== 0) return;
    if (this.editorDragMode.type === 'create_rect') {
      const { startWorld, curWorld, kind } = this.editorDragMode;
      let x = Math.min(startWorld.x, curWorld.x);
      let y = Math.min(startWorld.y, curWorld.y);
      let w = Math.abs(curWorld.x - startWorld.x);
      let h = Math.abs(curWorld.y - startWorld.y);

      if (w < 20 && h < 20) {
        // Click-to-place default size
        w = kind === 'wall' ? 80 : 120;
        h = kind === 'wall' ? 80 : 40;
        x = this.snapValue(startWorld.x - w / 2);
        y = this.snapValue(startWorld.y - h / 2);
      } else {
        w = Math.max(20, w);
        h = Math.max(20, h);
      }

      const id = `${kind === 'wall' ? 'w' : 'c'}_${Date.now().toString(36)}`;
      if (kind === 'wall') {
        this.editorLevel.walls.push({ id, x, y, w, h, spriteId: this.editorBrushSpriteId });
        this.editorSelected = { kind: 'wall', id };
      } else {
        this.editorLevel.halfCover.push({ id, x, y, w, h, spriteId: this.editorBrushSpriteId });
        this.editorSelected = { kind: 'half_cover', id };
      }
    }
    this.editorDragMode = null;
    this.notifyEditorMutate();
  }

  private deleteEditorObjectAt(wx: number, wy: number) {
    const hit = this.hitTestEditorObject(wx, wy);
    if (!hit || hit.kind === 'player_start') return;
    this.editorSelected = hit;
    this.deleteSelectedEditorObject();
  }

  private hitTestEditorObject(wx: number, wy: number): EditorSelectedRef | null {
    // Player Start
    if (dist(wx, wy, this.editorLevel.playerStart.x, this.editorLevel.playerStart.y) <= 24) {
      return { kind: 'player_start', id: 'player_start' };
    }

    // NPCs
    for (let i = (this.editorLevel.npcs ?? []).length - 1; i >= 0; i--) {
      const npc = this.editorLevel.npcs![i];
      if (dist(wx, wy, npc.x, npc.y) <= 24) {
        return { kind: 'npc', id: npc.id };
      }
    }

    // Interactables
    for (let i = (this.editorLevel.interactables ?? []).length - 1; i >= 0; i--) {
      const item = this.editorLevel.interactables![i];
      if (dist(wx, wy, item.x, item.y) <= 26) {
        return { kind: 'interactable', id: item.id };
      }
    }

    // Enemy spawns
    for (const wave of this.editorLevel.waves) {
      for (let i = wave.spawns.length - 1; i >= 0; i--) {
        const sp = wave.spawns[i];
        if (dist(wx, wy, sp.x, sp.y) <= 22) {
          return {
            kind: 'enemy_spawn',
            id: sp.id ?? `${wave.id}_${i}`,
            waveId: wave.id,
            spawnIndex: i,
          };
        }
      }
    }

    // Half-Cover (reverse order for topmost)
    for (let i = this.editorLevel.halfCover.length - 1; i >= 0; i--) {
      const c = this.editorLevel.halfCover[i];
      if (wx >= c.x && wx <= c.x + c.w && wy >= c.y && wy <= c.y + c.h) {
        return { kind: 'half_cover', id: c.id };
      }
    }

    // Walls
    for (let i = this.editorLevel.walls.length - 1; i >= 0; i--) {
      const w = this.editorLevel.walls[i];
      if (wx >= w.x && wx <= w.x + w.w && wy >= w.y && wy <= w.y + w.h) {
        return { kind: 'wall', id: w.id };
      }
    }

    // Objective Zones (hold_zone, extract, reach, defend, investigate, boss_encounter)
    for (const obj of this.editorLevel.objectives) {
      if (
        obj.type === 'hold_zone' ||
        obj.type === 'extract' ||
        obj.type === 'reach' ||
        obj.type === 'defend' ||
        obj.type === 'investigate' ||
        obj.type === 'boss_encounter'
      ) {
        const zx = obj.x ?? 0;
        const zy = obj.y ?? 0;
        const zr = obj.type === 'boss_encounter' ? 32 : obj.radius ?? 90;
        if (dist(wx, wy, zx, zy) <= zr) {
          return {
            kind: obj.type === 'hold_zone' ? 'hold_zone' : obj.type === 'extract' ? 'extract_zone' : 'objective_zone',
            id: obj.id,
          };
        }
      }
    }

    return null;
  }

  private getSelectedRectOrZone(): { x: number; y: number; w: number; h: number } | null {
    if (!this.editorSelected) return null;
    if (this.editorSelected.kind === 'wall') {
      return this.editorLevel.walls.find((w) => w.id === this.editorSelected!.id) ?? null;
    }
    if (this.editorSelected.kind === 'half_cover') {
      return this.editorLevel.halfCover.find((c) => c.id === this.editorSelected!.id) ?? null;
    }
    if (
      this.editorSelected.kind === 'hold_zone' ||
      this.editorSelected.kind === 'extract_zone' ||
      this.editorSelected.kind === 'objective_zone'
    ) {
      const obj = this.editorLevel.objectives.find((o) => o.id === this.editorSelected!.id);
      if (obj) {
        return { x: obj.x ?? 0, y: obj.y ?? 0, w: obj.radius ?? 90, h: obj.radius ?? 90 };
      }
    }
    return null;
  }

  private hitTestSelectedHandle(wx: number, wy: number): ResizeHandle | null {
    if (!this.editorSelected) return null;
    const hr = 14;
    if (this.editorSelected.kind === 'wall' || this.editorSelected.kind === 'half_cover') {
      const r = this.getSelectedRectOrZone();
      if (!r) return null;
      if (dist(wx, wy, r.x, r.y) <= hr) return 'nw';
      if (dist(wx, wy, r.x + r.w, r.y) <= hr) return 'ne';
      if (dist(wx, wy, r.x, r.y + r.h) <= hr) return 'sw';
      if (dist(wx, wy, r.x + r.w, r.y + r.h) <= hr) return 'se';
    } else if (
      this.editorSelected.kind === 'hold_zone' ||
      this.editorSelected.kind === 'extract_zone' ||
      this.editorSelected.kind === 'objective_zone'
    ) {
      const obj = this.editorLevel.objectives.find((o) => o.id === this.editorSelected!.id);
      if (obj && obj.type !== 'boss_encounter') {
        const rx = (obj.x ?? 0) + (obj.radius ?? 90);
        const ry = obj.y ?? 0;
        if (dist(wx, wy, rx, ry) <= hr + 4) return 'radius';
      }
    }
    return null;
  }

  private getRefPosition(ref: EditorSelectedRef): Vec2 {
    if (ref.kind === 'player_start') return { ...this.editorLevel.playerStart };
    if (ref.kind === 'wall') {
      const w = this.editorLevel.walls.find((x) => x.id === ref.id);
      return w ? { x: w.x, y: w.y } : { x: 0, y: 0 };
    }
    if (ref.kind === 'half_cover') {
      const c = this.editorLevel.halfCover.find((x) => x.id === ref.id);
      return c ? { x: c.x, y: c.y } : { x: 0, y: 0 };
    }
    if (ref.kind === 'interactable') {
      const item = (this.editorLevel.interactables ?? []).find((x) => x.id === ref.id);
      return item ? { x: item.x, y: item.y } : { x: 0, y: 0 };
    }
    if (ref.kind === 'npc') {
      const npc = (this.editorLevel.npcs ?? []).find((x) => x.id === ref.id);
      return npc ? { x: npc.x, y: npc.y } : { x: 0, y: 0 };
    }
    if (ref.kind === 'enemy_spawn' && ref.waveId !== undefined && ref.spawnIndex !== undefined) {
      const w = this.editorLevel.waves.find((wv) => wv.id === ref.waveId);
      const sp = w?.spawns[ref.spawnIndex];
      return sp ? { x: sp.x, y: sp.y } : { x: 0, y: 0 };
    }
    if (ref.kind === 'hold_zone' || ref.kind === 'extract_zone' || ref.kind === 'objective_zone') {
      const obj = this.editorLevel.objectives.find((o) => o.id === ref.id);
      return obj ? { x: obj.x ?? 0, y: obj.y ?? 0 } : { x: 0, y: 0 };
    }
    return { x: 0, y: 0 };
  }

  private setRefPosition(ref: EditorSelectedRef, nx: number, ny: number) {
    const lw = this.editorLevel.width || ARENA_WIDTH;
    const lh = this.editorLevel.height || ARENA_HEIGHT;
    if (ref.kind === 'player_start') {
      this.editorLevel.playerStart.x = nx;
      this.editorLevel.playerStart.y = ny;
    } else if (ref.kind === 'wall') {
      const w = this.editorLevel.walls.find((x) => x.id === ref.id);
      if (w) {
        w.x = clamp(nx, 0, lw - w.w);
        w.y = clamp(ny, 0, lh - w.h);
      }
    } else if (ref.kind === 'half_cover') {
      const c = this.editorLevel.halfCover.find((x) => x.id === ref.id);
      if (c) {
        c.x = clamp(nx, 0, lw - c.w);
        c.y = clamp(ny, 0, lh - c.h);
      }
    } else if (ref.kind === 'interactable') {
      const item = (this.editorLevel.interactables ?? []).find((x) => x.id === ref.id);
      if (item) {
        item.x = nx;
        item.y = ny;
      }
    } else if (ref.kind === 'npc') {
      const npc = (this.editorLevel.npcs ?? []).find((x) => x.id === ref.id);
      if (npc) {
        npc.x = nx;
        npc.y = ny;
      }
    } else if (ref.kind === 'enemy_spawn' && ref.waveId !== undefined && ref.spawnIndex !== undefined) {
      const w = this.editorLevel.waves.find((wv) => wv.id === ref.waveId);
      const sp = w?.spawns[ref.spawnIndex];
      if (sp) {
        sp.x = nx;
        sp.y = ny;
      }
    } else if (ref.kind === 'hold_zone' || ref.kind === 'extract_zone' || ref.kind === 'objective_zone') {
      const obj = this.editorLevel.objectives.find((o) => o.id === ref.id);
      if (obj) {
        obj.x = nx;
        obj.y = ny;
      }
    }
  }

  // ============================================================================
  // HELPERS & HUD SNAPSHOT
  // ============================================================================

  private spawnBurst(x: number, y: number, color: string, count: number, maxSpeed: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = maxSpeed * (0.25 + Math.random() * 0.75);
      const life = 0.22 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 1.8 + Math.random() * 2.8,
        color,
        alpha: 1,
        life,
        maxLife: life,
        drag: 0.92,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1) {
    this.floatingTexts.push({
      x,
      y,
      vy: -36,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
      scale,
    });
  }

  public getHudSnapshot(): HudSnapshot {
    const p = this.player;
    const w0 = this.weaponLoadout[0] ? WEAPON_BY_ID[this.weaponLoadout[0]] : null;
    const w1 = this.weaponLoadout[1] ? WEAPON_BY_ID[this.weaponLoadout[1]] : null;
    const currentObj = this.activeLevel.objectives[this.objectiveIndex] ?? null;

    let objectiveProgress = 0;
    let objectiveTarget = 0;
    let objectiveUnit: HudSnapshot['objectiveUnit'] = 'none';

    if (currentObj) {
      if (currentObj.type === 'hold_zone' || currentObj.type === 'survive' || currentObj.type === 'defend') {
        objectiveProgress = this.holdZoneProgress;
        objectiveTarget = currentObj.duration ?? (currentObj.type === 'hold_zone' ? 15 : 20);
        objectiveUnit = 'time';
      } else if (currentObj.type === 'interact' || currentObj.type === 'retrieve' || currentObj.type === 'sabotage' || currentObj.type === 'investigate') {
        const kind: InteractableKind =
          currentObj.type === 'interact'
            ? 'terminal'
            : currentObj.type === 'retrieve'
            ? 'collectible'
            : currentObj.type === 'sabotage'
            ? 'sabotage_target'
            : 'clue';
        const list = this.getMatchingInteractables(currentObj, kind);
        objectiveProgress = list.filter((i) => i.completed).length;
        objectiveTarget = currentObj.targetCount ?? Math.max(1, list.length);
        objectiveUnit = 'count';
      } else if (currentObj.type === 'eliminate' && (currentObj.targetCount ?? 0) > 0) {
        objectiveProgress = Math.min(currentObj.targetCount ?? 0, this.kills - this.objectiveKillsStart);
        objectiveTarget = currentObj.targetCount ?? 0;
        objectiveUnit = 'count';
      } else if (currentObj.type === 'boss_encounter') {
        const boss = this.enemies.find((e) => e.id === this.activeBossId || e.isBoss);
        if (boss) {
          objectiveProgress = Math.ceil(boss.hp + boss.shield + boss.armor);
          objectiveTarget = Math.ceil(boss.maxHp + boss.maxShield + boss.maxArmor);
          objectiveUnit = 'hp';
        }
      }
    }

    const visibleActiveDialogue: DialogueLine | null = this.activeDialogue
      ? {
          ...this.activeDialogue,
          choices: this.activeDialogue.choices
            ? this.activeDialogue.choices.filter((c) => this.evaluateRequiredFlags(c.requiredFlag))
            : undefined,
        }
      : null;

    let dialogueRemaining = this.dialogueEventQueue.reduce((sum, seq) => sum + seq.length, 0);
    if (
      visibleActiveDialogue &&
      !this.activeSequenceBranched &&
      !visibleActiveDialogue.nextNodeId &&
      (!visibleActiveDialogue.choices || visibleActiveDialogue.choices.length === 0)
    ) {
      for (let i = this.activeSequenceCursor + 1; i < this.activeSequence.length; i++) {
        if (this.evaluateRequiredFlags(this.activeSequence[i].requiredFlag)) {
          dialogueRemaining += 1;
        }
      }
    }

    return {
      gameState: this.gameState,
      levelIndex: this.levelIndex,
      levelId: this.activeLevel.id,
      levelTitle: this.activeLevel.title,
      briefingText: this.activeLevel.briefingText,
      hasNextLevel: !this.isTestingCustomLevel && this.levelIndex + 1 < getLevels().length,
      objectiveType: currentObj ? currentObj.type : null,
      objectiveLabel: currentObj ? currentObj.label : 'Mission Complete',
      objectiveProgress,
      objectiveTarget,
      objectiveUnit,
      insideZone: this.insideZone,
      nearbyInteractLabel: this.nearbyInteractTarget ? this.nearbyInteractTarget.label : null,
      nearbyInteractProgress: this.nearbyInteractTarget ? this.nearbyInteractTarget.progress : 0,
      activeDialogue: visibleActiveDialogue,
      dialogueRemaining,
      activeChoicePrompt: this.activeChoicePrompt,
      storyFlags: { ...this.storyFlags },
      failReason: this.failReason,
      wave: this.wave,
      waveState: this.waveState,
      waveTimer: this.waveTimer,
      enemiesRemaining: this.enemies.length + this.spawnQueue.length,
      score: this.score,
      kills: this.kills,
      combos: this.combos,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      shield: Math.ceil(p.shield),
      maxShield: p.maxShield,
      crouching: p.crouching,
      inCover: p.inCover,
      dashCooldown: p.dashCooldown,
      dashMaxCooldown: p.dashMaxCooldown,
      weaponLoadout: [...this.weaponLoadout],
      weaponAmmo: [p.weaponAmmo[0], p.weaponAmmo[1]],
      weaponMaxAmmo: [w0 ? w0.clipSize : 0, w1 ? w1.clipSize : 0],
      weaponReloadTimers: [p.weaponReloadTimers[0], p.weaponReloadTimers[1]],
      weaponReloadDurations: [w0 ? w0.reloadTime : 1, w1 ? w1.reloadTime : 1],
      activeWeaponSlot: p.activeWeaponSlot,
      loadout: [...this.loadout],
      slotCooldowns: [
        this.loadout[0] ? p.abilityCooldowns[this.loadout[0]] : 0,
        this.loadout[1] ? p.abilityCooldowns[this.loadout[1]] : 0,
        this.loadout[2] ? p.abilityCooldowns[this.loadout[2]] : 0,
      ],
      grenades: p.grenades,
      maxGrenades: p.maxGrenades,
      cloakTimer: p.cloakTimer,
      adrenalineTimer: p.adrenalineTimer,
      droneTimer: this.drone ? this.drone.life : 0,
      activeWeapon: p.activeWeapon,
      comboBannerTimer: this.comboBannerTimer,
    };
  }

  // ============================================================================
  // RENDERING (WITH ASSET TEXTURE SUPPORT + GEOMETRIC FALLBACKS)
  // ============================================================================

  private hasPointLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return true;
    const ux = dx / len;
    const uy = dy / len;
    for (const wall of this.activeWalls) {
      const t = rayIntersectsRect(x1, y1, ux, uy, wall);
      if (t !== null && t < len - 1) {
        return false;
      }
    }
    return true;
  }

  private hasEntityLineOfSight(x: number, y: number, radius: number): boolean {
    const px = this.player.x;
    const py = this.player.y;
    if (this.hasPointLineOfSight(px, py, x, y)) return true;
    const r = radius * 0.72;
    if (r <= 2) return false;
    return (
      this.hasPointLineOfSight(px, py, x + r, y) ||
      this.hasPointLineOfSight(px, py, x - r, y) ||
      this.hasPointLineOfSight(px, py, x, y + r) ||
      this.hasPointLineOfSight(px, py, x, y - r)
    );
  }

  private computeVisibilityPolygon(lw: number, lh: number): {
    points: Vec2[];
    visibleWallIds: Set<string>;
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
  } {
    const px = this.player.x;
    const py = this.player.y;
    const viewW = this.viewportWidth / this.camera.zoom;
    const viewH = this.viewportHeight / this.camera.zoom;
    const pad = 80;

    const minX = Math.max(0, Math.min(px - 20, this.camera.x - pad));
    const minY = Math.max(0, Math.min(py - 20, this.camera.y - pad));
    const maxX = Math.min(lw, Math.max(px + 20, this.camera.x + viewW + pad));
    const maxY = Math.min(lh, Math.max(py + 20, this.camera.y + viewH + pad));

    const nearbyWalls = this.activeWalls.filter(
      (w) => w.x < maxX && w.x + w.w > minX && w.y < maxY && w.y + w.h > minY
    );

    const angles: number[] = [];
    const sweepCount = 72;
    for (let i = 0; i < sweepCount; i++) {
      angles.push(-Math.PI + (i / sweepCount) * Math.PI * 2);
    }

    const boundCorners: Vec2[] = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ];
    for (const c of boundCorners) {
      angles.push(normalizeAngleRad(Math.atan2(c.y - py, c.x - px)));
    }

    for (const w of nearbyWalls) {
      const corners = [
        { x: w.x, y: w.y },
        { x: w.x + w.w, y: w.y },
        { x: w.x, y: w.y + w.h },
        { x: w.x + w.w, y: w.y + w.h },
      ];
      for (const c of corners) {
        const a = Math.atan2(c.y - py, c.x - px);
        angles.push(normalizeAngleRad(a - 0.0005), normalizeAngleRad(a), normalizeAngleRad(a + 0.0005));
      }
    }

    angles.sort((a, b) => a - b);

    const points: Vec2[] = [];
    const visibleWallIds = new Set<string>();

    for (const ang of angles) {
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let bestT = Infinity;

      if (dx > 1e-8) bestT = Math.min(bestT, (maxX - px) / dx);
      else if (dx < -1e-8) bestT = Math.min(bestT, (minX - px) / dx);
      if (dy > 1e-8) bestT = Math.min(bestT, (maxY - py) / dy);
      else if (dy < -1e-8) bestT = Math.min(bestT, (minY - py) / dy);

      let hitWallId: string | null = null;
      for (const w of nearbyWalls) {
        const t = rayIntersectsRect(px, py, dx, dy, w);
        if (t !== null && t < bestT) {
          bestT = t;
          hitWallId = w.id;
        }
      }

      if (hitWallId) {
        visibleWallIds.add(hitWallId);
      }
      if (Number.isFinite(bestT)) {
        points.push({ x: px + dx * bestT, y: py + dy * bestT });
      }
    }

    return {
      points,
      visibleWallIds,
      bounds: { minX, minY, maxX, maxY },
    };
  }

  public render(ctx: CanvasRenderingContext2D, input: InputState) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);

    if (this.gameState === 'EDITOR') {
      this.renderEditor(ctx, input);
      return;
    }

    const lw = this.arenaWidth;
    const lh = this.arenaHeight;

    ctx.save();
    if (this.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * this.screenShake * 1.4;
      const sy = (Math.random() - 0.5) * this.screenShake * 1.4;
      ctx.translate(sx, sy);
    }
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    const useLineOfSight =
      this.gameState !== 'MAIN_MENU' &&
      this.gameState !== 'TITLE_MENU' &&
      this.gameState !== 'BRIEFING';

    if (!useLineOfSight) {
      this.renderFloor(ctx, lw, lh, false, this.activeLevel.floorSpriteId);
      this.renderObjectiveZones(ctx);
      this.renderInteractables(ctx);
      this.renderSingularities(ctx);
      this.renderHalfCover(ctx, this.activeHalfCover, this.activeLevel.halfCoverSpriteId);
      this.renderWalls(ctx, this.activeWalls, this.activeLevel.wallSpriteId);
      this.renderShockwaves(ctx);
      this.renderMeleeSlashes(ctx);
      this.renderCombatDrone(ctx);
      this.renderNpcs(ctx);
      this.renderPlayer(ctx);
      this.renderEnemies(ctx);
      this.renderProjectiles(ctx);
      this.renderGrenades(ctx);
      this.renderLightning(ctx);
      this.renderParticles(ctx);
      this.renderFloatingTexts(ctx);
    } else {
      const { points: visPts, visibleWallIds, bounds } = this.computeVisibilityPolygon(lw, lh);

      this.renderFloor(ctx, lw, lh, false, this.activeLevel.floorSpriteId);
      this.renderHalfCover(ctx, this.activeHalfCover, this.activeLevel.halfCoverSpriteId);

      if (visPts.length >= 3) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(visPts[0].x, visPts[0].y);
        for (let i = 1; i < visPts.length; i++) {
          ctx.lineTo(visPts[i].x, visPts[i].y);
        }
        ctx.closePath();
        ctx.clip();

        this.renderObjectiveZones(ctx);
        this.renderInteractables(ctx);
        this.renderSingularities(ctx);
        this.renderShockwaves(ctx);
        this.renderMeleeSlashes(ctx);
        this.renderCombatDrone(ctx);
        this.renderNpcs(ctx);
        this.renderEnemies(ctx);
        this.renderProjectiles(ctx);
        this.renderGrenades(ctx);
        this.renderLightning(ctx);
        this.renderParticles(ctx);
        this.renderFloatingTexts(ctx);
        ctx.restore();

        // Fog-of-war darkness mask over all out-of-sight areas
        ctx.save();
        ctx.fillStyle = 'rgba(4, 8, 15, 0.92)';
        ctx.beginPath();
        ctx.rect(
          bounds.minX - 40,
          bounds.minY - 40,
          bounds.maxX - bounds.minX + 80,
          bounds.maxY - bounds.minY + 80
        );
        ctx.moveTo(visPts[0].x, visPts[0].y);
        for (let i = 1; i < visPts.length; i++) {
          ctx.lineTo(visPts[i].x, visPts[i].y);
        }
        ctx.closePath();
        ctx.fill('evenodd');
        ctx.restore();
      }

      const visibleWalls = this.activeWalls.filter((w) => visibleWallIds.has(w.id));
      this.renderWalls(ctx, visibleWalls, this.activeLevel.wallSpriteId);
      this.renderPlayer(ctx);
    }

    ctx.restore();

    if (this.gameState === 'PLAYING') {
      this.renderOffscreenIndicators(ctx);

      if (this.player.adrenalineTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, this.viewportWidth - 8, this.viewportHeight - 8);
        ctx.restore();
      }

      this.renderReticle(ctx, input.mouseX, input.mouseY);
    }
  }

  private renderFloor(
    ctx: CanvasRenderingContext2D,
    lw: number,
    lh: number,
    showSnapGrid: boolean,
    floorSpriteId?: string
  ) {
    const floorPattern = getFloorPatternForSpriteId(ctx, floorSpriteId);
    if (floorPattern) {
      ctx.fillStyle = floorPattern;
      ctx.fillRect(0, 0, lw, lh);
    } else {
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, lw, lh);

      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      const gridSize = 60;
      ctx.beginPath();
      for (let x = gridSize; x < lw; x += gridSize) {
        ctx.moveTo(x, 12);
        ctx.lineTo(x, lh - 12);
      }
      for (let y = gridSize; y < lh; y += gridSize) {
        ctx.moveTo(12, y);
        ctx.lineTo(lw - 12, y);
      }
      ctx.stroke();
    }

    if (showSnapGrid && this.editorSnapGrid) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = this.editorGridSize; x < lw; x += this.editorGridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, lh);
      }
      for (let y = this.editorGridSize; y < lh; y += this.editorGridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(lw, y);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = COLORS.wallBorder;
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, lw - 12, lh - 12);
  }

  private renderWalls(ctx: CanvasRenderingContext2D, walls: WallBlock[], defaultWallSpriteId?: string) {
    for (const w of walls) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(w.x + 6, w.y + 7, w.w, w.h);

      const drewCustom =
        drawLibrarySprite(ctx, w.spriteId || defaultWallSpriteId, w.x, w.y, w.w, w.h, this.timeElapsed) ||
        drawSpriteAsset(ctx, 'wall', w.x, w.y, w.w, w.h, this.timeElapsed);

      if (!drewCustom) {
        ctx.fillStyle = COLORS.wallFill;
        ctx.fillRect(w.x, w.y, w.w, w.h);

        ctx.fillStyle = COLORS.wallTop;
        ctx.fillRect(w.x + 4, w.y + 4, Math.max(0, w.w - 8), Math.max(0, w.h - 8));

        ctx.strokeStyle = COLORS.wallStroke;
        ctx.lineWidth = 2;
        ctx.strokeRect(w.x, w.y, w.w, w.h);
      }
    }
  }

  private renderHalfCover(
    ctx: CanvasRenderingContext2D,
    covers: CoverBlock[],
    defaultCoverSpriteId?: string
  ) {
    for (const c of covers) {
      const isPlayerCover = this.gameState !== 'EDITOR' && this.player.coverBlockId === c.id;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(c.x + 4, c.y + 5, c.w, c.h);

      const drewCustom =
        drawLibrarySprite(ctx, c.spriteId || defaultCoverSpriteId, c.x, c.y, c.w, c.h, this.timeElapsed) ||
        drawSpriteAsset(ctx, 'cover', c.x, c.y, c.w, c.h, this.timeElapsed);

      if (!drewCustom) {
        ctx.fillStyle = COLORS.coverFill;
        ctx.fillRect(c.x, c.y, c.w, c.h);

        ctx.fillStyle = COLORS.coverTop;
        ctx.fillRect(c.x + 4, c.y + 4, Math.max(0, c.w - 8), Math.max(0, c.h - 8));

        ctx.strokeStyle = isPlayerCover ? '#38BDF8' : COLORS.coverStroke;
        ctx.lineWidth = isPlayerCover ? 2 : 1.5;
        ctx.strokeRect(c.x, c.y, c.w, c.h);
      }
    }
  }

  private renderObjectiveZones(ctx: CanvasRenderingContext2D) {
    this.activeLevel.objectives.forEach((obj, idx) => {
      const isActive = idx === this.objectiveIndex;
      const isCompleted = idx < this.objectiveIndex;
      if (isCompleted) return;

      if (obj.type === 'escort' || obj.type === 'rescue') {
        if (obj.destX !== undefined && obj.destY !== undefined) {
          const zx = obj.destX;
          const zy = obj.destY;
          const zr = obj.destRadius ?? 100;
          ctx.save();
          ctx.fillStyle = isActive ? 'rgba(52, 211, 153, 0.12)' : 'rgba(100, 116, 139, 0.06)';
          ctx.strokeStyle = isActive ? '#34D399' : '#64748B';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(zx, zy, zr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = isActive ? '#6EE7B7' : '#94A3B8';
          ctx.fillText(obj.type === 'rescue' ? 'RESCUE EXTRACT' : 'ESCORT DESTINATION', zx, zy - zr - 10);
          ctx.restore();
        }
        return;
      }

      if (
        obj.type !== 'hold_zone' &&
        obj.type !== 'extract' &&
        obj.type !== 'reach' &&
        obj.type !== 'defend' &&
        obj.type !== 'investigate'
      ) {
        return;
      }

      const zx = obj.x ?? 0;
      const zy = obj.y ?? 0;
      const zr = obj.radius ?? 90;

      ctx.save();
      if (!drawLibrarySprite(ctx, obj.spriteId, zx - zr, zy - zr, zr * 2, zr * 2, this.timeElapsed)) {
        drawSpriteAsset(ctx, 'objective_zone', zx - zr, zy - zr, zr * 2, zr * 2, this.timeElapsed);
      }

      if (obj.type === 'hold_zone' || obj.type === 'defend') {
        const dur = obj.duration ?? (obj.type === 'hold_zone' ? 15 : 20);
        const pct = clamp(this.holdZoneProgress / dur, 0, 1);
        const zoneColor = obj.type === 'defend' ? '#FBBF24' : '#38BDF8';

        ctx.fillStyle = this.insideZone ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.06)';
        ctx.beginPath();
        ctx.arc(zx, zy, zr, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = this.insideZone ? zoneColor : 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(zx, zy, zr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (pct > 0) {
          ctx.strokeStyle = zoneColor;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(zx, zy, zr - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.stroke();
        }

        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = obj.type === 'defend' ? '#FDE68A' : '#7DD3FC';
        ctx.fillText(
          `${obj.type === 'defend' ? 'DEFEND' : 'HOLD ZONE'} · ${this.holdZoneProgress.toFixed(1)}s / ${dur}s`,
          zx,
          zy - zr - 10
        );
      } else {
        const activeColor =
          obj.type === 'investigate' ? '#A78BFA' : obj.type === 'reach' ? '#38BDF8' : '#34D399';
        ctx.fillStyle = isActive ? 'rgba(52, 211, 153, 0.12)' : 'rgba(100, 116, 139, 0.06)';
        ctx.beginPath();
        ctx.arc(zx, zy, zr, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isActive ? activeColor : '#64748B';
        ctx.lineWidth = isActive ? 2.5 : 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(zx, zy, zr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isActive) {
          const pulse = (Math.sin(this.timeElapsed * 4) + 1) * 0.5;
          ctx.strokeStyle = activeColor;
          ctx.globalAlpha = 0.25 + pulse * 0.4;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(zx, zy, zr * (0.55 + pulse * 0.25), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isActive ? activeColor : '#94A3B8';
        const tag =
          obj.type === 'investigate'
            ? 'SEARCH AREA'
            : obj.type === 'reach'
            ? isActive
              ? 'WAYPOINT'
              : 'WAYPOINT (LOCKED)'
            : isActive
            ? 'EXTRACTION ZONE'
            : 'EXTRACT (LOCKED)';
        ctx.fillText(tag, zx, zy - zr - 10);
      }
      ctx.restore();
    });
  }

  private renderInteractables(ctx: CanvasRenderingContext2D) {
    for (const item of this.interactables) {
      if (item.completed) continue;
      ctx.save();
      ctx.translate(item.x, item.y);

      const spriteKey: ImageAssetKey = item.kind;
      const drawn =
        drawLibrarySprite(ctx, item.spriteId, -20, -20, 40, 40, this.timeElapsed) ||
        drawSpriteAsset(ctx, spriteKey, -20, -20, 40, 40, this.timeElapsed);

      if (!drawn) {
        if (item.kind === 'terminal') {
          ctx.fillStyle = '#0F172A';
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.5;
          ctx.fillRect(-14, -14, 28, 28);
          ctx.strokeRect(-14, -14, 28, 28);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(-8, -8, 16, 10);
        } else if (item.kind === 'collectible') {
          const bob = Math.sin(this.timeElapsed * 4) * 3;
          ctx.translate(0, bob);
          ctx.fillStyle = '#22D3EE';
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -13);
          ctx.lineTo(13, 0);
          ctx.lineTo(0, 13);
          ctx.lineTo(-13, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (item.kind === 'sabotage_target') {
          ctx.fillStyle = item.hitFlash > 0 ? '#FFFFFF' : '#78350F';
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.5;
          ctx.fillRect(-16, -16, 32, 32);
          ctx.strokeRect(-16, -16, 32, 32);
          ctx.fillStyle = '#FB923C';
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(167, 139, 250, 0.2)';
          ctx.strokeStyle = '#A78BFA';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = '700 14px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#DDD6FE';
          ctx.fillText('?', 0, 5);
        }
      }

      if (item.kind === 'sabotage_target') {
        const bw = 38;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(-bw / 2 - 1, -28, bw + 2, 6);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-bw / 2, -27, bw * clamp(item.hp / item.maxHp, 0, 1), 4);
      }

      if (item.progress > 0 && item.interactDuration > 0) {
        const pct = clamp(item.progress / item.interactDuration, 0, 1);
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(item.label, 0, 28);

      if (this.nearbyInteractTarget?.kind === 'interactable' && this.nearbyInteractTarget.id === item.id) {
        ctx.fillStyle = '#34D399';
        ctx.fillText('[G] INTERACT', 0, -34);
      }

      ctx.restore();
    }
  }

  private renderNpcs(ctx: CanvasRenderingContext2D) {
    for (const npc of this.npcs) {
      if (npc.hp <= 0) continue;
      ctx.save();
      ctx.translate(npc.x, npc.y);

      const roleColor =
        npc.role === 'rescue'
          ? npc.freed
            ? '#34D399'
            : '#FBBF24'
          : npc.role === 'dialogue'
          ? '#A78BFA'
          : '#38BDF8';

      ctx.save();
      ctx.rotate(npc.aimAngle);
      const drewNpc =
        drawLibrarySprite(ctx, npc.spriteId, -20, -20, 40, 40, this.timeElapsed) ||
        drawSpriteAsset(ctx, 'npc', -20, -20, 40, 40, this.timeElapsed);
      if (!drewNpc) {
        ctx.fillStyle = npc.hitFlash > 0 ? '#FFFFFF' : '#0F172A';
        ctx.strokeStyle = roleColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, npc.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = roleColor;
        ctx.fillRect(4, -3, 12, 6);
      }
      ctx.restore();

      // NPC Health bar
      const bw = 38;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(-bw / 2 - 1, -npc.radius - 12, bw + 2, 6);
      ctx.fillStyle = '#34D399';
      ctx.fillRect(-bw / 2, -npc.radius - 11, bw * clamp(npc.hp / npc.maxHp, 0, 1), 4);

      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = roleColor;
      ctx.fillText(npc.name, 0, npc.radius + 16);

      if (this.nearbyInteractTarget?.kind === 'npc' && this.nearbyInteractTarget.id === npc.id) {
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(npc.role === 'rescue' && !npc.freed ? '[G] FREE' : '[G] TALK', 0, -npc.radius - 18);
      }

      ctx.restore();
    }
  }

  private renderEditor(ctx: CanvasRenderingContext2D, input: InputState) {
    const t = this.getEditorTransform();

    ctx.save();
    ctx.translate(t.offsetX, t.offsetY);
    ctx.scale(t.zoom, t.zoom);

    this.renderFloor(ctx, t.lw, t.lh, true, this.editorLevel.floorSpriteId);
    this.renderHalfCover(ctx, this.editorLevel.halfCover, this.editorLevel.halfCoverSpriteId);
    this.renderWalls(ctx, this.editorLevel.walls, this.editorLevel.wallSpriteId);

    // Objective zones
    for (const obj of this.editorLevel.objectives) {
      if (obj.type === 'hold_zone' || obj.type === 'defend') {
        const zx = obj.x ?? t.lw / 2;
        const zy = obj.y ?? t.lh / 2;
        const zr = obj.radius ?? 120;
        const color = obj.type === 'defend' ? '#FBBF24' : '#38BDF8';
        drawLibrarySprite(ctx, obj.spriteId, zx - zr, zy - zr, zr * 2, zr * 2, this.timeElapsed);
        ctx.fillStyle = obj.type === 'defend' ? 'rgba(251, 191, 36, 0.12)' : 'rgba(56, 189, 248, 0.14)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(zx, zy, zr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = color;
        ctx.fillText(`${obj.type.toUpperCase()} (${zr}px)`, zx, zy + 6);
      } else if (obj.type === 'extract' || obj.type === 'reach' || obj.type === 'investigate') {
        const zx = obj.x ?? t.lw - 180;
        const zy = obj.y ?? 200;
        const zr = obj.radius ?? 90;
        const color = obj.type === 'investigate' ? '#A78BFA' : obj.type === 'reach' ? '#38BDF8' : '#34D399';
        drawLibrarySprite(ctx, obj.spriteId, zx - zr, zy - zr, zr * 2, zr * 2, this.timeElapsed);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(zx, zy, zr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = color;
        ctx.fillText(`${obj.type.toUpperCase()} (${zr}px)`, zx, zy + 6);
      } else if (obj.type === 'boss_encounter' && obj.x !== undefined && obj.y !== undefined) {
        if (!drawLibrarySprite(ctx, obj.spriteId, obj.x - 24, obj.y - 24, 48, 48, this.timeElapsed)) {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(obj.x, obj.y, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FCA5A5';
        ctx.fillText(`BOSS: ${obj.bossName || 'Boss'}`, obj.x, obj.y - 32);
      }
    }

    // Interactables in editor
    for (const item of this.editorLevel.interactables ?? []) {
      ctx.save();
      ctx.translate(item.x, item.y);
      const drewItem =
        drawLibrarySprite(ctx, item.spriteId, -18, -18, 36, 36, this.timeElapsed) ||
        drawSpriteAsset(ctx, item.kind, -18, -18, 36, 36, this.timeElapsed);
      if (!drewItem) {
        ctx.fillStyle =
          item.kind === 'terminal'
            ? '#0284C7'
            : item.kind === 'collectible'
            ? '#0891B2'
            : item.kind === 'sabotage_target'
            ? '#B45309'
            : '#6D28D9';
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(`${item.kind.toUpperCase()}: ${item.label}`, 0, -22);
      ctx.restore();
    }

    // NPCs in editor
    for (const npc of this.editorLevel.npcs ?? []) {
      if ((npc.role === 'escort' || npc.role === 'rescue') && npc.destX !== undefined && npc.destY !== undefined) {
        ctx.save();
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(npc.x, npc.y);
        ctx.lineTo(npc.destX, npc.destY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(npc.destX, npc.destY, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#5EEAD4';
        ctx.fillText('NPC DEST', npc.destX, npc.destY - 26);
        ctx.restore();
      }
      ctx.save();
      ctx.translate(npc.x, npc.y);
      const drewNpc =
        drawLibrarySprite(ctx, npc.spriteId, -18, -18, 36, 36, this.timeElapsed) ||
        drawSpriteAsset(ctx, 'npc', -18, -18, 36, 36, this.timeElapsed);
      if (!drewNpc) {
        ctx.fillStyle = '#0F766E';
        ctx.strokeStyle = '#5EEAD4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#5EEAD4';
      ctx.fillText(`NPC (${npc.role}): ${npc.name}`, 0, -24);
      ctx.restore();
    }

    // Enemy spawn points
    for (const wave of this.editorLevel.waves) {
      for (const sp of wave.spawns) {
        const arch = ENEMY_ARCHETYPES[sp.type];
        ctx.save();
        ctx.translate(sp.x, sp.y);
        const spriteKey: ImageAssetKey = sp.isBoss ? 'boss' : sp.type;
        const drewSpawn =
          drawLibrarySprite(ctx, sp.spriteId, -18, -18, 36, 36, this.timeElapsed) ||
          drawSpriteAsset(ctx, spriteKey, -18, -18, 36, 36, this.timeElapsed);
        if (!drewSpawn) {
          ctx.fillStyle = arch.bodyColor;
          ctx.strokeStyle = sp.isBoss ? '#EF4444' : arch.accentColor;
          ctx.lineWidth = sp.isBoss ? 4 : 3;
          ctx.beginPath();
          ctx.arc(0, 0, sp.isBoss ? 22 : 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.font = '700 14px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(sp.isBoss ? 'B' : sp.type[0].toUpperCase(), 0, 5);
        }

        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText(sp.tag ? `${wave.trigger} [${sp.tag}]` : wave.trigger, 0, -24);
        ctx.restore();
      }
    }

    // Player Start marker
    const ps = this.editorLevel.playerStart;
    ctx.save();
    ctx.translate(ps.x, ps.y);
    if (!drawSpriteAsset(ctx, 'player', -18, -18, 36, 36, this.timeElapsed)) {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.fillText('PLAYER START', 0, -26);
    ctx.restore();

    // Drag preview for Wall / Half-Cover creation
    if (this.editorDragMode?.type === 'create_rect') {
      const { startWorld, curWorld, kind } = this.editorDragMode;
      const x = Math.min(startWorld.x, curWorld.x);
      const y = Math.min(startWorld.y, curWorld.y);
      const w = Math.max(20, Math.abs(curWorld.x - startWorld.x));
      const h = Math.max(20, Math.abs(curWorld.y - startWorld.y));
      ctx.fillStyle = kind === 'wall' ? 'rgba(100, 116, 139, 0.35)' : 'rgba(56, 189, 248, 0.25)';
      ctx.strokeStyle = kind === 'wall' ? '#94A3B8' : '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }

    // Selection highlight & resize handles
    if (this.editorSelected) {
      if (this.editorSelected.kind === 'wall' || this.editorSelected.kind === 'half_cover') {
        const r = this.getSelectedRectOrZone();
        if (r) {
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
          const handles = [
            { x: r.x, y: r.y },
            { x: r.x + r.w, y: r.y },
            { x: r.x, y: r.y + r.h },
            { x: r.x + r.w, y: r.y + r.h },
          ];
          ctx.fillStyle = '#FACC15';
          for (const hPt of handles) {
            ctx.fillRect(hPt.x - 7, hPt.y - 7, 14, 14);
          }
        }
      } else if (
        this.editorSelected.kind === 'hold_zone' ||
        this.editorSelected.kind === 'extract_zone' ||
        this.editorSelected.kind === 'objective_zone'
      ) {
        const obj = this.editorLevel.objectives.find((o) => o.id === this.editorSelected!.id);
        if (obj) {
          const zx = obj.x ?? 0;
          const zy = obj.y ?? 0;
          const zr = obj.type === 'boss_encounter' ? 28 : obj.radius ?? 90;
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(zx, zy, zr + 4, 0, Math.PI * 2);
          ctx.stroke();
          if (obj.type !== 'boss_encounter') {
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(zx + zr - 7, zy - 7, 14, 14);
          }
        }
      } else {
        const pos = this.getRefPosition(this.editorSelected);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Cursor coordinate preview
    const wCursor = this.viewToEditorWorld(input.mouseX, input.mouseY);
    if (wCursor.x >= 0 && wCursor.x <= t.lw && wCursor.y >= 0 && wCursor.y <= t.lh) {
      const sx = this.snapValue(wCursor.x);
      const sy = this.snapValue(wCursor.y);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderOffscreenIndicators(ctx: CanvasRenderingContext2D) {
    const viewW = this.viewportWidth / this.camera.zoom;
    const viewH = this.viewportHeight / this.camera.zoom;
    const margin = 22;

    for (const e of this.enemies) {
      if (!this.hasEntityLineOfSight(e.x, e.y, e.radius)) {
        continue;
      }
      const sx = (e.x - this.camera.x) * this.camera.zoom;
      const sy = (e.y - this.camera.y) * this.camera.zoom;

      if (sx >= 10 && sx <= this.viewportWidth - 10 && sy >= 10 && sy <= this.viewportHeight - 10) {
        continue;
      }

      const cx = this.viewportWidth / 2;
      const cy = this.viewportHeight / 2;
      const dx = sx - cx;
      const dy = sy - cy;
      const ang = Math.atan2(dy, dx);

      const maxX = cx - margin;
      const maxY = cy - margin;
      const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : Infinity;
      const scaleY = Math.abs(dy) > 0.001 ? maxY / Math.abs(dy) : Infinity;
      const t = Math.min(scaleX, scaleY);

      const ix = cx + dx * t;
      const iy = cy + dy * t;
      const distUnits = Math.hypot(e.x - (this.camera.x + viewW / 2), e.y - (this.camera.y + viewH / 2));
      const alpha = clamp(1.15 - distUnits / 1400, 0.4, 0.95);

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.globalAlpha = alpha;
      ctx.fillStyle =
        e.type === 'heavy' ? COLORS.armor : e.type === 'trooper' ? COLORS.shield : COLORS.health;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private renderSingularities(ctx: CanvasRenderingContext2D) {
    for (const s of this.singularities) {
      const fade = Math.min(1, s.timer / 0.45);
      ctx.save();
      ctx.globalAlpha = fade;

      const grad = ctx.createRadialGradient(s.x, s.y, 8, s.x, s.y, s.radius);
      grad.addColorStop(0, 'rgba(129, 140, 248, 0.42)');
      grad.addColorStop(0.55, 'rgba(99, 102, 241, 0.18)');
      grad.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(165, 180, 252, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.pulsePhase * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.setLineDash([]);
      ctx.fillStyle = '#1E1B4B';
      ctx.strokeStyle = '#A5B4FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 13 + Math.sin(s.pulsePhase) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D) {
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderMeleeSlashes(ctx: CanvasRenderingContext2D) {
    for (const sl of this.meleeSlashes) {
      const alpha = Math.max(0, sl.life / sl.maxLife);
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#FB923C';
      ctx.lineWidth = 10 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius * 0.85, sl.angle - POWERS.omniBlade.arcHalfAngle, sl.angle + POWERS.omniBlade.arcHalfAngle);
      ctx.stroke();

      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 4 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius * 0.92, sl.angle - POWERS.omniBlade.arcHalfAngle * 0.9, sl.angle + POWERS.omniBlade.arcHalfAngle * 0.9);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderCombatDrone(ctx: CanvasRenderingContext2D) {
    if (!this.drone) return;
    const d = this.drone;
    ctx.save();
    ctx.translate(d.x, d.y);

    ctx.strokeStyle = 'rgba(251, 146, 60, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, d.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(d.orbitAngle * 1.3);
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -d.radius);
    ctx.lineTo(d.radius, 0);
    ctx.lineTo(0, d.radius);
    ctx.lineTo(-d.radius, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    const w = 28;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(d.x - w / 2, d.y - d.radius - 10, w, 4);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(d.x - w / 2, d.y - d.radius - 10, w * clamp(d.hp / d.maxHp, 0, 1), 4);
  }

  private renderPlayer(ctx: CanvasRenderingContext2D) {
    const p = this.player;

    for (const img of p.afterimages) {
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.45;
      ctx.fillStyle = img.color || '#38BDF8';
      ctx.beginPath();
      ctx.arc(img.x, img.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.cloakTimer > 0) {
      ctx.globalAlpha = 0.36;
    }

    if (p.inCover) {
      ctx.strokeStyle = p.crouching ? 'rgba(56, 189, 248, 0.75)' : 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = p.crouching ? 2.5 : 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (p.shield > 0) {
      const shieldRatio = p.shield / p.maxShield;
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.35 + shieldRatio * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * shieldRatio);
      ctx.stroke();
    }

    const bodyRadius = p.crouching ? p.radius * 0.84 : p.radius;
    ctx.rotate(p.aimAngle);

    const size = bodyRadius * 2.4;
    if (drawSpriteAsset(ctx, 'player', -size / 2, -size / 2, size, size, this.timeElapsed)) {
      if (p.muzzleFlash > 0) {
        ctx.fillStyle = p.activeWeapon === 'shotgun' || p.activeWeapon === 'sniper' ? '#FEF08A' : '#E0F2FE';
        ctx.beginPath();
        ctx.arc(bodyRadius + 12, 0, p.activeWeapon === 'shotgun' || p.activeWeapon === 'sniper' ? 8 : 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const weaponColor = WEAPON_BY_ID[p.activeWeapon]?.color ?? '#94A3B8';
      const barrelLen = p.activeWeapon === 'sniper' ? 17 : p.activeWeapon === 'pistol' ? 10 : 13;
      ctx.fillStyle = weaponColor;
      ctx.fillRect(bodyRadius - 3, -3.5, barrelLen, 7);

      if (p.muzzleFlash > 0) {
        ctx.fillStyle = p.activeWeapon === 'shotgun' || p.activeWeapon === 'sniper' ? '#FEF08A' : '#E0F2FE';
        ctx.beginPath();
        ctx.arc(bodyRadius + barrelLen, 0, p.activeWeapon === 'shotgun' || p.activeWeapon === 'sniper' ? 8 : 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = p.hitFlash > 0 ? '#FCA5A5' : '#F8FAFC';
      ctx.strokeStyle = p.cloakTimer > 0 ? '#FB923C' : '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, bodyRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-bodyRadius + 4, -2.5, bodyRadius * 0.9, 5);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(bodyRadius * 0.35, -5, 4, 10);
    }

    ctx.restore();

    const reloadingSlot = p.weaponReloadTimers[0] > 0 ? 0 : p.weaponReloadTimers[1] > 0 ? 1 : -1;
    if (reloadingSlot !== -1) {
      const wid = this.weaponLoadout[reloadingSlot];
      const dur = wid ? WEAPON_BY_ID[wid].reloadTime : 1;
      const pct = clamp(1 - p.weaponReloadTimers[reloadingSlot] / dur, 0, 1);
      const barW = 36;
      const bx = p.x - barW / 2;
      const by = p.y + p.radius + 11;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(bx, by, barW, 4);
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(bx, by, barW * pct, 4);
    } else if (p.inCover && p.crouching) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#7DD3FC';
      ctx.textAlign = 'center';
      ctx.fillText('IN COVER', p.x, p.y + p.radius + 17);
    }
  }

  private renderEnemies(ctx: CanvasRenderingContext2D) {
    for (const e of this.enemies) {
      const arch = ENEMY_ARCHETYPES[e.type];
      const isLifted = e.liftedById !== null;
      const floatY = isLifted ? -9 + Math.sin(this.timeElapsed * 7 + e.id) * 3.5 : 0;

      if (isLifted) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 8, e.radius * 0.75, e.radius * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(e.x, e.y + floatY);

      if (e.primedTimer > 0) {
        const pulse = 1 + Math.sin(this.timeElapsed * 10 + e.id) * 0.08;
        ctx.strokeStyle =
          e.primeType === 'fire' ? '#FB923C' : e.primeType === 'cryo' ? '#67E8F9' : '#A855F7';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, (e.radius + 9) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (e.shield > 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (e.armor > 0) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(-e.radius - 3, -e.radius - 3, (e.radius + 3) * 2, (e.radius + 3) * 2);
      }

      ctx.save();
      ctx.rotate(e.aimAngle);

      const spriteSize = e.radius * 2.4;
      const spriteKey: ImageAssetKey = e.isBoss ? 'boss' : e.type;
      const drewSprite =
        drawLibrarySprite(ctx, e.spriteId, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize, this.timeElapsed) ||
        drawSpriteAsset(ctx, spriteKey, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize, this.timeElapsed) ||
        (e.isBoss && drawSpriteAsset(ctx, e.type, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize, this.timeElapsed));

      if (!drewSprite) {
        let bodyFill = e.isBoss ? '#991B1B' : arch.bodyColor;
        if (e.hitFlash > 0) bodyFill = '#FFFFFF';
        else if (e.freezeTimer > 0) bodyFill = '#67E8F9';
        else if (e.burnTimer > 0 && Math.floor(this.timeElapsed * 10) % 2 === 0) bodyFill = '#F97316';

        ctx.fillStyle = bodyFill;
        ctx.strokeStyle = e.knockdownTimer > 0 ? '#94A3B8' : e.isBoss ? '#FCA5A5' : '#0F172A';
        ctx.lineWidth = e.isBoss ? 3 : 2;

        if (e.type === 'grunt' && !e.isBoss) {
          ctx.beginPath();
          ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (e.type === 'trooper' && !e.isBoss) {
          ctx.beginPath();
          const r = e.radius;
          ctx.moveTo(r, 0);
          ctx.lineTo(r * 0.35, r * 0.88);
          ctx.lineTo(-r * 0.85, r * 0.72);
          ctx.lineTo(-r * 0.85, -r * 0.72);
          ctx.lineTo(r * 0.35, -r * 0.88);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          const r = e.radius * 0.92;
          ctx.fillRect(-r, -r, r * 2, r * 2);
          ctx.strokeRect(-r, -r, r * 2, r * 2);
        }

        ctx.fillStyle = arch.accentColor;
        ctx.fillRect(e.radius * 0.35, -3, e.radius * 0.75, 6);
      }
      ctx.restore();

      if (e.stunTimer > 0) {
        ctx.strokeStyle = COLORS.tech;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      this.renderEnemyBars(ctx, e, e.radius + 10);

      if (e.primedTimer > 0) {
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle =
          e.primeType === 'fire' ? '#FDBA74' : e.primeType === 'cryo' ? '#A5F3FC' : '#E879F9';
        ctx.fillText(
          e.primeType === 'fire' ? 'FIRE PRIMED' : e.primeType === 'cryo' ? 'CRYO PRIMED' : 'PRIMED',
          0,
          e.radius + 20
        );
      } else if (e.knockdownTimer > 0) {
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText('DOWN', 0, e.radius + 19);
      }

      ctx.restore();
    }
  }

  private renderEnemyBars(ctx: CanvasRenderingContext2D, e: Enemy, offsetAbove: number) {
    const barW = e.isBoss ? 64 : e.type === 'heavy' ? 46 : 36;
    const barH = e.isBoss ? 6 : 5;
    const x = -barW / 2;
    let y = -offsetAbove - barH;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(x - 1, y - 1, barW + 2, barH + 2);
    ctx.fillStyle = COLORS.health;
    ctx.fillRect(x, y, barW * clamp(e.hp / e.maxHp, 0, 1), barH);

    if (e.maxShield > 0 && e.shield > 0) {
      y -= barH + 2;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(x - 1, y - 1, barW + 2, barH + 2);
      ctx.fillStyle = COLORS.shield;
      ctx.fillRect(x, y, barW * clamp(e.shield / e.maxShield, 0, 1), barH);
    }

    if (e.maxArmor > 0 && e.armor > 0) {
      y -= barH + 2;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(x - 1, y - 1, barW + 2, barH + 2);
      ctx.fillStyle = COLORS.armor;
      ctx.fillRect(x, y, barW * clamp(e.armor / e.maxArmor, 0, 1), barH);
    }

    if (e.isBoss && e.bossName) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FCA5A5';
      ctx.fillText(e.bossName, 0, y - 5);
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D) {
    for (const b of this.bullets) {
      if (b.trail.length > 1) {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.radius * 1.1;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x, b.trail[0].y);
        for (let i = 1; i < b.trail.length; i++) {
          ctx.lineTo(b.trail[i].x, b.trail[i].y);
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = b.fromPlayer ? '#FFFFFF' : b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const proj of this.powerProjectiles) {
      const color =
        proj.kind === 'incinerate'
          ? '#FB923C'
          : proj.kind === 'cryo_blast'
          ? '#67E8F9'
          : proj.kind === 'concussive_shot'
          ? '#F87171'
          : '#C084FC';
      const core =
        proj.kind === 'incinerate'
          ? '#FEF08A'
          : proj.kind === 'cryo_blast'
          ? '#E0F2FE'
          : proj.kind === 'concussive_shot'
          ? '#FEE2E2'
          : '#F5D0FE';

      if (proj.trail.length > 1) {
        ctx.strokeStyle = color;
        ctx.lineWidth = proj.radius * 0.5;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(proj.trail[0].x, proj.trail[0].y);
        for (let i = 1; i < proj.trail.length; i++) {
          ctx.lineTo(proj.trail[i].x, proj.trail[i].y);
        }
        ctx.lineTo(proj.x, proj.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = core;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private renderGrenades(ctx: CanvasRenderingContext2D) {
    for (const g of this.grenades) {
      if (g.trail.length > 1) {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(g.trail[0].x, g.trail[0].y);
        for (let i = 1; i < g.trail.length; i++) {
          ctx.lineTo(g.trail[i].x, g.trail[i].y);
        }
        ctx.lineTo(g.x, g.y);
        ctx.stroke();
      }

      const blink = Math.floor(g.fuseTimer * 14) % 2 === 0;
      ctx.fillStyle = blink ? '#EF4444' : '#FCA5A5';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private renderLightning(ctx: CanvasRenderingContext2D) {
    for (const arc of this.lightningArcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      arc.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D) {
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D) {
    for (const ft of this.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(12 * ft.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090D14';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private renderReticle(ctx: CanvasRenderingContext2D, mx: number, my: number) {
    ctx.save();
    ctx.translate(mx, my);

    const p = this.player;
    const activeReload = p.weaponReloadTimers[p.activeWeaponSlot];
    if (activeReload > 0) {
      const wid = this.weaponLoadout[p.activeWeaponSlot];
      const dur = wid ? WEAPON_BY_ID[wid].reloadTime : 1;
      const pct = clamp(1 - activeReload / dur, 0, 1);
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
    }

    ctx.strokeStyle = p.adrenalineTimer > 0 ? '#FCA5A5' : '#E2E8F0';
    ctx.lineWidth = 1.5;
    const gap = 5;
    const arm = 7;

    ctx.beginPath();
    ctx.moveTo(-gap - arm, 0);
    ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0);
    ctx.lineTo(gap + arm, 0);
    ctx.moveTo(0, -gap - arm);
    ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap);
    ctx.lineTo(0, gap + arm);
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
