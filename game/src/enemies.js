// SALT TIDE — the things that hunt you: mire hounds and fog wraiths.

function spawnEnemy(game, type, tx, ty) {
  const def = ENEMY_DEFS[type];
  const e = {
    type, name: def.name,
    x: (tx + 0.5) * TUNE.tile, y: (ty + 0.5) * TUNE.tile,
    hp: def.hp, maxHp: def.hp,
    speed: def.speed, damage: def.damage,
    state: 'stalk',           // stalk: wander / drift; chase: after the player
    attackCooldown: 0, wanderT: 0, wx: 0, wy: 0,
    flash: 0, touchT: 0,
  };
  game.enemies.push(e);
  return e;
}

// Night spawns: hounds every night, wraiths when the night tide runs high.
function nightSpawns(game) {
  const rng = game.rng;
  const tide = tidePhase(game.world.tideSeconds);
  const p = game.player;
  for (let i = 0; i < TUNE.houndNightCount; i++) {
    const a = rng() * Math.PI * 2, r = 380 + rng() * 160;
    spawnEnemy(game, 'hound',
      Math.floor((p.x + Math.cos(a) * r) / TUNE.tile),
      Math.floor((p.y + Math.sin(a) * r) / TUNE.tile));
  }
  if (tide.level > 0.45) {
    for (let i = 0; i < TUNE.wraithHighTideCount; i++) {
      const a = rng() * Math.PI * 2, r = 320 + rng() * 140;
      spawnEnemy(game, 'wraith',
        Math.floor((p.x + Math.cos(a) * r) / TUNE.tile),
        Math.floor((p.y + Math.sin(a) * r) / TUNE.tile));
    }
    toast(game, 'The tide is high — something moves in the fog…', '#b8c4d4');
  }
  toast(game, 'Night falls. The marsh wakes up.', '#c9a86a');
}

function updateEnemies(game, dt) {
  const p = game.player;
  const world = game.world;
  for (const e of game.enemies) {
    e.flash = Math.max(0, e.flash - dt);
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    const d = dist(e.x, e.y, p.x, p.y);
    const def = ENEMY_DEFS[e.type];

    // A salt lamp's light is a wall wraiths will not cross.
    let warded = false;
    if (e.type === 'wraith') {
      for (const b of world.buildings) {
        if (b.type === 'saltlamp' && dist(e.x, e.y, b.x, b.y) < TUNE.lampWardRadius) warded = true;
      }
    }

    if (d < def.aggro && !warded && game.phase === 'play') {
      e.state = 'chase';
      const dx = (p.x - e.x) / (d || 1), dy = (p.y - e.y) / (d || 1);
      e.x += dx * e.speed * dt;
      e.y += dy * e.speed * dt;
      if (e.type === 'hound' && d < 40 && e.attackCooldown <= 0) {
        e.attackCooldown = 1.0;
        hurtPlayer(game, def.damage, 'hound bite');
      }
      if (e.type === 'wraith' && d < 46) {
        p.warmth -= TUNE.wraithWarmthDrain * dt;
        e.touchT += dt;
        if (e.touchT > 1.2) {
          addFloater(world, p.x, p.y - 26, 'The wraith drinks your warmth!', '#b8c4d4');
          e.touchT = 0;
        }
      }
    } else {
      // Wander: pick a nearby point, drift to it, pick another.
      e.state = 'stalk';
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = 2 + game.rng() * 2;
        const a = game.rng() * Math.PI * 2, r = 60 + game.rng() * 120;
        e.wx = e.x + Math.cos(a) * r;
        e.wy = e.y + Math.sin(a) * r;
      }
      const wd = dist(e.x, e.y, e.wx, e.wy);
      if (wd > 8) {
        e.x += ((e.wx - e.x) / wd) * e.speed * 0.45 * dt;
        e.y += ((e.wy - e.y) / wd) * e.speed * 0.45 * dt;
      }
      if (e.type === 'wraith' && warded) {
        // Pushed out of the lamp light.
        let bx = 0, by = 0;
        for (const b of world.buildings) {
          if (b.type === 'saltlamp') { bx = b.x; by = b.y; }
        }
        const bd = dist(e.x, e.y, bx, by) || 1;
        e.x += ((e.x - bx) / bd) * 60 * dt;
        e.y += ((e.y - by) / bd) * 60 * dt;
      }
    }
    // Spike traps: 30 damage to anything that steps on one.
    for (const b of world.buildings) {
      if (b.type === 'spiketrap' && !b.spent && dist(e.x, e.y, b.x, b.y) < 30) {
        b.spent = true;
        damageEnemy(game, e, TUNE.trapDamage);
        addFloater(world, e.x, e.y - 20, 'Spike trap! -30', '#ffb347');
        sfx('trap');
      }
    }
    // Dawn burns the wraiths away; hounds slink off at first light.
    if (!isNight(game.daySeconds)) {
      if (e.type === 'wraith') damageEnemy(game, e, 1000);
      else if (game.rng() < dt * 0.25) damageEnemy(game, e, 1000);
    }
  }
  game.enemies = game.enemies.filter(e => e.hp > 0);
}

