// Constants for When the Mountain Calls: the pass, its regions, quests, gear
// and the creatures that live in it. Nothing here is borrowed: every name,
// place and creature is invented for this game.

// The pass is a 3x3 grid of regions; each region is one room on the map.
export const REGION_COLS = 3;
export const REGION_ROWS = 3;
export const ROOM_W = 24;
export const ROOM_H = 11;
export const GAP = 2; // corridor width between neighbouring rooms
export const MAP_W = REGION_COLS * ROOM_W + (REGION_COLS - 1) * GAP;
export const MAP_H = REGION_ROWS * ROOM_H + (REGION_ROWS - 1) * GAP;

// Tile characters (plain ASCII only).
export const T = {
  WALL: '#',
  FLOOR: '.',
  SNOW: ',',
  ICE: '~',
  CHASM: ' ',
  BRIDGE: '=',
  FOREST: 'T',
  RUBBLE: '%',
  DOOR: '+',
  SHRINE: '!',
  CHEST: '$',
  DEN: 'O',
  STAIR: '>',
};

// The nine regions, in reading order. Theme drives terrain and encounters.
export const REGIONS = [
  { id: 1, name: 'Base Camp', theme: 'camp', blurb: 'Tents, a cold fire pit, the last safe ground.' },
  { id: 2, name: 'Pine Forest', theme: 'forest', blurb: 'Snow-heavy pines. Something moves between the trunks.' },
  { id: 3, name: 'Frozen Lake', theme: 'ice', blurb: 'A lake of black ice. No grip without crampons.' },
  { id: 4, name: 'Dark Hollow', theme: 'dark', blurb: 'No light reaches here. The dark has teeth.' },
  { id: 5, name: 'Chasm Crossing', theme: 'chasm', blurb: 'A rope bridge over a drop you cannot see the bottom of.' },
  { id: 6, name: 'Old Shrine', theme: 'shrine', blurb: 'A weathered shrine. Someone carved the truth here.' },
  { id: 7, name: 'Wolf Den', theme: 'den', blurb: 'Bones, old and new. The pack dens here.' },
  { id: 8, name: 'Troll Bridge', theme: 'bridge', blurb: 'A stone bridge. A troll collects the toll.' },
  { id: 9, name: 'The Summit', theme: 'summit', blurb: 'The top of the world. The mountain is listening.' },
];

export function regionAt(col, row) {
  return REGIONS[row * REGION_COLS + col];
}

// One quest per seed: recover a relic, break a curse, or drive out a beast.
export const QUESTS = {
  relic: {
    key: 'relic',
    name: 'Recover the Sun Relic',
    goal: 'Carry the Sun Relic from the Summit back to Base Camp.',
    targetRegion: 9,
    needs: ['rope', 'crampons'],
  },
  curse: {
    key: 'curse',
    name: 'Break the Frost Curse',
    goal: 'Break the curse at the Old Shrine, then return to Base Camp.',
    targetRegion: 6,
    needs: ['torch', 'charm'],
  },
  beast: {
    key: 'beast',
    name: 'Drive Out the Stone Beast',
    goal: 'Slay the Stone Beast in its den, then return to Base Camp.',
    targetRegion: 7,
    needs: ['ember-blade'],
  },
};
export const QUEST_KEYS = ['relic', 'curse', 'beast'];

// Gear. Each piece opens one kind of danger; the pass will not let you past
// without it. id, name, glyph shown on the map, and what it unlocks.
export const GEAR = {
  torch: { id: 'torch', name: 'Torch', glyph: '*', note: 'Light for the Dark Hollow; fire scares wolves.' },
  rope: { id: 'rope', name: 'Climbing Rope', glyph: 'o', note: 'Cross the chasm bridge safely.' },
  crampons: { id: 'crampons', name: 'Crampons', glyph: 'x', note: 'Grip on the Frozen Lake ice.' },
  charm: { id: 'charm', name: 'Thaw Charm', glyph: '&', note: 'Breaks the Frost Curse at the shrine.' },
  'ember-blade': { id: 'ember-blade', name: 'Ember Blade', glyph: '/', note: 'The only edge that cuts the Stone Beast.' },
};

// Where each piece of gear is found (region id). The quest's needs are always
// reachable before the target; the rest are optional help.
export const GEAR_HOME = {
  torch: 2,
  rope: 4,
  crampons: 3,
  charm: 4,
  'ember-blade': 8,
};

// Creatures. hp, attack damage, and the region themes they haunt.
export const FOES = {
  wolf: { kind: 'wolf', glyph: 'w', name: 'Snow Wolf', hp: 6, atk: 3, regions: [2, 7] },
  bat: { kind: 'bat', glyph: 'b', name: 'Cave Bat', hp: 3, atk: 2, regions: [4] },
  wraith: { kind: 'wraith', glyph: 'W', name: 'Frost Wraith', hp: 8, atk: 3, regions: [4], needsTorch: true },
  troll: { kind: 'troll', glyph: 'T', name: 'Bridge Troll', hp: 12, atk: 4, regions: [8] },
  beast: { kind: 'beast', glyph: 'B', name: 'Stone Beast', hp: 12, atk: 5, regions: [7], needsBlade: true },
};

export const PLAYER_MAX_HP = 20;
export const PLAYER_ATK = 4;
