import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type {
  CoverBlock,
  DialogueChoiceOption,
  DialogueLine,
  DialogueTrigger,
  EnemyType,
  InteractableKind,
  LevelData,
  LevelInteractable,
  LevelNpc,
  LevelObjective,
  LevelSpawn,
  LevelWave,
  NpcRole,
  ObjectiveChoice,
  ObjectiveType,
  WallBlock,
  WaveTrigger,
} from '../src/game/types.ts';

const OBJECTIVE_TYPES: ObjectiveType[] = [
  'eliminate',
  'clear_area',
  'hold_zone',
  'extract',
  'interact',
  'retrieve',
  'defend',
  'escort',
  'investigate',
  'sabotage',
  'rescue',
  'survive',
  'reach',
  'decide',
  'boss_encounter',
  'dialogue',
];

const ENEMY_TYPES: EnemyType[] = ['grunt', 'trooper', 'heavy'];
const WAVE_TRIGGERS: WaveTrigger[] = ['start', 'wave_cleared', 'objective_complete', 'manual'];
const DIALOGUE_TRIGGERS: DialogueTrigger[] = ['start', 'wave_cleared', 'objective_complete', 'manual'];
const INTERACTABLE_KINDS: InteractableKind[] = ['terminal', 'collectible', 'sabotage_target', 'clue'];
const NPC_ROLES: NpcRole[] = ['defend', 'escort', 'rescue', 'dialogue', 'ally'];

const DIALOGUE_CHOICE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    label: { type: Type.STRING },
    outcomeText: { type: Type.STRING },
    triggerWaveId: { type: Type.STRING },
    scoreBonus: { type: Type.INTEGER },
    isPersuasion: { type: Type.BOOLEAN },
    successRate: { type: Type.NUMBER },
  },
  required: ['id', 'label'],
};

const DIALOGUE_LINE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    trigger: { type: Type.STRING, enum: DIALOGUE_TRIGGERS },
    triggerId: { type: Type.STRING },
    speaker: { type: Type.STRING },
    text: { type: Type.STRING },
    choices: {
      type: Type.ARRAY,
      items: DIALOGUE_CHOICE_SCHEMA,
    },
  },
  required: ['trigger', 'speaker', 'text'],
};

const OBJECTIVE_CHOICE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    label: { type: Type.STRING },
    outcomeText: { type: Type.STRING },
    triggerWaveId: { type: Type.STRING },
    triggerDialogueId: { type: Type.STRING },
    scoreBonus: { type: Type.INTEGER },
  },
  required: ['id', 'label'],
};

