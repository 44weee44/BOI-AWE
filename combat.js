// PIXEL REALMS — Combat system

import { CLASSES, ENEMY_NAMES, RARITIES } from './classes.js';
import { computeStats, addExp, gainCurrency } from './player.js';
import { generateItem, addToInventory } from './inventory.js';

export function createEnemy(playerLevel) {
  const lvl = playerLevel + Math.floor(Math.random() * 6); // 0..5
  const name = ENEMY_NAMES[Math.floor(Math.random() * ENEMY_NAMES.length)];
  const types = ['tank', 'assassin', 'medic', 'necro'];
  const type = types[Math.floor(Math.random() * types.length)];
  const cls = CLASSES[type];
  const factor = 0.7 + Math.random() * 0.35;

  const hp = Math.round((cls.base.hp + cls.growth.hp * (lvl - 1)) * factor * 0.9);
  const atk = Math.round((cls.base.atk + cls.growth.atk * (lvl - 1)) * factor);
  const def = Math.round((cls.base.def + cls.growth.def * (lvl - 1)) * factor * 0.8);
  const speed = Math.round((cls.base.speed + cls.growth.speed * (lvl - 1)) * factor);
  const crit = Math.round((cls.base.crit + cls.growth.crit * (lvl - 1)) * factor);
  const magic = Math.round((cls.base.magic + cls.growth.magic * (lvl - 1)) * factor);

  return {
    name,
    type,
    level: lvl,
    maxHp: hp,
    hp,
    atk,
    def,
    speed,
    crit,
    magic,
    icon: cls.icon
  };
}

export function createBandits(playerLevel, count) {
  const bandits = [];
  for (let i = 0; i < count; i++) {
    const e = createEnemy(Math.max(1, playerLevel - 1));
    e.name = 'Бандит';
    e.icon = '🥷';
    e.hp = Math.round(e.hp * 0.7);
    e.maxHp = e.hp;
    e.atk = Math.round(e.atk * 0.8);
    bandits.push(e);
  }
  return bandits;
}

function calcDamage(attacker, defender, isCrit, skillMult = 1) {
  const raw = attacker.atk * skillMult;
  const reduction = defender.def / (defender.def + 50);
  let dmg = raw * (1 - reduction);
  if (isCrit) dmg *= 1.8;
  // Magic portion
  if (attacker.magic > 0) {
    dmg += attacker.magic * 0.6 * skillMult * (isCrit ? 1.5 : 1);
  }
  return Math.max(1, Math.round(dmg + (Math.random() * 4 - 2)));
}

export function startCombat(player, enemy, supportsStats = {}) {
  const pStats = computeStats(player);
  // Merge support flat bonuses already in computeStats
  return {
    player: {
      name: player.nick,
      level: player.level,
      maxHp: pStats.hp,
      hp: pStats.hp,
      atk: pStats.atk,
      def: pStats.def,
      speed: pStats.speed,
      crit: pStats.crit,
      magic: pStats.magic,
      icon: CLASSES[player.classId].icon,
      skillCd: 0,
      classId: player.classId
    },
    enemy: { ...enemy },
    log: [],
    turn: 0,
    finished: false,
    victory: false,
    playerSkillUsed: false
  };
}

