// PIXEL REALMS — Main bootstrap

import { CLASSES } from './classes.js';
import { createPlayer, computeStats, canAfford, spend, gainCurrency } from './player.js';
import { equipItem, unequipItem, sellItem } from './inventory.js';
import { startCombat, combatTurn, resolveRewards, createBandits, startGroupCombat, combatGroupTurn } from './combat.js';
import { generateWorldEnemies, drawMap, hitTestEnemy } from './world.js';
import { getTavernState, forceRefresh, formatTimer, hireSupport } from './tavern.js';
import { setActive, removeActive, upgradeSupport, MAX_ACTIVE } from './barracks.js';
import { listGuilds, joinGuild, leaveGuild, createGuild, getPlayerGuild } from './guild.js';
import { offerQuests, onKill, onBattle, completeQuest, acceptGuardQuest, completeGuard } from './quests.js';
import { saveGame, loadGame, clearSave, hasSave } from './save.js';
import {
  $, $$, showScreen, toast, confirmDialog, updateTopBar,
  renderClassGrid, renderProfile, showItemModal, renderBarracks,
  renderTavernHire, renderQuests, renderGuild, updateCombatUI
} from './ui.js';

const state = {
  player: null,
  tavern: null,
  worldEnemies: [],
  combat: null,
  selectedClass: null,
  playerMapPos: { x: 180, y: 400 }
};

// ---------- Loader ----------
async function boot() {
  const steps = [
    { t: 'Загрузка ресурсов…', p: 15 },
    { t: 'Инициализация классов…', p: 35 },
    { t: 'Подготовка экономики…', p: 55 },
    { t: 'Генерация мира…', p: 75 },
    { t: 'Проверка сохранений…', p: 90 },
    { t: 'Готово!', p: 100 }
  ];
  for (const s of steps) {
    $('#loading-text').textContent = s.t;
    $('#loading-progress').style.width = s.p + '%';
    await delay(280 + Math.random() * 200);
  }
  await delay(300);

  const saved = loadGame();
  if (saved && saved.player) {
    state.player = saved.player;
    state.tavern = getTavernState({
      ...saved.tavern,
      playerLevel: state.player.level
    });
    state.worldEnemies = saved.worldEnemies?.length
      ? saved.worldEnemies
      : generateWorldEnemies(state.player.level);
    offerQuests(state.player);
    showScreen('main-screen');
    updateTopBar(state.player);
    toast(`С возвращением, ${state.player.nick}!`);
  } else {
    showScreen('create-screen');
    initCreate();
  }
  bindGlobal();
  startTavernTicker();
}

function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ---------- Character creation ----------
function initCreate() {
  state.selectedClass = null;
  const onSelect = id => {
    state.selectedClass = id;
    renderClassGrid(id, onSelect);
    checkCreateBtn();
  };
  renderClassGrid(null, onSelect);
  $('#nick-input').oninput = checkCreateBtn;
  $('#btn-create').onclick = () => {
    const nick = $('#nick-input').value.trim();
    if (!nick || !state.selectedClass) return;
    state.player = createPlayer(nick, state.selectedClass);
    state.tavern = getTavernState({ playerLevel: 1 });
    state.worldEnemies = generateWorldEnemies(1);
    offerQuests(state.player);
    save();
    showScreen('main-screen');
    updateTopBar(state.player);
    toast(`Добро пожаловать в PIXEL REALMS, ${nick}!`);
  };
}

function checkCreateBtn() {
  const nick = $('#nick-input').value.trim();
  $('#btn-create').disabled = !(nick.length >= 2 && state.selectedClass);
}