export const LEVEL_DATA_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING, description: 'Unique lowercase snake_case level identifier.' },
    title: { type: Type.STRING, description: 'Mission title, e.g. "03 · Sector Zero".' },
    briefingText: { type: Type.STRING, description: 'Concise tactical mission briefing.' },
    width: { type: Type.INTEGER, description: 'Arena width in pixels (favour larger maps 2600 to 3800, e.g. 3200, unless small size requested).' },
    height: { type: Type.INTEGER, description: 'Arena height in pixels (favour larger maps 1600 to 2600, e.g. 2000, unless small size requested).' },
    floorSpriteId: { type: Type.STRING, description: 'Optional Sprite Library ID for floor tile.' },
    wallSpriteId: { type: Type.STRING, description: 'Optional Sprite Library ID for default walls.' },
    halfCoverSpriteId: { type: Type.STRING, description: 'Optional Sprite Library ID for default half-cover.' },
    playerStart: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
      },
      required: ['x', 'y'],
    },
    walls: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          w: { type: Type.NUMBER },
          h: { type: Type.NUMBER },
          spriteId: { type: Type.STRING },
        },
        required: ['id', 'x', 'y', 'w', 'h'],
      },
    },
    halfCover: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          w: { type: Type.NUMBER },
          h: { type: Type.NUMBER },
          spriteId: { type: Type.STRING },
        },
        required: ['id', 'x', 'y', 'w', 'h'],
      },
    },
    objectives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          type: { type: Type.STRING, enum: OBJECTIVE_TYPES },
          label: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          radius: { type: Type.NUMBER },
          duration: { type: Type.NUMBER },
          targetCount: { type: Type.INTEGER },
          targetObjectId: { type: Type.STRING },
          targetNpcId: { type: Type.STRING },
          targetSpawnId: { type: Type.STRING },
          targetTag: { type: Type.STRING },
          destX: { type: Type.NUMBER },
          destY: { type: Type.NUMBER },
          destRadius: { type: Type.NUMBER },
          bossName: { type: Type.STRING },
          bossType: { type: Type.STRING, enum: ENEMY_TYPES },
          bossHp: { type: Type.NUMBER },
          bossShield: { type: Type.NUMBER },
          bossArmor: { type: Type.NUMBER },
          choices: { type: Type.ARRAY, items: OBJECTIVE_CHOICE_SCHEMA },
          persuasionLabel: { type: Type.STRING },
          persuasionSuccessText: { type: Type.STRING },
          persuasionSuccessRate: { type: Type.NUMBER },
          dialogueLines: { type: Type.ARRAY, items: DIALOGUE_LINE_SCHEMA },
          onCompleteWaveId: { type: Type.STRING },
          onCompleteDialogue: { type: Type.ARRAY, items: DIALOGUE_LINE_SCHEMA },
          spriteId: { type: Type.STRING },
        },
        required: ['id', 'type', 'label'],
      },
    },
    waves: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          trigger: { type: Type.STRING, enum: WAVE_TRIGGERS },
          triggerId: { type: Type.STRING },
          spawns: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                type: { type: Type.STRING, enum: ENEMY_TYPES },
                x: { type: Type.NUMBER },
                y: { type: Type.NUMBER },
                tag: { type: Type.STRING },
                isBoss: { type: Type.BOOLEAN },
                bossName: { type: Type.STRING },
                hpOverride: { type: Type.NUMBER },
                shieldOverride: { type: Type.NUMBER },
                armorOverride: { type: Type.NUMBER },
                spriteId: { type: Type.STRING },
              },
              required: ['type', 'x', 'y'],
            },
          },
        },
        required: ['id', 'trigger', 'spawns'],
      },
    },
    dialogue: {
      type: Type.ARRAY,
      items: DIALOGUE_LINE_SCHEMA,
    },
    interactables: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          kind: { type: Type.STRING, enum: INTERACTABLE_KINDS },
          label: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          radius: { type: Type.NUMBER },
          interactDuration: { type: Type.NUMBER },
          hp: { type: Type.NUMBER },
          clueText: { type: Type.STRING },
          objectiveId: { type: Type.STRING },
          triggerWaveId: { type: Type.STRING },
          triggerDialogue: { type: Type.ARRAY, items: DIALOGUE_LINE_SCHEMA },
          spriteId: { type: Type.STRING },
        },
        required: ['id', 'kind', 'label', 'x', 'y'],
      },
    },
    npcs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          role: { type: Type.STRING, enum: NPC_ROLES },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          hp: { type: Type.NUMBER },
          speed: { type: Type.NUMBER },
          destX: { type: Type.NUMBER },
          destY: { type: Type.NUMBER },
          destRadius: { type: Type.NUMBER },
          objectiveId: { type: Type.STRING },
          dialogueLines: { type: Type.ARRAY, items: DIALOGUE_LINE_SCHEMA },
          choices: { type: Type.ARRAY, items: OBJECTIVE_CHOICE_SCHEMA },
          triggerWaveId: { type: Type.STRING },
          spriteId: { type: Type.STRING },
        },
        required: ['id', 'name', 'role', 'x', 'y', 'hp'],
      },
    },
  },
  required: [
    'id',
    'title',
    'briefingText',
    'width',
    'height',
    'playerStart',
    'walls',
    'halfCover',
    'objectives',
    'waves',
    'dialogue',
  ],
};

