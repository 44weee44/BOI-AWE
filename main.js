import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ═══════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════
const YEAR_MS = 2 * 60 * 60 * 1000; // 2 real hours = 1 character year
const MAX_FREE_SLOTS = 1;
const MAX_SLOTS = 3;
const STORAGE_PREFIX = 'farmer_';

// ═══════════════════════════════════════════════════════════
// TELEGRAM + STORAGE
// ═══════════════════════════════════════════════════════════
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor('#0c0e12'); } catch (_) {}
  try { tg.setBackgroundColor('#0c0e12'); } catch (_) {}
}

const storage = {
  async get(key) {
    const fullKey = STORAGE_PREFIX + key;
    if (tg?.CloudStorage) {
      return new Promise((resolve) => {
        tg.CloudStorage.getItem(fullKey, (err, value) => {
          if (err || value == null) resolve(null);
          else {
            try { resolve(JSON.parse(value)); }
            catch { resolve(null); }
          }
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
    try {
      localStorage.setItem(fullKey, str);
      return true;
    } catch { return false; }
  },

  async remove(key) {
    const fullKey = STORAGE_PREFIX + key;
    if (tg?.CloudStorage) {
      return new Promise((resolve) => {
        tg.CloudStorage.removeItem(fullKey, (err) => resolve(!err));
      });
    }
    localStorage.removeItem(fullKey);
    return true;
  }
};

// ═══════════════════════════════════════════════════════════
// CHARACTER LOGIC
// ═══════════════════════════════════════════════════════════
function createCharacter(nick, age) {
  const now = Date.now();
  return {
    nick: nick.trim().slice(0, 16),
    birthAge: age,               // age at creation
    createdAt: now,
    totalOnlineMs: 0,            // accumulated online only
    lastSavedAt: now,
    // static background
    job: age < 7 ? 'Играет во дворе' : age < 11 ? 'Помогает на ферме' : 'Ученик / помощник',
    car: null,
    house: 'Родительский дом',
    family: {
      mother: true,
      father: true,
      siblings: Math.floor(Math.random() * 3)
    }
  };
}

function getCurrentAge(char) {
  const yearsGained = char.totalOnlineMs / YEAR_MS;
  return char.birthAge + yearsGained;
}

// Growth curves (approximate for boys 3-13)
function getHeightCm(age) {
  // rough: 3y ~95cm → 13y ~155cm
  const t = Math.min(Math.max(age, 3), 16);
  return Math.round(95 + (t - 3) * 5.5 + Math.sin(t * 0.4) * 2);
}

function getWeightKg(age, height) {
  // BMI-ish for kids
  const bmi = 15.5 + (age - 3) * 0.35;
  const h = height / 100;
  return Math.round(bmi * h * h * 10) / 10;
}

function getDerived(char) {
  const age = getCurrentAge(char);
  const height = getHeightCm(age);
  const weight = getWeightKg(age, height);
  const years = Math.floor(age);
  const months = Math.floor((age - years) * 12);
  return { age, height, weight, years, months };
}

// ═══════════════════════════════════════════════════════════
// UI HELPERS
// ═══════════════════════════════════════════════════════════
const screens = {
  loading: document.getElementById('screen-loading'),
  create:  document.getElementById('screen-create'),
  slots:   document.getElementById('screen-slots'),
  main:    document.getElementById('screen-main')
};

function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');

  const canvas = document.getElementById('canvas-container');
  if (name === 'main') {
    canvas.classList.remove('hidden');
    // force resize after show
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  } else {
    canvas.classList.add('hidden');
  }
}

function formatAge(years, months) {
  let s = `${years} ${plural(years, 'год', 'года', 'лет')}`;
  if (months > 0) s += ` ${months} ${plural(months, 'месяц', 'месяца', 'месяцев')}`;
  return s;
}

function plural(n, one, few, many) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

// ═══════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════
let slotsMeta = [];          // [{id, nick, birthAge, hasData}]
let currentChar = null;
let currentSlotId = null;
let onlineStart = null;
let lastTick = 0;
let isVisible = true;

// ═══════════════════════════════════════════════════════════
// 3D ENGINE
// ═══════════════════════════════════════════════════════════
let scene, camera, renderer, controls, characterGroup;
let materials = {};

function initThree() {
  const container = document.getElementById('canvas-container');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0e12);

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
  controls.autoRotateSpeed = 0.9;

  // Lights
  scene.add(new THREE.HemisphereLight(0xddeeff, 0x332211, 0.5));

  const key = new THREE.DirectionalLight(0xfff5e6, 1.3);
  key.position.set(3.2, 5.5, 3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 18;
  key.shadow.camera.left = key.shadow.camera.bottom = -3.5;
  key.shadow.camera.right = key.shadow.camera.top = 3.5;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xa0b8d0, 0.4);
  fill.position.set(-3.5, 2, -1.5);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffe8c0, 0.45);
  rim.position.set(-1, 2.5, -4);
  scene.add(rim);

  // Ground
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(4, 48),
    new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Materials
  materials = {
    skin:     new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.78 }),
    shirt:    new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.88 }),
    overalls: new THREE.MeshStandardMaterial({ color: 0x3d4f6a, roughness: 0.85 }),
    strap:    new THREE.MeshStandardMaterial({ color: 0x2c3a4f, roughness: 0.8 }),
    boots:    new THREE.MeshStandardMaterial({ color: 0x3a2c1f, roughness: 0.9 }),
    hat:      new THREE.MeshStandardMaterial({ color: 0x4a3b2a, roughness: 0.92 }),
    hair:     new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.95 })
  };

  window.addEventListener('resize', onResize);
  animate();
}