// ---------- Navigation ----------
function bindGlobal() {
  $$('.nav-btn').forEach(btn => {
    btn.onclick = () => openScreen(btn.dataset.screen);
  });
  $$('[data-back]').forEach(btn => {
    btn.onclick = () => {
      showScreen('main-screen');
      updateTopBar(state.player);
    };
  });
  $('#btn-settings').onclick = () => $('#settings-modal').classList.add('active');
  $('#btn-close-settings').onclick = () => $('#settings-modal').classList.remove('active');
  $('#btn-new-game').onclick = async () => {
    const ok = await confirmDialog('Удалить сохранение и начать заново?');
    if (!ok) return;
    clearSave();
    location.reload();
  };

  // Battle tabs
  $$('.battle-tabs .tab').forEach(tab => {
    tab.onclick = () => {
      if (tab.classList.contains('locked')) return;
      $$('.battle-tabs .tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      $$('.battle-panels .panel').forEach(p => p.classList.remove('active'));
      const panel = document.getElementById(tab.dataset.tab + '-panel');
      if (panel) panel.classList.add('active');
      if (tab.dataset.tab === 'quests') renderQuests(state.player, claimQuest);
    };
  });

  // Tavern tabs
  $$('.tavern-tabs .tab').forEach(tab => {
    tab.onclick = () => {
      $$('.tavern-tabs .tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      $$('.tavern-panels .panel').forEach(p => p.classList.remove('active'));
      const id = tab.dataset.tab === 'hire' ? 'hire-panel' : 'tavern-quest-panel';
      document.getElementById(id)?.classList.add('active');
    };
  });

  $('#btn-open-world').onclick = () => openScreen('world');
  $('#btn-refresh-tavern').onclick = refreshTavernPaid;
  $('#btn-accept-guard').onclick = startGuardQuest;

  // Combat buttons
  $('#btn-attack').onclick = () => doCombatAction('attack');
  $('#btn-skill').onclick = () => doCombatAction('skill');
  $('#btn-flee').onclick = () => {
    state.combat = null;
    showScreen('world-screen');
    toast('Вы сбежали из боя');
  };

  // Map click
  const canvas = $('#map-canvas');
  canvas.addEventListener('click', onMapClick);
  canvas.addEventListener('touchend', e => {
    e.preventDefault();
    const touch = e.changedTouches[0];
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    onMapClick({
      offsetX: (touch.clientX - rect.left) * scaleX,
      offsetY: (touch.clientY - rect.top) * scaleY
    });
  });
}

function openScreen(name) {
  if (!state.player) return;
  updateTopBar(state.player);
  switch (name) {
    case 'profile':
      showScreen('profile-screen');
      renderProfile(state.player);
      bindProfileEvents();
      break;
    case 'barracks':
      showScreen('barracks-screen');
      const barracksHandlers = {
        activate: id => {
          if (setActive(state.player, id)) {
            renderBarracks(state.player, barracksHandlers);
            save();
            toast('Саппорт активирован');
          } else toast('Слоты заполнены (макс. 3)');
        },
        remove: id => {
          removeActive(state.player, id);
          renderBarracks(state.player, barracksHandlers);
          save();
        },
        upgrade: id => {
          const r = upgradeSupport(state.player, id);
          if (r.ok) {
            renderBarracks(state.player, barracksHandlers);
            updateTopBar(state.player);
            save();
            toast('Саппорт улучшен!');
          } else toast(r.msg);
        }
      };
      renderBarracks(state.player, barracksHandlers);
      break;
    case 'guild':
      showScreen('guild-screen');
      renderGuild(state.player, {
        list: () => listGuilds(state.player),
        getCurrent: () => getPlayerGuild(state.player),
        join: id => {
          const r = joinGuild(state.player, id);
          if (r.ok) { toast('Вы вступили в гильдию'); save(); openScreen('guild'); }
          else toast(r.msg);
        },
        leave: async () => {
          const ok = await confirmDialog('Покинуть гильдию?');
          if (!ok) return;
          leaveGuild(state.player);
          save();
          openScreen('guild');
        },
        create: (name, desc) => {
          const r = createGuild(state.player, name, desc);
          if (r.ok) { toast('Гильдия создана!'); updateTopBar(state.player); save(); openScreen('guild'); }
          else toast(r.msg);
        }
      });
      break;
    case 'battle':
      showScreen('battle-screen');
      renderQuests(state.player, claimQuest);
      break;
    case 'tavern':
      showScreen('tavern-screen');
      ensureTavern();
      renderTavernHire(state.tavern.list, onHire);
      break;
    case 'world':
      showScreen('world-screen');
      if (!state.worldEnemies.length) {
        state.worldEnemies = generateWorldEnemies(state.player.level);
      }
      redrawMap();
      updateWorldQuestHint();
      break;
    default:
      showScreen('main-screen');
  }
}

// ---------- Profile events ----------
function bindProfileEvents() {
  $$('#equip-slots .slot').forEach(slot => {
    slot.onclick = () => {
      const item = state.player.equipment[slot.dataset.slot];
      if (!item) return;
      showItemModal(item, [
        { label: 'Снять', fn: () => {
          if (unequipItem(state.player, slot.dataset.slot)) {
            renderProfile(state.player);
            updateTopBar(state.player);
            save();
          } else toast('Инвентарь полон');
        }}
      ]);
    };
  });
  $$('#inv-grid .inv-slot').forEach(cell => {
    cell.onclick = () => {
      const item = state.player.inventory[+cell.dataset.idx];
      if (!item) return;
      showItemModal(item, [
        { label: 'Надеть', gold: true, fn: () => {
          equipItem(state.player, item.id);
          renderProfile(state.player);
          updateTopBar(state.player);
          save();
        }},
        { label: 'Продать', danger: true, fn: async () => {
          const ok = await confirmDialog(`Продать ${item.name}?`);
          if (!ok) return;
          sellItem(state.player, item.id);
          renderProfile(state.player);
          updateTopBar(state.player);
          save();
          toast('Продано');
        }}
      ]);
    };
  });
}

// ---------- Tavern ----------
function ensureTavern() {
  state.tavern = getTavernState({
    ...state.tavern,
    playerLevel: state.player.level
  });
}

function startTavernTicker() {
  setInterval(() => {
    if (!state.tavern) return;
    const left = state.tavern.nextRefresh - Date.now();
    const el = $('#tavern-timer');
    if (el) el.textContent = formatTimer(Math.max(0, left));
    if (left <= 0) {
      state.tavern = forceRefresh(state.player?.level || 1);
      save();
      if ($('#tavern-screen')?.classList.contains('active')) {
        renderTavernHire(state.tavern.list, onHire);
      }
    }
  }, 1000);
}

async function refreshTavernPaid() {
  const cost = { silver: 50 };
  if (!canAfford(state.player, cost)) {
    toast('Недостаточно серебра');
    return;
  }
  const ok = await confirmDialog('Обновить список за 50 ⚪?');
  if (!ok) return;
  spend(state.player, cost);
  state.tavern = forceRefresh(state.player.level);
  updateTopBar(state.player);
  renderTavernHire(state.tavern.list, onHire);
  save();
  toast('Список обновлён');
}

async function onHire(offer) {
  if (!canAfford(state.player, offer.cost)) {
    toast('Недостаточно средств');
    return;
  }
  const ok = await confirmDialog(`Нанять ${offer.name} за ${offer.cost.bronze || 0}🪙 ${offer.cost.silver || 0}⚪?`);
  if (!ok) return;
  spend(state.player, offer.cost);
  const r = hireSupport(state.player, offer);
  if (!r.ok) {
    // refund conceptually not needed if fail after spend — but hire checks limit first ideally
    toast(r.msg);
    return;
  }
  // Remove from list
  state.tavern.list = state.tavern.list.filter(h => h.id !== offer.id);
  updateTopBar(state.player);
  renderTavernHire(state.tavern.list, onHire);
  save();
  toast(`${offer.name} нанят!`);
}

// ---------- World & Combat ----------
function redrawMap() {
  const canvas = $('#map-canvas');
  drawMap(canvas, state.worldEnemies, state.playerMapPos);
}

function updateWorldQuestHint() {
  const q = (state.player.quests || []).find(x => !x.completed);
  const el = $('#world-quest-hint');
  if (q) el.textContent = `${q.name}: ${q.progress}/${q.target}`;
  else el.textContent = '';
}

function onMapClick(e) {
  const x = e.offsetX;
  const y = e.offsetY;
  const enemy = hitTestEnemy(state.worldEnemies, x, y);
  if (!enemy) return;
  beginCombat(enemy);
}

function beginCombat(enemy, isGuard = false) {
  state.combat = startCombat(state.player, enemy);
  state.combat.isGuard = isGuard;
  state.combat.guardEnemies = isGuard ? null : null;
  showScreen('combat-screen');
  // Supports icons
  const supEl = $('#combat-supports');
  supEl.innerHTML = state.player.activeSupports.map(sid => {
    const s = state.player.supports.find(x => x.id === sid);
    return s ? `<span class="mini-s">${s.icon}</span>` : '';
  }).join('');
  updateCombatUI(state.combat);
}

function doCombatAction(action) {
  if (!state.combat || state.combat.finished) return;
  if (state.combat.isGroup) {
    combatGroupTurn(state.combat, action);
    updateGroupUI();
  } else {
    combatTurn(state.combat, action);
  }
  updateCombatUI(state.combat);

  if (state.combat.finished) {
    setTimeout(() => finishCombat(), 600);
  }
}

function finishCombat() {
  const c = state.combat;
  if (!c) return;
  if (c.victory) {
    const { reward, leveled } = resolveRewards(state.player, c.enemy, c.isGuard);
    onKill(state.player, c.enemy.level);
    onBattle(state.player);
    if (c.isGuard) completeGuard(state.player);

    // Remove enemy from map
    state.worldEnemies = state.worldEnemies.filter(e => e.mapId !== c.enemy.mapId);
    if (state.worldEnemies.length < 3) {
      state.worldEnemies.push(...generateWorldEnemies(state.player.level, 3));
    }

    let msg = `Победа! +${reward.exp} XP`;
    if (reward.bronze) msg += `, +${reward.bronze}🪙`;
    if (reward.silver) msg += `, +${reward.silver}⚪`;
    if (reward.gold) msg += `, +${reward.gold}🟡`;
    if (reward.item) msg += `, ${reward.item.icon}${reward.item.name}`;
    toast(msg, 3000);
    if (leveled) toast(`Уровень ${state.player.level}!`, 2500);

    save();
    updateTopBar(state.player);
    showScreen(c.isGuard ? 'tavern-screen' : 'world-screen');
    if (!c.isGuard) {
      redrawMap();
      updateWorldQuestHint();
    }
  } else {
    toast('Поражение… Вы отступили.');
    onBattle(state.player);
    // Small HP not lost permanently — already at 0 in combat only
    save();
    showScreen(c.isGuard ? 'tavern-screen' : 'world-screen');
    if (!c.isGuard) redrawMap();
  }
  state.combat = null;
}

// Guard quest multi-enemy simplified as one stronger fight or sequential
async function startGuardQuest() {
  const r = acceptGuardQuest(state.player);
  if (!r.ok) {
    toast(r.msg || 'Уже принято');
  }
  const count = 4 + Math.floor(Math.random() * 4);
  const bandits = createBandits(state.player.level, count);
  bandits.forEach((b, i) => {
    b.name = `Бандит ${i + 1}`;
    b.mapId = 'bandit_' + i;
  });
  // Start group combat — fight them one by one but all are real separate HP pools
  state.combat = startGroupCombat(state.player, bandits);
  state.combat.isGuard = true;
  showScreen('combat-screen');
  const supEl = document.getElementById('combat-supports');
  if (supEl) {
    supEl.innerHTML = state.player.activeSupports.map(sid => {
      const s = state.player.supports.find(x => x.id === sid);
      return s ? `<span class="mini-s">${s.icon}</span>` : '';
    }).join('');
  }
  // Show group strip
  updateGroupUI();
  updateCombatUI(state.combat);
  toast(`На вас напали ${count} бандитов!`);
}

function updateGroupUI() {
  if (!state.combat?.isGroup) return;
  const arena = document.getElementById('combat-arena');
  let strip = document.getElementById('enemy-group-strip');
  if (!strip && arena) {
    strip = document.createElement('div');
    strip.id = 'enemy-group-strip';
    strip.className = 'enemy-group';
    const enemySide = arena.querySelector('.combat-side.enemy');
    if (enemySide) enemySide.parentNode.insertBefore(strip, enemySide);
  }
  if (!strip) return;
  strip.innerHTML = state.combat.enemies.map(e => {
    const pct = Math.max(0, (e.hp / e.maxHp) * 100);
    const dead = e.hp <= 0 ? 'opacity:.35' : '';
    return `<div class="enemy-mini" style="${dead}"><div>${e.icon || '🥷'}</div><div class="em-hp"><div style="width:${pct}%"></div></div></div>`;
  }).join('');
}

function claimQuest(id) {
  const r = completeQuest(state.player, id);
  if (r.ok) {
    toast('Награда получена!');
    updateTopBar(state.player);
    renderQuests(state.player, claimQuest);
    save();
  }
}

// ---------- Save helper ----------
function save() {
  saveGame({
    player: state.player,
    tavern: state.tavern,
    worldEnemies: state.worldEnemies
  });
}

// Auto-save periodically
setInterval(() => {
  if (state.player) save();
}, 60000);

// Start
boot();