function buildSystemInstruction(spriteIds: string[]): string {
  const spriteSection =
    spriteIds.length > 0
      ? `AVAILABLE SPRITE LIBRARY IDS:
${spriteIds.map((id) => `- "${id}"`).join('\n')}
You may optionally assign matching IDs from this exact list to floorSpriteId, wallSpriteId, halfCoverSpriteId, or entity spriteId fields if their names fit the theme. Do not invent any sprite IDs outside this list.`
      : `AVAILABLE SPRITE LIBRARY IDS: None. Leave floorSpriteId, wallSpriteId, halfCoverSpriteId, and all spriteId fields omitted or empty.`;

  return `You are a tactical 2D top-down twin-stick shooter level designer for Vanguard Arena.
Generate a complete, immediately playable LevelData JSON object matching the schema.

ARENA & GEOMETRY RULES:
- FAVOUR LARGER MULTI-SECTOR MAPS: Unless the prompt explicitly asks for a small/compact arena, generate expansive maps such as width=3000..3800 and height=1800..2600 (allowed: width 1200..4000, height 800..3000).
- Origin (0, 0) is top-left; (width, height) is bottom-right.
- Keep playerStart, walls, halfCover, objectives, interactables, npcs, and wave spawns safely inside [80, width - 80] x [80, height - 80].
- NEVER place playerStart, enemy spawns, interactables, npcs, or objective zones inside or overlapping solid walls.
- MIXED CORRIDORS & OPEN ARENAS: Design a varied layout combining tighter tactical corridors/chokepoints (parallel walls forming 160px-240px wide hallways or breached bulkheads) with wide open combat arenas/courtyards (700px-1200px wide spaces containing pillars and scattered waist-high halfCover clusters). NEVER build sealed-off rooms or closed wall loops—every corridor must connect cleanly between sectors.
- LONG TRAVERSAL BETWEEN OBJECTIVES: Space playerStart, sequential objectives, interactables, NPCs, and the extraction zone across distant sectors of the map (typically 700px-1500px+ apart) so the player traverses through corridors and open rooms between mission beats rather than fighting in one spot.
- Place waist-high halfCover blocks (typically 40x110, 44x150, or 130x40) along sightlines, corridor exits, and courtyard flanks.

OBJECTIVES, WAVES & ENTITIES:
- Provide 1 to 4 sequential objectives that form a cohesive mission arc (for example: interact/hold_zone/eliminate/boss_encounter followed by extract or clear_area).
- Wire objective dependencies cleanly:
  - 'interact' -> include matching interactables with kind='terminal'
  - 'retrieve' -> include matching interactables with kind='collectible'
  - 'sabotage' -> include matching interactables with kind='sabotage_target' and hp (e.g. 200)
  - 'investigate' -> include matching interactables with kind='clue' and clueText
  - 'defend' / 'escort' / 'rescue' / 'dialogue' -> include matching npcs with matching role and link targetNpcId
  - 'decide' -> include a terminal interactable (kind='terminal') and link targetObjectId so the choice happens at that terminal
  - 'boss_encounter' -> set x, y, bossName, bossType, bossHp, bossShield, bossArmor
  - 'hold_zone' / 'extract' / 'reach' -> set valid x, y, radius (85..140)
- Include at least 2 waves: the first with trigger='start', and subsequent waves with trigger='wave_cleared' or 'objective_complete' (with triggerId set to the objective id when tied to a specific objective). Enemy types are 'grunt' (shielded/light), 'trooper' (balanced), and 'heavy' (armored elite).
- DIALOGUE PACING (IMPORTANT): Spread dialogue across mission beats instead of firing all lines at start.
  - Put ONLY 1 opening line in dialogue with trigger='start'.
  - Put per-objective follow-up comms either in each non-final objective's onCompleteDialogue (trigger='manual') OR in dialogue with trigger='objective_complete' and triggerId set to that specific objective's id.
  - Put mid-combat wave comms in dialogue with trigger='wave_cleared' and triggerId set to that wave's id.

${spriteSection}`;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function pointHitsWall(x: number, y: number, wall: WallBlock, pad: number): boolean {
  return (
    x >= wall.x - pad &&
    x <= wall.x + wall.w + pad &&
    y >= wall.y - pad &&
    y <= wall.y + wall.h + pad
  );
}

function findSafePoint(
  rawX: number,
  rawY: number,
  width: number,
  height: number,
  walls: WallBlock[],
  margin = 72,
  wallPad = 32
): { x: number; y: number } {
  const baseX = clampNum(Math.round(rawX), margin, width - margin, Math.round(width / 2));
  const baseY = clampNum(Math.round(rawY), margin, height - margin, Math.round(height / 2));

  const isFree = (cx: number, cy: number) =>
    cx >= margin &&
    cx <= width - margin &&
    cy >= margin &&
    cy <= height - margin &&
    !walls.some((w) => pointHitsWall(cx, cy, w, wallPad));

  if (isFree(baseX, baseY)) {
    return { x: baseX, y: baseY };
  }

  for (let radius = 40; radius <= 480; radius += 40) {
    for (let step = 0; step < 16; step++) {
      const angle = (step / 16) * Math.PI * 2;
      const cx = Math.round(baseX + Math.cos(angle) * radius);
      const cy = Math.round(baseY + Math.sin(angle) * radius);
      if (isFree(cx, cy)) {
        return { x: cx, y: cy };
      }
    }
  }

  return { x: baseX, y: baseY };
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

function pickEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
}

function filterSpriteId(val: unknown, allowedSet: Set<string>): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed && allowedSet.has(trimmed) ? trimmed : undefined;
}

function sanitizeFlagMap(raw: unknown): Record<string, boolean | number | string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, boolean | number | string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = k.trim();
    if (!key) continue;
    if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') {
      out[key] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeDialogueChoices(raw: unknown): DialogueChoiceOption[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c, idx) => {
      const nextNodeId =
        typeof c.nextNodeId === 'string' && c.nextNodeId.trim() ? c.nextNodeId.trim() : undefined;
      const requiredFlag = sanitizeFlagMap(c.requiredFlag);
      const setFlag = sanitizeFlagMap(c.setFlag);
      return {
        id: asStr(c.id, `choice_${idx + 1}`),
        label: asStr(c.label, 'Proceed'),
        outcomeText: typeof c.outcomeText === 'string' ? c.outcomeText : undefined,
        triggerWaveId: typeof c.triggerWaveId === 'string' && c.triggerWaveId ? c.triggerWaveId : undefined,
        scoreBonus: typeof c.scoreBonus === 'number' ? Math.round(c.scoreBonus) : undefined,
        isPersuasion: typeof c.isPersuasion === 'boolean' ? c.isPersuasion : undefined,
        successRate:
          typeof c.successRate === 'number' ? clampNum(c.successRate, 0.1, 1, 0.75) : undefined,
        ...(nextNodeId ? { nextNodeId } : {}),
        ...(requiredFlag ? { requiredFlag } : {}),
        ...(setFlag ? { setFlag } : {}),
      };
    });
}

