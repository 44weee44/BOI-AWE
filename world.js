// PIXEL REALMS — World map

import { createEnemy } from './combat.js';

export function generateWorldEnemies(playerLevel, count = 6) {
  const enemies = [];
  const w = 360, h = 480;
  const margin = 30;
  for (let i = 0; i < count; i++) {
    const e = createEnemy(playerLevel);
    e.x = margin + Math.random() * (w - margin * 2);
    e.y = margin + 40 + Math.random() * (h - margin * 2 - 40);
    e.mapId = 'e' + i + '_' + Date.now();
    enemies.push(e);
  }
  return enemies;
}

export function drawMap(canvas, enemies, playerPos) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Terrain
  ctx.fillStyle = '#1a3a2a';
  ctx.fillRect(0, 0, w, h);

  // Grid-ish texture
  ctx.fillStyle = 'rgba(40,80,50,0.4)';
  for (let y = 0; y < h; y += 20) {
    for (let x = 0; x < w; x += 20) {
      if ((x + y) % 40 === 0) ctx.fillRect(x, y, 18, 18);
    }
  }

  // Rivers
  ctx.strokeStyle = '#2a6a8a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.4);
  ctx.bezierCurveTo(w * 0.3, h * 0.35, w * 0.6, h * 0.55, w, h * 0.5);
  ctx.stroke();
  ctx.strokeStyle = '#3a8aaa';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Mountains / rocks
  ctx.fillStyle = '#4a4a5a';
  const rocks = [[50,80],[120,200],[280,120],[200,350],[80,400],[300,300]];
  rocks.forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 25, ry - 30);
    ctx.lineTo(rx + 50, ry);
    ctx.closePath();
    ctx.fill();
  });

  // Trees
  ctx.fillStyle = '#1a5a2a';
  for (let i = 0; i < 12; i++) {
    const tx = (i * 67 + 30) % (w - 20);
    const ty = (i * 97 + 50) % (h - 40);
    ctx.beginPath();
    ctx.arc(tx, ty, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(tx - 2, ty, 4, 10);
    ctx.fillStyle = '#1a5a2a';
  }

  // Settlements
  ctx.fillStyle = '#6a4a2a';
  ctx.fillRect(w * 0.7, h * 0.15, 40, 30);
  ctx.fillStyle = '#8a2a2a';
  ctx.beginPath();
  ctx.moveTo(w * 0.7 - 5, h * 0.15);
  ctx.lineTo(w * 0.7 + 20, h * 0.15 - 15);
  ctx.lineTo(w * 0.7 + 45, h * 0.15);
  ctx.closePath();
  ctx.fill();

  // Player
  if (playerPos) {
    ctx.fillStyle = '#3498db';
    ctx.beginPath();
    ctx.arc(playerPos.x, playerPos.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Enemies
  enemies.forEach(e => {
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(e.icon || '👹', e.x, e.y + 4);
  });
}

export function hitTestEnemy(enemies, x, y, radius = 18) {
  for (const e of enemies) {
    const dx = e.x - x;
    const dy = e.y - y;
    if (dx * dx + dy * dy < radius * radius) return e;
  }
  return null;
}
