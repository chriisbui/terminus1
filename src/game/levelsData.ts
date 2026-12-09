import { LevelData, LevelInteractable, LevelNpc, LevelObjective, ObjectiveType } from './types';

/**
 * ============================================================================
 * LEVELS DATA (Data-Driven Campaign & Skirmish Definitions)
 * ============================================================================
 * Duplicate any object in LEVELS_DATA (or paste exported JSON from Dev Mode)
 * to add new missions without touching engine code.
 * ============================================================================
 */
export const LEVELS_DATA: LevelData[] = [
  {
    id: 'level_1_meridian',
    title: '01 · Outpost Meridian',
    briefingText:
      'Mercenary patrols have seized the Meridian courtyard. Breach the perimeter, clear both hostile waves using waist-high cover and power combos, then reach the north-east extraction pad.',
    width: 1920,
    height: 1200,
    playerStart: { x: 320, y: 600 },
    walls: [
      { id: 'w_gate_n', x: 640, y: 180, w: 60, h: 240 },
      { id: 'w_gate_s', x: 640, y: 780, w: 60, h: 240 },
      { id: 'w_pillar_nw', x: 1120, y: 280, w: 80, h: 120 },
      { id: 'w_pillar_sw', x: 1120, y: 800, w: 80, h: 120 },
      { id: 'w_bunker_e', x: 1520, y: 480, w: 60, h: 240 },
    ],
    halfCover: [
      { id: 'c_entry_n', x: 460, y: 460, w: 40, h: 110 },
      { id: 'c_entry_s', x: 460, y: 640, w: 40, h: 110 },
      { id: 'c_mid_w', x: 840, y: 500, w: 46, h: 200 },
      { id: 'c_mid_n', x: 960, y: 380, w: 140, h: 40 },
      { id: 'c_mid_s', x: 960, y: 780, w: 140, h: 40 },
      { id: 'c_east_n', x: 1320, y: 340, w: 120, h: 40 },
      { id: 'c_east_s', x: 1320, y: 820, w: 120, h: 40 },
    ],
    objectives: [
      {
        id: 'obj_elim_1',
        type: 'eliminate',
        label: 'Eliminate hostile patrol waves',
      },
      {
        id: 'obj_extract_1',
        type: 'extract',
        label: 'Reach the extraction zone',
        x: 1720,
        y: 220,
        radius: 90,
      },
    ],
    waves: [
      {
        id: 'w1_vanguard',
        trigger: 'start',
        spawns: [
          { id: 's1_1', type: 'grunt', x: 940, y: 520 },
          { id: 's1_2', type: 'grunt', x: 940, y: 680 },
          { id: 's1_3', type: 'trooper', x: 1240, y: 480 },
          { id: 's1_4', type: 'trooper', x: 1240, y: 720 },
        ],
      },
      {
        id: 'w2_reinforcements',
        trigger: 'wave_cleared',
        spawns: [
          { id: 's2_1', type: 'grunt', x: 1380, y: 240 },
          { id: 's2_2', type: 'grunt', x: 1380, y: 960 },
          { id: 's2_3', type: 'trooper', x: 1420, y: 580 },
          { id: 's2_4', type: 'heavy', x: 1640, y: 600 },
        ],
      },
      {
        id: 'w3_ambush',
        trigger: 'objective_complete',
        spawns: [
          { id: 's3_1', type: 'grunt', x: 1580, y: 360 },
          { id: 's3_2', type: 'trooper', x: 1760, y: 420 },
        ],
      },
    ],
    dialogue: [
      {
        trigger: 'start',
        speaker: 'Shuttle Pilot',
        text: 'Touchdown confirmed. Hostile squad ahead—use Shift near low cover to block incoming fire, or Space to dash past it.',
      },
      {
        trigger: 'wave_cleared',
        speaker: 'Tactical Ops',
        text: 'First squad down, but armored Heavy signatures are breaching the east flank. Strip shields with Overload or SMG, then melt armor!',
      },
      {
        trigger: 'objective_complete',
        speaker: 'Shuttle Pilot',
        text: 'Courtyard clear! Extraction beacon is live in the north-east sector. Watch for stragglers on your way to the pad.',
      },
    ],
    interactables: [],
    npcs: [],
  },
  {
    id: 'level_2_relay',
    title: '02 · Relay Station Theta',
    briefingText:
      'Hold the central communications uplink for 15 seconds while the decryption key uploads. Heavy shock teams will converge from all flanks—defend the circle, then fight to the western shuttle pad.',
    width: 1920,
    height: 1200,
    playerStart: { x: 960, y: 980 },
    walls: [
      { id: 'w_core_nw', x: 740, y: 380, w: 60, h: 140 },
      { id: 'w_core_ne', x: 1120, y: 380, w: 60, h: 140 },
      { id: 'w_core_sw', x: 740, y: 680, w: 60, h: 140 },
      { id: 'w_core_se', x: 1120, y: 680, w: 60, h: 140 },
      { id: 'w_flank_w', x: 380, y: 480, w: 60, h: 240 },
      { id: 'w_flank_e', x: 1480, y: 480, w: 60, h: 240 },
    ],
    halfCover: [
      { id: 'c_uplink_n', x: 880, y: 440, w: 160, h: 38 },
      { id: 'c_uplink_s', x: 880, y: 722, w: 160, h: 38 },
      { id: 'c_uplink_w', x: 800, y: 540, w: 38, h: 120 },
      { id: 'c_uplink_e', x: 1082, y: 540, w: 38, h: 120 },
      { id: 'c_outer_nw', x: 520, y: 260, w: 140, h: 40 },
      { id: 'c_outer_ne', x: 1260, y: 260, w: 140, h: 40 },
    ],
    objectives: [
      {
        id: 'obj_hold_2',
        type: 'hold_zone',
        label: 'Hold the Relay Uplink',
        x: 960,
        y: 600,
        radius: 130,
        duration: 15,
      },
      {
        id: 'obj_extract_2',
        type: 'extract',
        label: 'Extract at the West Pad',
        x: 200,
        y: 600,
        radius: 90,
      },
    ],
    waves: [
      {
        id: 'r1_assault',
        trigger: 'start',
        spawns: [
          { id: 'r1_1', type: 'grunt', x: 600, y: 300 },
          { id: 'r1_2', type: 'grunt', x: 1320, y: 300 },
          { id: 'r1_3', type: 'trooper', x: 960, y: 200 },
          { id: 'r1_4', type: 'trooper', x: 520, y: 760 },
        ],
      },
      {
        id: 'r2_breach',
        trigger: 'wave_cleared',
        spawns: [
          { id: 'r2_1', type: 'heavy', x: 640, y: 220 },
          { id: 'r2_2', type: 'heavy', x: 1280, y: 220 },
          { id: 'r2_3', type: 'trooper', x: 1400, y: 600 },
          { id: 'r2_4', type: 'grunt', x: 540, y: 600 },
        ],
      },
      {
        id: 'r3_intercept',
        trigger: 'objective_complete',
        spawns: [
          { id: 'r3_1', type: 'trooper', x: 320, y: 400 },
          { id: 'r3_2', type: 'grunt', x: 320, y: 800 },
          { id: 'r3_3', type: 'heavy', x: 260, y: 600 },
        ],
      },
    ],
    dialogue: [
      {
        trigger: 'start',
        speaker: 'Tactical Ops',
        text: 'Step inside the central relay ring to start the 15-second upload. Prime targets with Singularity or Incinerate and detonate clusters!',
      },
      {
        trigger: 'wave_cleared',
        speaker: 'Tactical Ops',
        text: 'Armored Heavy units closing on the uplink! Stay inside the ring whenever possible.',
      },
      {
        trigger: 'objective_complete',
        speaker: 'Shuttle Pilot',
        text: 'Data secured! Evac bird is waiting on the western pad—punch through the intercept squad and extract.',
      },
    ],
    interactables: [],
    npcs: [],
  },
];