function onResize() {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  if (controls) controls.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
  tickOnline();
}

// Build parametric character based on age / height / weight
function buildCharacter(char) {
  if (characterGroup) {
    scene.remove(characterGroup);
    characterGroup.traverse(o => {
      if (o.geometry) o.geometry.dispose();
    });
  }

  const d = getDerived(char);
  const age = d.age;
  const heightM = d.height / 100;          // meters
  const weightFactor = Math.min(Math.max((d.weight / 40), 0.7), 1.4);

  // Scale factor relative to adult ~1.75m
  const scale = heightM / 1.75;

  // Child proportions: bigger head, shorter limbs relative
  const headScale = 1 + Math.max(0, (10 - age) * 0.045);
  const limbScale = 0.85 + Math.min(age, 13) * 0.012;
  const torsoThick = 0.9 + (weightFactor - 1) * 0.35;

  characterGroup = new THREE.Group();
  scene.add(characterGroup);

  const s = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // Legs
  const legH = 0.48 * limbScale;
  const legGeo = new THREE.CylinderGeometry(0.075 * torsoThick, 0.09 * torsoThick, legH, 10);
  const leftLeg = s(legGeo, materials.overalls);
  leftLeg.position.set(-0.12 * scale, legH / 2, 0);
  leftLeg.scale.set(scale, scale, scale);
  characterGroup.add(leftLeg);

  const rightLeg = s(legGeo, materials.overalls);
  rightLeg.position.set(0.12 * scale, legH / 2, 0);
  rightLeg.scale.set(scale, scale, scale);
  characterGroup.add(rightLeg);

  // Boots
  const bootGeo = new THREE.BoxGeometry(0.14, 0.11, 0.24);
  const leftBoot = s(bootGeo, materials.boots);
  leftBoot.position.set(-0.12 * scale, 0.055 * scale, 0.03 * scale);
  leftBoot.scale.set(scale * torsoThick, scale, scale);
  characterGroup.add(leftBoot);

  const rightBoot = s(bootGeo, materials.boots);
  rightBoot.position.set(0.12 * scale, 0.055 * scale, 0.03 * scale);
  rightBoot.scale.set(scale * torsoThick, scale, scale);
  characterGroup.add(rightBoot);

  // Torso (overalls)
  const torsoH = 0.48;
  const torsoGeo = new THREE.BoxGeometry(0.36 * torsoThick, torsoH, 0.2 * torsoThick);
  const torso = s(torsoGeo, materials.overalls);
  torso.position.set(0, (legH + torsoH / 2) * scale, 0);
  torso.scale.set(scale, scale, scale);
  characterGroup.add(torso);

  // Shirt
  const shirtGeo = new THREE.BoxGeometry(0.34 * torsoThick, 0.24, 0.18 * torsoThick);
  const shirt = s(shirtGeo, materials.shirt);
  shirt.position.set(0, (legH + torsoH + 0.02) * scale, 0);
  shirt.scale.set(scale, scale, scale);
  characterGroup.add(shirt);

  // Straps
  const strapGeo = new THREE.BoxGeometry(0.055, 0.36, 0.03);
  const leftStrap = s(strapGeo, materials.strap);
  leftStrap.position.set(-0.11 * scale, (legH + torsoH * 0.7) * scale, 0.09 * scale);
  leftStrap.rotation.z = 0.1;
  leftStrap.scale.set(scale, scale, scale);
  characterGroup.add(leftStrap);

  const rightStrap = s(strapGeo, materials.strap);
  rightStrap.position.set(0.11 * scale, (legH + torsoH * 0.7) * scale, 0.09 * scale);
  rightStrap.rotation.z = -0.1;
  rightStrap.scale.set(scale, scale, scale);
  characterGroup.add(rightStrap);

  // Arms (A-pose)
  const armY = (legH + torsoH * 0.85) * scale;
  const upperArmGeo = new THREE.CylinderGeometry(0.05 * torsoThick, 0.055 * torsoThick, 0.24 * limbScale, 8);
  const lowerArmGeo = new THREE.CylinderGeometry(0.045 * torsoThick, 0.05 * torsoThick, 0.22 * limbScale, 8);

  const leftUpper = s(upperArmGeo, materials.shirt);
  leftUpper.position.set(-0.28 * scale, armY, 0);
  leftUpper.rotation.z = Math.PI / 2 + 0.4;
  leftUpper.scale.set(scale, scale, scale);
  characterGroup.add(leftUpper);

  const leftLower = s(lowerArmGeo, materials.skin);
  leftLower.position.set(-0.46 * scale, armY - 0.08 * scale, 0);
  leftLower.rotation.z = Math.PI / 2 + 0.2;
  leftLower.scale.set(scale, scale, scale);
  characterGroup.add(leftLower);

  const rightUpper = s(upperArmGeo, materials.shirt);
  rightUpper.position.set(0.28 * scale, armY, 0);
  rightUpper.rotation.z = -Math.PI / 2 - 0.4;
  rightUpper.scale.set(scale, scale, scale);
  characterGroup.add(rightUpper);

  const rightLower = s(lowerArmGeo, materials.skin);
  rightLower.position.set(0.46 * scale, armY - 0.08 * scale, 0);
  rightLower.rotation.z = -Math.PI / 2 - 0.2;
  rightLower.scale.set(scale, scale, scale);
  characterGroup.add(rightLower);

  // Hands
  const handGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const leftHand = s(handGeo, materials.skin);
  leftHand.position.set(-0.6 * scale, armY - 0.12 * scale, 0);
  leftHand.scale.set(scale * torsoThick, scale, scale);
  characterGroup.add(leftHand);

  const rightHand = s(handGeo, materials.skin);
  rightHand.position.set(0.6 * scale, armY - 0.12 * scale, 0);
  rightHand.scale.set(scale * torsoThick, scale, scale);
  characterGroup.add(rightHand);

  // Head
  const headY = (legH + torsoH + 0.22) * scale;
  const headGeo = new THREE.SphereGeometry(0.12 * headScale, 14, 12);
  const head = s(headGeo, materials.skin);
  head.position.set(0, headY, 0);
  head.scale.set(scale, scale * 1.05, scale * 0.95);
  characterGroup.add(head);

  // Neck
  const neck = s(new THREE.CylinderGeometry(0.05, 0.055, 0.06, 8), materials.skin);
  neck.position.set(0, headY - 0.11 * scale * headScale, 0);
  neck.scale.set(scale, scale, scale);
  characterGroup.add(neck);

  // Hair
  const hair = s(new THREE.SphereGeometry(0.125 * headScale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), materials.hair);
  hair.position.set(0, headY + 0.03 * scale, 0);
  hair.scale.set(scale, scale, scale);
  characterGroup.add(hair);

  // Hat (smaller for younger)
  if (age >= 5) {
    const brim = s(new THREE.CylinderGeometry(0.19 * headScale, 0.19 * headScale, 0.02, 16), materials.hat);
    brim.position.set(0, headY + 0.1 * scale * headScale, 0);
    brim.scale.set(scale, scale, scale);
    characterGroup.add(brim);

    const crown = s(new THREE.CylinderGeometry(0.11 * headScale, 0.125 * headScale, 0.1, 12), materials.hat);
    crown.position.set(0, headY + 0.16 * scale * headScale, 0);
    crown.scale.set(scale, scale, scale);
    characterGroup.add(crown);
  }

  // Nose
  const nose = s(new THREE.BoxGeometry(0.025, 0.03, 0.03), materials.skin);
  nose.position.set(0, headY - 0.01 * scale, 0.11 * scale * headScale);
  nose.scale.set(scale, scale, scale);
  characterGroup.add(nose);

  // Adjust camera target to character center
  const centerY = heightM * 0.52;
  controls.target.set(0, centerY, 0);
  camera.position.set(2.2 * (0.7 + scale * 0.5), centerY + 0.5, 3.0 * (0.7 + scale * 0.5));
  controls.update();
}

