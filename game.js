(() => {
  'use strict';

  // ========== CONFIG ==========
  // Clean atlas: 12 frames × 4 dirs, each frame 90×150 (no labels, flood-fill alpha)
  const FRAME_W = 90;
  const FRAME_H = 150;
  const IDLE_FRAMES = 4;   // 0-3
  const WALK_START = 4;    // 4-11
  const WALK_FRAMES = 8;

  const PLAYER_SCALE = 0.85;
  const ZOMBIE_SCALE = 0.82;
  const PLAYER_SPEED = 2.6;
  const ZOMBIE_SPEED = 1.05;
  const PLAYER_MAX_HP = 100;
  const ZOMBIE_MAX_HP = 100;
  const ZOMBIE_DAMAGE = 5;
  const DAMAGE_COOLDOWN = 900;

  // Animation timing (ms per frame)
  const IDLE_FRAME_MS = 280;   // slow & smooth idle
  const WALK_FRAME_MS = 70;    // fluid walk

  const LEVEL_ZOMBIE_COUNT = {
    1: 5, 2: 6, 3: 7, 4: 8, 5: 9,
    6: 10, 7: 11, 8: 12, 9: 13, 10: 15
  };

  // Sheet rows: 0=DOWN, 1=UP, 2=LEFT, 3=RIGHT
  const DIR = { DOWN: 0, UP: 1, LEFT: 2, RIGHT: 3 };

  // ========== STATE ==========
  let nickname = localStorage.getItem('boi_awe_nick') || '';
  let currentLevel = parseInt(localStorage.getItem('boi_awe_level') || '1', 10);
  let maxUnlocked = parseInt(localStorage.getItem('boi_awe_max') || '1', 10);

  const $ = id => document.getElementById(id);
  const nicknameModal = $('nickname-modal');
  const mainMenu = $('main-menu');
  const levelsPanel = $('levels-panel');
  const gameScreen = $('game-screen');
  const canvas = $('game-canvas');
  const ctx = canvas.getContext('2d');
  const playerHpBar = $('player-hp-bar');
  const playerHpText = $('player-hp-text');
  const currentLevelNum = $('current-level-num');
  const gameOverEl = $('game-over');
  const gameOverTitle = $('game-over-title');
  const gameOverMsg = $('game-over-msg');
  const playerInfo = $('player-info');

  const imgPlayer = new Image();
  const imgZombie = new Image();
  const imgDesert = new Image();
  let assetsLoaded = 0;
  const TOTAL_ASSETS = 3;

  let mapW = 0, mapH = 0;
  let camX = 0, camY = 0;
  let player = null;
  let zombies = [];
  let joystick = { active: false, dx: 0, dy: 0 };
  let lastTime = 0;
  let gameRunning = false;
  let gameWon = false;
  let keys = {};

  // ========== INIT ==========
  function init() {
    // transparent PNGs
    imgPlayer.src = 'player.png';
    imgZombie.src = 'zombie.png';
    imgDesert.src = 'desert.jpg';

    [imgPlayer, imgZombie, imgDesert].forEach(img => {
      img.onload = () => {
        assetsLoaded++;
        if (assetsLoaded === TOTAL_ASSETS) onAssetsReady();
      };
      img.onerror = () => console.error('Asset fail:', img.src);
    });

    bindUI();
    setupJoystick();
    setupKeyboard();
  }

  function onAssetsReady() {
    if (!nickname) {
      nicknameModal.classList.remove('hidden');
    } else {
      showMainMenu();
    }
  }

  function bindUI() {
    $('nickname-submit').addEventListener('click', submitNickname);
    $('nickname-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') submitNickname();
    });

    $('btn-play').addEventListener('click', () => startLevel(currentLevel));
    $('btn-levels').addEventListener('click', () => {
      levelsPanel.classList.add('open');
      renderLevelsList();
    });
    $('btn-close-levels').addEventListener('click', () => {
      levelsPanel.classList.remove('open');
    });

    $('btn-restart').addEventListener('click', () => {
      gameOverEl.classList.add('hidden');
      startLevel(currentLevel);
    });
    $('btn-menu').addEventListener('click', () => {
      gameOverEl.classList.add('hidden');
      gameRunning = false;
      gameScreen.classList.add('hidden');
      showMainMenu();
    });
  }

  function submitNickname() {
    const val = $('nickname-input').value.trim();
    if (val.length < 2) {
      $('nickname-input').style.borderColor = '#c0392b';
      return;
    }
    nickname = val;
    localStorage.setItem('boi_awe_nick', nickname);
    nicknameModal.classList.add('hidden');
    showMainMenu();
  }

  function showMainMenu() {
    mainMenu.classList.remove('hidden');
    playerInfo.textContent = nickname ? `Игрок: ${nickname}` : '';
  }

  function renderLevelsList() {
    const list = $('levels-list');
    list.innerHTML = '';
    for (let i = 1; i <= 10; i++) {
      const item = document.createElement('div');
      item.className = 'level-item';
      if (i === currentLevel) item.classList.add('current');
      if (i > maxUnlocked) item.classList.add('locked');

      const status = i > maxUnlocked ? '🔒' : (i < currentLevel ? '✓' : (i === currentLevel ? '▶' : ''));
      item.innerHTML = `<span class="lvl-num">Уровень ${i}</span><span class="lvl-status">${status}</span>`;
      if (i <= maxUnlocked) {
        item.style.cursor = 'pointer';
        item.addEventListener('click', () => {
          levelsPanel.classList.remove('open');
          startLevel(i);
        });
      }
      list.appendChild(item);
    }
  }

  // ========== GAME ==========
  function startLevel(lvl) {
    currentLevel = lvl;
    localStorage.setItem('boi_awe_level', String(currentLevel));
    currentLevelNum.textContent = currentLevel;

    mainMenu.classList.add('hidden');
    levelsPanel.classList.remove('open');
    gameScreen.classList.remove('hidden');
    gameOverEl.classList.add('hidden');

    resizeCanvas();
    initEntities();
    gameRunning = true;
    gameWon = false;
    lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  function resizeCanvas() {
    const maxW = window.innerWidth;
    const maxH = window.innerHeight - 10;
    canvas.width = Math.min(maxW, 900);
    canvas.height = Math.min(maxH, 620);

    const scale = Math.max(canvas.width / imgDesert.width, canvas.height / imgDesert.height) * 1.12;
    mapW = Math.floor(imgDesert.width * scale);
    mapH = Math.floor(imgDesert.height * scale);
  }

  function createAnimState() {
    return {
      frame: 0,
      timer: 0,
      moving: false,
      lastDir: DIR.DOWN,
      state: 'idle' // 'idle' | 'walk'
    };
  }

  function initEntities() {
    player = {
      x: mapW / 2,
      y: mapH / 2,
      vx: 0, vy: 0,
      dir: DIR.DOWN,
      anim: createAnimState(),
      hp: PLAYER_MAX_HP,
      w: FRAME_W * PLAYER_SCALE,
      h: FRAME_H * PLAYER_SCALE,
      radius: 20
    };

    zombies = [];
    const base = LEVEL_ZOMBIE_COUNT[currentLevel] || 5;
    const count = Math.max(3, base + (Math.random() < 0.4 ? -1 : (Math.random() < 0.4 ? 1 : 0)));

    for (let i = 0; i < count; i++) {
      let zx, zy, dist;
      do {
        zx = 90 + Math.random() * (mapW - 180);
        zy = 90 + Math.random() * (mapH - 180);
        dist = Math.hypot(zx - player.x, zy - player.y);
      } while (dist < 240);

      zombies.push({
        x: zx,
        y: zy,
        dir: DIR.DOWN,
        anim: createAnimState(),
        hp: ZOMBIE_MAX_HP,
        w: FRAME_W * ZOMBIE_SCALE,
        h: FRAME_H * ZOMBIE_SCALE,
        radius: 18,
        lastHit: 0,
        lastPlayerHit: 0
      });
    }

    updateHpUI();
  }

  function updateHpUI() {
    const pct = Math.max(0, Math.round((player.hp / PLAYER_MAX_HP) * 100));
    playerHpBar.style.width = pct + '%';
    playerHpText.textContent = pct + '%';
    if (pct > 55) {
      playerHpBar.style.background = 'linear-gradient(90deg, #27ae60, #2ecc71)';
    } else if (pct > 25) {
      playerHpBar.style.background = 'linear-gradient(90deg, #d35400, #e67e22)';
    } else {
      playerHpBar.style.background = 'linear-gradient(90deg, #c0392b, #e74c3c)';
    }
  }

  // ========== ANIMATION ==========
  function updateAnim(ent, dt, isMoving) {
    const anim = ent.anim;
    const prevState = anim.state;
    const prevDir = anim.lastDir;

    anim.state = isMoving ? 'walk' : 'idle';
    anim.lastDir = ent.dir;

    // hard reset when state or direction changes → no jump/glitch
    if (anim.state !== prevState || ent.dir !== prevDir) {
      anim.timer = 0;
      if (anim.state === 'idle') {
        anim.frame = 0; // start from calm pose
      } else {
        anim.frame = WALK_START;
      }
    }

    const frameMs = anim.state === 'idle' ? IDLE_FRAME_MS : WALK_FRAME_MS;
    anim.timer += dt;

    if (anim.timer >= frameMs) {
      anim.timer -= frameMs;

      if (anim.state === 'idle') {
        // soft idle: 0 → 1 → 2 → 1 → 0 loop (gentle breathe)
        // or simple slow cycle 0-3
        anim.frame = (anim.frame + 1) % IDLE_FRAMES;
      } else {
        anim.frame++;
        if (anim.frame >= WALK_START + WALK_FRAMES) {
          anim.frame = WALK_START;
        }
      }
    }
  }

  // ========== LOOP ==========
  function loop(now) {
    if (!gameRunning) return;
    const dt = Math.min(40, now - lastTime);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    if (!player || player.hp <= 0) return;

    // input
    let mx = joystick.dx;
    let my = joystick.dy;

    if (keys['arrowup'] || keys['w'] || keys['ц']) my -= 1;
    if (keys['arrowdown'] || keys['s'] || keys['ы']) my += 1;
    if (keys['arrowleft'] || keys['a'] || keys['ф']) mx -= 1;
    if (keys['arrowright'] || keys['d'] || keys['в']) mx += 1;

    const len = Math.hypot(mx, my);
    const moving = len > 0.12;

    if (moving) {
      mx /= len;
      my /= len;
      player.vx = mx * PLAYER_SPEED;
      player.vy = my * PLAYER_SPEED;

      // prioritize stronger axis for direction (cleaner turns)
      if (Math.abs(mx) > Math.abs(my) * 1.15) {
        player.dir = mx > 0 ? DIR.RIGHT : DIR.LEFT;
      } else {
        player.dir = my > 0 ? DIR.DOWN : DIR.UP;
      }
    } else {
      player.vx = 0;
      player.vy = 0;
    }

    player.x += player.vx;
    player.y += player.vy;

    // clamp
    const halfW = player.w * 0.32;
    const halfH = player.h * 0.38;
    player.x = Math.max(halfW, Math.min(mapW - halfW, player.x));
    player.y = Math.max(halfH, Math.min(mapH - halfH, player.y));

    updateAnim(player, dt, moving);

    // zombies
    const nowMs = performance.now();
    for (const z of zombies) {
      if (z.hp <= 0) continue;

      const dx = player.x - z.x;
      const dy = player.y - z.y;
      const dist = Math.hypot(dx, dy);

      let zMoving = false;
      if (dist > 6) {
        const nx = dx / dist;
        const ny = dy / dist;
        z.x += nx * ZOMBIE_SPEED;
        z.y += ny * ZOMBIE_SPEED;
        zMoving = true;

        // direction: prefer horizontal when close to 45° to avoid rapid flipping
        if (Math.abs(nx) > Math.abs(ny) * 1.1) {
          z.dir = nx > 0 ? DIR.RIGHT : DIR.LEFT;
        } else {
          z.dir = ny > 0 ? DIR.DOWN : DIR.UP;
        }
      }

      z.x = Math.max(28, Math.min(mapW - 28, z.x));
      z.y = Math.max(36, Math.min(mapH - 36, z.y));

      updateAnim(z, dt, zMoving);

      // damage player
      if (dist < player.radius + z.radius) {
        if (nowMs - z.lastHit > DAMAGE_COOLDOWN) {
          z.lastHit = nowMs;
          player.hp = Math.max(0, player.hp - ZOMBIE_DAMAGE);
          updateHpUI();
          if (player.hp <= 0) {
            endGame(false);
            return;
          }
        }
      }

      // player contact damage to zombie
      if (dist < player.radius + z.radius - 2) {
        if (nowMs - z.lastPlayerHit > 550) {
          z.lastPlayerHit = nowMs;
          z.hp = Math.max(0, z.hp - 14);
        }
      }
    }

    // win
    if (zombies.every(z => z.hp <= 0) && !gameWon) {
      gameWon = true;
      if (currentLevel >= maxUnlocked && currentLevel < 10) {
        maxUnlocked = currentLevel + 1;
        localStorage.setItem('boi_awe_max', String(maxUnlocked));
      }
      setTimeout(() => endGame(true), 350);
    }

    // camera
    camX = player.x - canvas.width / 2;
    camY = player.y - canvas.height / 2;
    camX = Math.max(0, Math.min(mapW - canvas.width, camX));
    camY = Math.max(0, Math.min(mapH - canvas.height, camY));
  }

  function endGame(won) {
    gameRunning = false;
    gameOverEl.classList.remove('hidden');
    if (won) {
      gameOverTitle.textContent = 'ПОБЕДА';
      gameOverMsg.textContent = `Уровень ${currentLevel} пройден!`;
      if (currentLevel < 10) {
        currentLevel++;
        localStorage.setItem('boi_awe_level', String(currentLevel));
      }
    } else {
      gameOverTitle.textContent = 'ПОРАЖЕНИЕ';
      gameOverMsg.textContent = 'Зомби одолели тебя...';
    }
  }

  // ========== RENDER ==========
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(-camX, -camY);

    // desert
    ctx.drawImage(imgDesert, 0, 0, mapW, mapH);

    // zombies (sort by y for simple depth)
    const sorted = zombies
      .filter(z => z.hp > 0)
      .sort((a, b) => a.y - b.y);

    for (const z of sorted) {
      drawSprite(imgZombie, z.dir, z.anim.frame, z.x, z.y, z.w, z.h);
      drawHpBar(z.x, z.y - z.h * 0.46, z.w * 0.65, z.hp / ZOMBIE_MAX_HP);
    }

    // player
    drawSprite(imgPlayer, player.dir, player.anim.frame, player.x, player.y, player.w, player.h);

    ctx.restore();
  }

  function drawSprite(img, dir, frame, x, y, w, h) {
    const sx = Math.floor(frame) * FRAME_W;
    const sy = dir * FRAME_H;
    // slight subpixel for smoother feel
    ctx.drawImage(
      img,
      sx, sy, FRAME_W, FRAME_H,
      Math.round(x - w / 2), Math.round(y - h / 2), w, h
    );
  }

  function drawHpBar(x, y, width, ratio) {
    const h = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, h + 2);
    ctx.fillStyle = ratio > 0.45 ? '#2ecc71' : (ratio > 0.2 ? '#e67e22' : '#e74c3c');
    ctx.fillRect(x - width / 2, y, width * Math.max(0, ratio), h);
  }

  // ========== JOYSTICK ==========
  function setupJoystick() {
    const base = $('joystick-base');
    const knob = $('joystick-knob');
    const maxR = 34;

    function getPos(e) {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - cx, y: t.clientY - cy };
    }

    function onStart(e) {
      e.preventDefault();
      joystick.active = true;
      onMove(e);
    }

    function onMove(e) {
      if (!joystick.active) return;
      e.preventDefault();
      const p = getPos(e);
      let dx = p.x, dy = p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      joystick.dx = dx / maxR;
      joystick.dy = dy / maxR;
    }

    function onEnd() {
      joystick.active = false;
      joystick.dx = 0;
      joystick.dy = 0;
      knob.style.transform = 'translate(-50%, -50%)';
    }

    base.addEventListener('mousedown', onStart);
    base.addEventListener('touchstart', onStart, { passive: false });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
  }

  function setupKeyboard() {
    window.addEventListener('keydown', e => {
      keys[e.key.toLowerCase()] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      keys[e.key.toLowerCase()] = false;
    });
  }

  window.addEventListener('resize', () => {
    if (gameRunning) resizeCanvas();
  });

  init();
})();
