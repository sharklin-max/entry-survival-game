// SALT TIDE — Marlow, the salt-herder: movement, needs, and staying alive.

function newPlayer() {
  return {
    // Spawn on the grass heart of the island.
    x: 28.5 * TUNE.tile, y: 18.5 * TUNE.tile,
    hp: 100, hunger: 100, warmth: 100,
    facing: 1, moving: false,
    hasSpear: false, torchUntil: 0, // seconds of game time left on the torch
    attackCooldown: 0, hurtFlash: 0,
  };
}

function updatePlayer(game, dt, input) {
  const p = game.player;
  const world = game.world;
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);

  // Movement: WASD / arrows, blocked by unwalkable tiles.
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  p.moving = (mx !== 0 || my !== 0);
  if (p.moving) {
    const len = Math.sqrt(mx * mx + my * my);
    mx /= len; my /= len;
    if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
    const inWater = isWaterAt(world, p.x, p.y);
    const speed = TUNE.playerSpeed * (inWater ? TUNE.waterSpeed : 1);
    const nx = p.x + mx * speed * dt;
    const ny = p.y + my * speed * dt;
    // Axis-separated so you slide along walls instead of sticking.
    if (isWalkable(world, Math.floor(nx / TUNE.tile), Math.floor(p.y / TUNE.tile))) p.x = nx;
    if (isWalkable(world, Math.floor(p.x / TUNE.tile), Math.floor(ny / TUNE.tile))) p.y = ny;
    // Wading the rising tide is cold work.
    if (inWater) p.warmth -= TUNE.warmthDrainWater * dt * 0.5;
  }

  // Needs tick.
  const night = isNight(game.daySeconds);
  p.hunger -= TUNE.hungerDrain * (night ? TUNE.hungerNightMult : 1) * dt;
  if (night) p.warmth -= TUNE.warmthDrainNight * dt;
  if (p.torchUntil > 0) {
    p.torchUntil -= dt;
    p.warmth = Math.min(100, p.warmth + 6 * dt); // a torch is a small fire you carry
  }
  // A lit campfire nearby warms you back up.
  for (const b of world.buildings) {
    if (b.type === 'campfire' && dist(p.x, p.y, b.x, b.y) < TUNE.fireWarmthRadius) {
      p.warmth = Math.min(100, p.warmth + TUNE.fireWarmthRate * dt);
    }
  }
  // A lean-to is shelter: warmth stops falling under its roof at night.
  for (const b of world.buildings) {
    if (b.type === 'leanto' && dist(p.x, p.y, b.x, b.y) < 70 && night) {
      p.warmth = Math.min(100, p.warmth + 10 * dt);
    }
  }
  // Empty belly or frozen bones cost health.
  if (p.hunger <= 0 || p.warmth <= 0) p.hp -= TUNE.starveHpDrain * dt;
  p.hunger = clamp(p.hunger, 0, 100);
  p.warmth = clamp(p.warmth, 0, 100);
  p.hp = clamp(p.hp, 0, 100);
  if (p.hp <= 0 && game.phase === 'play') endGame(game, false);
}

function hurtPlayer(game, dmg, why) {
  const p = game.player;
  if (game.phase !== 'play' || p.hp <= 0) return;
  p.hp -= dmg;
  p.hurtFlash = 0.35;
  addFloater(game.world, p.x, p.y - 26, '-' + dmg + ' ' + why, '#ff6b5e');
  sfx('hurt');
  if (p.hp <= 0) endGame(game, false);
}

// Eat a crafted food or a dried ration.
function eatFood(game, kind) {
  const p = game.player;
  if (kind === 'ration') {
    if ((game.rations || 0) <= 0) return false;
    game.rations -= 1;
    p.hunger = clamp(p.hunger + 40, 0, 100);
    addFloater(game.world, p.x, p.y - 26, '+40 hunger (dried ration)', '#d8c9a3');
    sfx('eat');
    return true;
  }
  return false;
}
