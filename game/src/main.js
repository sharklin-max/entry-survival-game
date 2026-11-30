// SALT TIDE — the loop: clock, input, HUD, medals, and the end of the run.
// Marlow the salt-herder must live to the dawn of day 8 on the drowned
// marsh of Greysalt, where the tide decides what can be gathered and the
// fog decides what comes hunting.

const SEED = 20261130;

let game = null;

function newGame() {
  return {
    world: buildWorld(SEED),
    player: newPlayer(),
    enemies: [],
    inventory: { wood: 0, stone: 0, reed: 0, berry: 0, clam: 0, salt: 0, hide: 0 },
    rations: 0,
    day: 1,
    daySeconds: 20,          // start mid-morning of day 1
    phase: 'title',          // title | play | won | lost
    placing: null,           // recipe id being placed, or null
    craftOpen: false,
    frozen: false,           // screenshot staging freezes the clock
    camX: 0, camY: 0,
    mouseWorld: null,
    rng: mulberry32(SEED + 7),
    medals: [],
    score: { gathered: 0, crafted: 0, built: 0, kills: 0 },
    kills: 0,
    toasts: [],
    spawnedNight: 0,         // which night last spawned its hunters
    input: { left: false, right: false, up: false, down: false },
    startedAt: Date.now(),
  };
}

function startGame() {
  game = newGame();
  craftSig = '';
  game.phase = 'play';
  hideOverlay(game);
  toast(game, 'Day 1 — gather before the tide turns.', '#ffd166');
  toast(game, 'WASD move · click gather / fight · C craft · R eat ration', '#c9a86a');
}

function endGame(g, won) {
  if (g.phase !== 'play') return;
  g.phase = won ? 'won' : 'lost';
  if (won) { awardMedal(g, 'seven-days'); sfx('win'); }
  else sfx('lose');
  showEndOverlay(g, won);
}

function awardMedal(g, id) {
  if (g.medals.includes(id)) return;
  const m = MEDALS.find(x => x.id === id);
  if (!m) return;
  g.medals.push(id);
  toast(g, 'Medal — ' + m.name + ': ' + m.rule, '#ffd166');
  sfx('medal');
  updateHUD(g);
}

function toast(g, text, color) {
  g.toasts.push({ text, color: color || '#e8e0c8', life: 5 });
  if (g.toasts.length > 4) g.toasts.shift();
  renderToasts(g);
}

// Dawn bookkeeping: new day, medals, and the night's hunters.
function checkDawn(g) {
  if (g.day >= 2) awardMedal(g, 'night-one');
  if (g.day > TUNE.daysToWin) { endGame(g, true); return; }
  toast(g, 'Day ' + g.day + ' dawns. The tide is low — gather!', '#ffd166');
}

function tick(g, dt) {
  if (g.phase !== 'play' || g.frozen) return;
  const wasNight = isNight(g.daySeconds);
  g.daySeconds += dt;
  if (g.daySeconds >= TUNE.dayLength) {
    g.daySeconds -= TUNE.dayLength;
    g.day += 1;
    checkDawn(g);
    if (g.phase !== 'play') return;
  }
  const nowNight = isNight(g.daySeconds);
  if (nowNight && !wasNight && g.spawnedNight !== g.day) {
    g.spawnedNight = g.day;
    nightSpawns(g);
  }
  // Tide-master medal: alive at night while the tide runs high.
  const tide = tidePhase(g.world.tideSeconds);
  if (nowNight && tide.level > 0.45) awardMedal(g, 'tide-master');

  updateWorld(g.world, dt, g);
  updatePlayer(g, dt, g.input);
  updateEnemies(g, dt);
  // Nodes regrow: pines and rocks come back after 45s.
  for (const n of g.world.nodes) {
    if (n.hits <= 0 && n.respawnIn !== undefined) {
      n.respawnIn -= dt;
      if (n.respawnIn <= 0) { n.hits = n.maxHits; delete n.respawnIn; }
    }
  }
  for (const t of g.toasts) t.life -= dt;
  g.toasts = g.toasts.filter(t => t.life > 0);
  renderToasts(g);
  updateHUD(g);
}

// ---------- HUD (DOM, styled in style.css) ----------

function el(id) { return document.getElementById(id); }

