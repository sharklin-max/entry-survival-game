// SALT TIDE — everything you see: terrain, water, light, fog, and the marsh's faces.

const TERRAIN_COLORS = {
  0: '#5d7a3f', // grass
  1: '#8a7a5c', // mudflat
  2: '#c2ab72', // sand
  3: '#2e5d7a', // sea
  4: '#4a6b35', // marsh
  5: '#3d5c2e', // forest floor
};

function drawGame(ctx, game, viewW, viewH, nowSec) {
  const world = game.world;
  const p = game.player;
  const camX = clamp(p.x - viewW / 2, 0, TUNE.worldW * TUNE.tile - viewW);
  const camY = clamp(p.y - viewH / 2, 0, TUNE.worldH * TUNE.tile - viewH);
  game.camX = camX; game.camY = camY;
  const night = isNight(game.daySeconds);
  const tide = tidePhase(world.tideSeconds);

  // --- Terrain ---
  const x0 = Math.max(0, Math.floor(camX / TUNE.tile));
  const y0 = Math.max(0, Math.floor(camY / TUNE.tile));
  const x1 = Math.min(TUNE.worldW - 1, Math.ceil((camX + viewW) / TUNE.tile));
  const y1 = Math.min(TUNE.worldH - 1, Math.ceil((camY + viewH) / TUNE.tile));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const sx = tx * TUNE.tile - camX, sy = ty * TUNE.tile - camY;
      const t = world.grid[ty][tx];
      ctx.fillStyle = TERRAIN_COLORS[t];
      ctx.fillRect(sx, sy, TUNE.tile, TUNE.tile);
      // Speckle: the same tile always speckles the same way.
      const h = hash2(tx, ty);
      if (h < 0.25) {
        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.fillRect(sx + (h * 997 % 20), sy + (h * 613 % 20), 3, 3);
      }
      if (t === TERRAIN.GRASS && h > 0.86) {
        ctx.strokeStyle = '#6f9150'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx + 8, sy + 24); ctx.lineTo(sx + 10, sy + 14);
        ctx.moveTo(sx + 16, sy + 26); ctx.lineTo(sx + 18, sy + 16);
        ctx.moveTo(sx + 24, sy + 24); ctx.lineTo(sx + 26, sy + 15);
        ctx.stroke();
      }
      if (t === TERRAIN.MARSH && h > 0.6) {
        ctx.strokeStyle = '#8fb45e'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx + 10, sy + 28); ctx.lineTo(sx + 12, sy + 8);
        ctx.moveTo(sx + 22, sy + 28); ctx.lineTo(sx + 20, sy + 10);
        ctx.stroke();
      }
      // Flooded mud and sand read as shallow water.
      if (tileFlooded(world, tx, ty) && t !== TERRAIN.SEA) {
        ctx.fillStyle = 'rgba(46,93,122,0.55)';
        ctx.fillRect(sx, sy, TUNE.tile, TUNE.tile);
      }
      // The sea shimmers.
      if (t === TERRAIN.SEA) {
        const w = Math.sin(nowSec * 1.6 + tx * 1.3 + ty * 0.8);
        ctx.fillStyle = w > 0.4 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(sx + 4, sy + 6 + (w * 4), 24, 2);
      }
    }
  }

  // --- Nodes ---
  for (const n of world.nodes) {
    if (n.hits <= 0) continue;
    if (n.x < camX - 40 || n.x > camX + viewW + 40 || n.y < camY - 40 || n.y > camY + viewH + 40) continue;
    const sx = n.x - camX, sy = n.y - camY;
    drawNode(ctx, n, sx, sy, nowSec);
  }

  // --- Buildings ---
  for (const b of world.buildings) {
    const sx = b.x - camX, sy = b.y - camY;
    drawBuilding(ctx, b, sx, sy, nowSec, game);
  }

  // --- Placement ghost ---
  if (game.placing && game.mouseWorld) {
    const tx = Math.floor(game.mouseWorld.x / TUNE.tile), ty = Math.floor(game.mouseWorld.y / TUNE.tile);
    const sx = tx * TUNE.tile - camX, sy = ty * TUNE.tile - camY;
    const ok = isWalkable(world, tx, ty) && dist(p.x, p.y, (tx + 0.5) * TUNE.tile, (ty + 0.5) * TUNE.tile) <= 150;
    ctx.fillStyle = ok ? 'rgba(255,209,102,0.45)' : 'rgba(255,80,60,0.45)';
    ctx.fillRect(sx + 2, sy + 2, TUNE.tile - 4, TUNE.tile - 4);
    ctx.strokeStyle = ok ? '#ffd166' : '#ff5040'; ctx.lineWidth = 2;
    ctx.strokeRect(sx + 2, sy + 2, TUNE.tile - 4, TUNE.tile - 4);
  }

  // --- Enemies ---
  for (const e of game.enemies) {
    const sx = e.x - camX, sy = e.y - camY;
    drawEnemy(ctx, e, sx, sy, nowSec);
  }

  // --- Player: Marlow in a salt-stained cloak, lantern in hand ---
  drawPlayer(ctx, game, p.x - camX, p.y - camY, nowSec);

  // --- Floaters ---
  ctx.textAlign = 'center'; ctx.font = 'bold 13px Georgia, serif';
  for (const f of world.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - camX, f.y - camY);
  }
  ctx.globalAlpha = 1;

  // --- Day / night light ---
  // The dark is drawn on its own layer and the flames are punched out of
  // THAT layer only: punching holes in the main canvas would erase the
  // player and the ground with it.
  const dayFrac = game.daySeconds / TUNE.dayLength;
  let darkness = 0;
  if (game.daySeconds < 15) darkness = 0.25 * (1 - game.daySeconds / 15);
  else if (game.daySeconds < 75) darkness = 0;
  else if (game.daySeconds < 90) darkness = 0.45 * ((game.daySeconds - 75) / 15);
  else darkness = 0.62;
  if (darkness > 0.02) {
    if (!drawGame._light || drawGame._light.width !== viewW || drawGame._light.height !== viewH) {
      drawGame._light = document.createElement('canvas');
      drawGame._light.width = viewW;
      drawGame._light.height = viewH;
    }
    const lc = drawGame._light.getContext('2d');
    lc.clearRect(0, 0, viewW, viewH);
    lc.fillStyle = 'rgba(8,12,28,' + darkness.toFixed(3) + ')';
    lc.fillRect(0, 0, viewW, viewH);
    // Cut warm light out of the dark layer around every flame and the torch.
    lc.globalCompositeOperation = 'destination-out';
    const lights = [];
    lights.push({ x: p.x - camX, y: p.y - camY, r: p.torchUntil > 0 ? TUNE.torchLightRadius : 95 });
    for (const b of world.buildings) {
      if (b.type === 'campfire') lights.push({ x: b.x - camX, y: b.y - camY, r: 190 });
      if (b.type === 'saltlamp') lights.push({ x: b.x - camX, y: b.y - camY, r: 150 });
    }
    for (const L of lights) {
      const g = lc.createRadialGradient(L.x, L.y, 10, L.x, L.y, L.r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath(); lc.arc(L.x, L.y, L.r, 0, Math.PI * 2); lc.fill();
    }
    lc.globalCompositeOperation = 'source-over';
    ctx.drawImage(drawGame._light, 0, 0);
  }

  // --- Fog on a high tide: the wraiths' weather ---
  if (tide.level > 0.45) {
    ctx.save();
    ctx.filter = 'blur(16px)';
    ctx.fillStyle = 'rgba(184,196,212,' + (0.10 + tide.level * 0.08).toFixed(3) + ')';
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 317 + nowSec * 12 * (i % 2 ? 1 : -1)) % (viewW + 300)) - 150;
      const fy = (i * 173) % viewH;
      ctx.beginPath(); ctx.ellipse(fx, fy, 150, 34, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Hurt vignette.
  if (p.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(200,30,20,' + (p.hurtFlash * 0.5).toFixed(3) + ')';
    ctx.fillRect(0, 0, viewW, viewH);
  }
  void dayFrac;
}

