(() => {
  'use strict';

  // ===== CONFIG =====
  const FRAME_W = 88, FRAME_H = 140;
  const DRONE_FW = 96, DRONE_FH = 90;
  const IDLE_FRAMES = 4, WALK_START = 4, WALK_FRAMES = 8;
  const IDLE_MS = 260, WALK_MS = 75, DRONE_IDLE_MS = 120, DRONE_MOVE_MS = 60;

  const PLAYER_SCALE = 0.78, ZOMBIE_SCALE = 0.75, DRONE_SCALE = 0.55;
  const PLAYER_SPEED = 2.55, ZOMBIE_SPEED = 1.05;
  const PLAYER_MAX_HP = 100, ZOMBIE_MAX_HP = 100, ZOMBIE_DAMAGE = 5, DAMAGE_CD = 900;

  // Drone combat
  const DRONE_DMG = 5, DRONE_AMMO = 10, DRONE_RELOAD = 10000; // ms
  const DRONE_FIRE_RATE = 1000; // 1 shot / sec (speed 1)
  const BULLET_SPEED = 6.5, BULLET_SPREAD = 0.18; // rad miss chance

  const LEVEL_Z = {1:5,2:6,3:7,4:8,5:9,6:10,7:11,8:12,9:13,10:15};
  const DIR = {DOWN:0, UP:1, LEFT:2, RIGHT:3};

  // ===== STATE =====
  let nickname = localStorage.getItem('boi_awe_nick') || '';
  let currentLevel = parseInt(localStorage.getItem('boi_awe_level')||'1',10);
  let maxUnlocked = parseInt(localStorage.getItem('boi_awe_max')||'1',10);

  const $ = id => document.getElementById(id);
  const canvas = $('game-canvas'), ctx = canvas.getContext('2d');

  const imgP = new Image(), imgZ = new Image(), imgD = new Image(), imgB = new Image(), imgMap = new Image();
  let loaded = 0;

  let mapW=0, mapH=0, camX=0, camY=0;
  let player=null, drone=null, zombies=[], bullets=[];
  let joystick={active:false,dx:0,dy:0};
  let lastTime=0, gameRunning=false, gameWon=false, keys={};

  // ===== INIT =====
  function init() {
    imgP.src='player.png'; imgZ.src='zombie.png'; imgD.src='drone.png';
    imgB.src='bullet.png'; imgMap.src='desert.jpg';
    [imgP,imgZ,imgD,imgB,imgMap].forEach(im => {
      im.onload = () => { if(++loaded===5) onReady(); };
      im.onerror = () => console.error('fail', im.src);
    });
    bindUI();
    setupJoystick();
    setupKeyboard();
  }

  function onReady() {
    if (!nickname) $('nickname-modal').classList.remove('hidden');
    else showMain();
    // wardrobe previews
    drawPreview($('preview-char'), imgP, 0, 0, FRAME_W, FRAME_H, 0.9);
    drawPreview($('preview-drone'), imgD, 0, 0, DRONE_FW, DRONE_FH, 0.85);
  }

  function drawPreview(c, img, sx, sy, sw, sh, sc) {
    if (!c) return;
    const cx = c.getContext('2d');
    cx.clearRect(0,0,c.width,c.height);
    const dw = sw*sc, dh = sh*sc;
    cx.drawImage(img, sx,sy,sw,sh, (c.width-dw)/2, (c.height-dh)/2, dw, dh);
  }

  function bindUI() {
    $('nickname-submit').onclick = submitNick;
    $('nickname-input').onkeydown = e => { if(e.key==='Enter') submitNick(); };

    $('btn-play').onclick = () => startLevel(currentLevel);
    $('btn-levels').onclick = () => { $('levels-panel').classList.add('open'); renderLevels(); };
    $('btn-close-levels').onclick = () => $('levels-panel').classList.remove('open');

    $('btn-settings').onclick = () => {
      $('settings-nick').value = nickname;
      $('main-menu').classList.add('hidden');
      $('settings-screen').classList.remove('hidden');
    };
    $('btn-back-settings').onclick = () => {
      $('settings-screen').classList.add('hidden');
      showMain();
    };
    $('btn-save-nick').onclick = () => {
      const v = $('settings-nick').value.trim();
      if (v.length>=2) {
        nickname = v;
        localStorage.setItem('boi_awe_nick', nickname);
        showMain();
        $('settings-screen').classList.add('hidden');
      }
    };

    $('btn-wardrobe').onclick = () => {
      $('main-menu').classList.add('hidden');
      $('wardrobe-screen').classList.remove('hidden');
    };
    $('btn-back-wardrobe').onclick = () => {
      $('wardrobe-screen').classList.add('hidden');
      showMain();
    };
    document.querySelectorAll('.wardrobe-tabs .tab').forEach(t => {
      t.onclick = () => {
        document.querySelectorAll('.wardrobe-tabs .tab').forEach(x=>x.classList.remove('active'));
        t.classList.add('active');
        $('tab-char').classList.toggle('hidden', t.dataset.tab!=='char');
        $('tab-drone').classList.toggle('hidden', t.dataset.tab!=='drone');
      };
    });

    $('btn-restart').onclick = () => { $('game-over').classList.add('hidden'); startLevel(currentLevel); };
    $('btn-menu').onclick = () => {
      $('game-over').classList.add('hidden'); gameRunning=false;
      $('game-screen').classList.add('hidden'); showMain();
    };
  }

  function submitNick() {
    const v = $('nickname-input').value.trim();
    if (v.length<2) { $('nickname-input').style.borderColor='#c0392b'; return; }
    nickname=v; localStorage.setItem('boi_awe_nick',nickname);
    $('nickname-modal').classList.add('hidden'); showMain();
  }

  function showMain() {
    $('main-menu').classList.remove('hidden');
    $('player-info').textContent = nickname ? 'Игрок: '+nickname : '';
  }

  function renderLevels() {
    const list = $('levels-list'); list.innerHTML='';
    for (let i=1;i<=10;i++) {
      const el=document.createElement('div');
      el.className='level-item'+(i===currentLevel?' current':'')+(i>maxUnlocked?' locked':'');
      const st = i>maxUnlocked?'🔒':(i<currentLevel?'✓':(i===currentLevel?'▶':''));
      el.innerHTML=`<span class="lvl-num">Уровень ${i}</span><span class="lvl-status">${st}</span>`;
      if (i<=maxUnlocked) {
        el.style.cursor='pointer';
        el.onclick=()=>{ $('levels-panel').classList.remove('open'); startLevel(i); };
      }
      list.appendChild(el);
    }
  }

  // ===== GAME =====
  function startLevel(lvl) {
    currentLevel=lvl;
    localStorage.setItem('boi_awe_level',String(lvl));
    $('current-level-num').textContent=lvl;
    $('main-menu').classList.add('hidden');
    $('levels-panel').classList.remove('open');
    $('game-screen').classList.remove('hidden');
    $('game-over').classList.add('hidden');
    resize();
    initEntities();
    gameRunning=true; gameWon=false;
    lastTime=performance.now();
    requestAnimationFrame(loop);
  }

  function resize() {
    canvas.width = Math.min(window.innerWidth, 900);
    canvas.height = Math.min(window.innerHeight-8, 620);
    const sc = Math.max(canvas.width/imgMap.width, canvas.height/imgMap.height)*1.12;
    mapW = Math.floor(imgMap.width*sc);
    mapH = Math.floor(imgMap.height*sc);
  }

  function mkAnim(){ return {frame:0,timer:0,state:'idle',lastDir:0}; }

  function initEntities() {
    player = {
      x:mapW/2, y:mapH/2, vx:0,vy:0, dir:DIR.DOWN, anim:mkAnim(),
      hp:PLAYER_MAX_HP, w:FRAME_W*PLAYER_SCALE, h:FRAME_H*PLAYER_SCALE, r:18
    };
    drone = {
      x:player.x-40, y:player.y-50, dir:DIR.DOWN, anim:mkAnim(),
      w:DRONE_FW*DRONE_SCALE, h:DRONE_FH*DRONE_SCALE,
      ammo:DRONE_AMMO, reloading:false, reloadT:0, lastShot:0, target:null
    };
    zombies=[]; bullets=[];
    const base=LEVEL_Z[currentLevel]||5;
    const cnt=Math.max(3, base+(Math.random()<0.4?-1:(Math.random()<0.4?1:0)));
    for(let i=0;i<cnt;i++){
      let zx,zy,d;
      do{ zx=90+Math.random()*(mapW-180); zy=90+Math.random()*(mapH-180); d=Math.hypot(zx-player.x,zy-player.y); }
      while(d<230);
      zombies.push({
        x:zx,y:zy,dir:DIR.DOWN,anim:mkAnim(),hp:ZOMBIE_MAX_HP,
        w:FRAME_W*ZOMBIE_SCALE,h:FRAME_H*ZOMBIE_SCALE,r:17,lastHit:0,lastPHit:0
      });
    }
    updateHp();
  }

  function updateHp(){
    const pct=Math.max(0,Math.round(player.hp/PLAYER_MAX_HP*100));
    $('player-hp-bar').style.width=pct+'%';
    $('player-hp-text').textContent=pct+'%';
    const b=$('player-hp-bar');
    b.style.background = pct>55 ? 'linear-gradient(90deg,#27ae60,#2ecc71)'
      : pct>25 ? 'linear-gradient(90deg,#d35400,#e67e22)' : 'linear-gradient(90deg,#c0392b,#e74c3c)';
  }

  function updateAnim(ent, dt, moving, idleMs, walkMs) {
    const a=ent.anim, prev=a.state, pdir=a.lastDir;
    a.state = moving?'walk':'idle';
    a.lastDir = ent.dir;
    if (a.state!==prev || ent.dir!==pdir) {
      a.timer=0;
      a.frame = a.state==='idle' ? 0 : WALK_START;
    }
    const ms = a.state==='idle'?idleMs:walkMs;
    a.timer+=dt;
    if (a.timer>=ms) {
      a.timer-=ms;
      if (a.state==='idle') a.frame=(a.frame+1)%IDLE_FRAMES;
      else {
        a.frame++;
        if (a.frame>=WALK_START+WALK_FRAMES) a.frame=WALK_START;
      }
    }
  }

  // ===== LOOP =====
  function loop(now){
    if(!gameRunning) return;
    const dt=Math.min(40,now-lastTime); lastTime=now;
    update(dt, now);
    render();
    requestAnimationFrame(loop);
  }

  function update(dt, now){
    if(!player||player.hp<=0) return;

    // player move
    let mx=joystick.dx, my=joystick.dy;
    if(keys['arrowup']||keys['w']||keys['ц']) my-=1;
    if(keys['arrowdown']||keys['s']||keys['ы']) my+=1;
    if(keys['arrowleft']||keys['a']||keys['ф']) mx-=1;
    if(keys['arrowright']||keys['d']||keys['в']) mx+=1;
    const len=Math.hypot(mx,my);
    const moving=len>0.12;
    if(moving){
      mx/=len; my/=len;
      player.vx=mx*PLAYER_SPEED; player.vy=my*PLAYER_SPEED;
      if(Math.abs(mx)>Math.abs(my)*1.1) player.dir=mx>0?DIR.RIGHT:DIR.LEFT;
      else player.dir=my>0?DIR.DOWN:DIR.UP;
    } else { player.vx=0; player.vy=0; }
    player.x+=player.vx; player.y+=player.vy;
    const hw=player.w*0.3, hh=player.h*0.36;
    player.x=Math.max(hw,Math.min(mapW-hw,player.x));
    player.y=Math.max(hh,Math.min(mapH-hh,player.y));
    updateAnim(player, dt, moving, IDLE_MS, WALK_MS);

    // drone follow (lag behind + above)
    const tx = player.x - 36, ty = player.y - 55;
    drone.x += (tx - drone.x) * 0.07;
    drone.y += (ty - drone.y) * 0.07;
    // drone dir toward nearest zombie or player facing
    let nearest=null, nd=1e9;
    for(const z of zombies){
      if(z.hp<=0) continue;
      const d=Math.hypot(z.x-drone.x, z.y-drone.y);
      if(d<nd){ nd=d; nearest=z; }
    }
    drone.target = nearest;
    let dMoving = Math.hypot(player.vx,player.vy)>0.3;
    if(nearest){
      const dx=nearest.x-drone.x, dy=nearest.y-drone.y;
      if(Math.abs(dx)>Math.abs(dy)*1.05) drone.dir=dx>0?DIR.RIGHT:DIR.LEFT;
      else drone.dir=dy>0?DIR.DOWN:DIR.UP;
    } else drone.dir = player.dir;
    updateAnim(drone, dt, dMoving, DRONE_IDLE_MS, DRONE_MOVE_MS);

    // drone fire / reload
    if(drone.reloading){
      drone.reloadT -= dt;
      if(drone.reloadT<=0){ drone.reloading=false; drone.ammo=DRONE_AMMO; }
    } else if(nearest && drone.ammo>0 && now-drone.lastShot >= DRONE_FIRE_RATE){
      drone.lastShot = now;
      drone.ammo--;
      // spawn bullet with spread
      let ang = Math.atan2(nearest.y-drone.y, nearest.x-drone.x);
      ang += (Math.random()-0.5)*2*BULLET_SPREAD;
      bullets.push({
        x:drone.x, y:drone.y, vx:Math.cos(ang)*BULLET_SPEED, vy:Math.sin(ang)*BULLET_SPEED,
        ang, life:1800, hit:false
      });
      if(drone.ammo<=0){ drone.reloading=true; drone.reloadT=DRONE_RELOAD; }
    }

    // bullets
    for(const b of bullets){
      if(b.hit) continue;
      b.x+=b.vx; b.y+=b.vy; b.life-=dt;
      // hit one zombie
      for(const z of zombies){
        if(z.hp<=0) continue;
        if(Math.hypot(b.x-z.x, b.y-z.y) < z.r+8){
          z.hp = Math.max(0, z.hp - DRONE_DMG);
          b.hit=true; b.life=0;
          break;
        }
      }
    }
    bullets = bullets.filter(b => !b.hit && b.life>0);

    // zombies AI — only attack player, never each other
    for(const z of zombies){
      if(z.hp<=0) continue;
      const dx=player.x-z.x, dy=player.y-z.y, dist=Math.hypot(dx,dy);
      let zm=false;
      if(dist>5){
        const nx=dx/dist, ny=dy/dist;
        z.x+=nx*ZOMBIE_SPEED; z.y+=ny*ZOMBIE_SPEED; zm=true;
        if(Math.abs(nx)>Math.abs(ny)*1.1) z.dir=nx>0?DIR.RIGHT:DIR.LEFT;
        else z.dir=ny>0?DIR.DOWN:DIR.UP;
      }
      z.x=Math.max(28,Math.min(mapW-28,z.x));
      z.y=Math.max(36,Math.min(mapH-36,z.y));
      updateAnim(z, dt, zm, IDLE_MS, WALK_MS);

      // damage only player
      if(dist < player.r+z.r){
        if(now-z.lastHit > DAMAGE_CD){
          z.lastHit=now;
          player.hp=Math.max(0,player.hp-ZOMBIE_DAMAGE);
          updateHp();
          if(player.hp<=0){ endGame(false); return; }
        }
      }
      // player contact dmg
      if(dist < player.r+z.r-2){
        if(now-z.lastPHit>550){ z.lastPHit=now; z.hp=Math.max(0,z.hp-12); }
      }
    }

    if(zombies.every(z=>z.hp<=0) && !gameWon){
      gameWon=true;
      if(currentLevel>=maxUnlocked && currentLevel<10){
        maxUnlocked=currentLevel+1;
        localStorage.setItem('boi_awe_max',String(maxUnlocked));
      }
      setTimeout(()=>endGame(true),350);
    }

    camX=player.x-canvas.width/2; camY=player.y-canvas.height/2;
    camX=Math.max(0,Math.min(mapW-canvas.width,camX));
    camY=Math.max(0,Math.min(mapH-canvas.height,camY));
  }

  function endGame(won){
    gameRunning=false;
    $('game-over').classList.remove('hidden');
    if(won){
      $('game-over-title').textContent='ПОБЕДА';
      $('game-over-msg').textContent=`Уровень ${currentLevel} пройден!`;
      if(currentLevel<10){ currentLevel++; localStorage.setItem('boi_awe_level',String(currentLevel)); }
    } else {
      $('game-over-title').textContent='ПОРАЖЕНИЕ';
      $('game-over-msg').textContent='Зомби одолели тебя...';
    }
  }

  // ===== RENDER =====
  function render(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    ctx.translate(-camX,-camY);
    ctx.drawImage(imgMap,0,0,mapW,mapH);

    // zombies
    const zs = zombies.filter(z=>z.hp>0).sort((a,b)=>a.y-b.y);
    for(const z of zs){
      drawSpr(imgZ, z.dir, z.anim.frame, FRAME_W, FRAME_H, z.x, z.y, z.w, z.h);
      drawBar(z.x, z.y-z.h*0.48, z.w*0.6, z.hp/ZOMBIE_MAX_HP);
    }

    // player
    drawSpr(imgP, player.dir, player.anim.frame, FRAME_W, FRAME_H, player.x, player.y, player.w, player.h);

    // bullets (rotated)
    for(const b of bullets){
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.ang);
      const bw=36, bh=16;
      ctx.drawImage(imgB, -bw*0.3, -bh/2, bw, bh);
      ctx.restore();
    }

    // drone
    drawSpr(imgD, drone.dir, drone.anim.frame, DRONE_FW, DRONE_FH, drone.x, drone.y, drone.w, drone.h);
    // dmg text
    ctx.font='11px sans-serif'; ctx.fillStyle='#e8a060'; ctx.textAlign='center';
    ctx.fillText('DMG '+DRONE_DMG, drone.x, drone.y - drone.h*0.55);
    // reload spiral
    if(drone.reloading){
      const t = 1 - drone.reloadT/DRONE_RELOAD;
      ctx.save();
      ctx.translate(drone.x, drone.y - drone.h*0.7);
      ctx.rotate(t * Math.PI * 6);
      ctx.strokeStyle='#c07040'; ctx.lineWidth=2;
      ctx.beginPath();
      for(let i=0;i<18;i++){
        const a=i/18*Math.PI*2, r=6+i*0.35;
        ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);
      }
      ctx.stroke();
      ctx.restore();
      // ammo empty indicator
      ctx.fillStyle='#a05030'; ctx.font='10px sans-serif';
      ctx.fillText('RELOAD', drone.x, drone.y - drone.h*0.85);
    } else {
      ctx.fillStyle='#708060'; ctx.font='10px sans-serif'; ctx.textAlign='center';
      ctx.fillText(drone.ammo+'/'+DRONE_AMMO, drone.x, drone.y + drone.h*0.55);
    }

    ctx.restore();
  }

  function drawSpr(img, dir, frame, fw, fh, x, y, w, h){
    const sx = Math.floor(frame)*fw, sy = dir*fh;
    ctx.drawImage(img, sx, sy, fw, fh, Math.round(x-w/2), Math.round(y-h/2), w, h);
  }
  function drawBar(x,y,w,r){
    ctx.fillStyle='rgba(0,0,0,.55)'; ctx.fillRect(x-w/2-1,y-1,w+2,6);
    ctx.fillStyle=r>0.45?'#2ecc71':(r>0.2?'#e67e22':'#e74c3c');
    ctx.fillRect(x-w/2,y,w*Math.max(0,r),5);
  }

  // joystick + keys (same as before)
  function setupJoystick(){
    const base=$('joystick-base'), knob=$('joystick-knob'), maxR=32;
    function pos(e){
      const r=base.getBoundingClientRect(), t=e.touches?e.touches[0]:e;
      return {x:t.clientX-(r.left+r.width/2), y:t.clientY-(r.top+r.height/2)};
    }
    function start(e){ e.preventDefault(); joystick.active=true; move(e); }
    function move(e){
      if(!joystick.active) return; e.preventDefault();
      const p=pos(e); let dx=p.x,dy=p.y, d=Math.hypot(dx,dy);
      if(d>maxR){dx=dx/d*maxR;dy=dy/d*maxR;}
      knob.style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      joystick.dx=dx/maxR; joystick.dy=dy/maxR;
    }
    function end(){ joystick.active=false; joystick.dx=0; joystick.dy=0; knob.style.transform='translate(-50%,-50%)'; }
    base.addEventListener('mousedown',start); base.addEventListener('touchstart',start,{passive:false});
    window.addEventListener('mousemove',move); window.addEventListener('touchmove',move,{passive:false});
    window.addEventListener('mouseup',end); window.addEventListener('touchend',end);
  }
  function setupKeyboard(){
    window.addEventListener('keydown',e=>{ keys[e.key.toLowerCase()]=true; if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault(); });
    window.addEventListener('keyup',e=>{ keys[e.key.toLowerCase()]=false; });
  }
  window.addEventListener('resize',()=>{ if(gameRunning) resize(); });

  init();
})();
