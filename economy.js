// PIXEL REALMS — Economy helpers

import { RARITIES } from './classes.js';

export function supportHireCost(level, rarity) {
  const mult = RARITIES[rarity]?.mult || 1;
  return {
    bronze: Math.round(80 * level * mult),
    silver: Math.round(15 * level * mult),
    gold: rarity === 'legendary' ? Math.round(2 * level) : (rarity === 'epic' ? 1 : 0)
  };
}

export function supportUpgradeCost(level, rarity) {
  const mult = RARITIES[rarity]?.mult || 1;
  return {
    bronze: Math.round(50 * level * mult),
    silver: Math.round(10 * level * mult)
  };
}

export function formatCost(cost) {
  const parts = [];
  if (cost.gold) parts.push(`${cost.gold} 🟡`);
  if (cost.silver) parts.push(`${cost.silver} ⚪`);
  if (cost.bronze) parts.push(`${cost.bronze} 🪙`);
  return parts.join(' ') || '0';
}
