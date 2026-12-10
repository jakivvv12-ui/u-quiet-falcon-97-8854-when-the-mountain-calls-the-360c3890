// World generation and turn logic for When the Mountain Calls.
// A seeded pass of nine connected regions. The player walks it one keyboard
// turn at a time; every turn the creatures get theirs.
import { makeRng, int, pick, shuffle } from './random.js';
import {
  MAP_W, MAP_H, ROOM_W, ROOM_H, GAP, REGION_COLS, T, REGIONS, regionAt,
  QUESTS, QUEST_KEYS, GEAR, GEAR_HOME, FOES, PLAYER_MAX_HP, PLAYER_ATK,
} from './config.js';

function roomOrigin(regionId) {
  const idx = regionId - 1;
  const col = idx % REGION_COLS;
  const row = Math.floor(idx / REGION_COLS);
  return { x: col * (ROOM_W + GAP), y: row * (ROOM_H + GAP) };
}

function roomCentre(regionId) {
  const o = roomOrigin(regionId);
  return { x: o.x + Math.floor(ROOM_W / 2), y: o.y + Math.floor(ROOM_H / 2) };
}

/** Build a fresh world from a seed. Everything derives from the seed. */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const questKey = QUEST_KEYS[seed % QUEST_KEYS.length];
  const quest = QUESTS[questKey];

  // Tiles: a flat array of chars, MAP_W x MAP_H, all wall to start.
  const tiles = new Array(MAP_W * MAP_H).fill(T.WALL);
  const at = (x, y) => tiles[y * MAP_W + x];
  const set = (x, y, c) => { tiles[y * MAP_W + x] = c; };

  // Carve each region room with its theme floor.
  for (const r of REGIONS) {
    const o = roomOrigin(r.id);
    const floor = r.theme === 'forest' ? T.SNOW : T.FLOOR;
    for (let y = 1; y < ROOM_H - 1; y += 1) {
      for (let x = 1; x < ROOM_W - 1; x += 1) set(o.x + x, o.y + y, floor);
    }
    // A few trees in the forest, a few snow drifts elsewhere.
    if (r.theme === 'forest') {
      for (let i = 0; i < 9; i += 1) set(o.x + int(rng, 2, ROOM_W - 3), o.y + int(rng, 2, ROOM_H - 3), T.FOREST);
    }
    if (r.theme === 'dark') {
      for (let i = 0; i < 6; i += 1) set(o.x + int(rng, 2, ROOM_W - 3), o.y + int(rng, 2, ROOM_H - 3), T.SNOW);
    }
  }

  // The Frozen Lake: an ice pond across the middle of region 3. You can walk
  // around it, but the straight way across needs crampons.
  {
    const o = roomOrigin(3);
    for (let y = 3; y <= 7; y += 1) {
      for (let x = 8; x <= 15; x += 1) set(o.x + x, o.y + y, T.ICE);
    }
  }

  // The Summit: the relic chest sits on an ice shelf. No crampons, no relic.
  {
    const o = roomOrigin(9);
    const cx = o.x + Math.floor(ROOM_W / 2);
    const cy = o.y + Math.floor(ROOM_H / 2);
    for (let y = cy - 1; y <= cy + 1; y += 1) {
      for (let x = cx - 2; x <= cx + 2; x += 1) set(x, y, T.ICE);
    }
  }

  // The chasm: a rift down region 5 with a single rope bridge. The rift
  // sits off the middle column so the north/south doors stay open; the
  // only way across it east-west is the bridge, on the door row, and the
  // bridge needs the rope. (A band on the door row trapped both doors:
  // the bridge could only be reached from above or below, and a player
  // stepping in from the west door could not move at all.)
  {
    const o = roomOrigin(5);
    const bx = o.x + 8;
    const by = o.y + Math.floor(ROOM_H / 2);
    for (let y = 1; y < ROOM_H - 1; y += 1) set(bx, o.y + y, T.CHASM);
    set(bx, by, T.BRIDGE);
  }

  // Doors between neighbouring rooms (corridors through the gaps). Each door
  // knows the two regions it joins, so the rockfall can never seal a region.
  const doors = [];
  function carveDoor(x, y, a, b) {
    set(x, y, T.DOOR);
    doors.push({ x, y, a, b });
  }
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const a = regionAt(col, row);
      const b = regionAt(col + 1, row);
      const y = roomOrigin(a.id).y + Math.floor(ROOM_H / 2);
      const x1 = roomOrigin(a.id).x + ROOM_W - 1;
      const x2 = roomOrigin(b.id).x;
      carveDoor(x1, y, a.id, b.id);
      set(x1 + 1, y, T.FLOOR);
      set(x1 + 2, y, T.FLOOR);
      carveDoor(x2, y, a.id, b.id);
    }
  }
  for (let col = 0; col < 3; col += 1) {
    for (let row = 0; row < 2; row += 1) {
      const a = regionAt(col, row);
      const b = regionAt(col, row + 1);
      const x = roomOrigin(a.id).x + Math.floor(ROOM_W / 2);
      const y1 = roomOrigin(a.id).y + ROOM_H - 1;
      const y2 = roomOrigin(b.id).y;
      carveDoor(x, y1, a.id, b.id);
      set(x, y1 + 1, T.FLOOR);
      set(x, y1 + 2, T.FLOOR);
      carveDoor(x, y2, a.id, b.id);
    }
  }

  // The shrine, the den, the summit chest.
  const shrine = roomCentre(6);
  set(shrine.x, shrine.y, T.SHRINE);
  const den = roomCentre(7);
  set(den.x, den.y, T.DEN);
  const summit = roomCentre(9);
  set(summit.x, summit.y, T.CHEST);

  // Gear on the ground, one piece per home region, off the main path.
  const items = [];
  for (const [id, regionId] of Object.entries(GEAR_HOME)) {
    const o = roomOrigin(regionId);
    let x = o.x + int(rng, 2, ROOM_W - 3);
    let y = o.y + int(rng, 2, ROOM_H - 3);
    // Never on a door, shrine, den or chest, and never on ice (gear must be
    // reachable without the gear it replaces).
    let guard = 0;
    while ((at(x, y) !== T.FLOOR && at(x, y) !== T.SNOW) && guard < 40) {
      x = o.x + int(rng, 2, ROOM_W - 3);
      y = o.y + int(rng, 2, ROOM_H - 3);
      guard += 1;
    }
    items.push({ id, name: GEAR[id].name, glyph: GEAR[id].glyph, x, y, taken: false });
  }

  // Creatures, seeded per region.
  const foes = [];
  function spawnFoe(kind, regionId) {
    const o = roomOrigin(regionId);
    let x = o.x + int(rng, 2, ROOM_W - 3);
    let y = o.y + int(rng, 2, ROOM_H - 3);
    let guard = 0;
    while ((at(x, y) === T.WALL || at(x, y) === T.CHASM) && guard < 40) {
      x = o.x + int(rng, 2, ROOM_W - 3);
      y = o.y + int(rng, 2, ROOM_H - 3);
      guard += 1;
    }
    const base = FOES[kind];
    foes.push({ ...base, x, y, hp: base.hp, region: regionId, alive: true, homeX: x, homeY: y });
  }
  spawnFoe('wolf', 2);
  spawnFoe('wolf', 2);
  spawnFoe('wolf', 7);
  spawnFoe('bat', 4);
  spawnFoe('bat', 4);
  spawnFoe('wraith', 4);
  spawnFoe('troll', 8);
  // The Stone Beast only matters for the beast quest, but it always dens here:
  // on other quests it is a sleeping danger you can walk around.
  const beast = { ...FOES.beast, x: den.x + 1, y: den.y, hp: FOES.beast.hp, region: 7, alive: true, homeX: den.x + 1, homeY: den.y };
  foes.push(beast);

  // The clue: a true sentence about this seed's quest, found at the shrine.
  const clue = buildClue(questKey, rng);

  const start = roomCentre(1);
  const world = {
    seed,
    quest,
    clue,
    tiles,
    doors,
    items,
    foes,
    player: { x: start.x, y: start.y - 2, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP, gear: [] },
    turns: 0,
    region: 1,
    visited: new Set([1]),
    log: [],
    encounter: null,
    objectiveDone: false,
    changed: false, // the pass changed behind you
    over: null, // { kind: 'won' | 'died', cause }
    clueRead: false,
    relicTaken: false,
    curseBroken: false,
    beastSlain: false,
  };
  world.log.push(`Seed ${seed}. Quest: ${quest.name}.`);
  world.log.push('Find the clue at the Old Shrine (region 6).');
  return world;
}

