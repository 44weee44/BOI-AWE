// PIXEL REALMS — Player & stats

import { CLASSES, SLOT_TYPES, expForLevel, calcPower, RARITIES } from './classes.js';

export function createPlayer(nick, classId) {
  const cls = CLASSES[classId];
  const base = { ...cls.base };
  return {
    nick,
    classId,
    level: 1,
    exp: 0,
    expNext: expForLevel(1),
    currency: { bronze: 100, silver: 20, gold: 0 },
    baseStats: base,
    equipment: Object.fromEntries(SLOT_TYPES.map(s => [s.id, null])),
    inventory: [],
    supports: [],
    activeSupports: [],
    guildId: null,
    quests: [],
    skillCd: 0,
    totalKills: 0,
    totalBattles: 0,
    createdAt: Date.now()
  };
}

export function getBaseStatsAtLevel(classId, level) {
  const cls = CLASSES[classId];
  const s = { ...cls.base };
  for (let i = 1; i < level; i++) {
    s.hp += cls.growth.hp;
    s.atk += cls.growth.atk;
    s.def += cls.growth.def;
    s.speed += cls.growth.speed;
    s.crit += cls.growth.crit;
    s.magic += cls.growth.magic;
  }
  // Round
  for (const k of Object.keys(s)) s[k] = Math.round(s[k] * 10) / 10;
  return s;
}

export function computeStats(player) {
  const base = getBaseStatsAtLevel(player.classId, player.level);
  const stats = { ...base };

  // Equipment
  for (const slot of SLOT_TYPES) {
    const item = player.equipment[slot.id];
    if (!item) continue;
    for (const [k, v] of Object.entries(item.stats || {})) {
      stats[k] = (stats[k] || 0) + v;
    }
  }

  // Active supports
  for (const sid of player.activeSupports) {
    const sup = player.supports.find(s => s.id === sid);
    if (!sup) continue;
    const bonus = Math.round(sup.bonusBase * (1 + (sup.level - 1) * 0.15) * (RARITIES[sup.rarity]?.mult || 1));
    if (sup.bonusType === 'hp') stats.hp += bonus;
    else if (sup.bonusType === 'atk') stats.atk += bonus;
    else if (sup.bonusType === 'def') stats.def += bonus;
    else if (sup.bonusType === 'crit') stats.crit += bonus;
    else if (sup.bonusType === 'speed') stats.speed += bonus;
    else if (sup.bonusType === 'magic') stats.magic += bonus;
  }

  // Guild bonuses (handled outside if needed)
  stats.hp = Math.round(stats.hp);
  stats.atk = Math.round(stats.atk * 10) / 10;
  stats.def = Math.round(stats.def * 10) / 10;
  stats.speed = Math.round(stats.speed * 10) / 10;
  stats.crit = Math.round(stats.crit * 10) / 10;
  stats.magic = Math.round(stats.magic * 10) / 10;
  stats.power = calcPower(stats);
  return stats;
}

export function addExp(player, amount) {
  player.exp += amount;
  let leveled = false;
  while (player.exp >= player.expNext) {
    player.exp -= player.expNext;
    player.level += 1;
    player.expNext = expForLevel(player.level);
    leveled = true;
  }
  return leveled;
}

export function canAfford(player, cost) {
  if (!cost) return true;
  return (player.currency.bronze >= (cost.bronze || 0)) &&
         (player.currency.silver >= (cost.silver || 0)) &&
         (player.currency.gold >= (cost.gold || 0));
}

export function spend(player, cost) {
  if (!canAfford(player, cost)) return false;
  player.currency.bronze -= (cost.bronze || 0);
  player.currency.silver -= (cost.silver || 0);
  player.currency.gold -= (cost.gold || 0);
  // Clamp
  player.currency.bronze = Math.max(0, player.currency.bronze);
  player.currency.silver = Math.max(0, player.currency.silver);
  player.currency.gold = Math.max(0, player.currency.gold);
  return true;
}

export function gainCurrency(player, reward) {
  if (!reward) return;
  player.currency.bronze += (reward.bronze || 0);
  player.currency.silver += (reward.silver || 0);
  player.currency.gold += (reward.gold || 0);
}