export const OBJECTIVE_TYPE_META: Array<{
  type: ObjectiveType;
  label: string;
  description: string;
}> = [
  { type: 'eliminate', label: 'Eliminate', description: 'Kill specified enemy, tag group, or target count' },
  { type: 'clear_area', label: 'Clear Area', description: 'Eliminate all hostile units in the sector' },
  { type: 'hold_zone', label: 'Hold Zone', description: 'Stand inside the zone for a set duration' },
  { type: 'extract', label: 'Extract', description: 'Reach the extraction pad' },
  { type: 'interact', label: 'Interact', description: 'Activate a terminal or switch' },
  { type: 'retrieve', label: 'Retrieve', description: 'Collect data cores or supply items' },
  { type: 'defend', label: 'Defend', description: 'Protect an NPC or zone for a duration' },
  { type: 'escort', label: 'Escort', description: 'Accompany an NPC to a destination' },
  { type: 'investigate', label: 'Investigate', description: 'Search clue points in the area' },
  { type: 'sabotage', label: 'Sabotage', description: 'Destroy or disable enemy equipment' },
  { type: 'rescue', label: 'Rescue', description: 'Locate, free, and extract an individual' },
  { type: 'survive', label: 'Survive', description: 'Stay alive until the timer expires' },
  { type: 'reach', label: 'Reach', description: 'Travel to a designated waypoint' },
  { type: 'decide', label: 'Decide', description: 'Make a branching tactical/narrative choice' },
  { type: 'boss_encounter', label: 'Boss Encounter', description: 'Defeat a designated boss enemy' },
  { type: 'dialogue', label: 'Dialogue', description: 'Complete a conversation or persuasion check' },
];