function buildClue(questKey, rng) {
  if (questKey === 'relic') {
    return pick(rng, [
      'The shrine reads: "The Sun Relic sleeps at the Summit. Rope for the chasm, crampons for the ice — the mountain keeps what the careless drop."',
      'The shrine reads: "Sun Relic, Summit, region 9. Cross the chasm with rope, the ice with crampons. Bring it home."',
    ]);
  }
  if (questKey === 'curse') {
    return pick(rng, [
      'The shrine reads: "The Frost Curse breaks only here, with a Thaw Charm in hand and a torch to see the dark. Then go home."',
      'The shrine reads: "Curse breaks at this shrine. Charm in hand, torch lit. The Hollow hides the charm."',
    ]);
  }
  return pick(rng, [
    'The shrine reads: "The Stone Beast dens in region 7. No edge cuts it but the Ember Blade, kept past the Troll Bridge. Strike, then go home."',
    'The shrine reads: "Beast in the den, region 7. Take the Ember Blade from beyond the troll, then end it."',
  ]);
}

/** Which region a tile belongs to (0 when in a wall/gap). */
export function regionOf(x, y) {
  const col = Math.floor(x / (ROOM_W + GAP));
  const row = Math.floor(y / (ROOM_H + GAP));
  if (col < 0 || col > 2 || row < 0 || row > 2) return 0;
  const lx = x - col * (ROOM_W + GAP);
  const ly = y - row * (ROOM_H + GAP);
  if (lx >= ROOM_W || ly >= ROOM_H) return 0;
  return row * 3 + col + 1;
}

