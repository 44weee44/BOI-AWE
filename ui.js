// PIXEL REALMS — UI helpers

import { CLASSES, SLOT_TYPES, RARITIES } from './classes.js';
import { computeStats } from './player.js';
import { getBonusText } from './barracks.js';
import { formatCost } from './economy.js';

export function $(sel, root = document) {
  return root.querySelector(sel);
}
export function $$(sel, root = document) {
  return [...root.querySelectorAll(sel)];
}

export function showScreen(id) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}

export function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), ms);
}

export function confirmDialog(text) {
  return new Promise(resolve => {
    const modal = $('#confirm-modal');
    $('#confirm-text').textContent = text;
    modal.classList.add('active');
    const yes = $('#confirm-yes');
    const no = $('#confirm-no');
    const cleanup = () => {
      modal.classList.remove('active');
      yes.onclick = null;
      no.onclick = null;
    };
    yes.onclick = () => { cleanup(); resolve(true); };
    no.onclick = () => { cleanup(); resolve(false); };
  });
}

export function updateTopBar(player) {
  const stats = computeStats(player);
  $('#main-nick').textContent = player.nick;
  $('#main-level').textContent = `Lv. ${player.level}`;
  const av = $('#main-avatar');
  av.innerHTML = `<img src="${player.classId}.png" alt="" onerror="this.parentNode.textContent='${CLASSES[player.classId]?.icon || '⚔'}'">`;
  $('#cur-bronze').textContent = player.currency.bronze;
  $('#cur-silver').textContent = player.currency.silver;
  $('#cur-gold').textContent = player.currency.gold;
  $('#main-power').textContent = stats.power;
  const pct = Math.min(100, (player.exp / player.expNext) * 100);
  $('#exp-fill').style.width = pct + '%';
  $('#exp-text').textContent = `${player.exp} / ${player.expNext}`;
}

export function renderClassGrid(selectedId, onSelect) {
  const grid = $('#class-grid');
  grid.innerHTML = '';
  Object.values(CLASSES).forEach(cls => {
    const card = document.createElement('div');
    card.className = 'class-card' + (selectedId === cls.id ? ' selected' : '');
    const imgSrc = `${cls.id}.png`;
    card.innerHTML = `
      <img src="${imgSrc}" alt="${cls.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
      <div class="class-icon" style="display:none">${cls.icon}</div>
      <div class="class-name">${cls.name}</div>
      <div class="class-role">${cls.role}</div>
    `;
    card.onclick = () => onSelect(cls.id);
    grid.appendChild(card);
  });
}

export function renderProfile(player) {
  const stats = computeStats(player);
  const slotsEl = $('#equip-slots');
  slotsEl.innerHTML = '';
  SLOT_TYPES.forEach(slot => {
    const item = player.equipment[slot.id];
    const div = document.createElement('div');
    div.className = 'slot' + (item ? ' filled' : '');
    div.dataset.slot = slot.id;
    div.innerHTML = item ? item.icon : slot.icon;
    div.title = item ? item.name : slot.name;
    slotsEl.appendChild(div);
  });

  const cs = $('#char-sprite');
  const cid = player.classId;
  cs.innerHTML = `<img src="${cid}.png" alt="" onerror="this.parentNode.textContent='${CLASSES[cid]?.icon || '⚔'}'">`;

  const inv = $('#inv-grid');
  inv.innerHTML = '';
  for (let i = 0; i < 20; i++) {
    const item = player.inventory[i];
    const cell = document.createElement('div');
    cell.className = 'inv-slot' + (item ? ` rarity-${item.rarity}` : '');
    cell.dataset.idx = i;
    if (item) {
      cell.textContent = item.icon;
      cell.title = item.name;
    }
    inv.appendChild(cell);
  }

  const panel = $('#stats-panel');
  panel.innerHTML = `
    <span class="stat-label">Класс</span><span class="stat-val">${CLASSES[player.classId]?.name}</span>
    <span class="stat-label">Уровень</span><span class="stat-val">${player.level}</span>
    <span class="stat-label">HP</span><span class="stat-val">${stats.hp}</span>
    <span class="stat-label">Атака</span><span class="stat-val">${stats.atk}</span>
    <span class="stat-label">Защита</span><span class="stat-val">${stats.def}</span>
    <span class="stat-label">Скорость</span><span class="stat-val">${stats.speed}</span>
    <span class="stat-label">Крит %</span><span class="stat-val">${stats.crit}</span>
    <span class="stat-label">Магия</span><span class="stat-val">${stats.magic}</span>
    <span class="stat-label">Мощь</span><span class="stat-val">${stats.power}</span>
    <span class="stat-label">Инвентарь</span><span class="stat-val">${player.inventory.length}/30</span>
  `;
}

