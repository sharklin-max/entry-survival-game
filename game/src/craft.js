// SALT TIDE — the 12 recipes: tools, buildings, and food.

function recipeById(id) { return RECIPES.find(r => r.id === id); }

function canAfford(game, recipe) {
  for (const k of Object.keys(recipe.cost)) {
    if ((game.inventory[k] || 0) < recipe.cost[k]) return false;
  }
  return true;
}

function nearCampfire(game) {
  for (const b of game.world.buildings) {
    if (b.type === 'campfire' && dist(game.player.x, game.player.y, b.x, b.y) < 130) return true;
  }
  return false;
}

// Craft a recipe. Buildings enter placement mode; food is eaten at once.
function craftRecipe(game, id) {
  const r = recipeById(id);
  if (!r || game.phase !== 'play') return false;
  if (!canAfford(game, r)) { toast(game, 'Not enough for ' + r.name + '.', '#ff9d8a'); sfx('deny'); return false; }
  if (r.id === 'cookedclam' && !nearCampfire(game)) {
    toast(game, 'Cooked Clam needs a campfire nearby.', '#ff9d8a');
    sfx('deny');
    return false;
  }
  for (const k of Object.keys(r.cost)) game.inventory[k] -= r.cost[k];
  game.score.crafted += 1;

  if (r.kind === 'tool') {
    if (r.id === 'torch') game.player.torchUntil = 60;
    if (r.id === 'spear') game.player.hasSpear = true;
    toast(game, r.name + ' ready.', '#ffd166');
    sfx('craft');
    return true;
  }
  if (r.kind === 'food') {
    const p = game.player;
    if (r.id === 'cookedclam') p.hunger = clamp(p.hunger + 35, 0, 100);
    if (r.id === 'saltedration') { p.hunger = clamp(p.hunger + 55, 0, 100); p.hp = clamp(p.hp + 10, 0, 100); }
    if (r.id === 'berrymeal') p.hunger = clamp(p.hunger + 20, 0, 100);
    if (r.id === 'bandage') p.hp = clamp(p.hp + 25, 0, 100);
    addFloater(game.world, p.x, p.y - 26, r.name + ' eaten', '#9fe08a');
    sfx('eat');
    return true;
  }
  // Buildings: pick a spot with the mouse, click to raise it.
  game.placing = r.id;
  toast(game, 'Placing ' + r.name + ' — click a clear spot near you.', '#ffd166');
  sfx('craft');
  return true;
}

// Finish placing a building at a tile. Returns false when the spot is bad.
function placeBuilding(game, tx, ty) {
  const r = recipeById(game.placing);
  if (!r) return false;
  const world = game.world;
  const p = game.player;
  const px = (tx + 0.5) * TUNE.tile, py = (ty + 0.5) * TUNE.tile;
  if (dist(p.x, p.y, px, py) > 150) { toast(game, 'Too far — build near yourself.', '#ff9d8a'); return false; }
  if (tileAt(world, tx, ty) === TERRAIN.SEA || tileFlooded(world, tx, ty)) {
    toast(game, 'Cannot build on water.', '#ff9d8a'); return false;
  }
  if (world.buildings.some(b => b.tx === tx && b.ty === ty)) {
    toast(game, 'Something is already there.', '#ff9d8a'); return false;
  }
  if (world.nodes.some(n => n.tx === tx && n.ty === ty && n.hits > 0)) {
    toast(game, 'Clear the node first.', '#ff9d8a'); return false;
  }
  const b = { type: r.id, tx, ty, x: px, y: py, stored: 0, progress: 0, cooldown: 0, spent: false };
  world.buildings.push(b);
  game.placing = null;
  game.score.built += 1;
  addFloater(world, px, py - 24, r.name + ' built!', '#ffd166');
  sfx('build');
  const builtKinds = new Set(world.buildings.map(x => x.type)).size;
  if (builtKinds >= 3) awardMedal(game, 'builder');
  return true;
}

function cancelPlacement(game) {
  if (!game.placing) return;
  // Refund: the materials come back, the plan is dropped.
  const r = recipeById(game.placing);
  for (const k of Object.keys(r.cost)) game.inventory[k] += r.cost[k];
  game.score.crafted -= 1;
  game.placing = null;
  toast(game, r.name + ' cancelled — materials refunded.', '#c9a86a');
}