// ═══════════════════════════════════════════════════════════
// ONLINE TIME
// ═══════════════════════════════════════════════════════════
function startOnline() {
  onlineStart = Date.now();
  lastTick = onlineStart;
}

function stopOnlineAndSave() {
  if (!currentChar || !onlineStart) return;
  const now = Date.now();
  const delta = now - lastTick;
  if (delta > 0 && isVisible) {
    currentChar.totalOnlineMs += delta;
  }
  currentChar.lastSavedAt = now;
  onlineStart = null;
  saveCurrentSlot();
}

function tickOnline() {
  if (!currentChar || !isVisible || !onlineStart) return;
  const now = Date.now();
  const delta = now - lastTick;
  if (delta > 200) { // accumulate every ~200ms
    currentChar.totalOnlineMs += delta;
    lastTick = now;

    // rebuild model occasionally when age changes noticeably
    // (every ~0.05 year ≈ 6 real minutes)
    if (delta > 0 && Math.floor(currentChar.totalOnlineMs / (YEAR_MS * 0.05)) !==
        Math.floor((currentChar.totalOnlineMs - delta) / (YEAR_MS * 0.05))) {
      buildCharacter(currentChar);
      updateInfoPanel();
    }
  }
}

document.addEventListener('visibilitychange', () => {
  isVisible = document.visibilityState === 'visible';
  if (isVisible) {
    startOnline();
  } else {
    stopOnlineAndSave();
  }
});

