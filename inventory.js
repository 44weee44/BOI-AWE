// PIXEL REALMS — Inventory & items

import { ITEM_TEMPLATES, RARITIES, SLOT_TYPES } from './classes.js';

let itemUid = 1;

export function generateItem(level, forceRarity = null, forceSlot = null) {
  const slot = forceSlot || SLOT_TYPES[Math.floor(Math.random() * SLOT_TYPES.length)].id;
  const tpl = ITEM_TEMPLATES.find(t => t.slot === slot) || ITEM_TEMPLATES[0];
  const idx = Math.min(Math.floor(level / 5), tpl.names.length - 1);
  const name = tpl.names[idx] || tpl.names[0];
  const icon = tpl.icons[idx] || tpl.icons[0];

  let rarity = forceRarity;
  if (!rarity) {
    const roll = Math.random();
    if (roll < 0.45) rarity = 'common';
    else if (roll < 0.75) rarity = 'uncommon';
    else if (roll < 0.92) rarity = 'rare';
    else if (roll < 0.98) rarity = 'epic';
    else rarity = 'legendary';
  }

  const mult = RARITIES[rarity].mult;
  const lvlFactor = 1 + (level - 1) * 0.12;

  const stats = {};
  if (slot === 'weapon') {
    stats.atk = Math.round((4 + level * 1.8) * mult * lvlFactor);
    if (Math.random() > 0.5) stats.crit = Math.round(2 * mult);
  } else if (slot === 'armor' || slot === 'helmet') {
    stats.def = Math.round((3 + level * 1.4) * mult * lvlFactor);
    stats.hp = Math.round((8 + level * 3) * mult * lvlFactor);
  } else if (slot === 'gloves' || slot === 'boots') {
    stats.def = Math.round((1 + level * 0.6) * mult * lvlFactor);
    stats.speed = Math.round((1 + level * 0.4) * mult);
  } else if (slot === 'amulet' || slot === 'ring') {
    stats.magic = Math.round((2 + level * 1.2) * mult * lvlFactor);
    if (Math.random() > 0.4) stats.atk = Math.round((1 + level * 0.5) * mult);
  } else {
    stats.hp = Math.round((5 + level * 2) * mult * lvlFactor);
    stats.def = Math.round((1 + level * 0.5) * mult);
  }

  const sellBronze = Math.round(8 * mult * level);
  const sellSilver = rarity === 'epic' || rarity === 'legendary' ? Math.round(2 * mult) : 0;

  return {
    id: 'item_' + (itemUid++),
    name,
    icon,
    slot,
    rarity,
    level,
    stats,
    sell: { bronze: sellBronze, silver: sellSilver }
  };
}

export function equipItem(player, itemId) {
  const idx = player.inventory.findIndex(i => i.id === itemId);
  if (idx === -1) return false;
  const item = player.inventory[idx];
  const old = player.equipment[item.slot];
  player.equipment[item.slot] = item;
  player.inventory.splice(idx, 1);
  if (old) player.inventory.push(old);
  return true;
}

export function unequipItem(player, slotId) {
  const item = player.equipment[slotId];
  if (!item) return false;
  if (player.inventory.length >= 30) return false;
  player.equipment[slotId] = null;
  player.inventory.push(item);
  return true;
}

export function sellItem(player, itemId) {
  const idx = player.inventory.findIndex(i => i.id === itemId);
  if (idx === -1) return false;
  const item = player.inventory[idx];
  player.currency.bronze += item.sell.bronze || 0;
  player.currency.silver += item.sell.silver || 0;
  player.inventory.splice(idx, 1);
  return true;
}

export function addToInventory(player, item) {
  if (player.inventory.length >= 30) return false;
  player.inventory.push(item);
  return true;
}
