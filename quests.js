// PIXEL REALMS — Quests

import { QUEST_TEMPLATES } from './classes.js';
import { addExp, gainCurrency } from './player.js';
import { generateItem, addToInventory } from './inventory.js';

export function offerQuests(player) {
  // Keep existing unfinished, fill up to 3
  const active = (player.quests || []).filter(q => !q.completed);
  while (active.length < 3) {
    const tpl = QUEST_TEMPLATES[Math.floor(Math.random() * QUEST_TEMPLATES.length)];
    if (tpl.type === 'guard') continue; // special in tavern
    const already = active.some(q => q.templateId === tpl.id);
    if (already) break;
    active.push({
      id: 'q_' + Date.now() + Math.random().toString(36).slice(2, 5),
      templateId: tpl.id,
      name: tpl.name,
      desc: tpl.desc.replace('{n}', tpl.target),
      type: tpl.type,
      target: tpl.target,
      progress: 0,
      reward: { ...tpl.reward },
      completed: false
    });
  }
  player.quests = active;
  return active;
}

export function onKill(player, enemyLevel) {
  let changed = false;
  for (const q of player.quests || []) {
    if (q.completed) continue;
    if (q.type === 'kill') {
      q.progress = Math.min(q.target, q.progress + 1);
      changed = true;
    }
    if (q.type === 'kill_higher' && enemyLevel > player.level) {
      q.progress = Math.min(q.target, q.progress + 1);
      changed = true;
    }
  }
  return changed;
}

export function onBattle(player) {
  let changed = false;
  for (const q of player.quests || []) {
    if (q.completed) continue;
    if (q.type === 'battles') {
      q.progress = Math.min(q.target, q.progress + 1);
      changed = true;
    }
  }
  return changed;
}

export function completeQuest(player, questId) {
  const q = (player.quests || []).find(x => x.id === questId);
  if (!q || q.completed || q.progress < q.target) return { ok: false };
  q.completed = true;
  addExp(player, q.reward.exp || 0);
  gainCurrency(player, q.reward);
  if (Math.random() < 0.3) {
    const item = generateItem(player.level);
    addToInventory(player, item);
  }
  // Remove completed after claim
  player.quests = player.quests.filter(x => x.id !== questId);
  return { ok: true, reward: q.reward };
}

export function acceptGuardQuest(player) {
  // Mark special progress via type guard
  const existing = (player.quests || []).find(q => q.type === 'guard' && !q.completed);
  if (existing) return { ok: false, msg: 'Задание уже принято' };
  player.quests = player.quests || [];
  player.quests.push({
    id: 'guard_' + Date.now(),
    templateId: 'guard',
    name: 'Охрана торговца',
    desc: 'Отбить нападение бандитов',
    type: 'guard',
    target: 1,
    progress: 0,
    reward: { exp: 150, silver: 25, gold: 2 },
    completed: false
  });
  return { ok: true };
}

export function completeGuard(player) {
  const q = (player.quests || []).find(x => x.type === 'guard' && !x.completed);
  if (q) {
    q.progress = 1;
    q.completed = true;
  }
}
