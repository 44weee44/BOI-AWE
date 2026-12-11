// PIXEL REALMS — Guilds (local NPC)

import { GUILD_NPCS } from './classes.js';
import { canAfford, spend } from './player.js';

const CREATE_COST = { gold: 1000000 };

export function listGuilds(player) {
  return GUILD_NPCS.map(g => ({
    ...g,
    joined: player.guildId === g.id
  }));
}

export function joinGuild(player, guildId) {
  const g = GUILD_NPCS.find(x => x.id === guildId);
  if (!g) return { ok: false, msg: 'Гильдия не найдена' };
  if (player.guildId) return { ok: false, msg: 'Вы уже в гильдии' };
  player.guildId = guildId;
  return { ok: true };
}

export function leaveGuild(player) {
  if (!player.guildId) return { ok: false, msg: 'Вы не в гильдии' };
  player.guildId = null;
  return { ok: true };
}

export function createGuild(player, name, desc) {
  if (player.guildId) return { ok: false, msg: 'Уже в гильдии' };
  if (!name || name.length < 3) return { ok: false, msg: 'Название слишком короткое' };
  if (!canAfford(player, CREATE_COST)) return { ok: false, msg: 'Нужно 1 000 000 золота' };
  spend(player, CREATE_COST);
  // Local custom guild stored on player
  player.guildId = 'custom_' + Date.now();
  player.customGuild = {
    id: player.guildId,
    name: name.slice(0, 20),
    desc: (desc || '').slice(0, 80),
    level: 1,
    members: 1,
    maxMembers: 20,
    emblem: '⚜',
    bonuses: { atk: 3, def: 3 }
  };
  return { ok: true };
}

export function getPlayerGuild(player) {
  if (!player.guildId) return null;
  if (player.customGuild && player.customGuild.id === player.guildId) {
    return player.customGuild;
  }
  return GUILD_NPCS.find(g => g.id === player.guildId) || null;
}