function sanitizeDialogueLines(raw: unknown): DialogueLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d) => {
      const id = typeof d.id === 'string' && d.id.trim() ? d.id.trim() : undefined;
      const eventId =
        typeof d.eventId === 'string' && d.eventId.trim() ? d.eventId.trim() : undefined;
      const characterId =
        typeof d.characterId === 'string' && d.characterId.trim() ? d.characterId.trim() : undefined;
      const nextNodeId =
        typeof d.nextNodeId === 'string' && d.nextNodeId.trim() ? d.nextNodeId.trim() : undefined;
      const requiredFlag = sanitizeFlagMap(d.requiredFlag);
      const setFlag = sanitizeFlagMap(d.setFlag);
      return {
        ...(id ? { id } : {}),
        ...(eventId ? { eventId } : {}),
        trigger: pickEnum(d.trigger, DIALOGUE_TRIGGERS, 'start'),
        triggerId: typeof d.triggerId === 'string' && d.triggerId ? d.triggerId : undefined,
        ...(characterId ? { characterId } : {}),
        speaker: asStr(d.speaker, 'Tactical Ops'),
        text: asStr(d.text, 'Mission parameters updated.'),
        ...(nextNodeId ? { nextNodeId } : {}),
        ...(requiredFlag ? { requiredFlag } : {}),
        ...(setFlag ? { setFlag } : {}),
        choices: sanitizeDialogueChoices(d.choices),
      };
    });
}

function sanitizeObjectiveChoices(raw: unknown): ObjectiveChoice[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c, idx) => ({
      id: asStr(c.id, `choice_${idx + 1}`),
      label: asStr(c.label, `Option ${idx + 1}`),
      outcomeText: typeof c.outcomeText === 'string' ? c.outcomeText : undefined,
      triggerWaveId: typeof c.triggerWaveId === 'string' && c.triggerWaveId ? c.triggerWaveId : undefined,
      triggerDialogueId:
        typeof c.triggerDialogueId === 'string' && c.triggerDialogueId ? c.triggerDialogueId : undefined,
      scoreBonus: typeof c.scoreBonus === 'number' ? Math.round(c.scoreBonus) : undefined,
    }));
}