export function combatTurn(state, action) {
  if (state.finished) return state;
  const log = [];
  const p = state.player;
  const e = state.enemy;

  // Player action
  if (action === 'attack' || action === 'skill') {
    let isCrit = Math.random() * 100 < p.crit;
    let mult = 1;
    let skillName = null;

    if (action === 'skill' && p.skillCd <= 0) {
      const skill = CLASSES[p.classId].skill;
      skillName = skill.name;
      p.skillCd = skill.cd;
      if (p.classId === 'assassin') {
        isCrit = true;
        mult = 2.5;
      } else if (p.classId === 'medic') {
        const heal = Math.round(p.maxHp * 0.35);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        log.push({ type: 'heal', text: `${skillName}: +${heal} HP` });
      } else if (p.classId === 'tank') {
        // Damage reduction flag for next 2 turns — simplified: temporary def boost
        p.def = Math.round(p.def * 1.4);
        log.push({ type: 'buff', text: `${skillName}: защита ↑` });
      } else if (p.classId === 'necro') {
        // Summon does extra damage
        mult = 1.4;
        const boneDmg = Math.round(p.atk * 0.3);
        e.hp = Math.max(0, e.hp - boneDmg);
        log.push({ type: 'dmg', text: `Скелет наносит ${boneDmg}` });
      }
    }

    if (action === 'attack' || (action === 'skill' && p.classId !== 'medic')) {
      const dmg = calcDamage(p, e, isCrit, mult);
      e.hp = Math.max(0, e.hp - dmg);
      log.push({
        type: isCrit ? 'crit' : 'dmg',
        text: `${skillName || 'Атака'}: ${dmg}${isCrit ? ' КРИТ!' : ''}`
      });
    }
  }

  if (e.hp <= 0) {
    state.finished = true;
    state.victory = true;
    state.log.push(...log);
    return state;
  }

  // Enemy turn
  const eCrit = Math.random() * 100 < e.crit;
  const eDmg = calcDamage(e, p, eCrit);
  p.hp = Math.max(0, p.hp - eDmg);
  log.push({
    type: eCrit ? 'crit' : 'dmg',
    text: `${e.name}: ${eDmg}${eCrit ? ' КРИТ!' : ''}`
  });

  if (p.skillCd > 0) p.skillCd -= 1;

  if (p.hp <= 0) {
    state.finished = true;
    state.victory = false;
  }

  state.turn += 1;
  state.log.push(...log);
  // Keep last 8
  if (state.log.length > 10) state.log = state.log.slice(-10);
  return state;
}

export function resolveRewards(player, enemy, isGuard = false) {
  const lvlDiff = enemy.level - player.level;
  const exp = Math.round(25 + enemy.level * 8 + Math.max(0, lvlDiff) * 10);
  const bronze = Math.round(10 + enemy.level * 4 + Math.random() * 10);
  const silver = Math.random() < 0.35 ? Math.round(1 + enemy.level * 0.4) : 0;
  const gold = Math.random() < 0.08 ? 1 : 0;

  const reward = { exp, bronze, silver, gold, item: null };

  if (isGuard) {
    reward.exp = Math.round(reward.exp * 1.8);
    reward.silver += 8 + Math.floor(Math.random() * 12);
    if (Math.random() < 0.4) reward.gold += 1;
  }

  // Item drop
  if (Math.random() < 0.28 + (isGuard ? 0.15 : 0)) {
    reward.item = generateItem(Math.max(1, enemy.level - 1));
  }

  const leveled = addExp(player, reward.exp);
  gainCurrency(player, reward);
  if (reward.item) addToInventory(player, reward.item);
  player.totalKills = (player.totalKills || 0) + 1;
  player.totalBattles = (player.totalBattles || 0) + 1;

  return { reward, leveled };
}


export function startGroupCombat(player, enemies) {
  const single = startCombat(player, enemies[0]);
  single.enemies = enemies.map(e => ({ ...e }));
  single.isGroup = true;
  single.enemyIndex = 0;
  // Aggregate display enemy is current target
  return single;
}

export function combatGroupTurn(state, action) {
  if (state.finished) return state;
  // Target current living enemy
  const living = state.enemies.filter(e => e.hp > 0);
  if (!living.length) {
    state.finished = true;
    state.victory = true;
    return state;
  }
  state.enemy = living[0];
  combatTurn(state, action);
  // Sync back
  const idx = state.enemies.findIndex(e => e.name === state.enemy.name && e.level === state.enemy.level);
  // Better: track by reference via mapId or index
  for (let i = 0; i < state.enemies.length; i++) {
    if (state.enemies[i].hp > 0) {
      // Update the one we fought if hp changed
      break;
    }
  }
  // Copy hp back to matching enemy in group
  const target = living[0];
  target.hp = state.enemy.hp;
  
  if (state.enemy.hp <= 0) {
    state.log.push({ type: 'buff', text: `${state.enemy.name} повержен!` });
  }
  
  const stillAlive = state.enemies.filter(e => e.hp > 0);
  if (!stillAlive.length) {
    state.finished = true;
    state.victory = true;
  } else if (state.player.hp <= 0) {
    state.finished = true;
    state.victory = false;
  } else {
    // Next target
    state.enemy = stillAlive[0];
  }
  return state;
}
