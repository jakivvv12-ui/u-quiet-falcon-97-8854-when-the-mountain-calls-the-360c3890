// Keyboard input for When the Mountain Calls: one keypress, one turn.
// Arrows / WASD / HJKL move; 1–4 answer an encounter; R starts a new run.
import { movePlayer, resolveEncounter, createWorld } from './world.js';

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  K: [0, -1], J: [0, 1], H: [-1, 0], L: [1, 0],
};

/** Attach keyboard handling. `getWorld`/`setWorld` let the handler swap worlds. */
export function attachInput(getWorld, setWorld, render) {
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const world = getWorld();
    if (event.key === 'r' || event.key === 'R') {
      const next = createWorld((world.seed + 1) % 100000);
      setWorld(next);
      render(next);
      event.preventDefault();
      return;
    }
    if (world.over) return;
    if (world.encounter) {
      if (['1', '2', '3', '4'].includes(event.key)) {
        resolveEncounter(world, event.key);
        render(world);
        event.preventDefault();
      }
      return;
    }
    const move = MOVES[event.key];
    if (move) {
      movePlayer(world, move[0], move[1]);
      render(world);
      event.preventDefault();
    }
  });
}