function drawNode(ctx, n, sx, sy, nowSec) {
  const def = NODE_DEFS[n.type];
  const sway = Math.sin(nowSec * 1.4 + n.tx) * 2;
  if (n.type === 'pine') {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(sx - 3, sy + 4, 6, 12);
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(sx - 13, sy + 6); ctx.lineTo(sx + sway, sy - 18); ctx.lineTo(sx + 13, sy + 6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy - 4); ctx.lineTo(sx + sway, sy - 24); ctx.lineTo(sx + 10, sy - 4);
    ctx.closePath(); ctx.fill();
  } else if (n.type === 'rock') {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 10); ctx.lineTo(sx - 8, sy - 8); ctx.lineTo(sx + 6, sy - 12); ctx.lineTo(sx + 13, sy + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.moveTo(sx - 8, sy - 8); ctx.lineTo(sx + 6, sy - 12); ctx.lineTo(sx + 2, sy - 2); ctx.closePath(); ctx.fill();
  } else if (n.type === 'reed') {
    ctx.strokeStyle = def.color; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 6, sy + 12);
      ctx.quadraticCurveTo(sx + i * 6 + sway, sy - 4, sx + i * 6 + sway * 1.6, sy - 14 - Math.abs(i));
      ctx.stroke();
    }
  } else if (n.type === 'bush') {
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(sx - 6, sy + 2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 6, sy + 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy - 6, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7e2f47';
    ctx.beginPath(); ctx.arc(sx - 4, sy - 2, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 7, sy + 1, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 1, sy + 6, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (n.type === 'clam') {
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.ellipse(sx - 5, sy + 6, 7, 5, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx + 6, sy + 8, 7, 5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a08c5f'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx - 10, sy + 4); ctx.lineTo(sx, sy + 8); ctx.stroke();
  } else if (n.type === 'salt') {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy + 8); ctx.lineTo(sx - 4, sy - 6); ctx.lineTo(sx + 2, sy + 2);
    ctx.lineTo(sx + 8, sy - 8); ctx.lineTo(sx + 11, sy + 8);
    ctx.closePath(); ctx.fill();
  }
  // Hits left: a thin ring that shrinks as you work the node.
  if (n.hits < n.maxHits) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (n.hits / n.maxHits)); ctx.stroke();
  }
}

