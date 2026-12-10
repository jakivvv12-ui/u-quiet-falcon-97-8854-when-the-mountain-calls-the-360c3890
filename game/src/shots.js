// Screenshot scenes for When the Mountain Calls.
// Each scene plays the real rules forward from a fresh world for a fixed
// scripted walk, steered by breadth-first search, so every frame is what a
// short real game looks like and the same seed always gives the same frame.
import { MAP_W, MAP_H, T } from './config.js';
import { createWorld, movePlayer, resolveEncounter, tileAt, stepBlocked } from './world.js';

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

/** Breadth-first path from (sx,sy) to (tx,ty) through tiles the player can
 *  step on with their current gear. With avoidFoes, living foes count as
 *  blocked: the autopilot walks around them instead of picking a fight it
 *  did not choose. Without it, the path may run through a foe — used when a
 *  foe blocks the only door, so the autopilot walks up and faces it. */
function findPath(world, sx, sy, tx, ty, avoidFoes = true) {
  if (sx === tx && sy === ty) return [];
  const key = (x, y) => y * MAP_W + x;
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(key(sx, sy), null);
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (prev.has(key(nx, ny))) continue;
      if (stepBlocked(world, nx, ny)) continue;
      if (avoidFoes && world.foes.some((f) => f.alive && f.x === nx && f.y === ny)) continue;
      prev.set(key(nx, ny), [x, y]);
      if (nx === tx && ny === ty) {
        const path = [];
        let cur = [tx, ty];
        while (!(cur[0] === sx && cur[1] === sy)) {
          const p = prev.get(key(cur[0], cur[1]));
          path.unshift([cur[0] - p[0], cur[1] - p[1]]);
          cur = p;
        }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** Resolve an open encounter the way a sensible player would: torch first
 *  when it scares the beast; sneak past a foe you cannot hurt (the Stone
 *  Beast without the Ember Blade, a wraith in the dark without a torch);
 *  otherwise attack. */
function clearEncounter(world) {
  if (!world.encounter) return;
  const foe = world.encounter.foe;
  const hasTorch = world.player.gear.includes('torch');
  const hasBlade = world.player.gear.includes('ember-blade');
  if (hasTorch && (foe.kind === 'wolf' || foe.kind === 'bat')) resolveEncounter(world, '3');
  else if ((foe.kind === 'beast' && !hasBlade) || (foe.kind === 'wraith' && !hasTorch)) resolveEncounter(world, '2');
  else resolveEncounter(world, '1');
}

/** Walk the player along the BFS path to (tx,ty), clearing any encounter
 *  that opens on the way. If no path exists (a foe blocks the only door),
 *  walk straight at it and let the encounter sort it out. */
function walkTo(world, tx, ty, maxSteps = 400) {
  for (let i = 0; i < maxSteps && !world.over; i += 1) {
    clearEncounter(world);
    if (world.over) break;
    if (world.player.x === tx && world.player.y === ty) break;
    let path = findPath(world, world.player.x, world.player.y, tx, ty, true);
    if (!path || path.length === 0) {
      path = findPath(world, world.player.x, world.player.y, tx, ty, false);
    }
    if (!path || path.length === 0) break;
    const [dx, dy] = path[0];
    movePlayer(world, dx, dy);
  }
  clearEncounter(world);
}

/** Walk adjacent to the nearest living foe of the given kind, then step into
 *  it so the encounter opens. Returns true when an encounter is open. */
function approachFoe(world, kind, maxSteps = 400) {
  for (let i = 0; i < maxSteps && !world.over && !world.encounter; i += 1) {
    const foes = world.foes.filter((f) => f.alive && (!kind || f.kind === kind));
    if (foes.length === 0) return false;
    foes.sort((a, b) => Math.abs(a.x - world.player.x) + Math.abs(a.y - world.player.y)
      - (Math.abs(b.x - world.player.x) + Math.abs(b.y - world.player.y)));
    const foe = foes[0];
    // Step onto a tile next to the foe.
    let best = null;
    for (const [dx, dy] of DIRS) {
      const nx = foe.x + dx;
      const ny = foe.y + dy;
      if (stepBlocked(world, nx, ny)) continue;
      const path = findPath(world, world.player.x, world.player.y, nx, ny);
      if (path && (best === null || path.length < best.path.length)) best = { path, nx, ny };
    }
    if (!best) return false;
    if (best.path.length === 0) {
      // Already adjacent: step into the foe.
      movePlayer(world, foe.x - world.player.x, foe.y - world.player.y);
      return !!world.encounter;
    }
    const [dx, dy] = best.path[0];
    movePlayer(world, dx, dy);
    if (world.encounter && world.encounter.foe !== foe) clearEncounter(world);
  }
  return !!world.encounter;
}

function gearTile(world, id) {
  const item = world.items.find((i) => i.id === id);
  return item ? { x: item.x, y: item.y } : null;
}

/** Stage the named scene on a fresh world of `seed` and return the world. */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name === 'quest') {
    // Walk to the Old Shrine and read the true clue.
    walkTo(world, 64, 18); // shrine is the centre of region 6
    return world;
  }
  if (name === 'return' || name === 'end') {
    // The full arc: gather gear, take the relic at the Summit, then turn back.
    const torch = gearTile(world, 'torch');
    const crampons = gearTile(world, 'crampons');
    const rope = gearTile(world, 'rope');
    if (torch) walkTo(world, torch.x, torch.y);
    if (crampons) walkTo(world, crampons.x, crampons.y);
    if (rope) walkTo(world, rope.x, rope.y);
    // Read the true clue at the shrine on the way up: it sits on the
    // road to the Summit, and the return leg must be able to show it.
    walkTo(world, 64, 18); // shrine is the centre of region 6
    walkTo(world, 64, 31); // summit chest, centre of region 9
    // Turn back through the changed pass.
    walkTo(world, 64, 18, 60); // back toward the shrine region
    if (name === 'end') {
      // All the way home to Base Camp: the run ends in victory.
      walkTo(world, 12, 5, 400);
    }
    return world;
  }
  // Default: the cover — an ordinary encounter with a real choice, mid-game.
  const torch = gearTile(world, 'torch');
  if (torch) walkTo(world, torch.x, torch.y, 200);
  approachFoe(world, 'wolf');
  return world;
}