export function tileAt(world, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return T.WALL;
  return world.tiles[y * MAP_W + x];
}

function setTile(world, x, y, c) {
  world.tiles[y * MAP_W + x] = c;
}

export function hasGear(world, id) {
  return world.player.gear.includes(id);
}

function foeAt(world, x, y) {
  return world.foes.find((f) => f.alive && f.x === x && f.y === y) || null;
}

function itemAt(world, x, y) {
  return world.items.find((i) => !i.taken && i.x === x && i.y === y) || null;
}

function pushLog(world, msg) {
  world.log.push(msg);
  if (world.log.length > 6) world.log.shift();
}

/** Can the player step onto this tile right now? Returns a reason when not. */
export function stepBlocked(world, x, y) {
  const t = tileAt(world, x, y);
  if (t === T.WALL) return 'Solid rock.';
  if (t === T.FOREST) return null; // trees slow you, they do not stop you
  if (t === T.CHASM) return 'A black drop. You need the rope bridge.';
  if (t === T.BRIDGE && !hasGear(world, 'rope')) return 'The rope bridge sways over the drop — you need rope to cross safely.';
  if (t === T.ICE && !hasGear(world, 'crampons')) return 'Black ice — no grip. You need crampons.';
  if (t === T.RUBBLE) return 'Rubble from the rockfall blocks the way.';
  return null;
}

