// SALT TIDE — screenshot staging. ?shot=day|night|build|craft sets up one
// honest scene of the real game and freezes time, so the four screenshots
// each show a different system at its best. Nothing here is fake: every
// staged element is the game itself, placed and rendered by its own code.

function applyShotPreset(game, name) {
  const world = game.world;
  const p = game.player;
  game.phase = 'play';
  game.frozen = true; // time stands still for the camera
  hideOverlay(game);

  function stock(inv) {
    for (const k of Object.keys(inv)) game.inventory[k] = inv[k];
  }
  function buildAt(type, tx, ty) {
    const def = RECIPES.find(r => r.id === type);
    const b = { type, tx, ty, x: (tx + 0.5) * TUNE.tile, y: (ty + 0.5) * TUNE.tile,
                stored: 0, progress: 0, cooldown: 0, spent: false };
    world.buildings.push(b);
    return b;
  }
  function spawnAt(type, tx, ty) { spawnEnemy(game, type, tx, ty); }

  if (name === 'day') {
    // Cover: low-tide morning, Marlow gathering clams on the mudflat,
    // campfire and lean-to behind, a hound watching from the tree line.
    game.day = 2; game.daySeconds = 40; // late morning
    world.tideSeconds = 8;               // low tide: mudflats exposed
    p.x = 47.5 * TUNE.tile; p.y = 16.5 * TUNE.tile;
    stock({ wood: 6, stone: 5, reed: 4, berry: 3, clam: 4, salt: 2, hide: 1 });
    game.rations = 2;
    buildAt('campfire', 44, 14);
    buildAt('leanto', 45, 13);
    spawnAt('hound', 44, 13);
    p.hp = 92; p.hunger = 78; p.warmth = 96;
    game.score = { gathered: 14, crafted: 3, built: 2, kills: 0 };
  } else if (name === 'night') {
    // Night threat: high tide, fog, torch lit, campfire burning,
    // a wraith and two hounds closing in.
    game.day = 3; game.daySeconds = 118; // deep night
    world.tideSeconds = 48;               // high tide: the mud is drowned
    p.x = 28.5 * TUNE.tile; p.y = 18.5 * TUNE.tile;
    p.torchUntil = 60; p.hasSpear = true;
    stock({ wood: 4, stone: 3, reed: 5, berry: 2, clam: 1, salt: 4, hide: 2 });
    game.rations = 1;
    buildAt('campfire', 27, 17);
    buildAt('saltlamp', 30, 17);
    buildAt('spiketrap', 29, 20);
    spawnAt('wraith', 31, 15);
    spawnAt('hound', 25, 15);
    spawnAt('hound', 26, 21);
    p.hp = 74; p.hunger = 52; p.warmth = 61;
    game.score = { gathered: 31, crafted: 7, built: 3, kills: 2 };
    awardMedal(game, 'first-salt');
    awardMedal(game, 'night-one');
    awardMedal(game, 'slayer');
  } else if (name === 'build') {
    // Build day: the whole camp in one frame — all six buildings,
    // craft panel open on the right, midday sun.
    game.day = 4; game.daySeconds = 45;
    world.tideSeconds = 5;
    p.x = 28.5 * TUNE.tile; p.y = 20.5 * TUNE.tile;
    p.hasSpear = true;
    stock({ wood: 9, stone: 8, reed: 7, berry: 5, clam: 6, salt: 3, hide: 2 });
    game.rations = 3;
    buildAt('campfire', 26, 18);
    buildAt('leanto', 28, 17);
    buildAt('saltpan', 30, 18);
    buildAt('rack', 26, 20);
    buildAt('spiketrap', 30, 20);
    buildAt('saltlamp', 28, 22);
    world.buildings.find(b => b.type === 'rack').stored = 1;
    world.buildings.find(b => b.type === 'rack').progress = 12;
    spawnAt('hound', 33, 14);
    p.hp = 100; p.hunger = 86; p.warmth = 100;
    game.score = { gathered: 48, crafted: 11, built: 6, kills: 3 };
    awardMedal(game, 'first-salt');
    awardMedal(game, 'night-one');
    awardMedal(game, 'builder');
    awardMedal(game, 'slayer');
    game.craftOpen = true;
  } else if (name === 'craft') {
    // Inventory day: dusk, craft panel open, every resource stocked,
    // wraith at the fog's edge, fire lit, rack drying.
    game.day = 5; game.daySeconds = 84; // dusk
    world.tideSeconds = 30;              // rising tide
    p.x = 28.5 * TUNE.tile; p.y = 18.5 * TUNE.tile;
    p.torchUntil = 45; p.hasSpear = true;
    stock({ wood: 12, stone: 10, reed: 9, berry: 8, clam: 7, salt: 6, hide: 3 });
    game.rations = 4;
    buildAt('campfire', 27, 17);
    buildAt('saltpan', 30, 18);
    buildAt('rack', 26, 20);
    buildAt('leanto', 29, 16);
    world.buildings.find(b => b.type === 'rack').stored = 1;
    world.buildings.find(b => b.type === 'rack').progress = 16;
    spawnAt('wraith', 33, 18);
    spawnAt('hound', 24, 22);
    p.hp = 88; p.hunger = 64; p.warmth = 83;
    game.score = { gathered: 63, crafted: 14, built: 4, kills: 4 };
    awardMedal(game, 'first-salt');
    awardMedal(game, 'night-one');
    awardMedal(game, 'builder');
    awardMedal(game, 'slayer');
    game.craftOpen = true;
  }
  // The camera wants a clean frame: preset toasts (start + medals) would
  // sit over the player and the fire. Clear them; the medals still show
  // in the HUD's medal column.
  game.toasts = [];
  renderToasts(game);
  updateHUD(game);
}