window.addEventListener('beforeunload', () => {
  stopOnlineAndSave();
});

// ═══════════════════════════════════════════════════════════
// SLOTS
// ═══════════════════════════════════════════════════════════
async function loadSlotsMeta() {
  const data = await storage.get('slots');
  slotsMeta = Array.isArray(data) ? data : [];
}

async function saveSlotsMeta() {
  await storage.set('slots', slotsMeta);
}

async function saveCurrentSlot() {
  if (!currentChar || currentSlotId == null) return;
  await storage.set('slot_' + currentSlotId, currentChar);
  // update meta
  const meta = slotsMeta.find(s => s.id === currentSlotId);
  if (meta) {
    meta.nick = currentChar.nick;
    meta.birthAge = currentChar.birthAge;
    meta.hasData = true;
    await saveSlotsMeta();
  }
}

async function loadSlot(id) {
  const data = await storage.get('slot_' + id);
  return data;
}

// ═══════════════════════════════════════════════════════════
// SCREENS LOGIC
// ═══════════════════════════════════════════════════════════
function updateCreatePreview() {
  const age = parseInt(document.getElementById('input-age').value, 10);
  const height = getHeightCm(age);
  const weight = getWeightKg(age, height);
  const job = age < 7 ? 'Играет во дворе' : age < 11 ? 'Помогает на ферме' : 'Ученик / помощник';

  document.getElementById('age-value').textContent = age;
  document.getElementById('create-preview').innerHTML = `
    Рост: <strong>${height} см</strong><br>
    Вес: <strong>~${weight} кг</strong><br>
    Занятие: <strong>${job}</strong><br>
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
          <h3>${meta.nick}</h3>
          <p>Возраст при создании: ${meta.birthAge} лет · Слот ${i + 1}</p>
        </div>
        <span class="slot-badge ${isFree ? 'free' : 'paid'}">${isFree ? 'Бесплатно' : 'Куплен'}</span>
      `;
      card.addEventListener('click', () => selectSlot(i));
    } else if (isFree) {
      card.innerHTML = `
        <div class="slot-info">
          <h3>Пустой слот</h3>
          <p>Создать нового персонажа</p>
        </div>
        <span class="slot-badge free">Бесплатно</span>
      `;
      card.addEventListener('click', () => startCreate(i));
    } else {
      card.innerHTML = `
        <div class="slot-info">
          <h3>Слот ${i + 1}</h3>
          <p>Заблокирован</p>
        </div>
        <span class="slot-badge paid">199 ₽</span>
      `;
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
  if (!data) {
    startCreate(id);
    return;
  }
  currentSlotId = id;
  currentChar = data;
  buildCharacter(currentChar);
  startOnline();
  updateInfoPanel();
  showScreen('main');
}