/** Move the player one tile; one turn passes. Returns what happened. */
export function movePlayer(world, dx, dy) {
  if (world.over || world.encounter) return { ok: false };
  const p = world.player;
  const nx = p.x + dx;
  const ny = p.y + dy;
  const foe = foeAt(world, nx, ny);
  if (foe) {
    world.encounter = { foe, choices: encounterChoices(world, foe) };
    pushLog(world, `A ${foe.name} blocks the way! Choose: 1 attack, 2 sneak, 3 use torch, 4 retreat.`);
    return { ok: true, encounter: true };
  }
  const blocked = stepBlocked(world, nx, ny);
  if (blocked) {
    pushLog(world, blocked);
    return { ok: false, blocked };
  }
  p.x = nx;
  p.y = ny;
  world.turns += 1;
  const region = regionOf(nx, ny);
  if (region && region !== world.region) {
    world.region = region;
    world.visited.add(region);
    pushLog(world, `Region ${region} — ${REGIONS[region - 1].name}. ${REGIONS[region - 1].blurb}`);
  }
  // Pick up gear lying here.
  const item = itemAt(world, nx, ny);
  if (item) {
    item.taken = true;
    p.gear.push(item.id);
    pushLog(world, `Picked up ${item.name}. ${GEAR[item.id].note}`);
  }
  // The shrine gives the clue — and a moment's rest: it heals you once.
  if (tileAt(world, nx, ny) === T.SHRINE && !world.clueRead) {
    world.clueRead = true;
    const healed = Math.min(8, p.maxHp - p.hp);
    p.hp += healed;
    pushLog(world, world.clue);
    if (healed > 0) pushLog(world, `The shrine's warmth restores ${healed} HP.`);
  }
  // The summit chest holds the relic.
  if (world.quest.key === 'relic' && tileAt(world, nx, ny) === T.CHEST && !world.relicTaken) {
    world.relicTaken = true;
    world.objectiveDone = true;
    pushLog(world, 'You lift the Sun Relic from the chest. It is warm as a held coal. Now: get home.');
    changeThePass(world);
  }
  // The curse breaks at the shrine with charm + torch.
  if (world.quest.key === 'curse' && tileAt(world, nx, ny) === T.SHRINE && world.clueRead
      && hasGear(world, 'charm') && hasGear(world, 'torch') && !world.curseBroken) {
    world.curseBroken = true;
    world.objectiveDone = true;
    pushLog(world, 'The charm flares. The Frost Curse breaks like spring ice. Now: get home.');
    changeThePass(world);
  }
  // Returning home with the objective done wins the run.
  if (world.objectiveDone && world.region === 1) {
    world.over = { kind: 'won', cause: `Quest complete: ${world.quest.name}. The mountain let you go.` };
    pushLog(world, 'Base Camp. The run is over — and you made it home.');
  }
  foesAct(world);
  return { ok: true };
}

/** The pass changes behind you once the objective is done: rockfalls block old
 *  passages, new wolves move in, and a shortcut opens between regions 4 and
 *  5. The rockfall never seals a region: the two blocked passages are
 *  chosen so all nine regions stay reachable from Base Camp. */
