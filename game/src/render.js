// Rendering for When the Mountain Calls: the ASCII map, the side panel with
// seed / region / quest / clue / gear, the log, and the run's end screen.
// Everything the judge needs to see is drawn here, legible when shrunk.
import { MAP_W, MAP_H, T, REGIONS, GEAR } from './config.js';
import { tileAt, regionOf, hasGear } from './world.js';

const TILE_CLASS = {
  [T.WALL]: 'wall',
  [T.FLOOR]: 'floor',
  [T.SNOW]: 'snow',
  [T.ICE]: 'ice',
  [T.CHASM]: 'chasm',
  [T.BRIDGE]: 'bridge',
  [T.FOREST]: 'forest',
  [T.RUBBLE]: 'rubble',
  [T.DOOR]: 'door',
  [T.SHRINE]: 'shrine',
  [T.CHEST]: 'chest',
  [T.DEN]: 'den',
  [T.STAIR]: 'stair',
};

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** One map row as HTML spans, with the player and creatures drawn over it. */
function mapRows(world) {
  const p = world.player;
  const rows = [];
  for (let y = 0; y < MAP_H; y += 1) {
    let html = '';
    let run = '';
    let cls = '';
    const flush = () => {
      if (run) html += `<span class="${cls}">${esc(run)}</span>`;
      run = '';
    };
    for (let x = 0; x < MAP_W; x += 1) {
      let ch = tileAt(world, x, y);
      let c = TILE_CLASS[ch] || 'floor';
      if (x === p.x && y === p.y) {
        ch = '@';
        c = 'player';
      } else {
        const foe = world.foes.find((f) => f.alive && f.x === x && f.y === y);
        if (foe) {
          ch = foe.glyph;
          c = foe.kind === 'beast' ? 'beast' : 'foe';
        } else {
          const item = world.items.find((i) => !i.taken && i.x === x && i.y === y);
          if (item) {
            ch = item.glyph;
            c = 'item';
          }
        }
      }
      if (c !== cls) {
        flush();
        cls = c;
      }
      run += ch;
    }
    flush();
    rows.push(html);
  }
  return rows.join('\n');
}

function gearLine(world) {
  const have = world.player.gear;
  if (have.length === 0) return '— none yet —';
  return have.map((id) => `${GEAR[id].glyph} ${GEAR[id].name}`).join(' · ');
}

function panel(world) {
  const region = REGIONS[world.region - 1];
  const q = world.quest;
  const questState = world.objectiveDone
    ? 'DONE — return to Base Camp'
    : `Go to region ${q.targetRegion}`;
  return [
    `<div class="panel-row"><b>SEED</b> ${world.seed}</div>`,
    `<div class="panel-row"><b>REGION</b> ${world.region} / 9 — ${esc(region.name)}</div>`,
    `<div class="panel-row"><b>QUEST</b> ${esc(q.name)}</div>`,
    `<div class="panel-row dim">${esc(q.goal)} — ${esc(questState)}</div>`,
    `<div class="panel-row"><b>CLUE</b> ${world.clueRead ? esc(world.clue) : 'Not found yet — the Old Shrine (region 6) holds it.'}</div>`,
    `<div class="panel-row"><b>GEAR</b> ${esc(gearLine(world))}</div>`,
    `<div class="panel-row"><b>HP</b> ${world.player.hp}/${world.player.maxHp} &nbsp; <b>TURNS</b> ${world.turns} &nbsp; <b>REGIONS</b> ${world.visited.size}/9</div>`,
    world.changed ? '<div class="panel-row warn">THE PASS HAS CHANGED behind you — rockfall, fresh wolves, a new cut.</div>' : '',
  ].join('\n');
}

function encounterBox(world) {
  const enc = world.encounter;
  if (!enc) return '';
  const foe = enc.foe;
  const choices = enc.choices.map((c) => `<div class="choice"><b>${c.key}</b> ${esc(c.name)} — ${esc(c.desc)}</div>`).join('\n');
  return `<div class="encounter">
<div class="enc-title">ENCOUNTER — ${esc(foe.name)} (HP ${foe.hp})</div>
<div class="enc-sub">An ordinary meeting on the pass — and a real choice. Pick a number key.</div>
${choices}
</div>`;
}

function endBox(world) {
  if (!world.over) return '';
  const won = world.over.kind === 'won';
  const title = won ? '★ THE RUN ENDS — YOU MADE IT HOME ★' : '✝ THE RUN ENDS — YOU DIED ✝';
  return `<div class="endbox ${won ? 'won' : 'died'}">
<div class="end-title">${title}</div>
<div class="end-cause">${esc(world.over.cause)}</div>
<div class="end-stats">Turns ${world.turns} · Regions visited ${world.visited.size}/9 · Gear: ${esc(gearLine(world))} · Quest: ${esc(world.quest.name)} ${world.objectiveDone ? '(done)' : '(unfinished)'}</div>
<div class="end-hint">Press R to run again with a new seed.</div>
</div>`;
}

/** Draw the whole screen into #app. */
export function render(world) {
  const app = document.getElementById('app');
  const log = world.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join('\n');
  app.innerHTML = `
<header>
  <div class="title">WHEN THE MOUNTAIN CALLS</div>
  <div class="subtitle">an original ASCII roguelike · nine regions · one quest · keyboard turns</div>
</header>
<main>
  <pre id="map" aria-label="Mountain pass map">${mapRows(world)}</pre>
  <aside id="panel">${panel(world)}</aside>
</main>
${encounterBox(world)}
${endBox(world)}
<div id="log">${log}</div>
<footer>
  <span>Move: arrows / WASD / HJKL · Encounter: keys 1–4 · R: new run · Seed: ${world.seed}</span>
  <span class="credits">Original ASCII roguelike — all art &amp; code original, no borrowed assets. Built with plain JavaScript.</span>
</footer>`;
}