export function showItemModal(item, actions) {
  const modal = $('#item-modal');
  const el = $('#item-detail');
  const r = RARITIES[item.rarity];
  const statsHtml = Object.entries(item.stats || {})
    .map(([k, v]) => `<div>${k.toUpperCase()}: <b>+${v}</b></div>`)
    .join('');
  el.innerHTML = `
    <div class="item-icon">${item.icon}</div>
    <div class="item-name" style="color:${r.color}">${item.name}</div>
    <div class="rarity-${item.rarity}">${r.name} · Ур. ${item.level}</div>
    <div class="item-stats">${statsHtml}</div>
    <div class="item-actions"></div>
  `;
  const acts = el.querySelector('.item-actions');
  actions.forEach(a => {
    const btn = document.createElement('button');
    btn.className = 'btn' + (a.danger ? ' btn-danger' : a.gold ? ' btn-gold' : '');
    btn.textContent = a.label;
    btn.onclick = () => { modal.classList.remove('active'); a.fn(); };
    acts.appendChild(btn);
  });
  const close = document.createElement('button');
  close.className = 'btn';
  close.textContent = 'Закрыть';
  close.onclick = () => modal.classList.remove('active');
  acts.appendChild(close);
  modal.classList.add('active');
}

export function renderBarracks(player, handlers) {
  $('#active-count').textContent = `(${player.activeSupports.length}/3)`;
  const activeEl = $('#active-supports');
  activeEl.innerHTML = '';
  player.activeSupports.forEach(sid => {
    const sup = player.supports.find(s => s.id === sid);
    if (!sup) return;
    activeEl.appendChild(makeSupportCard(sup, true, handlers));
  });

  const owned = $('#owned-supports');
  owned.innerHTML = '';
  player.supports.forEach(sup => {
    const isActive = player.activeSupports.includes(sup.id);
    if (!isActive) owned.appendChild(makeSupportCard(sup, false, handlers));
  });
  if (!player.supports.length) {
    owned.innerHTML = '<p style="color:var(--text-dim)">Нет саппортов. Нанимайте в таверне.</p>';
  }
}

function makeSupportCard(sup, isActive, handlers) {
  const card = document.createElement('div');
  card.className = 'support-card' + (isActive ? ' active-s' : '');
  const r = RARITIES[sup.rarity];
  card.innerHTML = `
    <div class="s-icon">${sup.icon}</div>
    <div class="s-name">${sup.name}</div>
    <div class="s-meta">${CLASSES[sup.classId]?.name || ''} · Lv.${sup.level}</div>
    <div class="s-meta rarity-${sup.rarity}">${r.name}</div>
    <div class="s-bonus">${getBonusText(sup)}</div>
    <div class="s-actions"></div>
  `;
  const acts = card.querySelector('.s-actions');
  if (isActive) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-sm';
    btn.textContent = 'Снять';
    btn.onclick = () => handlers.remove(sup.id);
    acts.appendChild(btn);
  } else {
    const act = document.createElement('button');
    act.className = 'btn btn-sm btn-gold';
    act.textContent = 'В бой';
    act.onclick = () => handlers.activate(sup.id);
    acts.appendChild(act);
    const up = document.createElement('button');
    up.className = 'btn btn-sm';
    up.textContent = '↑';
    up.onclick = () => handlers.upgrade(sup.id);
    acts.appendChild(up);
  }
  return card;
}

export function renderTavernHire(list, onHire) {
  const el = $('#hire-list');
  el.innerHTML = '';
  list.forEach(h => {
    const r = RARITIES[h.rarity];
    const card = document.createElement('div');
    card.className = 'hire-card';
    card.innerHTML = `
      <div class="h-icon">${h.icon}</div>
      <div class="h-name">${h.name}</div>
      <div class="h-meta">${CLASSES[h.classId]?.name} · Lv.${h.level}</div>
      <div class="h-meta rarity-${h.rarity}">${r.name}</div>
      <div class="h-cost">${formatCost(h.cost)}</div>
    `;
    const btn = document.createElement('button');
    btn.className = 'btn btn-sm btn-gold';
    btn.textContent = 'Нанять';
    btn.onclick = () => onHire(h);
    card.appendChild(btn);
    el.appendChild(card);
  });
}