function changeThePass(world) {
  if (world.changed) return;
  world.changed = true;
  const rng = makeRng(world.seed + 999);
  // Unique passages (one per neighbouring region pair).
  const passages = [];
  const seenPassage = new Set();
  for (const d of world.doors) {
    const key = `${Math.min(d.a, d.b)}-${Math.max(d.a, d.b)}`;
    if (!seenPassage.has(key)) {
      seenPassage.add(key);
      passages.push({ a: d.a, b: d.b, door: d });
    }
  }
  // The shortcut below adds a second 4-5 passage; count it in the graph.
  const edges = passages.map((p) => [p.a, p.b]);
  edges.push([4, 5]);
  const connected = (blocked) => {
    const adj = new Map();
    for (let i = 1; i <= 9; i += 1) adj.set(i, []);
    for (const [a, b] of edges) {
      if (blocked.has(`${Math.min(a, b)}-${Math.max(a, b)}`)) continue;
      adj.get(a).push(b);
      adj.get(b).push(a);
    }
    const seenR = new Set([1]);
    const queue = [1];
    while (queue.length > 0) {
      const n = queue.shift();
      for (const m of adj.get(n)) {
        if (!seenR.has(m)) {
          seenR.add(m);
          queue.push(m);
        }
      }
    }
    return seenR.size === 9;
  };
  // Block two passages, keeping the pass connected.
  const shuffled = shuffle(rng, passages);
  let blocked = new Set();
  for (let i = 0; i < shuffled.length && blocked.size < 2; i += 1) {
    const p = shuffled[i];
    const k = `${Math.min(p.a, p.b)}-${Math.max(p.a, p.b)}`;
    const trial = new Set(blocked);
    trial.add(k);
    if (connected(trial)) blocked = trial;
  }
  for (const k of blocked) {
    const p = passages.find((pp) => `${Math.min(pp.a, pp.b)}-${Math.max(pp.a, pp.b)}` === k);
    setTile(world, p.door.x, p.door.y, T.RUBBLE);
  }
  // A shortcut opens: a second cut between the Dark Hollow and the Chasm
  // Crossing, near the top of both rooms.
  const o4 = roomOrigin(4);
  setTile(world, o4.x + ROOM_W - 1, o4.y + 2, T.DOOR);
  setTile(world, o4.x + ROOM_W, o4.y + 2, T.FLOOR);
  setTile(world, o4.x + ROOM_W + 1, o4.y + 2, T.FLOOR);
  setTile(world, o4.x + ROOM_W + 2, o4.y + 2, T.DOOR);
  // New wolves move into regions you already crossed.
  for (const regionId of [2, 3]) {
    const o = roomOrigin(regionId);
    const base = FOES.wolf;
    const wx = o.x + int(rng, 2, ROOM_W - 3);
    const wy = o.y + int(rng, 2, ROOM_H - 3);
    world.foes.push({ ...base, x: wx, y: wy, hp: base.hp, region: regionId, alive: true, homeX: wx, homeY: wy });
  }
  pushLog(world, 'THE PASS HAS CHANGED: rockfall behind you, fresh wolves ahead, a new cut opens.');
}

/** The choices an ordinary encounter offers. Each one changes how it ends. */
export function encounterChoices(world, foe) {
  const choices = [
    { key: '1', name: 'Attack', desc: `Strike with your blade (${PLAYER_ATK} dmg). The ${foe.name} hits back.` },
    { key: '2', name: 'Sneak past', desc: 'Slip around it in the dark. Quiet, but slow — it may notice.' },
  ];
  if (hasGear(world, 'torch') && (foe.kind === 'wolf' || foe.kind === 'bat')) {
    choices.push({ key: '3', name: 'Wave the torch', desc: 'Fire drives beasts back. No fight, no blood.' });
  }
  if (foe.kind === 'wraith' && !hasGear(world, 'torch')) {
    choices.push({ key: '3', name: 'Strike blind', desc: 'Your blade passes through cold mist. It will hurt.' });
  }
  choices.push({ key: '4', name: 'Retreat', desc: 'Step back the way you came. Live to choose again.' });
  return choices;
}