async function finishCreate() {
  const nick = document.getElementById('input-nick').value.trim();
  const age = parseInt(document.getElementById('input-age').value, 10);
  if (!nick || nick.length < 2) return;

  currentChar = createCharacter(nick, age);
  // ensure slot meta exists
  let meta = slotsMeta.find(s => s.id === currentSlotId);
  if (!meta) {
    meta = { id: currentSlotId, nick, birthAge: age, hasData: true };
    slotsMeta.push(meta);
  } else {
    meta.nick = nick;
    meta.birthAge = age;
    meta.hasData = true;
  }
  await saveSlotsMeta();
  await saveCurrentSlot();

  buildCharacter(currentChar);
  startOnline();
  updateInfoPanel();
  showScreen('main');
}

function updateInfoPanel() {
  if (!currentChar) return;
  const d = getDerived(currentChar);
  document.getElementById('info-nick').textContent = currentChar.nick;

  const family = currentChar.family;
  let familyStr = 'Мама, папа';
  if (family.siblings > 0) {
    familyStr += `, ${family.siblings} ${plural(family.siblings, 'брат/сестра', 'брата/сестры', 'братьев/сестёр')}`;
  }

  document.getElementById('info-grid').innerHTML = `
    <div class="info-item"><span>Рост</span><strong>${d.height} см</strong></div>
    <div class="info-item"><span>Вес</span><strong>${d.weight} кг</strong></div>
    <div class="info-item"><span>Возраст</span><strong>${formatAge(d.years, d.months)}</strong></div>
    <div class="info-item"><span>Работа</span><strong>${currentChar.job}</strong></div>
    <div class="info-item"><span>Машина</span><strong>${currentChar.car || 'Нет'}</strong></div>
    <div class="info-item"><span>Дом</span><strong>${currentChar.house}</strong></div>
    <div class="info-item" style="grid-column:1/-1"><span>Семья</span><strong>${familyStr}</strong></div>
  `;

  document.getElementById('info-age-full').textContent = formatAge(d.years, d.months);

  const onlineMin = Math.floor(currentChar.totalOnlineMs / 60000);
  const onlineH = Math.floor(onlineMin / 60);
  const onlineM = onlineMin % 60;
  document.getElementById('info-online').textContent =
    onlineH > 0 ? `${onlineH} ч ${onlineM} мин` : `${onlineM} мин`;
}

// ═══════════════════════════════════════════════════════════
// EVENT BINDINGS
// ═══════════════════════════════════════════════════════════
document.getElementById('input-nick').addEventListener('input', (e) => {
  const v = e.target.value.trim();
  document.getElementById('btn-create').disabled = v.length < 2;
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

document.getElementById('overlay-info').addEventListener('click', (e) => {
  if (e.target.id === 'overlay-info') {
    document.getElementById('overlay-info').classList.remove('open');
  }
});

document.getElementById('btn-slots').addEventListener('click', async () => {
  stopOnlineAndSave();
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

  // small artificial delay so loader is visible
  await new Promise(r => setTimeout(r, 400));

  if (slotsMeta.length === 0 || !slotsMeta.some(s => s.hasData)) {
    // first visit → create
    startCreate(0);
  } else {
    renderSlots();
    showScreen('slots');
  }
}

boot().catch(err => {
  console.error(err);
  showScreen('create');
  startCreate(0);
});
