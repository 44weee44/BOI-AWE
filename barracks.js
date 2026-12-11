// PIXEL REALMS — Barracks / supports management

import { RARITIES } from './classes.js';
import { supportUpgradeCost } from './economy.js';
import { canAfford, spend } from './player.js';

export const MAX_ACTIVE = 3;

export function setActive(player, supportId) {
  if (player.activeSupports.includes(supportId)) return false;
  if (player.activeSupports.length >= MAX_ACTIVE) return false;
  const exists = player.supports.some(s => s.id === supportId);
  if (!exists) return false;
  player.activeSupports.push(supportId);
  return true;
}

export function removeActive(player, supportId) {
  const idx = player.activeSupports.indexOf(supportId);
  if (idx === -1) return false;
  player.activeSupports.splice(idx, 1);
  return true;
}

export function upgradeSupport(player, supportId) {
  const sup = player.supports.find(s => s.id === supportId);
  if (!sup) return { ok: false, msg: 'Не найден' };
  if (sup.level >= 30) return { ok: false, msg: 'Макс. уровень' };
  const cost = supportUpgradeCost(sup.level, sup.rarity);
  if (!canAfford(player, cost)) return { ok: false, msg: 'Недостаточно средств' };
  spend(player, cost);
  sup.level += 1;
  return { ok: true };
}

export function getBonusText(sup) {
  const val = Math.round(sup.bonusBase * (1 + (sup.level - 1) * 0.15) * (RARITIES[sup.rarity]?.mult || 1));
  const map = {
    hp: `+${val} HP`,
    atk: `+${val} Атака`,
    def: `+${val} Защита`,
    crit: `+${val}% Крит`,
    speed: `+${val} Скорость`,
    magic: `+${val} Магия`
  };
  return map[sup.bonusType] || `+${val}`;
}
