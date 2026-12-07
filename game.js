(() => {
  'use strict';

  // ========== CONFIG ==========
  const FRAME_W = 125;
  const FRAME_H = 250;
  const FRAMES_PER_DIR = 12;
  const IDLE_FRAMES = 4;
  const WALK_FRAMES = 8;

  const PLAYER_SCALE = 0.55;
  const ZOMBIE_SCALE = 0.52;
  const PLAYER_SPEED = 2.4;
  const ZOMBIE_SPEED = 1.15;
  const PLAYER_MAX_HP = 100;
  const ZOMBIE_MAX_HP = 100;
  const ZOMBIE_DAMAGE = 5;
  const DAMAGE_COOLDOWN = 800; // ms between hits from same zombie

  const LEVEL_ZOMBIE_COUNT = {
    1: 5,
    2: 6,
    3: 7,
    4: 8,
    5: 9,
    6: 10,
    7: 11,
    8: 12,
    9: 13,
    10: 15
  };

  // Directions
  const DIR = { DOWN: 0, UP: 1, LEFT: 2, RIGHT: 3 };

  // ========== STATE ==========
  let nickname = localStorage.getItem('boi_awe_nick') || '';
  let currentLevel = parseInt(localStorage.getItem('boi_awe_level') || '1', 10);
  let maxUnlocked = parseInt(localStorage.getItem('boi_awe_max') || '1', 10);

  // DOM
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

  // Images
  const imgPlayer = new Image();
  const imgZombie = new Image();
  const imgDesert = new Image();
  let assetsLoaded = 0;
  const TOTAL_ASSETS = 3;

  // Game runtime
  let mapW = 0, mapH = 0;
  let camX = 0, camY = 0;
  let player = null;
  let zombies = [];
  let joystick = { active: false, dx: 0, dy: 0, angle: 0 };
  let lastTime = 0;
  let animTime = 0;
  let gameRunning = false;
  let gameWon = false;
  let keys = {};

  // ========== INIT ==========
  function init() {
    imgPlayer.src = 'player.jpg';
    imgZombie.src = 'zombie.jpg';
    imgDesert.src = 'desert.jpg';

    [imgPlayer, imgZombie, imgDesert].forEach(img => {
      img.onload = () => {
        assetsLoaded++;
        if (assetsLoaded === TOTAL_ASSETS) onAssetsReady();
      };
      img.onerror = () => console.error('Asset load fail', img.src);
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
      item.innerHTML = `
        <span class="lvl-num">Уровень ${i}</span>
        <span class="lvl-status">${status}</span>
      `;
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
    // Fit to viewport, keep aspect roughly
    const maxW = window.innerWidth;
    const maxH = window.innerHeight - 20;
    canvas.width = Math.min(maxW, 900);
    canvas.height = Math.min(maxH, 600);

    // Map size based on desert image scaled
    const scale = Math.max(canvas.width / imgDesert.width, canvas.height / imgDesert.height) * 1.15;
    mapW = imgDesert.width * scale;
    mapH = imgDesert.height * scale;
  }

  function initEntities() {
    // Player center of map
    player = {
      x: mapW / 2,
      y: mapH / 2,
      vx: 0, vy: 0,
      dir: DIR.DOWN,
      frame: 0,
      frameTimer: 0,
      moving: false,
      hp: PLAYER_MAX_HP,
      w: FRAME_W * PLAYER_SCALE,
      h: FRAME_H * PLAYER_SCALE,
      radius: 22
    };

    // Zombies
    zombies = [];
    const baseCount = LEVEL_ZOMBIE_COUNT[currentLevel] || 5;
    // slight random: ±1
    const count = Math.max(3, baseCount + (Math.random() < 0.5 ? -1 : (Math.random() < 0.5 ? 1 : 0)));

    for (let i = 0; i < count; i++) {
      let zx, zy, dist;
      do {
        zx = 80 + Math.random() * (mapW - 160);
        zy = 80 + Math.random() * (mapH - 160);
        dist = Math.hypot(zx - player.x, zy - player.y);
      } while (dist < 220);

      zombies.push({
        x: zx,
        y: zy,
        dir: DIR.DOWN,
        frame: 0,
        frameTimer: 0,
        moving: true,
        hp: ZOMBIE_MAX_HP,
        w: FRAME_W * ZOMBIE_SCALE,
        h: FRAME_H * ZOMBIE_SCALE,
        radius: 20,
        lastHit: 0
      });
    }

    updateHpUI();
  }

  function updateHpUI() {
    const pct = Math.max(0, Math.round((player.hp / PLAYER_MAX_HP) * 100));
    playerHpBar.style.width = pct + '%';
    playerHpText.textContent = pct + '%';
    if (pct > 60) {
      playerHpBar.style.background = 'linear-gradient(90deg, #27ae60, #2ecc71)';
    } else if (pct > 30) {
      playerHpBar.style.background = 'linear-gradient(90deg, #d35400, #e67e22)';
    } else {
      playerHpBar.style.background = 'linear-gradient(90deg, #c0392b, #e74c3c)';
    }
  }

  // ========== LOOP ==========
  function loop(now) {
    if (!gameRunning) return;
    const dt = Math.min(32, now - lastTime);
    lastTime = now;
    animTime += dt;

    update(dt);
    render();

    requestAnimationFrame(loop);
  }

  function update(dt) {
    if (!player || player.hp <= 0) return;

    // Movement from joystick + keyboard
    let mx = joystick.dx;
    let my = joystick.dy;

    if (keys['ArrowUp'] || keys['w'] || keys['ц']) my -= 1;
    if (keys['ArrowDown'] || keys['s'] || keys['ы']) my += 1;
    if (keys['ArrowLeft'] || keys['a'] || keys['ф']) mx -= 1;
    if (keys['ArrowRight'] || keys['d'] || keys['в']) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 0.05) {
      mx /= len;
      my /= len;
      player.vx = mx * PLAYER_SPEED;
      player.vy = my * PLAYER_SPEED;
      player.moving = true;

      // direction
      if (Math.abs(mx) > Math.abs(my)) {
        player.dir = mx > 0 ? DIR.RIGHT : DIR.LEFT;
      } else {
        player.dir = my > 0 ? DIR.DOWN : DIR.UP;
      }
    } else {
      player.vx = 0;
      player.vy = 0;
      player.moving = false;
    }

    player.x += player.vx;
    player.y += player.vy;

    // clamp to map
    const halfW = player.w * 0.35;
    const halfH = player.h * 0.4;
    player.x = Math.max(halfW, Math.min(mapW - halfW, player.x));
    player.y = Math.max(halfH, Math.min(mapH - halfH, player.y));

    // animate player
    animateEntity(player, dt, 80);

    // Zombies AI + collision
    const nowMs = performance.now();
    for (const z of zombies) {
      if (z.hp <= 0) continue;

      const dx = player.x - z.x;
      const dy = player.y - z.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 4) {
        const nx = dx / dist;
        const ny = dy / dist;
        z.x += nx * ZOMBIE_SPEED;
        z.y += ny * ZOMBIE_SPEED;
        z.moving = true;

        if (Math.abs(nx) > Math.abs(ny)) {
          z.dir = nx > 0 ? DIR.RIGHT : DIR.LEFT;
        } else {
          z.dir = ny > 0 ? DIR.DOWN : DIR.UP;
        }
      } else {
        z.moving = false;
      }

      // clamp zombies lightly
      z.x = Math.max(30, Math.min(mapW - 30, z.x));
      z.y = Math.max(40, Math.min(mapH - 40, z.y));

      animateEntity(z, dt, 90);

      // damage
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
    }

    // simple "attack" – player walks into zombie to damage it (for demo)
    // real attack would need button; for now contact also damages zombie slightly slower
    for (const z of zombies) {
      if (z.hp <= 0) continue;
      const dist = Math.hypot(player.x - z.x, player.y - z.y);
      if (dist < player.radius + z.radius - 4) {
        // deal 8 dmg every 600ms when overlapping (player "pushing")
        if (!z._lastPlayerHit) z._lastPlayerHit = 0;
        if (nowMs - z._lastPlayerHit > 600) {
          z._lastPlayerHit = nowMs;
          z.hp = Math.max(0, z.hp - 12);
        }
      }
    }

    // win check
    if (zombies.every(z => z.hp <= 0) && !gameWon) {
      gameWon = true;
      if (currentLevel >= maxUnlocked && currentLevel < 10) {
        maxUnlocked = currentLevel + 1;
        localStorage.setItem('boi_awe_max', String(maxUnlocked));
      }
      setTimeout(() => endGame(true), 400);
    }

    // camera follow
    camX = player.x - canvas.width / 2;
    camY = player.y - canvas.height / 2;
    camX = Math.max(0, Math.min(mapW - canvas.width, camX));
    camY = Math.max(0, Math.min(mapH - canvas.height, camY));
  }

  function animateEntity(ent, dt, frameMs) {
    ent.frameTimer += dt;
    if (ent.frameTimer >= frameMs) {
      ent.frameTimer = 0;
      if (ent.moving) {
        // walk frames 4..11
        const start = IDLE_FRAMES;
        ent.frame = start + ((ent.frame - start + 1) % WALK_FRAMES);
        if (ent.frame < start) ent.frame = start;
      } else {
        // idle 0..3
        ent.frame = (ent.frame + 1) % IDLE_FRAMES;
      }
    }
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

    // background (desert)
    ctx.save();
    ctx.translate(-camX, -camY);
    ctx.drawImage(imgDesert, 0, 0, mapW, mapH);

    // soft edge vignette / bounds feel
    // (optional, keep simple)

    // zombies
    for (const z of zombies) {
      if (z.hp <= 0) continue;
      drawSprite(imgZombie, z.dir, z.frame, z.x, z.y, z.w, z.h);
      // hp bar above head
      drawHpBar(z.x, z.y - z.h * 0.48, z.w * 0.7, z.hp / ZOMBIE_MAX_HP, false);
    }

    // player
    drawSprite(imgPlayer, player.dir, player.frame, player.x, player.y, player.w, player.h);

    ctx.restore();
  }

  function drawSprite(img, dir, frame, x, y, w, h) {
    const sx = frame * FRAME_W;
    const sy = dir * FRAME_H;
    ctx.drawImage(
      img,
      sx, sy, FRAME_W, FRAME_H,
      x - w / 2, y - h / 2, w, h
    );
  }

  function drawHpBar(x, y, width, ratio, showPct) {
    const h = 6;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, h + 2);
    ctx.fillStyle = ratio > 0.5 ? '#2ecc71' : (ratio > 0.25 ? '#e67e22' : '#e74c3c');
    ctx.fillRect(x - width / 2, y, width * Math.max(0, ratio), h);
  }

  // ========== JOYSTICK ==========
  function setupJoystick() {
    const base = $('joystick-base');
    const knob = $('joystick-knob');
    const maxR = 32;

    function getPos(e) {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let clientX, clientY;
      if (e.touches && e.touches[0]) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else {
        clientX = e.clientX;
        clientY = e.clientY;
      }
      return { x: clientX - cx, y: clientY - cy };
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

    function onEnd(e) {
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
      // prevent scroll
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    });
    window.addEventListener('keyup', e => {
      keys[e.key.toLowerCase()] = false;
    });
  }

  // resize
  window.addEventListener('resize', () => {
    if (gameRunning) resizeCanvas();
  });

  // start
  init();
})();