function drawBuilding(ctx, b, sx, sy, nowSec, game) {
  if (b.type === 'campfire') {
    ctx.fillStyle = '#7d7f85';
    ctx.beginPath(); ctx.arc(sx - 8, sy + 8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 8, sy + 8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy + 10, 5, 0, Math.PI * 2); ctx.fill();
    const fl = 10 + Math.sin(nowSec * 9 + b.tx) * 3;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(sx - 7, sy + 8); ctx.quadraticCurveTo(sx - 3, sy - fl, sx, sy - fl - 4);
    ctx.quadraticCurveTo(sx + 3, sy - fl, sx + 7, sy + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(sx, sy + 2, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (b.type === 'leanto') {
    ctx.fillStyle = '#8a6b4f';
    ctx.beginPath();
    ctx.moveTo(sx - 16, sy + 12); ctx.lineTo(sx - 10, sy - 12); ctx.lineTo(sx + 14, sy - 12); ctx.lineTo(sx + 16, sy + 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx - 10, sy - 12); ctx.lineTo(sx + 14, sy - 12); ctx.stroke();
    ctx.fillStyle = '#2e2118';
    ctx.fillRect(sx - 8, sy - 2, 18, 12);
  } else if (b.type === 'saltpan') {
    ctx.fillStyle = '#9aa0a8';
    ctx.fillRect(sx - 13, sy - 4, 26, 12);
    ctx.fillStyle = '#7fb3c8';
    ctx.fillRect(sx - 10, sy - 8, 20, 6);
    ctx.fillStyle = '#f2f0e6';
    ctx.fillRect(sx - 6, sy - 7, 12, 3);
    if ((b.cooldown || 0) > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - 13, sy - 14, 26, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(sx - 13, sy - 14, 26 * (1 - b.cooldown / TUNE.saltPanCooldown), 4);
    }
  } else if (b.type === 'rack') {
    ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx - 12, sy + 10); ctx.lineTo(sx - 12, sy - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + 12, sy + 10); ctx.lineTo(sx + 12, sy - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 12, sy - 8); ctx.lineTo(sx + 12, sy - 8); ctx.stroke();
    if (b.stored > 0) {
      ctx.fillStyle = '#d8c9a3';
      ctx.beginPath(); ctx.ellipse(sx, sy + 2, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - 12, sy - 16, 24, 3);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(sx - 12, sy - 16, 24 * (b.progress / TUNE.rackDryTime), 3);
    }
  } else if (b.type === 'spiketrap') {
    ctx.fillStyle = '#5d4630';
    ctx.fillRect(sx - 11, sy - 3, 22, 8);
    ctx.fillStyle = b.spent ? '#8b8f96' : '#e8e8e8';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 8 - 3, sy - 2); ctx.lineTo(sx + i * 8, sy - 13); ctx.lineTo(sx + i * 8 + 3, sy - 2);
      ctx.closePath(); ctx.fill();
    }
  } else if (b.type === 'saltlamp') {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(sx - 2, sy + 2, 4, 12);
    ctx.fillStyle = '#f2f0e6';
    ctx.beginPath(); ctx.arc(sx, sy - 4, 8, 0, Math.PI * 2); ctx.fill();
    const glow = 0.5 + Math.sin(nowSec * 3 + b.tx) * 0.2;
    ctx.fillStyle = 'rgba(255,240,180,' + glow.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(sx, sy - 4, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath(); ctx.arc(sx, sy - 4, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawEnemy(ctx, e, sx, sy, nowSec) {
  const bob = Math.sin(nowSec * 6 + e.x * 0.1) * 2;
  if (e.type === 'hound') {
    ctx.fillStyle = ENEMY_DEFS.hound.color;
    ctx.beginPath(); ctx.ellipse(sx, sy + bob, 16, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 14, sy - 4 + bob, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx + 18, sy - 10 + bob); ctx.lineTo(sx + 20, sy - 16 + bob); ctx.lineTo(sx + 22, sy - 9 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - 14, sy + bob); ctx.quadraticCurveTo(sx - 24, sy - 6 + bob, sx - 20, sy - 12 + bob); ctx.stroke();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.arc(sx + 16, sy - 6 + bob, 2, 0, Math.PI * 2); ctx.fill();
  } else {
    // Fog wraith: a drifting shroud with two cold eyes.
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = ENEMY_DEFS.wraith.color;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 12 + bob);
    ctx.quadraticCurveTo(sx - 14, sy - 14, sx, sy - 18 + bob);
    ctx.quadraticCurveTo(sx + 14, sy - 14, sx + 12, sy + 12 + bob);
    ctx.quadraticCurveTo(sx + 6, sy + 6 + bob, sx, sy + 12 + bob);
    ctx.quadraticCurveTo(sx - 6, sy + 6 + bob, sx - 12, sy + 12 + bob);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath(); ctx.arc(sx - 4, sy - 6 + bob, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 4, sy - 6 + bob, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // Health bar when hurt.
  if (e.hp < e.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(sx - 14, sy - 26, 28, 4);
    ctx.fillStyle = '#ff5a3c';
    ctx.fillRect(sx - 14, sy - 26, 28 * (e.hp / e.maxHp), 4);
  }
  if (e.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + (e.flash * 2.5).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(sx, sy, 18, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayer(ctx, game, sx, sy, nowSec) {
  const p = game.player;
  const bob = p.moving ? Math.sin(nowSec * 10) * 1.5 : Math.sin(nowSec * 2) * 0.8;
  // Cloak.
  ctx.fillStyle = '#7a5c38';
  ctx.beginPath();
  ctx.moveTo(sx - 10, sy + 12);
  ctx.quadraticCurveTo(sx - 12, sy - 6, sx, sy - 10 + bob);
  ctx.quadraticCurveTo(sx + 12, sy - 6, sx + 10, sy + 12);
  ctx.closePath(); ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#5d4630';
  ctx.beginPath(); ctx.arc(sx, sy - 12 + bob, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c9a0';
  ctx.beginPath(); ctx.arc(sx + p.facing * 2, sy - 12 + bob, 5, 0, Math.PI * 2); ctx.fill();
  // Lantern in hand when the torch burns.
  if (p.torchUntil > 0) {
    const lx = sx + p.facing * 14, ly = sy - 2 + bob;
    ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx + p.facing * 8, sy + 2); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Spear on the back.
  if (p.hasSpear) {
    ctx.strokeStyle = '#8a6b4f'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(sx - 12, sy + 8); ctx.lineTo(sx + 10, sy - 16); ctx.stroke();
    ctx.fillStyle = '#dfe3e8';
    ctx.beginPath(); ctx.moveTo(sx + 10, sy - 16); ctx.lineTo(sx + 14, sy - 10); ctx.lineTo(sx + 8, sy - 11); ctx.closePath(); ctx.fill();
  }
}