function updateHUD(g) {
  const p = g.player;
  const tide = tidePhase(g.world.tideSeconds);
  el('hud-day').textContent = 'Day ' + g.day + ' / ' + TUNE.daysToWin;
  el('hud-clock').textContent = fmtClock(g.daySeconds) + ' · ' + phaseName(g.daySeconds);
  el('hud-tide').textContent = tide.name + (tide.rising ? ' ↑' : tide.level > 0.9 ? '' : tide.name === 'FALLING' ? ' ↓' : '');
  el('hud-tide').className = 'tide ' + (tide.level > 0.45 ? 'high' : 'low');
  el('hud-objective').textContent = 'Survive to the dawn of Day ' + (TUNE.daysToWin + 1) + ' — salt is life, fire is safety.';
  setBar('hp', p.hp);
  setBar('hunger', p.hunger);
  setBar('warmth', p.warmth);
  el('val-hp').textContent = Math.round(p.hp);
  el('val-hunger').textContent = Math.round(p.hunger);
  el('val-warmth').textContent = Math.round(p.warmth);
  // Inventory hotbar.
  for (const k of Object.keys(RESOURCES)) {
    const cell = el('inv-' + k);
    if (!cell) continue;
    cell.querySelector('.count').textContent = g.inventory[k] || 0;
    cell.classList.toggle('empty', (g.inventory[k] || 0) <= 0);
  }
  el('inv-ration').querySelector('.count').textContent = g.rations || 0;
  el('inv-ration').classList.toggle('empty', (g.rations || 0) <= 0);
  el('torch-state').textContent = p.torchUntil > 0 ? 'Torch ' + Math.ceil(p.torchUntil) + 's' : (p.hasSpear ? 'Spear ready' : 'Bare hands');
  // Medals.
  const medalsEl = el('hud-medals');
  medalsEl.innerHTML = MEDALS.map(m =>
    '<span class="medal' + (g.medals.includes(m.id) ? ' earned' : '') + '" title="' + m.name + ' — ' + m.rule + '">' +
    (g.medals.includes(m.id) ? '★ ' : '☆ ') + m.name + '</span>').join('');
  // Craft panel.
  renderCraftPanel(g);
  // Score line.
  el('hud-score').textContent = 'Gathered ' + g.score.gathered + ' · Crafted ' + g.score.crafted +
    ' · Built ' + g.score.built + ' · Kills ' + g.score.kills;
}

function setBar(kind, v) {
  const bar = el('bar-' + kind);
  if (!bar) return;
  bar.style.width = clamp(v, 0, 100) + '%';
  bar.parentElement.classList.toggle('low', v < 25);
}

let craftSig = '';

function renderCraftPanel(g) {
  const panel = el('craft-list');
  if (!panel) return;
  // Rebuild only when affordability or state actually changed: rebuilding
  // every frame would replace the buttons under the player's cursor.
  const sig = JSON.stringify(g.inventory) + '|' + g.placing + '|' + g.craftOpen + '|' +
    nearCampfire(g) + '|' + (g.rations || 0);
  if (sig === craftSig) {
    el('craft-panel').classList.toggle('open', g.craftOpen);
    return;
  }
  craftSig = sig;
  panel.innerHTML = RECIPES.map(r => {
    const afford = canAfford(g, r);
    const cost = Object.keys(r.cost).map(k => r.cost[k] + ' ' + RESOURCES[k].name).join(' + ');
    const extra = r.id === 'cookedclam' ? (nearCampfire(g) ? '' : ' (needs campfire)') : '';
    return '<button class="recipe' + (afford ? '' : ' poor') + (g.placing === r.id ? ' placing' : '') + '"' +
      ' data-recipe="' + r.id + '">' +
      '<b>' + r.name + '</b><span class="cost">' + cost + extra + '</span>' +
      '<span class="desc">' + r.desc + '</span></button>';
  }).join('');
  panel.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      ensureAudio();
      if (g.placing === btn.dataset.recipe) { cancelPlacement(g); return; }
      craftRecipe(g, btn.dataset.recipe);
      updateHUD(g);
    });
  });
  el('craft-panel').classList.toggle('open', g.craftOpen);
}

function renderToasts(g) {
  const box = el('toasts');
  if (!box) return;
  box.innerHTML = g.toasts.map(t =>
    '<div class="toast" style="color:' + t.color + '">' + t.text + '</div>').join('');
}

// ---------- Overlays ----------

