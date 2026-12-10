// Bootstrap for When the Mountain Calls.
// Opens a seeded run (?seed=) or stages a deterministic screenshot scene
// (?shot=cover|quest|return|end&seed=). The game itself is the same code
// either way: the scenes are real play, walked forward by the real rules.
import { createWorld } from './world.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '9') || 9;
const shot = params.get('shot') || '';

let world = shot ? stageShot(shot, seed) : createWorld(seed);
render(world);
attachInput(
  () => world,
  (next) => { world = next; },
  render,
);