export function createDefaultObjective(
  type: ObjectiveType,
  arenaWidth = 1920,
  arenaHeight = 1200
): LevelObjective {
  const id = `obj_${type}_${Date.now().toString(36).slice(-4)}`;
  const cx = Math.round(arenaWidth / 2);
  const cy = Math.round(arenaHeight / 2);

  switch (type) {
    case 'eliminate':
      return {
        id,
        type,
        label: 'Eliminate target hostiles',
        targetCount: 0,
        targetTag: '',
      };
    case 'clear_area':
      return {
        id,
        type,
        label: 'Clear all hostile forces',
      };
    case 'hold_zone':
      return {
        id,
        type,
        label: 'Hold the target zone',
        x: cx,
        y: cy,
        radius: 120,
        duration: 15,
      };
    case 'extract':
      return {
        id,
        type,
        label: 'Reach the extraction zone',
        x: Math.max(120, arenaWidth - 200),
        y: 220,
        radius: 90,
      };
    case 'interact':
      return {
        id,
        type,
        label: 'Activate security terminal',
        targetCount: 1,
        targetObjectId: '',
      };
    case 'retrieve':
      return {
        id,
        type,
        label: 'Retrieve encrypted data',
        targetCount: 1,
        targetObjectId: '',
      };
    case 'defend':
      return {
        id,
        type,
        label: 'Defend the VIP / relay',
        x: cx,
        y: cy,
        radius: 140,
        duration: 20,
        targetNpcId: '',
        targetObjectId: '',
      };
    case 'escort':
      return {
        id,
        type,
        label: 'Escort VIP to safe zone',
        targetNpcId: '',
        destX: Math.max(140, arenaWidth - 220),
        destY: cy,
        destRadius: 100,
      };
    case 'investigate':
      return {
        id,
        type,
        label: 'Investigate sector clues',
        x: cx,
        y: cy,
        radius: 260,
        targetCount: 2,
      };
    case 'sabotage':
      return {
        id,
        type,
        label: 'Sabotage hostile equipment',
        targetCount: 1,
        targetObjectId: '',
      };
    case 'rescue':
      return {
        id,
        type,
        label: 'Rescue captive and extract',
        targetNpcId: '',
        destX: Math.max(140, arenaWidth - 220),
        destY: cy,
        destRadius: 100,
      };
    case 'survive':
      return {
        id,
        type,
        label: 'Survive the ambush',
        duration: 25,
      };
    case 'reach':
      return {
        id,
        type,
        label: 'Reach target waypoint',
        x: Math.max(140, arenaWidth - 240),
        y: cy,
        radius: 90,
      };
    case 'decide':
      return {
        id,
        type,
        label: 'Make a tactical decision',
        choices: [
          {
            id: 'choice_a',
            label: 'Overload reactor (Trigger ambush)',
            outcomeText: 'Reactor overloaded! Enemy reinforcements inbound.',
            scoreBonus: 250,
          },
          {
            id: 'choice_b',
            label: 'Seal bulkheads quietly',
            outcomeText: 'Bulkheads sealed. Securing perimeter cleanly.',
            scoreBonus: 150,
          },
        ],
      };
    case 'boss_encounter':
      return {
        id,
        type,
        label: 'Defeat the Squad Commander',
        x: Math.round(arenaWidth * 0.72),
        y: cy,
        bossName: 'Commander Vex',
        bossType: 'heavy',
        bossHp: 420,
        bossShield: 240,
        bossArmor: 320,
      };
    case 'dialogue':
      return {
        id,
        type,
        label: 'Speak with field contact',
        targetNpcId: '',
        persuasionLabel: '[Persuade] Stand down and hand over the codes',
        persuasionSuccessText: 'Contact convinced. Access codes transferred.',
        persuasionSuccessRate: 0.75,
        dialogueLines: [
          {
            trigger: 'manual',
            speaker: 'Field Contact',
            text: 'Hold fire! These corridors are crawling with mercs. Why should I trust you with the uplink codes?',
          },
        ],
      };
  }
}

