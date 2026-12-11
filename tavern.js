// PIXEL REALMS — Tavern (hire + timer)

import { SUPPORT_POOL, RARITIES } from './classes.js';
import { supportHireCost } from './economy.js';

const REFRESH_MS = 30 * 60 * 1000; // 30 min

let hireUid = 1;

export function generateHireList(playerLevel) {
  const list = [];
  const count = 4;
  const used = new Set();
  for (let i = 0; i < count; i++) {
    let tpl;
    do {
      tpl = SUPPORT_POOL[Math.floor(Math.random() * SUPPORT_POOL.length)];
    } while (used.has(tpl.name) && used.size < SUPPORT_POOL.length);
    used.add(tpl.name);

    const rarities = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    const weights = [40, 30, 18, 9, 3];
    let r = Math.random() * 100;
    let rarity = 'common';
    for (let j = 0; j < weights.length; j++) {
      r -= weights[j];
      if (r <= 0) { rarity = rarities[j]; break; }
    }

    const level = Math.max(1, playerLevel + Math.floor(Math.random() * 4) - 1);
    const cost = supportHireCost(level, rarity);

    list.push({
      id: 'hire_' + (hireUid++),
      name: tpl.name,
      classId: tpl.classId,
      icon: tpl.icon,
      level,
      rarity,
      bonusType: tpl.bonusType,
      bonusBase: tpl.bonusBase,
      cost
    });
  }
  return list;
}

export function getTavernState(saved) {
  const now = Date.now();
  if (!saved || !saved.nextRefresh) {
    return {
      list: generateHireList(1),
      nextRefresh: now + REFRESH_MS
    };
  }
  if (now >= saved.nextRefresh) {
    // How many refreshes passed
    const passed = Math.floor((now - saved.nextRefresh) / REFRESH_MS) + 1;
    return {
      list: generateHireList(saved.playerLevel || 1),
      nextRefresh: saved.nextRefresh + passed * REFRESH_MS
    };
  }
  return {
    list: saved.list || generateHireList(saved.playerLevel || 1),
    nextRefresh: saved.nextRefresh
  };
}

export function forceRefresh(playerLevel) {
  return {
    list: generateHireList(playerLevel),
    nextRefresh: Date.now() + REFRESH_MS
  };
}

export function formatTimer(ms) {
  if (ms <= 0) return '00:00';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function hireSupport(player, hireOffer) {
  if (player.supports.length >= 12) return { ok: false, msg: 'Лимит саппортов (12)' };
  // Cost check done outside
  const sup = {
    id: 'sup_' + Date.now() + Math.random().toString(36).slice(2, 6),
    name: hireOffer.name,
    classId: hireOffer.classId,
    icon: hireOffer.icon,
    level: hireOffer.level,
    rarity: hireOffer.rarity,
    bonusType: hireOffer.bonusType,
    bonusBase: hireOffer.bonusBase
  };
  player.supports.push(sup);
  return { ok: true, support: sup };
}
