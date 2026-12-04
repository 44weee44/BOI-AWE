import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ═══════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════
const YEAR_MS = 2 * 60 * 60 * 1000; // 2 real hours = 1 char year
const MAX_FREE_SLOTS = 1;
const MAX_SLOTS = 3;
const STORAGE_PREFIX = 'farmer_';
const BASE_DEATH_AGE = 78;

// ═══════════════════════════════════════════════════════════
// TELEGRAM + STORAGE
// ═══════════════════════════════════════════════════════════
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor('#0b0d11'); } catch (_) {}
  try { tg.setBackgroundColor('#0b0d11'); } catch (_) {}
}

const storage = {
  async get(key) {
    const fullKey = STORAGE_PREFIX + key;
    if (tg?.CloudStorage) {
      return new Promise((resolve) => {
        tg.CloudStorage.getItem(fullKey, (err, value) => {
          if (err || value == null) resolve(null);
          else { try { resolve(JSON.parse(value)); } catch { resolve(null); } }
        });
      });
    }
    try {
      const raw = localStorage.getItem(fullKey);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  },
  async set(key, value) {
    const fullKey = STORAGE_PREFIX + key;
    const str = JSON.stringify(value);
    if (tg?.CloudStorage) {
      return new Promise((resolve) => {
        tg.CloudStorage.setItem(fullKey, str, (err) => resolve(!err));
      });
    }
    try { localStorage.setItem(fullKey, str); return true; } catch { return false; }
  }
};

// ═══════════════════════════════════════════════════════════
// CHARACTER + LIFE SYSTEM
// ═══════════════════════════════════════════════════════════
function createCharacter(nick, age) {
  const now = Date.now();
  return {
    nick: nick.trim().slice(0, 16),
    birthAge: age,
    createdAt: now,
    totalOnlineMs: 0,
    lastSavedAt: now,
    money: 0,
    health: 100,
    fitness: 40,          // 0-100
    weightBias: 0,        // -30..+40 relative
    education: null,      // school / college / none
    job: null,
    careerPath: null,     // set at ~16-18
    house: null,
    car: null,
    family: { partner: false, children: 0 },
    lastChoiceYear: Math.floor(age) - 1,
    pendingYearChoice: false,
    eventsDone: {},       // one-time flags
    dead: false,
    deathReason: null,
    speed: 1
  };
}

function getCurrentAge(char) {
  return char.birthAge + (char.totalOnlineMs / YEAR_MS);
}

function getHeightCm(age, fitness) {
  const t = Math.min(Math.max(age, 3), 22);
  let h = 95 + (t - 3) * 5.4;
  if (t > 16) h += (t - 16) * 1.2;
  h += (fitness - 40) * 0.04;
  return Math.round(Math.min(h, 195));
}

function getWeightKg(age, height, weightBias, fitness) {
  const h = height / 100;
  let bmi = 15.2 + Math.max(0, age - 3) * 0.32;
  if (age > 18) bmi = 21 + weightBias * 0.15 - (fitness - 40) * 0.04;
  else bmi += weightBias * 0.08;
  return Math.round(Math.max(12, bmi * h * h) * 10) / 10;
}

function getDerived(char) {
  const age = getCurrentAge(char);
  const height = getHeightCm(age, char.fitness);
  const weight = getWeightKg(age, height, char.weightBias, char.fitness);
  const years = Math.floor(age);
  const months = Math.floor((age - years) * 12);
  return { age, height, weight, years, months };
}

function getDeathAge(char) {
  let age = BASE_DEATH_AGE;
  age += (char.fitness - 40) * 0.12;
  age -= Math.abs(char.weightBias) * 0.15;
  age += (char.health - 70) * 0.08;
  if (char.job && char.job.includes('ферм')) age += 2;
  return Math.max(55, Math.min(98, Math.round(age)));
}

function getJobIncome(char) {
  if (!char.job) return 0;
  const table = {
    'Помощник на ферме': 8,
    'Рабочий': 12,
    'Механик': 18,
    'Фермер': 22,
    'Инженер': 28,
    'Предприниматель': 35,
    'Учитель': 16,
    'Врач': 40
  };
  return table[char.job] || 10;
}

// Yearly lifestyle choices
const YEARLY_CHOICES = {
  diet: [
    { id: 'light', title: 'Лёгкая диета', desc: 'Меньше еды, больше овощей', tags: [{t:'Вес −', c:'good'}, {t:'Здоровье +', c:'good'}], effect: c => { c.weightBias = Math.max(-30, c.weightBias - 3); c.health = Math.min(100, c.health + 2); } },
    { id: 'normal', title: 'Обычное питание', desc: 'Без особых ограничений', tags: [{t:'Стабильно', c:''}], effect: c => { c.weightBias += (Math.random() > 0.5 ? 1 : -1); } },
    { id: 'heavy', title: 'Плотно питаться', desc: 'Много еды, калорийно', tags: [{t:'Вес +', c:'bad'}, {t:'Сила +', c:'good'}], effect: c => { c.weightBias = Math.min(40, c.weightBias + 4); c.fitness = Math.min(100, c.fitness + 1); } }
  ],
  fitness: [
    { id: 'train', title: 'Активно качаться', desc: 'Регулярные тренировки', tags: [{t:'Фитнес ++', c:'good'}, {t:'Здоровье +', c:'good'}], effect: c => { c.fitness = Math.min(100, c.fitness + 6); c.health = Math.min(100, c.health + 3); c.weightBias = Math.max(-30, c.weightBias - 1); } },
    { id: 'moderate', title: 'Умеренная активность', desc: 'Прогулки, лёгкий спорт', tags: [{t:'Фитнес +', c:'good'}], effect: c => { c.fitness = Math.min(100, c.fitness + 2); c.health = Math.min(100, c.health + 1); } },
    { id: 'lazy', title: 'Прохлаждаться', desc: 'Минимум движения', tags: [{t:'Фитнес −', c:'bad'}, {t:'Здоровье −', c:'bad'}], effect: c => { c.fitness = Math.max(5, c.fitness - 4); c.health = Math.max(10, c.health - 2); c.weightBias = Math.min(40, c.weightBias + 2); } }
  ],
  focus: [
    { id: 'study', title: 'Учиться / развиваться', desc: 'Книги, курсы, навыки', tags: [{t:'Карьера', c:'good'}], effect: c => { c.health = Math.min(100, c.health + 1); } },
    { id: 'work', title: 'Больше работать', desc: 'Сверхурочные, деньги', tags: [{t:'Деньги +', c:'good'}, {t:'Здоровье −', c:'bad'}], effect: c => { c.money += getJobIncome(c) * 4; c.health = Math.max(15, c.health - 2); } },
    { id: 'rest', title: 'Отдыхать и жить', desc: 'Друзья, хобби, спокойствие', tags: [{t:'Здоровье +', c:'good'}], effect: c => { c.health = Math.min(100, c.health + 3); c.fitness = Math.max(5, c.fitness - 1); } }
  ]
};

// One-time life events
function getPendingEvent(char) {
  const age = getCurrentAge(char);
  const y = Math.floor(age);

  if (y >= 7 && !char.eventsDone.school) {
    return {
      id: 'school',
      title: 'Школа',
      desc: 'Пора решать — идти в школу или помогать семье?',
      options: [
        { title: 'Идти в школу', desc: 'Образование откроет больше дорог', effect: c => { c.education = 'school'; c.eventsDone.school = true; c.job = 'Ученик'; } },
        { title: 'Помогать на ферме', desc: 'Ранний опыт работы', effect: c => { c.education = 'none'; c.eventsDone.school = true; c.job = 'Помощник на ферме'; c.money += 20; } }
      ]
    };
  }
  if (y >= 16 && char.education === 'school' && !char.eventsDone.college) {
    return {
      id: 'college',
      title: 'Дальнейшая учёба',
      desc: 'Школа закончена. Что дальше?',
      options: [
        { title: 'Колледж / техникум', desc: 'Специальность и лучшая работа', effect: c => { c.education = 'college'; c.eventsDone.college = true; c.job = 'Студент'; } },
        { title: 'Сразу работать', desc: 'Деньги сейчас важнее', effect: c => { c.eventsDone.college = true; c.job = 'Рабочий'; c.money += 50; } }
      ]
    };
  }
  if (y >= 18 && !char.eventsDone.career) {
    return {
      id: 'career',
      title: 'Выбор профессии',
      desc: 'Время определиться с главным делом жизни',
      options: buildCareerOptions(char)
    };
  }
  if (y >= 22 && !char.house && char.money >= 80 && !char.eventsDone.houseOffer) {
    return {
      id: 'house',
      title: 'Жильё',
      desc: 'Можно купить свой дом или продолжать жить с родителями',
      options: [
        { title: 'Купить скромный дом (−120)', desc: 'Свой угол', effect: c => { if (c.money >= 120) { c.money -= 120; c.house = 'Скромный дом'; } c.eventsDone.houseOffer = true; } },
        { title: 'Купить хороший дом (−280)', desc: 'Комфорт и статус', effect: c => { if (c.money >= 280) { c.money -= 280; c.house = 'Хороший дом'; } c.eventsDone.houseOffer = true; } },
        { title: 'Пока с родителями', desc: 'Сэкономить', effect: c => { c.eventsDone.houseOffer = true; } }
      ]
    };
  }
  if (y >= 20 && !char.car && char.money >= 60 && !char.eventsDone.carOffer) {
    return {
      id: 'car',
      title: 'Машина',
      desc: 'Пора ли обзаводиться транспортом?',
      options: [
        { title: 'Старенький пикап (−90)', desc: 'Практично для фермы', effect: c => { if (c.money >= 90) { c.money -= 90; c.car = 'Пикап'; } c.eventsDone.carOffer = true; } },
        { title: 'Нормальная машина (−180)', desc: 'Удобство и свобода', effect: c => { if (c.money >= 180) { c.money -= 180; c.car = 'Легковая'; } c.eventsDone.carOffer = true; } },
        { title: 'Пока без машины', desc: 'Не сейчас', effect: c => { c.eventsDone.carOffer = true; } }
      ]
    };
  }
  if (y >= 23 && !char.family.partner && !char.eventsDone.family) {
    return {
      id: 'family',
      title: 'Семья',
      desc: 'Хочешь ли завести семью?',
      options: [
        { title: 'Жениться / выйти замуж', desc: 'Спутник жизни', effect: c => { c.family.partner = true; c.eventsDone.family = true; c.health = Math.min(100, c.health + 4); } },
        { title: 'Пока один', desc: 'Свобода важнее', effect: c => { c.eventsDone.family = true; } }
      ]
    };
  }
  if (y >= 26 && char.family.partner && char.family.children < 3 && Math.random() < 0.35 && !char.eventsDone['child' + char.family.children]) {
    return {
      id: 'child',
      title: 'Ребёнок',
      desc: 'Пополнение в семье?',
      options: [
        { title: 'Да, завести ребёнка', desc: 'Радость и ответственность', effect: c => { c.family.children += 1; c.eventsDone['child' + (c.family.children - 1)] = true; c.money = Math.max(0, c.money - 30); c.health = Math.min(100, c.health + 2); } },
        { title: 'Не сейчас', desc: 'Подождать', effect: c => { c.eventsDone['child' + c.family.children] = true; } }
      ]
    };
  }
  return null;
}

function buildCareerOptions(char) {
  const opts = [
    { title: 'Фермер', desc: 'Своё хозяйство, земля', effect: c => { c.job = 'Фермер'; c.careerPath = 'farm'; c.eventsDone.career = true; c.money += 40; } },
    { title: 'Механик', desc: 'Техника и ремонт', effect: c => { c.job = 'Механик'; c.careerPath = 'tech'; c.eventsDone.career = true; c.money += 55; } },
    { title: 'Рабочий', desc: 'Стабильный заработок', effect: c => { c.job = 'Рабочий'; c.careerPath = 'labor'; c.eventsDone.career = true; c.money += 30; } }
  ];
  if (char.education === 'college') {
    opts.push(
      { title: 'Инженер', desc: 'Техническая специальность', effect: c => { c.job = 'Инженер'; c.careerPath = 'eng'; c.eventsDone.career = true; c.money += 70; } },
      { title: 'Учитель', desc: 'Передавать знания', effect: c => { c.job = 'Учитель'; c.careerPath = 'edu'; c.eventsDone.career = true; c.money += 45; } }
    );
  }
  if (char.fitness > 55 && char.money > 40) {
    opts.push({ title: 'Предприниматель', desc: 'Свой бизнес', effect: c => { c.job = 'Предприниматель'; c.careerPath = 'biz'; c.eventsDone.career = true; c.money += 20; } });
  }
  return opts;
}

// ═══════════════════════════════════════════════════════════
// UI HELPERS
// ═══════════════════════════════════════════════════════════
const screens = {
  loading: document.getElementById('screen-loading'),
  create:  document.getElementById('screen-create'),
  slots:   document.getElementById('screen-slots'),
  main:    document.getElementById('screen-main'),
  death:   document.getElementById('screen-death')
};

function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
  const canvas = document.getElementById('canvas-container');
  if (name === 'main') {
    canvas.classList.remove('hidden');
    setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
  } else {
    canvas.classList.add('hidden');
  }
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

function formatAge(y, m) {
  let s = `${y} ${plural(y, 'год', 'года', 'лет')}`;
  if (m > 0) s += ` ${m} ${plural(m, 'месяц', 'месяца', 'месяцев')}`;
  return s;
}

function showStatus(text, ms = 2800) {
  const el = document.getElementById('hud-status');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(showStatus._t);
  showStatus._t = setTimeout(() => el.classList.remove('show'), ms);
}

// ═══════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════
let slotsMeta = [];
let currentChar = null;
let currentSlotId = null;
let onlineStart = null;
let lastTick = 0;
let isVisible = true;
let timeSpeed = 1;
let yearChoiceState = { diet: null, fitness: null, focus: null };
let eventQueue = null;

// ═══════════════════════════════════════════════════════════
// 3D
// ═══════════════════════════════════════════════════════════
let scene, camera, renderer, controls, characterGroup;
let materials = {};

function initThree() {
  const container = document.getElementById('canvas-container');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d11);

  camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 50);
  camera.position.set(2.4, 1.4, 3.2);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.9, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 1.4;
  controls.maxDistance = 8;
  controls.maxPolarAngle = Math.PI * 0.9;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.85;

  scene.add(new THREE.HemisphereLight(0xddeeff, 0x332211, 0.5));
  const key = new THREE.DirectionalLight(0xfff5e6, 1.25);
  key.position.set(3.2, 5.5, 3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 18;
  key.shadow.camera.left = key.shadow.camera.bottom = -3.5;
  key.shadow.camera.right = key.shadow.camera.top = 3.5;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xa0b8d0, 0.4);
  fill.position.set(-3.5, 2, -1.5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffe8c0, 0.4);
  rim.position.set(-1, 2.5, -4);
  scene.add(rim);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(4, 48),
    new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  materials = {
    skin:     new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.78 }),
    shirt:    new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.88 }),
    overalls: new THREE.MeshStandardMaterial({ color: 0x3d4f6a, roughness: 0.85 }),
    strap:    new THREE.MeshStandardMaterial({ color: 0x2c3a4f, roughness: 0.8 }),
    boots:    new THREE.MeshStandardMaterial({ color: 0x3a2c1f, roughness: 0.9 }),
    hat:      new THREE.MeshStandardMaterial({ color: 0x4a3b2a, roughness: 0.92 }),
    hair:     new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.95 })
  };

  window.addEventListener('resize', () => {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  animate();
}

function animate() {
  requestAnimationFrame(animate);
  if (controls) controls.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
  tickOnline();
}

function buildCharacter(char) {
  if (characterGroup) {
    scene.remove(characterGroup);
    characterGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  const d = getDerived(char);
  const age = d.age;
  const heightM = d.height / 100;
  const weightFactor = Math.min(Math.max(d.weight / (age < 14 ? 35 : 70), 0.65), 1.55);
  const scale = heightM / 1.75;
  const headScale = 1 + Math.max(0, (11 - age) * 0.04);
  const limbScale = 0.84 + Math.min(age, 18) * 0.01;
  const torsoThick = 0.88 + (weightFactor - 1) * 0.4;

  characterGroup = new THREE.Group();
  scene.add(characterGroup);

  const s = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  const legH = 0.48 * limbScale;
  const legGeo = new THREE.CylinderGeometry(0.075 * torsoThick, 0.09 * torsoThick, legH, 10);
  [[-0.12, 1], [0.12, 1]].forEach(([x]) => {
    const leg = s(legGeo, materials.overalls);
    leg.position.set(x * scale, legH / 2 * scale, 0);
    leg.scale.set(scale, scale, scale);
    characterGroup.add(leg);
  });

  const bootGeo = new THREE.BoxGeometry(0.14, 0.11, 0.24);
  [[-0.12], [0.12]].forEach(([x]) => {
    const boot = s(bootGeo, materials.boots);
    boot.position.set(x * scale, 0.055 * scale, 0.03 * scale);
    boot.scale.set(scale * torsoThick, scale, scale);
    characterGroup.add(boot);
  });

  const torsoH = 0.48;
  const torso = s(new THREE.BoxGeometry(0.36 * torsoThick, torsoH, 0.2 * torsoThick), materials.overalls);
  torso.position.set(0, (legH + torsoH / 2) * scale, 0);
  torso.scale.set(scale, scale, scale);
  characterGroup.add(torso);

  const shirt = s(new THREE.BoxGeometry(0.34 * torsoThick, 0.24, 0.18 * torsoThick), materials.shirt);
  shirt.position.set(0, (legH + torsoH + 0.02) * scale, 0);
  shirt.scale.set(scale, scale, scale);
  characterGroup.add(shirt);

  const strapGeo = new THREE.BoxGeometry(0.055, 0.36, 0.03);
  [[-0.11, 0.1], [0.11, -0.1]].forEach(([x, rz]) => {
    const strap = s(strapGeo, materials.strap);
    strap.position.set(x * scale, (legH + torsoH * 0.7) * scale, 0.09 * scale);
    strap.rotation.z = rz;
    strap.scale.set(scale, scale, scale);
    characterGroup.add(strap);
  });

  const armY = (legH + torsoH * 0.85) * scale;
  const upperArmGeo = new THREE.CylinderGeometry(0.05 * torsoThick, 0.055 * torsoThick, 0.24 * limbScale, 8);
  const lowerArmGeo = new THREE.CylinderGeometry(0.045 * torsoThick, 0.05 * torsoThick, 0.22 * limbScale, 8);

  // left arm
  let m = s(upperArmGeo, materials.shirt);
  m.position.set(-0.28 * scale, armY, 0); m.rotation.z = Math.PI / 2 + 0.4; m.scale.set(scale, scale, scale);
  characterGroup.add(m);
  m = s(lowerArmGeo, materials.skin);
  m.position.set(-0.46 * scale, armY - 0.08 * scale, 0); m.rotation.z = Math.PI / 2 + 0.2; m.scale.set(scale, scale, scale);
  characterGroup.add(m);
  m = s(new THREE.SphereGeometry(0.045, 8, 6), materials.skin);
  m.position.set(-0.6 * scale, armY - 0.12 * scale, 0); m.scale.set(scale * torsoThick, scale, scale);
  characterGroup.add(m);

  // right arm
  m = s(upperArmGeo, materials.shirt);
  m.position.set(0.28 * scale, armY, 0); m.rotation.z = -Math.PI / 2 - 0.4; m.scale.set(scale, scale, scale);
  characterGroup.add(m);
  m = s(lowerArmGeo, materials.skin);
  m.position.set(0.46 * scale, armY - 0.08 * scale, 0); m.rotation.z = -Math.PI / 2 - 0.2; m.scale.set(scale, scale, scale);
  characterGroup.add(m);
  m = s(new THREE.SphereGeometry(0.045, 8, 6), materials.skin);
  m.position.set(0.6 * scale, armY - 0.12 * scale, 0); m.scale.set(scale * torsoThick, scale, scale);
  characterGroup.add(m);

  const headY = (legH + torsoH + 0.22) * scale;
  const head = s(new THREE.SphereGeometry(0.12 * headScale, 14, 12), materials.skin);
  head.position.set(0, headY, 0); head.scale.set(scale, scale * 1.05, scale * 0.95);
  characterGroup.add(head);

  const neck = s(new THREE.CylinderGeometry(0.05, 0.055, 0.06, 8), materials.skin);
  neck.position.set(0, headY - 0.11 * scale * headScale, 0); neck.scale.set(scale, scale, scale);
  characterGroup.add(neck);

  const hair = s(new THREE.SphereGeometry(0.125 * headScale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), materials.hair);
  hair.position.set(0, headY + 0.03 * scale, 0); hair.scale.set(scale, scale, scale);
  characterGroup.add(hair);

  if (age >= 5) {
    const brim = s(new THREE.CylinderGeometry(0.19 * headScale, 0.19 * headScale, 0.02, 16), materials.hat);
    brim.position.set(0, headY + 0.1 * scale * headScale, 0); brim.scale.set(scale, scale, scale);
    characterGroup.add(brim);
    const crown = s(new THREE.CylinderGeometry(0.11 * headScale, 0.125 * headScale, 0.1, 12), materials.hat);
    crown.position.set(0, headY + 0.16 * scale * headScale, 0); crown.scale.set(scale, scale, scale);
    characterGroup.add(crown);
  }

  const nose = s(new THREE.BoxGeometry(0.025, 0.03, 0.03), materials.skin);
  nose.position.set(0, headY - 0.01 * scale, 0.11 * scale * headScale); nose.scale.set(scale, scale, scale);
  characterGroup.add(nose);

  const centerY = heightM * 0.52;
  controls.target.set(0, centerY, 0);
  camera.position.set(2.2 * (0.7 + scale * 0.5), centerY + 0.5, 3.0 * (0.7 + scale * 0.5));
  controls.update();
}

// ═══════════════════════════════════════════════════════════
// ONLINE TIME + LIFE TICK
// ═══════════════════════════════════════════════════════════
function startOnline() {
  onlineStart = Date.now();
  lastTick = onlineStart;
}

function stopOnlineAndSave() {
  if (!currentChar || !onlineStart) return;
  const now = Date.now();
  if (isVisible) currentChar.totalOnlineMs += (now - lastTick) * timeSpeed;
  currentChar.lastSavedAt = now;
  onlineStart = null;
  saveCurrentSlot();
}

function tickOnline() {
  if (!currentChar || currentChar.dead || !isVisible || !onlineStart) return;
  const now = Date.now();
  const delta = (now - lastTick) * timeSpeed;
  if (delta < 180) return;

  const prevYear = Math.floor(getCurrentAge(currentChar));
  currentChar.totalOnlineMs += delta;
  lastTick = now;

  // passive income
  if (currentChar.job) {
    currentChar.money += (getJobIncome(currentChar) / YEAR_MS) * delta;
  }

  const age = getCurrentAge(currentChar);
  const year = Math.floor(age);

  // death check
  if (age >= getDeathAge(currentChar) || currentChar.health <= 0) {
    die(currentChar.health <= 0 ? 'Здоровье подорвано' : 'Старость');
    return;
  }

  // year changed → yearly choice
  if (year > currentChar.lastChoiceYear && year >= Math.floor(currentChar.birthAge)) {
    currentChar.lastChoiceYear = year;
    openYearChoice(year);
    return;
  }

  // one-time events
  if (!document.getElementById('overlay-year').classList.contains('open') &&
      !document.getElementById('overlay-event').classList.contains('open')) {
    const ev = getPendingEvent(currentChar);
    if (ev) openEvent(ev);
  }

  // light model refresh
  if (Math.floor(currentChar.totalOnlineMs / (YEAR_MS * 0.08)) !==
      Math.floor((currentChar.totalOnlineMs - delta) / (YEAR_MS * 0.08))) {
    buildCharacter(currentChar);
    updateHUD();
  } else {
    updateHUD();
  }
}

document.addEventListener('visibilitychange', () => {
  isVisible = document.visibilityState === 'visible';
  if (isVisible) startOnline();
  else stopOnlineAndSave();
});
window.addEventListener('beforeunload', stopOnlineAndSave);

// ═══════════════════════════════════════════════════════════
// YEARLY + EVENT UI
// ═══════════════════════════════════════════════════════════
function openYearChoice(year) {
  yearChoiceState = { diet: null, fitness: null, focus: null };
  document.getElementById('choice-year').textContent = `Год ${year}`;
  const box = document.getElementById('choice-options');
  box.innerHTML = '';

  const sections = [
    { key: 'diet', title: 'Питание', list: YEARLY_CHOICES.diet },
    { key: 'fitness', title: 'Активность', list: YEARLY_CHOICES.fitness },
    { key: 'focus', title: 'Фокус года', list: YEARLY_CHOICES.focus }
  ];

  sections.forEach(sec => {
    const h = document.createElement('div');
    h.style.cssText = 'font-size:12px;color:var(--muted);margin:12px 0 6px;font-weight:600;';
    h.textContent = sec.title;
    box.appendChild(h);

    sec.list.forEach(opt => {
      const card = document.createElement('div');
      card.className = 'choice-card';
      card.dataset.key = sec.key;
      card.dataset.id = opt.id;
      card.innerHTML = `
        <h3>${opt.title}</h3>
        <p>${opt.desc}</p>
        <div class="tags">${opt.tags.map(t => `<span class="tag ${t.c}">${t.t}</span>`).join('')}</div>
      `;
      card.addEventListener('click', () => {
        box.querySelectorAll(`[data-key="${sec.key}"]`).forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        yearChoiceState[sec.key] = opt;
        document.getElementById('btn-confirm-year').disabled =
          !(yearChoiceState.diet && yearChoiceState.fitness && yearChoiceState.focus);
      });
      box.appendChild(card);
    });
  });

  document.getElementById('btn-confirm-year').disabled = true;
  document.getElementById('overlay-year').classList.add('open');
}

document.getElementById('btn-confirm-year').addEventListener('click', () => {
  if (!yearChoiceState.diet || !yearChoiceState.fitness || !yearChoiceState.focus) return;
  yearChoiceState.diet.effect(currentChar);
  yearChoiceState.fitness.effect(currentChar);
  yearChoiceState.focus.effect(currentChar);
  document.getElementById('overlay-year').classList.remove('open');
  buildCharacter(currentChar);
  updateHUD();
  updateInfoPanel();
  saveCurrentSlot();
  showStatus('Выбор года принят');
});

function openEvent(ev) {
  eventQueue = ev;
  document.getElementById('event-title').textContent = ev.title;
  document.getElementById('event-desc').textContent = ev.desc;
  const box = document.getElementById('event-options');
  box.innerHTML = '';
  ev.options.forEach(opt => {
    const card = document.createElement('div');
    card.className = 'choice-card';
    card.innerHTML = `<h3>${opt.title}</h3><p>${opt.desc}</p>`;
    card.addEventListener('click', () => {
      opt.effect(currentChar);
      document.getElementById('overlay-event').classList.remove('open');
      eventQueue = null;
      buildCharacter(currentChar);
      updateHUD();
      updateInfoPanel();
      saveCurrentSlot();
      showStatus(opt.title);
    });
    box.appendChild(card);
  });
  document.getElementById('overlay-event').classList.add('open');
}

function die(reason) {
  currentChar.dead = true;
  currentChar.deathReason = reason;
  stopOnlineAndSave();
  const d = getDerived(currentChar);
  document.getElementById('death-title').textContent = 'Конец пути';
  document.getElementById('death-text').textContent =
    `${currentChar.nick} прожил ${formatAge(d.years, d.months)}. ${reason}.`;
  document.getElementById('death-stats').innerHTML = `
    <strong>Возраст:</strong> ${formatAge(d.years, d.months)}<br>
    <strong>Работа:</strong> ${currentChar.job || '—'}<br>
    <strong>Дом:</strong> ${currentChar.house || '—'}<br>
    <strong>Машина:</strong> ${currentChar.car || '—'}<br>
    <strong>Семья:</strong> ${currentChar.family.partner ? 'Есть партнер' : 'Один'}${currentChar.family.children ? `, детей: ${currentChar.family.children}` : ''}<br>
    <strong>Деньги:</strong> ${Math.floor(currentChar.money)}
  `;
  showScreen('death');
}

// ═══════════════════════════════════════════════════════════
// SLOTS / CREATE / HUD
// ═══════════════════════════════════════════════════════════
async function loadSlotsMeta() {
  const data = await storage.get('slots');
  slotsMeta = Array.isArray(data) ? data : [];
}
async function saveSlotsMeta() { await storage.set('slots', slotsMeta); }

async function saveCurrentSlot() {
  if (!currentChar || currentSlotId == null) return;
  await storage.set('slot_' + currentSlotId, currentChar);
  const meta = slotsMeta.find(s => s.id === currentSlotId);
  if (meta) {
    meta.nick = currentChar.nick;
    meta.birthAge = currentChar.birthAge;
    meta.hasData = true;
    meta.dead = !!currentChar.dead;
    await saveSlotsMeta();
  }
}

async function loadSlot(id) { return await storage.get('slot_' + id); }

function updateCreatePreview() {
  const age = parseInt(document.getElementById('input-age').value, 10);
  const height = getHeightCm(age, 40);
  const weight = getWeightKg(age, height, 0, 40);
  document.getElementById('age-value').textContent = age;
  document.getElementById('create-preview').innerHTML = `
    Рост: <strong>${height} см</strong><br>
    Вес: <strong>~${weight} кг</strong><br>
    Дом: <strong>Родительский дом</strong>
  `;
}

function renderSlots() {
  const list = document.getElementById('slots-list');
  list.innerHTML = '';
  for (let i = 0; i < MAX_SLOTS; i++) {
    const meta = slotsMeta.find(s => s.id === i);
    const isFree = i < MAX_FREE_SLOTS;
    const hasData = meta?.hasData;
    const card = document.createElement('div');
    card.className = 'slot-card' + (!isFree && !hasData ? ' locked' : '');
    if (hasData) {
      card.innerHTML = `
        <div class="slot-info">
          <h3>${meta.nick}${meta.dead ? ' †' : ''}</h3>
          <p>Создан в ${meta.birthAge} лет · Слот ${i + 1}</p>
        </div>
        <span class="slot-badge ${isFree ? 'free' : 'paid'}">${isFree ? 'Бесплатно' : 'Куплен'}</span>`;
      card.addEventListener('click', () => selectSlot(i));
    } else if (isFree) {
      card.innerHTML = `
        <div class="slot-info"><h3>Пустой слот</h3><p>Создать нового персонажа</p></div>
        <span class="slot-badge free">Бесплатно</span>`;
      card.addEventListener('click', () => startCreate(i));
    } else {
      card.innerHTML = `
        <div class="slot-info"><h3>Слот ${i + 1}</h3><p>Заблокирован</p></div>
        <span class="slot-badge paid">199 ₽</span>`;
      card.addEventListener('click', () => {
        if (tg) tg.showAlert('Покупка дополнительных слотов пока недоступна.');
        else alert('Покупка дополнительных слотов пока недоступна.');
      });
    }
    list.appendChild(card);
  }
}

function startCreate(slotId) {
  currentSlotId = slotId;
  document.getElementById('input-nick').value = '';
  document.getElementById('input-age').value = 7;
  updateCreatePreview();
  document.getElementById('btn-create').disabled = true;
  showScreen('create');
}

async function selectSlot(id) {
  const data = await loadSlot(id);
  if (!data) { startCreate(id); return; }
  currentSlotId = id;
  currentChar = data;
  if (currentChar.dead) {
    die(currentChar.deathReason || 'Конец');
    return;
  }
  timeSpeed = currentChar.speed || 1;
  document.getElementById('speed-label').textContent = '×' + timeSpeed;
  buildCharacter(currentChar);
  startOnline();
  updateHUD();
  updateInfoPanel();
  showScreen('main');
}

async function finishCreate() {
  const nick = document.getElementById('input-nick').value.trim();
  const age = parseInt(document.getElementById('input-age').value, 10);
  if (!nick || nick.length < 2) return;
  currentChar = createCharacter(nick, age);
  let meta = slotsMeta.find(s => s.id === currentSlotId);
  if (!meta) {
    meta = { id: currentSlotId, nick, birthAge: age, hasData: true, dead: false };
    slotsMeta.push(meta);
  } else {
    Object.assign(meta, { nick, birthAge: age, hasData: true, dead: false });
  }
  await saveSlotsMeta();
  await saveCurrentSlot();
  buildCharacter(currentChar);
  startOnline();
  updateHUD();
  updateInfoPanel();
  showScreen('main');
}

function updateHUD() {
  if (!currentChar) return;
  const d = getDerived(currentChar);
  document.getElementById('hud-age').textContent = formatAge(d.years, d.months);
  document.getElementById('hud-money').textContent = Math.floor(currentChar.money) + ' ₽';
}

function updateInfoPanel() {
  if (!currentChar) return;
  const d = getDerived(currentChar);
  document.getElementById('info-nick').textContent = currentChar.nick;
  let familyStr = currentChar.family.partner ? 'Партнёр' : 'Один';
  if (currentChar.family.children > 0) familyStr += `, детей: ${currentChar.family.children}`;

  document.getElementById('info-grid').innerHTML = `
    <div class="info-item"><span>Рост</span><strong>${d.height} см</strong></div>
    <div class="info-item"><span>Вес</span><strong>${d.weight} кг</strong></div>
    <div class="info-item"><span>Возраст</span><strong>${formatAge(d.years, d.months)}</strong></div>
    <div class="info-item"><span>Работа</span><strong>${currentChar.job || '—'}</strong></div>
    <div class="info-item"><span>Машина</span><strong>${currentChar.car || 'Нет'}</strong></div>
    <div class="info-item"><span>Дом</span><strong>${currentChar.house || 'Родительский'}</strong></div>
    <div class="info-item"><span>Образование</span><strong>${currentChar.education === 'college' ? 'Колледж' : currentChar.education === 'school' ? 'Школа' : 'Нет'}</strong></div>
    <div class="info-item"><span>Семья</span><strong>${familyStr}</strong></div>
    <div class="info-item"><span>Фитнес</span><strong>${Math.round(currentChar.fitness)}</strong></div>
    <div class="info-item"><span>Деньги</span><strong>${Math.floor(currentChar.money)} ₽</strong></div>
  `;
  document.getElementById('info-age-full').textContent = formatAge(d.years, d.months);
  const onlineMin = Math.floor(currentChar.totalOnlineMs / 60000);
  const onlineH = Math.floor(onlineMin / 60);
  document.getElementById('info-online').textContent = onlineH > 0 ? `${onlineH} ч ${onlineMin % 60} мин` : `${onlineMin} мин`;
  document.getElementById('info-health').textContent = Math.round(currentChar.health) + '%';
}

// ═══════════════════════════════════════════════════════════
// EVENTS BINDING
// ═══════════════════════════════════════════════════════════
document.getElementById('input-nick').addEventListener('input', e => {
  document.getElementById('btn-create').disabled = e.target.value.trim().length < 2;
});
document.getElementById('input-age').addEventListener('input', updateCreatePreview);
document.getElementById('btn-create').addEventListener('click', finishCreate);

document.getElementById('btn-info').addEventListener('click', () => {
  updateInfoPanel();
  document.getElementById('overlay-info').classList.add('open');
});
document.getElementById('btn-close-info').addEventListener('click', () => {
  document.getElementById('overlay-info').classList.remove('open');
});
document.getElementById('overlay-info').addEventListener('click', e => {
  if (e.target.id === 'overlay-info') document.getElementById('overlay-info').classList.remove('open');
});

document.getElementById('btn-speed').addEventListener('click', () => {
  timeSpeed = timeSpeed === 1 ? 2 : 1;
  if (currentChar) currentChar.speed = timeSpeed;
  document.getElementById('speed-label').textContent = '×' + timeSpeed;
  showStatus(timeSpeed === 2 ? 'Время ускорено ×2' : 'Обычная скорость');
});

document.getElementById('btn-death-slots').addEventListener('click', async () => {
  await loadSlotsMeta();
  renderSlots();
  showScreen('slots');
});

// ═══════════════════════════════════════════════════════════
// BOOT
// ═══════════════════════════════════════════════════════════
async function boot() {
  initThree();
  await loadSlotsMeta();
  await new Promise(r => setTimeout(r, 350));
  if (slotsMeta.length === 0 || !slotsMeta.some(s => s.hasData)) {
    startCreate(0);
  } else {
    renderSlots();
    showScreen('slots');
  }
}

boot().catch(err => {
  console.error(err);
  startCreate(0);
});