export function createDefaultInteractable(
  kind: LevelInteractable['kind'],
  x: number,
  y: number
): LevelInteractable {
  const id = `${kind}_${Date.now().toString(36).slice(-4)}`;
  switch (kind) {
    case 'terminal':
      return {
        id,
        kind,
        label: 'Access Terminal',
        x,
        y,
        radius: 42,
        interactDuration: 1.5,
      };
    case 'collectible':
      return {
        id,
        kind,
        label: 'Data Core',
        x,
        y,
        radius: 36,
        interactDuration: 0,
      };
    case 'sabotage_target':
      return {
        id,
        kind,
        label: 'Relay Generator',
        x,
        y,
        radius: 44,
        interactDuration: 2.0,
        hp: 180,
      };
    case 'clue':
      return {
        id,
        kind,
        label: 'Intel Clue',
        x,
        y,
        radius: 40,
        interactDuration: 1.0,
        clueText: 'Encrypted transmission logs point toward the east bulkhead.',
      };
  }
}

export function createDefaultNpc(
  role: LevelNpc['role'],
  x: number,
  y: number,
  arenaWidth = 1920
): LevelNpc {
  const id = `npc_${Date.now().toString(36).slice(-4)}`;
  return {
    id,
    name:
      role === 'rescue'
        ? 'Captive Tech'
        : role === 'escort'
        ? 'VIP Specialist'
        : role === 'defend'
        ? 'Defense Engineer'
        : role === 'dialogue'
        ? 'Informant'
        : 'Allied Trooper',
    role,
    x,
    y,
    hp: 250,
    speed: 145,
    destX: Math.max(140, arenaWidth - 220),
    destY: y,
    destRadius: 100,
    dialogueLines:
      role === 'dialogue'
        ? [
            {
              trigger: 'manual',
              speaker: 'Informant',
              text: 'Mercenary patrols are guarding the main relay. Take the side flank or disable their jammer first.',
            },
          ]
        : [],
  };
}

export function cloneLevelData(level: LevelData): LevelData {
  const cloned = JSON.parse(JSON.stringify(level)) as LevelData;
  if (!cloned.interactables) cloned.interactables = [];
  if (!cloned.npcs) cloned.npcs = [];
  if (!cloned.assets) cloned.assets = {};
  return cloned;
}

export function createBlankLevel(): LevelData {
  return {
    id: `custom_level_${Date.now().toString(36)}`,
    title: 'Custom Arena',
    briefingText: 'Custom tactical mission created in Dev Mode.',
    width: 1920,
    height: 1200,
    playerStart: { x: 320, y: 600 },
    walls: [{ id: 'w_1', x: 760, y: 420, w: 60, h: 360 }],
    halfCover: [
      { id: 'c_1', x: 540, y: 520, w: 44, h: 160 },
      { id: 'c_2', x: 1080, y: 520, w: 44, h: 160 },
    ],
    objectives: [
      {
        id: 'obj_elim',
        type: 'clear_area',
        label: 'Clear all hostile forces',
      },
    ],
    waves: [
      {
        id: 'w_start',
        trigger: 'start',
        spawns: [
          { id: 'sp_1', type: 'grunt', x: 1240, y: 500 },
          { id: 'sp_2', type: 'trooper', x: 1240, y: 700 },
        ],
      },
    ],
    dialogue: [],
    interactables: [],
    npcs: [],
    assets: {},
  };
}