export function sanitizeGeneratedLevel(raw: unknown, allowedSpriteIds: string[] = []): LevelData {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const allowedSprites = new Set(allowedSpriteIds);

  const width = Math.round(clampNum(input.width, 1200, 4000, 3200) / 20) * 20;
  const height = Math.round(clampNum(input.height, 800, 3000, 2000) / 20) * 20;

  const rawWalls = Array.isArray(input.walls) ? input.walls : [];
  const walls: WallBlock[] = rawWalls
    .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
    .slice(0, 80)
    .map((w, idx) => {
      const bw = Math.round(clampNum(w.w, 32, Math.min(900, width * 0.4), 60));
      const bh = Math.round(clampNum(w.h, 32, Math.min(700, height * 0.45), 160));
      const bx = Math.round(clampNum(w.x, 40, width - 40 - bw, 400));
      const by = Math.round(clampNum(w.y, 40, height - 40 - bh, 300));
      const spriteId = filterSpriteId(w.spriteId, allowedSprites);
      return {
        id: asStr(w.id, `wall_${idx + 1}`),
        x: bx,
        y: by,
        w: bw,
        h: bh,
        ...(spriteId ? { spriteId } : {}),
      };
    });

  const rawPlayerStart =
    input.playerStart && typeof input.playerStart === 'object'
      ? (input.playerStart as Record<string, unknown>)
      : {};
  const playerStart = findSafePoint(
    typeof rawPlayerStart.x === 'number' ? rawPlayerStart.x : 260,
    typeof rawPlayerStart.y === 'number' ? rawPlayerStart.y : Math.round(height / 2),
    width,
    height,
    walls,
    80,
    40
  );

  const rawHalfCover = Array.isArray(input.halfCover) ? input.halfCover : [];
  const halfCover: CoverBlock[] = rawHalfCover
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 90)
    .map((c, idx) => {
      const cw = Math.round(clampNum(c.w, 32, 260, 44));
      const ch = Math.round(clampNum(c.h, 32, 260, 120));
      const cx = Math.round(clampNum(c.x, 60, width - 60 - cw, 600));
      const cy = Math.round(clampNum(c.y, 60, height - 60 - ch, 500));
      const spriteId = filterSpriteId(c.spriteId, allowedSprites);
      return {
        id: asStr(c.id, `cover_${idx + 1}`),
        x: cx,
        y: cy,
        w: cw,
        h: ch,
        ...(spriteId ? { spriteId } : {}),
      };
    })
    .filter((c) => {
      const centerX = c.x + c.w / 2;
      const centerY = c.y + c.h / 2;
      const hitsPlayer = Math.hypot(centerX - playerStart.x, centerY - playerStart.y) < 60;
      const hitsWall = walls.some((w) => pointHitsWall(centerX, centerY, w, 12));
      return !hitsPlayer && !hitsWall;
    });

  const rawInteractables = Array.isArray(input.interactables) ? input.interactables : [];
  const interactables: LevelInteractable[] = rawInteractables
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 20)
    .map((item, idx) => {
      const kind = pickEnum(item.kind, INTERACTABLE_KINDS, 'terminal');
      const pt = findSafePoint(
        typeof item.x === 'number' ? item.x : width * 0.55,
        typeof item.y === 'number' ? item.y : height * 0.5,
        width,
        height,
        walls,
        80,
        36
      );
      const spriteId = filterSpriteId(item.spriteId, allowedSprites);
      const out: LevelInteractable = {
        id: asStr(item.id, `obj_item_${idx + 1}`),
        kind,
        label: asStr(item.label, kind === 'terminal' ? 'Access Terminal' : 'Mission Target'),
        x: pt.x,
        y: pt.y,
        radius: Math.round(clampNum(item.radius, 30, 80, 42)),
        interactDuration: clampNum(
          item.interactDuration,
          0,
          10,
          kind === 'collectible' ? 0 : 1.5
        ),
        ...(spriteId ? { spriteId } : {}),
      };
      if (kind === 'sabotage_target') {
        out.hp = Math.round(clampNum(item.hp, 60, 1200, 200));
      }
      if (kind === 'clue') {
        out.clueText = asStr(item.clueText, 'Encrypted tactical telemetry recovered.');
      }
      if (typeof item.objectiveId === 'string' && item.objectiveId) {
        out.objectiveId = item.objectiveId;
      }
      if (typeof item.triggerWaveId === 'string' && item.triggerWaveId) {
        out.triggerWaveId = item.triggerWaveId;
      }
      const td = sanitizeDialogueLines(item.triggerDialogue);
      if (td.length > 0) out.triggerDialogue = td;
      return out;
    });

  const rawNpcs = Array.isArray(input.npcs) ? input.npcs : [];
  const npcs: LevelNpc[] = rawNpcs
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .slice(0, 12)
    .map((n, idx) => {
      const role = pickEnum(n.role, NPC_ROLES, 'ally');
      const pt = findSafePoint(
        typeof n.x === 'number' ? n.x : width * 0.45,
        typeof n.y === 'number' ? n.y : height * 0.5,
        width,
        height,
        walls,
        80,
        36
      );
      const destPt =
        typeof n.destX === 'number' || typeof n.destY === 'number'
          ? findSafePoint(
              typeof n.destX === 'number' ? n.destX : width - 180,
              typeof n.destY === 'number' ? n.destY : pt.y,
              width,
              height,
              walls,
              80,
              36
            )
          : undefined;
      const spriteId = filterSpriteId(n.spriteId, allowedSprites);
      const lines = sanitizeDialogueLines(n.dialogueLines);
      const choices = sanitizeObjectiveChoices(n.choices);
      return {
        id: asStr(n.id, `npc_${idx + 1}`),
        name: asStr(n.name, 'Field Operative'),
        role,
        x: pt.x,
        y: pt.y,
        hp: Math.round(clampNum(n.hp, 80, 1500, 260)),
        speed: Math.round(clampNum(n.speed, 80, 260, 145)),
        ...(destPt ? { destX: destPt.x, destY: destPt.y, destRadius: Math.round(clampNum(n.destRadius, 60, 200, 100)) } : {}),
        ...(typeof n.objectiveId === 'string' && n.objectiveId ? { objectiveId: n.objectiveId } : {}),
        ...(lines.length > 0 ? { dialogueLines: lines } : {}),
        ...(choices ? { choices } : {}),
        ...(typeof n.triggerWaveId === 'string' && n.triggerWaveId ? { triggerWaveId: n.triggerWaveId } : {}),
        ...(spriteId ? { spriteId } : {}),
      };
    });

  const rawWaves = Array.isArray(input.waves) ? input.waves : [];
  const waves: LevelWave[] = rawWaves
    .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
    .slice(0, 12)
    .map((w, wIdx) => {
      const rawSpawns = Array.isArray(w.spawns) ? w.spawns : [];
      const spawns: LevelSpawn[] = rawSpawns
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 20)
        .map((s, sIdx) => {
          const pt = findSafePoint(
            typeof s.x === 'number' ? s.x : width * 0.65,
            typeof s.y === 'number' ? s.y : height * 0.5,
            width,
            height,
            walls,
            72,
            30
          );
          const spriteId = filterSpriteId(s.spriteId, allowedSprites);
          const out: LevelSpawn = {
            id: asStr(s.id, `sp_${wIdx + 1}_${sIdx + 1}`),
            type: pickEnum(s.type, ENEMY_TYPES, 'grunt'),
            x: pt.x,
            y: pt.y,
          };
          if (typeof s.tag === 'string' && s.tag.trim()) out.tag = s.tag.trim();
          if (s.isBoss === true) {
            out.isBoss = true;
            if (typeof s.bossName === 'string' && s.bossName.trim()) {
              out.bossName = s.bossName.trim();
            }
          }
          if (typeof s.hpOverride === 'number' && s.hpOverride > 0) out.hpOverride = Math.round(s.hpOverride);
          if (typeof s.shieldOverride === 'number' && s.shieldOverride >= 0) out.shieldOverride = Math.round(s.shieldOverride);
          if (typeof s.armorOverride === 'number' && s.armorOverride >= 0) out.armorOverride = Math.round(s.armorOverride);
          if (spriteId) out.spriteId = spriteId;
          return out;
        });

      return {
        id: asStr(w.id, `wave_${wIdx + 1}`),
        trigger: pickEnum(w.trigger, WAVE_TRIGGERS, wIdx === 0 ? 'start' : 'wave_cleared'),
        ...(typeof w.triggerId === 'string' && w.triggerId ? { triggerId: w.triggerId } : {}),
        spawns,
      };
    });

  if (waves.length === 0 || waves.every((w) => w.spawns.length === 0)) {
    const p1 = findSafePoint(width * 0.6, height * 0.35, width, height, walls);
    const p2 = findSafePoint(width * 0.72, height * 0.65, width, height, walls);
    waves.unshift({
      id: 'wave_start',
      trigger: 'start',
      spawns: [
        { id: 'sp_1_1', type: 'grunt', x: p1.x, y: p1.y },
        { id: 'sp_1_2', type: 'trooper', x: p2.x, y: p2.y },
      ],
    });
  } else if (!waves.some((w) => w.trigger === 'start')) {
    waves[0].trigger = 'start';
  }

  const rawObjectives = Array.isArray(input.objectives) ? input.objectives : [];
  const objectives: LevelObjective[] = rawObjectives
    .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
    .slice(0, 8)
    .map((o, idx) => {
      const type = pickEnum(o.type, OBJECTIVE_TYPES, 'clear_area');
      const spriteId = filterSpriteId(o.spriteId, allowedSprites);
      const out: LevelObjective = {
        id: asStr(o.id, `obj_${idx + 1}`),
        type,
        label: asStr(o.label, 'Complete mission objective'),
        ...(spriteId ? { spriteId } : {}),
      };

      const needsZone =
        type === 'hold_zone' ||
        type === 'extract' ||
        type === 'reach' ||
        type === 'defend' ||
        type === 'investigate' ||
        type === 'boss_encounter';
      if (needsZone || typeof o.x === 'number' || typeof o.y === 'number') {
        const pt = findSafePoint(
          typeof o.x === 'number' ? o.x : type === 'extract' ? width - 200 : width * 0.55,
          typeof o.y === 'number' ? o.y : type === 'extract' ? 220 : height * 0.5,
          width,
          height,
          walls,
          90,
          36
        );
        out.x = pt.x;
        out.y = pt.y;
        out.radius = Math.round(clampNum(o.radius, 60, 260, type === 'hold_zone' ? 125 : 95));
      }

      if (type === 'hold_zone' || type === 'survive' || type === 'defend') {
        out.duration = Math.round(clampNum(o.duration, 5, 120, 15));
      }

      if (typeof o.targetCount === 'number' && o.targetCount >= 0) {
        out.targetCount = Math.round(o.targetCount);
      }

      if (typeof o.targetObjectId === 'string' && o.targetObjectId) {
        out.targetObjectId = o.targetObjectId;
      }
      if (typeof o.targetNpcId === 'string' && o.targetNpcId) {
        out.targetNpcId = o.targetNpcId;
      }
      if (typeof o.targetSpawnId === 'string' && o.targetSpawnId) {
        out.targetSpawnId = o.targetSpawnId;
      }
      if (typeof o.targetTag === 'string' && o.targetTag) {
        out.targetTag = o.targetTag;
      }

      if (type === 'escort' || type === 'rescue') {
        const dest = findSafePoint(
          typeof o.destX === 'number' ? o.destX : width - 200,
          typeof o.destY === 'number' ? o.destY : height / 2,
          width,
          height,
          walls,
          90,
          36
        );
        out.destX = dest.x;
        out.destY = dest.y;
        out.destRadius = Math.round(clampNum(o.destRadius, 60, 220, 100));
      }

      if (type === 'boss_encounter') {
        out.bossName = asStr(o.bossName, 'Squad Commander');
        out.bossType = pickEnum(o.bossType, ENEMY_TYPES, 'heavy');
        out.bossHp = Math.round(clampNum(o.bossHp, 150, 2000, 420));
        out.bossShield = Math.round(clampNum(o.bossShield, 0, 1500, 240));
        out.bossArmor = Math.round(clampNum(o.bossArmor, 0, 1500, 320));
      }

      if (type === 'decide') {
        out.choices = sanitizeObjectiveChoices(o.choices) ?? [
          {
            id: 'choice_a',
            label: 'Breach main conduit',
            outcomeText: 'Main conduit breached.',
            scoreBonus: 200,
          },
          {
            id: 'choice_b',
            label: 'Reroute auxiliary grid',
            outcomeText: 'Auxiliary power rerouted.',
            scoreBonus: 150,
          },
        ];
      }

      if (type === 'dialogue') {
        out.persuasionLabel =
          typeof o.persuasionLabel === 'string' && o.persuasionLabel ? o.persuasionLabel : undefined;
        out.persuasionSuccessText =
          typeof o.persuasionSuccessText === 'string' && o.persuasionSuccessText
            ? o.persuasionSuccessText
            : undefined;
        out.persuasionSuccessRate =
          typeof o.persuasionSuccessRate === 'number'
            ? clampNum(o.persuasionSuccessRate, 0.1, 1, 0.75)
            : undefined;
        const dLines = sanitizeDialogueLines(o.dialogueLines);
        if (dLines.length > 0) out.dialogueLines = dLines;
      }

      if (typeof o.onCompleteWaveId === 'string' && o.onCompleteWaveId) {
        out.onCompleteWaveId = o.onCompleteWaveId;
      }
      const completeDialogue = sanitizeDialogueLines(o.onCompleteDialogue);
      if (completeDialogue.length > 0) out.onCompleteDialogue = completeDialogue;

      return out;
    });

  if (objectives.length === 0) {
    objectives.push({
      id: 'obj_clear_1',
      type: 'clear_area',
      label: 'Clear all hostile forces',
    });
  }

  // Ensure required interactables or NPCs exist for objective types that depend on them
  const kindForObj: Partial<Record<ObjectiveType, InteractableKind>> = {
    interact: 'terminal',
    retrieve: 'collectible',
    sabotage: 'sabotage_target',
    investigate: 'clue',
  };
  for (const obj of objectives) {
    const neededKind = kindForObj[obj.type];
    if (neededKind) {
      const hasMatching = interactables.some(
        (i) => i.id === obj.targetObjectId || i.objectiveId === obj.id || i.kind === neededKind
      );
      if (!hasMatching) {
        const pt = findSafePoint(
          obj.x ?? width * 0.6,
          obj.y ?? height * 0.5,
          width,
          height,
          walls,
          90,
          36
        );
        const newId = `auto_${neededKind}_${interactables.length + 1}`;
        interactables.push({
          id: newId,
          kind: neededKind,
          label: obj.label,
          x: pt.x,
          y: pt.y,
          radius: 42,
          interactDuration: neededKind === 'collectible' ? 0 : 1.5,
          ...(neededKind === 'sabotage_target' ? { hp: 200 } : {}),
          ...(neededKind === 'clue' ? { clueText: 'Intel telemetry recovered.' } : {}),
          objectiveId: obj.id,
        });
        obj.targetObjectId = newId;
      }
    }

    if (obj.type === 'defend' || obj.type === 'escort' || obj.type === 'rescue' || obj.type === 'dialogue') {
      const role: NpcRole = obj.type;
      const hasMatchingNpc = npcs.some(
        (n) => n.id === obj.targetNpcId || n.role === role
      );
      if (!hasMatchingNpc && (obj.type !== 'dialogue' || !obj.targetNpcId)) {
        const pt = findSafePoint(
          obj.x ?? width * 0.48,
          obj.y ?? height * 0.5,
          width,
          height,
          walls,
          90,
          36
        );
        const newNpcId = `auto_npc_${npcs.length + 1}`;
        npcs.push({
          id: newNpcId,
          name:
            role === 'rescue'
              ? 'Captive Tech'
              : role === 'escort'
              ? 'VIP Specialist'
              : role === 'dialogue'
              ? 'Field Contact'
              : 'Defense Engineer',
          role,
          x: pt.x,
          y: pt.y,
          hp: 260,
          speed: 145,
          ...(role === 'escort' || role === 'rescue'
            ? {
                destX: obj.destX ?? width - 200,
                destY: obj.destY ?? height / 2,
                destRadius: obj.destRadius ?? 100,
              }
            : {}),
          ...(obj.dialogueLines?.length ? { dialogueLines: obj.dialogueLines } : {}),
          objectiveId: obj.id,
        });
        obj.targetNpcId = newNpcId;
      }
    }

    if (obj.type === 'decide' && !obj.targetObjectId && !obj.targetNpcId) {
      const existingTerm = interactables.find((i) => i.kind === 'terminal' && !i.objectiveId);
      if (existingTerm) {
        existingTerm.objectiveId = obj.id;
        obj.targetObjectId = existingTerm.id;
      } else {
        const pt = findSafePoint(
          obj.x ?? width * 0.55,
          obj.y ?? height * 0.5,
          width,
          height,
          walls,
          90,
          36
        );
        const newTermId = `auto_decide_terminal_${interactables.length + 1}`;
        interactables.push({
          id: newTermId,
          kind: 'terminal',
          label: obj.label,
          x: pt.x,
          y: pt.y,
          radius: 42,
          interactDuration: 1.0,
          objectiveId: obj.id,
        });
        obj.targetObjectId = newTermId;
      }
    }
  }

  let dialogue = sanitizeDialogueLines(input.dialogue);
  const objectiveIds = new Set(objectives.map((o) => o.id));
  const waveIds = new Set(waves.map((w) => w.id));

  // Clear invalid triggerId references so untargeted spreading works cleanly
  dialogue = dialogue.map((d) => {
    if (!d.triggerId) return d;
    if (d.trigger === 'objective_complete' && !objectiveIds.has(d.triggerId)) {
      return { ...d, triggerId: undefined };
    }
    if (d.trigger === 'wave_cleared' && !waveIds.has(d.triggerId)) {
      return { ...d, triggerId: undefined };
    }
    return d;
  });

  // Guard against multiple dialogue lines dumping at mission start:
  // Keep 1 opening 'start' line and distribute extras across open objective/wave transitions.
  const startIndices = dialogue
    .map((d, i) => (d.trigger === 'start' ? i : -1))
    .filter((i) => i !== -1);

  if (startIndices.length > 1) {
    const targetedObjIds = new Set(
      dialogue
        .filter((d) => d.trigger === 'objective_complete' && d.triggerId)
        .map((d) => d.triggerId!)
    );
    const availableObjIds = objectives
      .slice(0, Math.max(0, objectives.length - 1))
      .filter((o) => !targetedObjIds.has(o.id) && !(o.onCompleteDialogue?.length))
      .map((o) => o.id);
    const targetedWaveIds = new Set(
      dialogue
        .filter((d) => d.trigger === 'wave_cleared' && d.triggerId)
        .map((d) => d.triggerId!)
    );
    const availableWaveIds = waves
      .filter((w) => w.trigger === 'wave_cleared' && !targetedWaveIds.has(w.id))
      .map((w) => w.id);

    const extraIndices = startIndices.slice(1);
    extraIndices.forEach((dIdx, offset) => {
      if (offset < availableObjIds.length) {
        dialogue[dIdx] = {
          ...dialogue[dIdx],
          trigger: 'objective_complete',
          triggerId: availableObjIds[offset],
        };
      } else if (offset - availableObjIds.length < availableWaveIds.length) {
        dialogue[dIdx] = {
          ...dialogue[dIdx],
          trigger: 'wave_cleared',
          triggerId: availableWaveIds[offset - availableObjIds.length],
        };
      } else if (objectives.length > 1) {
        dialogue[dIdx] = {
          ...dialogue[dIdx],
          trigger: 'objective_complete',
        };
      }
    });
  }

  const floorSpriteId = filterSpriteId(input.floorSpriteId, allowedSprites);
  const wallSpriteId = filterSpriteId(input.wallSpriteId, allowedSprites);
  const halfCoverSpriteId = filterSpriteId(input.halfCoverSpriteId, allowedSprites);

  return {
    id: asStr(input.id, `level_ai_${Date.now().toString(36)}`).toLowerCase().replace(/[^a-z0-9_-]+/g, '_'),
    title: asStr(input.title, 'Generated Mission'),
    briefingText: asStr(input.briefingText, 'Eliminate hostile forces and complete mission objectives.'),
    width,
    height,
    playerStart,
    walls,
    halfCover,
    objectives,
    waves,
    dialogue,
    interactables,
    npcs,
    assets: {},
    ...(floorSpriteId ? { floorSpriteId } : {}),
    ...(wallSpriteId ? { wallSpriteId } : {}),
    ...(halfCoverSpriteId ? { halfCoverSpriteId } : {}),
  };
}