function damageEnemy(game, e, dmg) {
  e.hp -= dmg;
  e.flash = 0.2;
  addFloater(game.world, e.x, e.y - 24, '-' + dmg, '#ffd166');
  if (e.hp <= 0) {
    const def = ENEMY_DEFS[e.type];
    for (const k of Object.keys(def.drop)) {
      game.inventory[k] = (game.inventory[k] || 0) + def.drop[k];
      addFloater(game.world, e.x, e.y - 34, '+' + def.drop[k] + ' ' + RESOURCES[k].name, RESOURCES[k].color);
    }
    game.kills = (game.kills || 0) + 1;
    game.score.kills = game.kills;
    if (e.type === 'hound') awardMedal(game, 'slayer');
    sfx('kill');
  } else {
    sfx('hit');
  }
}

// The player's click: gather a node, strike a foe, or use a building.
function playerAct(game, wx, wy) {
  const p = game.player;
  if (game.phase !== 'play' || p.attackCooldown > 0) return;
  // A building in reach answers first: salt pan gives salt, rack stores a clam.
  const b = buildingAt(game.world, wx, wy, 70);
  if (b && dist(p.x, p.y, b.x, b.y) < 90) {
    if (b.type === 'saltpan') {
      if ((b.cooldown || 0) > 0) { toast(game, 'The pan is still evaporating…', '#f2f0e6'); return; }
      b.cooldown = TUNE.saltPanCooldown;
      game.inventory.salt += 1;
      game.score.gathered += 1;
      addFloater(game.world, b.x, b.y - 24, '+1 Salt (evaporated)', '#f2f0e6');
      awardMedal(game, 'first-salt');
      sfx('gather');
      return;
    }
    if (b.type === 'rack') {
      if (b.stored > 0) { toast(game, 'Rack is drying ' + b.stored + ' clam(s)…', '#d8c9a3'); return; }
      if ((game.inventory.clam || 0) <= 0) { toast(game, 'Need a clam to dry.', '#d8c9a3'); return; }
      game.inventory.clam -= 1;
      b.stored = 1; b.progress = 0;
      toast(game, 'Clam on the rack — dried in 20s.', '#d8c9a3');
      sfx('craft');
      return;
    }
    if (b.type === 'leanto') {
      sleepInLeanTo(game, b);
      return;
    }
  }
  // A foe in reach takes the hit.
  let foe = null, foeD = TUNE.attackRange + 30;
  for (const e of game.enemies) {
    const d = dist(wx, wy, e.x, e.y);
    if (d < foeD) { foe = e; foeD = d; }
  }
  if (foe && dist(p.x, p.y, foe.x, foe.y) < TUNE.attackRange + 46) {
    p.attackCooldown = 0.45;
    damageEnemy(game, foe, p.hasSpear ? TUNE.spearDamage : TUNE.fistDamage);
    return;
  }
  // Otherwise: gather the nearest node in reach.
  const n = nodeAt(game.world, wx, wy, TUNE.gatherRange + 30);
  if (n && dist(p.x, p.y, n.x, n.y) < TUNE.gatherRange + 46) {
    p.attackCooldown = 0.4;
    gatherNode(game, n);
    return;
  }
}

function gatherNode(game, n) {
  const def = NODE_DEFS[n.type];
  n.hits -= 1;
  for (const k of Object.keys(def.yield)) {
    game.inventory[k] = (game.inventory[k] || 0) + def.yield[k];
    addFloater(game.world, n.x, n.y - 22, '+' + def.yield[k] + ' ' + RESOURCES[k].name, RESOURCES[k].color);
  }
  game.score.gathered += 1;
  if (n.type === 'salt' || n.type === 'clam') awardMedal(game, 'first-salt');
  sfx('gather');
  if (n.hits <= 0) {
    // Tide nodes come back with the next low tide; the rest regrow slowly.
    if (!def.tideOnly) {
      n.respawnIn = 45;
    }
  }
}

function sleepInLeanTo(game, b) {
  if (!isNight(game.daySeconds)) { toast(game, 'Sleep is for the night.', '#c9a86a'); return; }
  // Skip to dawn, healed, a little hungry.
  game.daySeconds = 0;
  game.day += 1;
  game.player.hp = clamp(game.player.hp + TUNE.leanToHeal, 0, 100);
  game.player.hunger = clamp(game.player.hunger - 15, 0, 100);
  game.player.warmth = 100;
  game.enemies = [];
  toast(game, 'You slept through the night. Day ' + game.day + ' dawns.', '#c9a86a');
  sfx('sleep');
  checkDawn(game);
}