/** Resolve one encounter choice. One turn passes either way. */
export function resolveEncounter(world, key) {
  const enc = world.encounter;
  if (!enc) return;
  const foe = enc.foe;
  const rng = makeRng(world.seed * 31 + world.turns * 7 + foe.x * 3 + foe.y);
  world.encounter = null;
  world.turns += 1;
  const p = world.player;
  if (key === '4') {
    pushLog(world, `You step back from the ${foe.name}. It watches you go.`);
  } else if (key === '3' && hasGear(world, 'torch') && (foe.kind === 'wolf' || foe.kind === 'bat')) {
    foe.alive = false;
    pushLog(world, `The torch flares — the ${foe.name} yelps and flees into the dark. No fight.`);
  } else if (key === '2') {
    if (rng() < 0.6) {
      // Slip past: move the player one tile sideways past the foe.
      const dx = foe.x === p.x ? (p.x > 0 ? -1 : 1) : 0;
      const dy = foe.y === p.y ? (p.y > 0 ? -1 : 1) : 0;
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!stepBlocked(world, nx, ny) && !foeAt(world, nx, ny)) {
        p.x = nx;
        p.y = ny;
      }
      pushLog(world, `You slip past the ${foe.name} unseen.`);
    } else {
      p.hp -= foe.atk;
      pushLog(world, `The ${foe.name} notices you! It bites for ${foe.atk}. HP ${Math.max(p.hp, 0)}/${p.maxHp}.`);
      checkDeath(world, foe);
    }
  } else {
    // Attack (or strike blind at a wraith without a torch).
    let dmg = PLAYER_ATK;
    if (foe.kind === 'wraith' && !hasGear(world, 'torch')) dmg = 1;
    if (foe.kind === 'beast' && !hasGear(world, 'ember-blade')) dmg = 1;
    foe.hp -= dmg;
    pushLog(world, `You hit the ${foe.name} for ${dmg}.`);
    if (foe.hp <= 0) {
      foe.alive = false;
      pushLog(world, `The ${foe.name} falls.`);
      if (foe.kind === 'beast' && world.quest.key === 'beast') {
        world.beastSlain = true;
        world.objectiveDone = true;
        pushLog(world, 'The Stone Beast is driven out. Now: get home.');
        changeThePass(world);
      }
    } else {
      p.hp -= foe.atk;
      pushLog(world, `It hits back for ${foe.atk}. HP ${Math.max(p.hp, 0)}/${p.maxHp}.`);
      checkDeath(world, foe);
    }
  }
  if (!world.over) foesAct(world);
}

function checkDeath(world, foe) {
  if (world.player.hp <= 0) {
    world.player.hp = 0;
    world.over = { kind: 'died', cause: `Slain by a ${foe.name} in region ${world.region} after ${world.turns} turns.` };
    pushLog(world, 'You fall. The mountain keeps you.');
  }
}

/** Every living foe takes one step toward the player when close, or wanders.
 *  Creatures are territorial: they only hunt inside their own region, so a
 *  beast stays in its den and a wraith in its hollow — they will not follow
 *  you across the whole mountain. A foe never steps onto the player's tile:
 *  it blocks the way instead, and the player decides what to do by stepping
 *  into it — the encounter, with its real choice, is where the fighting
 *  happens. */
function foesAct(world) {
  const p = world.player;
  const rng = makeRng(world.seed * 13 + world.turns * 5 + 1);
  const playerRegion = regionOf(p.x, p.y);
  for (const foe of world.foes) {
    if (!foe.alive || world.over) continue;
    if (regionOf(foe.x, foe.y) !== playerRegion) continue;
    const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (dist > 5) continue; // it only stirs when you come close
    const dx = Math.sign(p.x - foe.x);
    const dy = Math.sign(p.y - foe.y);
    const options = [];
    if (dx !== 0) options.push([dx, 0]);
    if (dy !== 0) options.push([0, dy]);
    const shuffled = shuffle(rng, options);
    for (const [mx, my] of shuffled) {
      const nx = foe.x + mx;
      const ny = foe.y + my;
      if (nx === p.x && ny === p.y) continue; // it holds its ground, blocking you
      // On a leash: never stray far from where it dens.
      if (Math.abs(nx - foe.homeX) + Math.abs(ny - foe.homeY) > 6) continue;
      const t = tileAt(world, nx, ny);
      if (t !== T.WALL && t !== T.CHASM && !foeAt(world, nx, ny)) {
        foe.x = nx;
        foe.y = ny;
        break;
      }
    }
  }
}