function hideOverlay(g) {
  el('overlay').classList.add('hidden');
}

function showEndOverlay(g, won) {
  const ov = el('overlay');
  ov.classList.remove('hidden');
  ov.innerHTML =
    '<div class="panel">' +
    '<h1>' + (won ? 'YOU OUTLASTED THE TIDE' : 'THE MARSH KEEPS YOU') + '</h1>' +
    '<p>' + (won
      ? 'Seven dawns, seven tides — Marlow walks out of Greysalt with salt in the pack and the fog behind.'
      : 'Hunger, cold, or fang — the marsh takes its due. The tide will bring the next herder.') + '</p>' +
    '<div class="stats">' +
    '<div>Days lived <b>' + (g.day - 1 + (won ? 1 : 0)) + '</b></div>' +
    '<div>Gathered <b>' + g.score.gathered + '</b></div>' +
    '<div>Crafted <b>' + g.score.crafted + '</b></div>' +
    '<div>Built <b>' + g.score.built + '</b></div>' +
    '<div>Kills <b>' + g.score.kills + '</b></div>' +
    '<div>Medals <b>' + g.medals.length + ' / ' + MEDALS.length + '</b></div>' +
    '</div>' +
    '<p class="medal-line">' + MEDALS.map(m => (g.medals.includes(m.id) ? '★ ' : '☆ ') + m.name).join(' · ') + '</p>' +
    '<button id="again-btn">Play again</button>' +
    '</div>';
  document.getElementById('again-btn').addEventListener('click', () => {
    startGame(); // the running loop picks the fresh game up; no second loop
  });
}

// ---------- Input ----------

function bindInput(canvas) {
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (e.key === 'c' || e.key === 'C') { game.craftOpen = !game.craftOpen; updateHUD(game); return; }
    if (e.key === 'r' || e.key === 'R') { eatFood(game, 'ration'); updateHUD(game); return; }
    if (e.key === 'm' || e.key === 'M') { toggleMute(); toast(game, muted ? 'Sound off.' : 'Sound on.', '#c9a86a'); return; }
    if (e.key === 'Escape') { cancelPlacement(game); updateHUD(game); return; }
    if (e.key >= '1' && e.key <= '9') {
      const r = RECIPES[Number(e.key) - 1];
      if (r) { craftRecipe(game, r.id); updateHUD(game); }
      return;
    }
    keys[e.key.toLowerCase()] = true;
    syncInput(keys);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    syncInput(keys);
  });
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    game.mouseWorld = { x: cx + game.camX, y: cy + game.camY };
  });
  canvas.addEventListener('click', (e) => {
    ensureAudio();
    if (!game || game.phase !== 'play') return;
    const rect = canvas.getBoundingClientRect();
    const cx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    const wx = cx + game.camX, wy = cy + game.camY;
    if (game.placing) {
      placeBuilding(game, Math.floor(wx / TUNE.tile), Math.floor(wy / TUNE.tile));
    } else {
      playerAct(game, wx, wy);
    }
    updateHUD(game);
  });
  document.getElementById('craft-toggle').addEventListener('click', () => {
    game.craftOpen = !game.craftOpen;
    updateHUD(game);
  });
}

function syncInput(keys) {
  game.input.left = keys['a'] || keys['arrowleft'];
  game.input.right = keys['d'] || keys['arrowright'];
  game.input.up = keys['w'] || keys['arrowup'];
  game.input.down = keys['s'] || keys['arrowdown'];
}

// ---------- Boot & loop ----------

let lastT = 0;

function loop(t) {
  if (!game) return;
  const nowSec = t / 1000;
  const dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 0.016);
  lastT = t;
  tick(game, dt);
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  drawGame(ctx, game, canvas.width, canvas.height, nowSec);
  if (game.phase === 'play' || game.phase === 'won' || game.phase === 'lost') {
    requestAnimationFrame(loop);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game');
  game = newGame();
  bindInput(canvas);
  document.getElementById('start-btn').addEventListener('click', () => {
    ensureAudio();
    startGame();
    requestAnimationFrame(loop);
  });
  // Screenshot staging: ?shot=day|night|build|craft
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    startGame();
    applyShotPreset(game, shot);
    requestAnimationFrame(loop);
  } else {
    updateHUD(game);
    requestAnimationFrame(loop);
  }
});