export function renderQuests(player, onClaim) {
  const el = $('#quest-list');
  el.innerHTML = '';
  const quests = player.quests || [];
  if (!quests.length) {
    el.innerHTML = '<p style="color:var(--text-dim);text-align:center">Нет активных заданий. Загляните в таверну.</p>';
    return;
  }
  quests.forEach(q => {
    const card = document.createElement('div');
    card.className = 'quest-card';
    const done = q.progress >= q.target;
    card.innerHTML = `
      <h3>${q.name}</h3>
      <p>${q.desc}</p>
      <div class="quest-progress">${q.progress} / ${q.target}</div>
    `;
    if (done && !q.completed) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-gold';
      btn.textContent = 'Забрать награду';
      btn.onclick = () => onClaim(q.id);
      card.appendChild(btn);
    }
    el.appendChild(card);
  });
}

export function renderGuild(player, handlers) {
  const el = $('#guild-content');
  const current = handlers.getCurrent();
  let html = '';
  if (current) {
    html += `
      <div class="guild-card">
        <h3>${current.emblem || '⚜'} ${current.name}</h3>
        <div class="guild-meta">Ур. ${current.level} · Участники: ${current.members}/${current.maxMembers}</div>
        <p style="font-size:13px;margin-bottom:10px">${current.desc || ''}</p>
        <button class="btn btn-danger btn-sm" id="btn-leave-guild">Покинуть</button>
      </div>
    `;
  } else {
    html += `<p style="color:var(--text-dim);margin-bottom:12px">Вы не состоите в гильдии.</p>`;
  }

  handlers.list().forEach(g => {
    if (current && current.id === g.id) return;
    html += `
      <div class="guild-card">
        <h3>${g.emblem} ${g.name}</h3>
        <div class="guild-meta">Ур. ${g.level} · ${g.members}/${g.maxMembers}</div>
        <p style="font-size:13px;margin:6px 0">${g.desc}</p>
        <button class="btn btn-gold btn-sm" data-join="${g.id}">Вступить</button>
      </div>
    `;
  });

  html += `
    <div class="guild-card guild-create">
      <h3>Создать гильдию</h3>
      <p style="font-size:12px;color:var(--text-dim)">Стоимость: 1 000 000 🟡</p>
      <input type="text" id="guild-name" placeholder="Название" maxlength="20">
      <input type="text" id="guild-desc" placeholder="Описание" maxlength="80">
      <button class="btn btn-gold" id="btn-create-guild">Создать</button>
    </div>
  `;
  el.innerHTML = html;

  el.querySelectorAll('[data-join]').forEach(btn => {
    btn.onclick = () => handlers.join(btn.dataset.join);
  });
  const leave = $('#btn-leave-guild');
  if (leave) leave.onclick = () => handlers.leave();
  const create = $('#btn-create-guild');
  if (create) create.onclick = () => {
    const name = $('#guild-name').value.trim();
    const desc = $('#guild-desc').value.trim();
    handlers.create(name, desc);
  };
}

export function updateCombatUI(state) {
  const p = state.player;
  const e = state.enemy;
  $('#player-combat-name').textContent = p.name;
  $('#player-combat-sprite').textContent = p.icon;
  $('#player-combat-lvl').textContent = `Lv.${p.level}`;
  $('#player-hp').style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';

  $('#enemy-name').textContent = e.name;
  $('#enemy-sprite').textContent = e.icon || '👹';
  $('#enemy-lvl').textContent = `Lv.${e.level}`;
  $('#enemy-hp').style.width = Math.max(0, (e.hp / e.maxHp) * 100) + '%';

  const logEl = $('#combat-log');
  logEl.innerHTML = state.log.map(l =>
    `<div class="log-line ${l.type}">${l.text}</div>`
  ).join('');
  logEl.scrollTop = logEl.scrollHeight;

  $('#btn-skill').disabled = p.skillCd > 0;
  $('#btn-skill').textContent = p.skillCd > 0 ? `Способность (${p.skillCd})` : 'Способность';
}
