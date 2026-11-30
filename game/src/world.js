// SALT TIDE — the drowned marsh of Greysalt: terrain, tide, nodes, buildings.
// Terrain codes: 0 grass, 1 mudflat, 2 sand, 3 sea, 4 marsh (reeds), 5 forest floor.

const TERRAIN = {
  GRASS: 0, MUD: 1, SAND: 2, SEA: 3, MARSH: 4, FOREST: 5,
};

function buildWorld(seed) {
  const rng = mulberry32(seed);
  const W = TUNE.worldW, H = TUNE.worldH;
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      // A rough island: sea at the rim, sand beach, grass heart.
      const dx = Math.min(x, W - 1 - x), dy = Math.min(y, H - 1 - y);
      const edge = Math.min(dx, dy);
      let t;
      if (edge <= 0) t = TERRAIN.SEA;
      else if (edge === 1) t = TERRAIN.SAND;
      else t = TERRAIN.GRASS;
      // East mudflats: the tide's pantry, exposed at low tide.
      if (x >= W - 12 && y >= 8 && y < H - 8 && edge > 1) t = TERRAIN.MUD;
      // South marsh: reed country.
      if (y >= H - 9 && x >= 6 && x < W - 13 && edge > 1) t = TERRAIN.MARSH;
      // North-west forest.
      if (x < 16 && y < 12 && edge > 1) t = TERRAIN.FOREST;
      // A pond in the middle-west, ringed with sand.
      const pcx = 14, pcy = 20, pr = 4.5;
      const pd = Math.sqrt((x - pcx) * (x - pcx) + (y - pcy) * (y - pcy));
      if (pd < pr) t = TERRAIN.SEA;
      else if (pd < pr + 1.2 && t !== TERRAIN.SEA) t = TERRAIN.SAND;
      row.push(t);
    }
    grid.push(row);
  }

  // Gathering nodes, scattered by terrain.
  const nodes = [];
  function scatter(type, terrain, count) {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 4000) {
      const x = 2 + Math.floor(rng() * (W - 4));
      const y = 2 + Math.floor(rng() * (H - 4));
      if (grid[y][x] !== terrain) continue;
      if (nodes.some(n => n.tx === x && n.ty === y)) continue;
      if (Math.abs(x - 28) < 3 && Math.abs(y - 18) < 3) continue; // keep spawn clear
      const def = NODE_DEFS[type];
      nodes.push({ type, tx: x, ty: y, x: (x + 0.5) * TUNE.tile, y: (y + 0.5) * TUNE.tile,
                   hits: def.hits, maxHits: def.hits });
      placed++;
    }
  }
  scatter('pine', TERRAIN.FOREST, 16);
  scatter('pine', TERRAIN.GRASS, 6);
  scatter('rock', TERRAIN.GRASS, 12);
  scatter('rock', TERRAIN.SAND, 4);
  scatter('reed', TERRAIN.MARSH, 16);
  scatter('bush', TERRAIN.GRASS, 10);
  scatter('bush', TERRAIN.FOREST, 4);
  scatter('clam', TERRAIN.MUD, 10);
  scatter('salt', TERRAIN.MUD, 8);

  return {
    seed, grid, nodes,
    buildings: [],          // {type, tx, ty, x, y, hp?, lit, ...}
    floaters: [],           // pickup / damage text that drifts up and fades
    tideSeconds: 0,         // 0..75 inside the tide cycle
    tideRespawned: false,   // clams/salt come back each low tide
  };
}

function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= TUNE.worldW || ty >= TUNE.worldH) return TERRAIN.SEA;
  return world.grid[ty][tx];
}

function tileFlooded(world, tx, ty) {
  const t = tileAt(world, tx, ty);
  const level = tidePhase(world.tideSeconds).level;
  if (t === TERRAIN.SEA) return true;
  if (t === TERRAIN.MUD) return level > 0.45;   // mudflats drown as the tide rises
  if (t === TERRAIN.SAND) return level > 0.9;   // the beach goes last
  return false;
}

function isWalkable(world, tx, ty) {
  const t = tileAt(world, tx, ty);
  if (t === TERRAIN.SEA) return false;
  if (tileFlooded(world, tx, ty)) return false;
  // No walking through a building or a standing node.
  if (world.buildings.some(b => b.tx === tx && b.ty === ty)) return false;
  if (world.nodes.some(n => n.tx === tx && n.ty === ty && n.hits > 0 && (n.type === 'pine' || n.type === 'rock'))) return false;
  return true;
}

function isWaterAt(world, px, py) {
  const tx = Math.floor(px / TUNE.tile), ty = Math.floor(py / TUNE.tile);
  return tileFlooded(world, tx, ty);
}

function nodeAt(world, px, py, range) {
  let best = null, bestD = range;
  for (const n of world.nodes) {
    if (n.hits <= 0) continue;
    const d = dist(px, py, n.x, n.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function buildingAt(world, px, py, range) {
  let best = null, bestD = range;
  for (const b of world.buildings) {
    const d = dist(px, py, b.x, b.y);
    if (d < bestD) { best = b; bestD = d; }
  }
  return best;
}

function updateWorld(world, dt, game) {
  world.tideSeconds = (world.tideSeconds + dt) % TUNE.tideLength;
  const tide = tidePhase(world.tideSeconds);
  // Each low tide, the mud gives back its clams and salt.
  if (tide.level === 0 && !world.tideRespawned) {
    for (const n of world.nodes) {
      if (NODE_DEFS[n.type].tideOnly) n.hits = n.maxHits;
    }
    world.tideRespawned = true;
  }
  if (tide.level > 0.05) world.tideRespawned = false;

  // Drying racks work on their own: a clam in the rack becomes a ration.
  for (const b of world.buildings) {
    if (b.type === 'rack' && b.stored > 0) {
      b.progress += dt;
      if (b.progress >= TUNE.rackDryTime) {
        b.stored -= 1; b.progress = 0;
        game.rations = (game.rations || 0) + 1;
        addFloater(world, b.x, b.y - 20, '+1 dried ration (press R to eat)', '#d8c9a3');
      }
    }
    if (b.type === 'saltpan') b.cooldown = Math.max(0, (b.cooldown || 0) - dt);
  }

  // Floaters drift up and fade.
  for (const f of world.floaters) { f.y -= 26 * dt; f.life -= dt; }
  world.floaters = world.floaters.filter(f => f.life > 0);
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color: color || '#ffffff', life: 1.6 });
}