export async function generateLevelWithGemini(
  prompt: string,
  spriteIds: string[] = []
): Promise<LevelData> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const cleanSpriteIds = Array.from(
    new Set(
      spriteIds
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 60);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Mission Prompt:\n${prompt.trim()}`,
    config: {
      systemInstruction: buildSystemInstruction(cleanSpriteIds),
      responseMimeType: 'application/json',
      responseSchema: LEVEL_DATA_RESPONSE_SCHEMA,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Failed to parse generated JSON level data.');
  }

  return sanitizeGeneratedLevel(parsed, cleanSpriteIds);
}

export async function editLevelWithGemini(
  prompt: string,
  currentLevel: LevelData,
  spriteIds: string[] = []
): Promise<LevelData> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const cleanSpriteIds = Array.from(
    new Set(
      spriteIds
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 60);

  // Strip heavy assets/dataUrls before sending current level context
  const { assets: _omitAssets, ...compactLevel } = currentLevel;

  const editInstruction = `${buildSystemInstruction(cleanSpriteIds)}

EDIT MODE INSTRUCTIONS:
- You are editing an EXISTING LevelData JSON object provided in the prompt.
- Preserve existing id, title, briefingText, dimensions, walls, halfCover, objectives, waves, dialogue, interactables, npcs, and sprite IDs unless the user's edit instructions ask to modify, expand, add, or remove them.
- If the user asks to expand the map, add new corridors/rooms, move objectives further apart, or rebalance waves/dialogue, update all affected coordinates consistently so nothing clips outside [80, width - 80] x [80, height - 80] or overlaps inside solid walls.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `EXISTING LEVEL JSON:\n${JSON.stringify(compactLevel)}\n\nEDIT INSTRUCTIONS:\n${prompt.trim()}`,
    config: {
      systemInstruction: editInstruction,
      responseMimeType: 'application/json',
      responseSchema: LEVEL_DATA_RESPONSE_SCHEMA,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Failed to parse edited JSON level data.');
  }

  const sanitized = sanitizeGeneratedLevel(parsed, cleanSpriteIds);
  sanitized.id = currentLevel.id;
  if (currentLevel.assets) {
    sanitized.assets = { ...currentLevel.assets };
  }
  return sanitized;
}

