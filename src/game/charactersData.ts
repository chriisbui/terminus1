import { CharacterDef } from './types';

export const CHARACTERS_DATA: CharacterDef[] = [
  {
    id: 'tactical_ops',
    name: 'Tactical Ops',
    role: 'Command',
  },
  {
    id: 'shuttle_pilot',
    name: 'Shuttle Pilot',
    role: 'Squadmate',
  },
  {
    id: 'vanguard_hq',
    name: 'Vanguard HQ',
    role: 'Command',
  },
  {
    id: 'squad_vanguard',
    name: 'Vanguard Lead',
    role: 'Squadmate',
  },
  {
    id: 'field_contact',
    name: 'Field Contact',
    role: 'Informant',
  },
  {
    id: 'commander_vex',
    name: 'Commander Vex',
    role: 'Mercenary',
  },
];

export function cloneCharacterDef(char: CharacterDef): CharacterDef {
  return { ...char };
}

export function createBlankCharacter(existingCount = 0): CharacterDef {
  const suffix = Date.now().toString(36).slice(-4);
  return {
    id: `char_${existingCount + 1}_${suffix}`,
    name: 'New Character',
    role: 'Squadmate',
  };
}
