/* ============================================================
   ИЛЬЯ: ОГОНЬ И ЛЁД — файтинг в духе 16-битных консолей
   Логика боя, ИИ противника, раунды, HUD и главный цикл.
   ============================================================ */
(function () {
  'use strict';
  const FF = window.FF;
  const V = FF.view, W = V.W, H = V.H, GROUND = V.GROUND;
  const ATTACKS = FF.ATTACKS, Sound = FF.Sound, Arena = FF.Arena;
  const px = FF.px, drawText = FF.drawText;

  const STAGE_MIN = 56, STAGE_MAX = 424;
  const GRAV = 2000, JUMP_V = -650, WALK_F = 158, WALK_B = 128, AIR_SPD = 142;
  const ROUND_TIME = 60, WINS_NEEDED = 2;
  const MOVE_CD = 0.0;

  // ---------- утилиты ----------
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sgn = (v) => v > 0 ? 1 : v < 0 ? -1 : 0;
  function easeOut(k) { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); }
  function rectsOverlap(a, b) { return a.x0 < b.x1 && a.x1 > b.x0 && a.yTop < b.yBot && a.yBot > b.yTop; }

  // ---------- ввод с клавиатуры ----------
  const KEYMAP = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyW: 'jump', ArrowUp: 'jump', KeyS: 'crouch', ArrowDown: 'crouch',
    KeyJ: 'punch', KeyK: 'kick', KeyL: 'fireball', KeyU: 'teleport', KeyI: 'ult', Space: 'block'
  };
  const btn = { left: false, right: false, jump: false, crouch: false, punch: false, kick: false, fireball: false, teleport: false, ult: false, block: false };
  let prevBtn = { left: false, right: false, jump: false, crouch: false, punch: false, kick: false, fireball: false, teleport: false, ult: false, block: false };

  // ---------- состояние игры ----------
  const G = {
    phase: 'title', phaseT: 0, t: 0,
    round: 1, winsP: 0, winsE: 0, timer: ROUND_TIME,
    shake: 0, hitstop: 0, flash: 0, flashCol: '#ffffff', slowT: 0, slowReal: 0,
    paused: false, roundWinner: null, matchWinner: null, perfect: false, koByTime: false,
    player: null, enemy: null, projectiles: [], fx: [], ai: null, aiFrozen: false,
    stats: { punches: 0, maxCombo: 0 }
  };

  function makeFighter(id, x, facing) {
    return {
      id, name: id === 'ilya' ? 'ИЛЬЯ' : 'КРИО', isPlayer: id === 'ilya',
      x, y: GROUND, vx: 0, vy: 0, facing, onGround: true,
      hp: 100, maxHp: 100, hpShown: 100,
      state: 'idle', stateT: 0, animT: Math.random() * 10, attack: null,
      hurtT: 0, crouchHold: false, blockStun: 0, flash: 0, invuln: 0, hidden: false,
      cd: { fire: 0, tele: 0, ult: 0, ice: 0, fp: 0 },
      teleDone: false, isCrouchAtk: false, hitsLanded: 0
    };
  }
  G.player = makeFighter('ilya', 168, 1);
  G.enemy = makeFighter('krio', 312, -1);

  function resetFighter(f, x, facing) {
    f.x = x; f.y = GROUND; f.vx = 0; f.vy = 0; f.facing = facing; f.onGround = true;
    f.hp = f.maxHp; f.hpShown = f.maxHp;
    f.state = 'idle'; f.stateT = 0; f.attack = null; f.hurtT = 0;
    f.crouchHold = false; f.blockStun = 0; f.flash = 0; f.invuln = 0; f.hidden = false;
    f.cd.fire = 0; f.cd.tele = 0; f.cd.ult = 0; f.cd.ice = 0; f.cd.fp = 0;
    f.teleDone = false; f.isCrouchAtk = false; f.hitsLanded = 0;
  }

  // ---------- частицы и эффекты ----------
  function addFx(o) {
    if (G.fx.length > 420) G.fx.shift();
    o.life = 0;
    G.fx.push(o);
  }
  function spawnSparks(x, y, n, cols, opt) {
    opt = opt || {};
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(opt.spMin || 60, opt.spMax || 260);
      addFx({
        type: 'spark', x, y, vx: Math.cos(a) * sp + (opt.vx || 0), vy: Math.sin(a) * sp - (opt.up || 40),
        max: rnd(0.22, 0.5), size: Math.random() < 0.35 ? 3 : 2, col: cols[Math.floor(Math.random() * cols.length)],
        grav: opt.grav != null ? opt.grav : 420, drag: 2.2
      });
    }
  }
  function spawnEmbers(x, y, n, cols, opt) {
    opt = opt || {};
    for (let i = 0; i < n; i++) {
      addFx({
        type: 'spark', x: x + rnd(-8, 8), y: y + rnd(-8, 8), vx: rnd(-50, 50) + (opt.vx || 0), vy: rnd(-120, -30),
        max: rnd(0.4, 0.9), size: Math.random() < 0.3 ? 2 : 1, col: cols[Math.floor(Math.random() * cols.length)], grav: -60, drag: 1.2
      });
    }
  }
  function spawnRing(x, y, col, maxR, dur, thick) {
    addFx({ type: 'ring', x, y, col, r0: thick || 8, r1: maxR, max: dur || 0.35 });
  }
  function spawnFlash(x, y, r, col, dur) {
    addFx({ type: 'flash', x, y, r, col, max: dur || 0.14 });
  }
  const HIT_COLS = ['#ffffff', '#fff3b0', '#ffd23f', '#ff8a1f'];
  const GUARD_COLS = ['#ffffff', '#b8f0ff', '#5fc8ff', '#2f7bff'];
  function spawnHitSparks(x, y, fx, heavy) {
    spawnFlash(x, y, heavy ? 17 : 12, fx === 'ice' ? '#9fe8ff' : '#ffd23f', 0.12);
    spawnSparks(x, y, heavy ? 20 : 11, fx === 'ice' ? GUARD_COLS : HIT_COLS, { spMax: heavy ? 330 : 230 });
    spawnRing(x, y, fx === 'ice' ? '#9fe8ff' : '#ffd23f', heavy ? 34 : 22, 0.26, 6);
    if (fx === 'ice') spawnSparks(x, y, 10, ['#ffffff', '#c8f4ff', '#7fdcff'], { spMax: 200, grav: 500 });
    if (fx === 'fire' || fx === 'wave') spawnEmbers(x, y, heavy ? 12 : 6, ['#ffd23f', '#ff8a1f', '#ff4b2b']);
  }
  function addGuardSparks(x, y) {
    spawnFlash(x, y, 11, '#9fe8ff', 0.1);
    spawnSparks(x, y, 9, GUARD_COLS, { spMax: 210, up: 10 });
    spawnRing(x, y, '#b8f0ff', 20, 0.2, 6);
  }
  function spawnBigBurst(x, y) {
    spawnFlash(x, y, 34, '#ffd23f', 0.22);
    spawnRing(x, y, '#ffffff', 70, 0.45, 14);
    spawnSparks(x, y, 26, HIT_COLS, { spMax: 380 });
    spawnEmbers(x, y, 14, ['#ffd23f', '#ff8a1f', '#ff4b2b']);
  }

  // ---------- хитбоксы ----------
  function hurtbox(f) {
    let h = 64, w = 15;
    if (f.state === 'crouch') h = 46;
    else if (f.state === 'block' && f.crouchHold) h = 46;
    else if (f.state === 'attack' && f.attack && (f.attack.kind === 'sweep' || (f.attack.kind === 'ult' && f.stateT < ATTACKS.ult.windup))) h = 50;
    else if (f.state === 'ko') { h = 20; w = 30; }
    return { x0: f.x - w, x1: f.x + w, yTop: f.y - h, yBot: f.y + 2 };
  }
  function attackBox(f) {
    const A = ATTACKS[f.attack.kind];
    const r1 = A.reach1, r0 = A.reach0;
    const x0 = f.x + (f.facing > 0 ? r0 : -r1);
    const x1 = f.x + (f.facing > 0 ? r1 : -r0);
    return { x0, x1, yTop: f.y - A.top, yBot: f.y - A.bottom };
  }

  // ---------- применение урона ----------
  function applyHit(atk, def, info) {
    if (G.phase !== 'fight') return 'none';
    if (!info || !info.dir || def.state === 'ko' || def.invuln > 0) return 'none';
    const dir = info.dir;
    const front = dir * def.facing < 0;
    const blocking = def.state === 'block' && front && !info.unblockable;
    const low = def.state === 'block' && def.crouchHold;
    const cx = info.cx != null ? info.cx : def.x - dir * 8;
    const cy = info.cy != null ? info.cy : def.y - (def.state === 'crouch' || low ? 30 : 46);

    if (blocking) {
      const chip = Math.max(0, info.chip || 0);
      def.hp = Math.max(0, def.hp - chip);
      def.x = clamp(def.x + dir * (info.heavy ? 15 : 8), STAGE_MIN, STAGE_MAX);
      def.blockStun = 0.14;
      addGuardSparks(cx + dir * 5, cy);
      Sound.block();
      G.shake = Math.max(G.shake, info.heavy ? 3 : 1.5);
      if (def.hp <= 0) startKO(def, dir, info);
      return 'block';
    }

    def.hp = Math.max(0, def.hp - info.dmg);
    def.state = 'hurt'; def.stateT = 0; def.attack = null; def.crouchHold = false;
    def.hurtT = info.stun || 0.3;
    def.flash = 0.12;
    def.vx = dir * (info.kb || 100);
    if (info.launch) { def.vy = info.launch; def.onGround = false; }
    def.facing = -dir;
    G.hitstop = Math.max(G.hitstop, info.heavy ? 0.085 : 0.05);
    G.shake = Math.max(G.shake, info.heavy ? 6 : 2.5);
    spawnHitSparks(cx, cy, info.fx, info.heavy);
    if (info.fx === 'ice') Sound.iceHit();
    else if (info.fx === 'fire' || info.fx === 'wave') Sound.fireHit();
    else Sound.hit(info.heavy);
    if (info.fx === 'wave') { G.flash = Math.max(G.flash, 0.13); G.flashCol = '#ffd23f'; }
    else if (info.fx) G.flash = Math.max(G.flash, 0.07);
    atk.hitsLanded = (atk.hitsLanded || 0) + 1;

    if (def.hp <= 0) startKO(def, dir, info);
    return 'hit';
  }

  function startKO(loser, dir, info) {
    loser.hp = 0;
    loser.state = 'ko'; loser.stateT = 0; loser.attack = null; loser.hurtT = 0;
    loser.vx = dir * Math.max(190, (info && info.kb ? info.kb : 150) * 1.5);
    loser.vy = info && info.launch ? -300 : -250;
    loser.onGround = false;
    loser.facing = -dir;
    const winner = loser.isPlayer ? G.enemy : G.player;
    G.phase = 'ko'; G.phaseT = 0;
    G.roundWinner = loser.isPlayer ? 'e' : 'p';
    G.koByTime = false;
    G.perfect = winner.hp >= winner.maxHp;
    G.slowT = 0.8;
    G.flash = 0.1; G.flashCol = '#ffffff';
    G.shake = 10;
    Sound.ko();
    spawnBigBurst(loser.x, loser.y - 40);
  }

  // ---------- запуск приёмов ----------
  function startTeleport(f) {
    if (f.cd.tele > 0 || !f.onGround) return false;
    f.cd.tele = 1.5;
    f.state = 'teleport'; f.stateT = 0; f.attack = null; f.vx = 0; f.teleDone = false;
    f.invuln = 0.34;
    Sound.teleport();
    Sound.whoosh(false);
    spawnRing(f.x, f.y - 40, '#ffd23f', 38, 0.28, 10);
    spawnSparks(f.x, f.y - 40, 14, HIT_COLS, { spMax: 240 });
    return true;
  }

  function startAttack(f, kind) {
    const A = ATTACKS[kind];
    if (!A) return false;
    const grounded = f.onGround;
    if (!grounded && kind !== 'kick' && kind !== 'punch') return false;
    if (kind === 'firepunch' && f.cd.fp > 0) return false;
    if (kind === 'fireball' && f.cd.fire > 0) return false;
    if (kind === 'iceball' && f.cd.ice > 0) return false;
    if (kind === 'ult' && f.cd.ult > 0) return false;
    f.state = 'attack'; f.stateT = 0;
    f.attack = { kind, hitDone: false, spawned: false };
    if (grounded) f.vx = 0;
    if (kind === 'firepunch') { f.cd.fp = A.cd; Sound.whoosh(true); }
    else if (kind === 'punch' || kind === 'kick' || kind === 'sweep') Sound.whoosh(kind === 'kick');
    if (kind === 'fireball') { f.cd.fire = A.cd; }
    if (kind === 'iceball') { f.cd.ice = A.cd; }
    if (kind === 'ult') {
      f.cd.ult = A.cd;
      Sound.ultCharge();
      spawnRing(f.x, f.y - 36, '#ff8a1f', 46, 0.5, 10);
    }
    return true;
  }

  // ---------- физика ----------
  function physics(f, dt) {
    if (!f.onGround) {
      f.vy += GRAV * dt;
      if (f.vy > 1300) f.vy = 1300;
      f.y += f.vy * dt;
      f.x = clamp(f.x + f.vx * dt, STAGE_MIN, STAGE_MAX);
      if (f.state === 'hurt') f.vx *= Math.pow(0.5, dt);
      if (f.y >= GROUND) {
        f.y = GROUND; f.vy = 0; f.onGround = true;
        if (f.state === 'jump' || f.state === 'air') { f.state = 'idle'; f.stateT = 0; f.vx = 0; }
        if (f.state !== 'ko' && f.state !== 'victory') {
          spawnSparks(f.x, GROUND - 2, 6, ['#8a80a8', '#6b6385'], { spMax: 70, up: 8, grav: 260 });
        }
      }
    } else if (f.state === 'hurt' || f.state === 'ko') {
      f.x = clamp(f.x + f.vx * dt, STAGE_MIN, STAGE_MAX);
      f.vx *= Math.pow(f.state === 'ko' ? 0.0006 : 0.0009, dt);
    }
  }

  // ---------- обновление атаки ----------
  function updateAttack(f, opp, dt) {
    const a = f.attack;
    if (!a) { f.state = 'idle'; return; }
    const kind = a.kind;
    if (kind === 'fireball' || kind === 'iceball') {
      const A = ATTACKS[kind];
      if (!a.spawned && f.stateT >= A.cast) {
        a.spawned = true;
        const dirX = f.x + f.facing * 34, y = f.y - 46;
        if (kind === 'fireball') {
          G.projectiles.push({ kind: 'fire', owner: f, x: dirX, y, vx: f.facing * 310, w: 18, h: 18, t: 0, dead: false, dmg: 11, chip: 2, kb: 190, stun: 0.34, heavy: false, fx: 'fire' });
          Sound.fire();
          spawnEmbers(dirX, y, 8, ['#ffd23f', '#ff8a1f', '#ff4b2b'], { vx: f.facing * 100 });
          spawnFlash(dirX, y, 12, '#ffd23f', 0.12);
        } else {
          G.projectiles.push({ kind: 'ice', owner: f, x: dirX, y, vx: f.facing * 270, w: 16, h: 18, t: 0, dead: false, dmg: 10, chip: 1, kb: 170, stun: 0.32, heavy: false, fx: 'ice' });
          Sound.ice();
          spawnSparks(dirX, y, 8, GUARD_COLS, { spMax: 150, vx: f.facing * 60 });
        }
      }
    } else if (kind === 'ult') {
      const A = ATTACKS.ult;
      if (!a.spawned && f.stateT >= A.windup) {
        a.spawned = true;
        G.projectiles.push({ kind: 'wave', owner: f, x: f.x + f.facing * 44, y: f.y - 48, vx: f.facing * 235, w: 34, h: 94, t: 0, dead: false, dmg: 26, chip: 7, kb: 420, stun: 0.6, heavy: true, fx: 'wave', launch: -300 });
        Sound.ultFire();
        G.shake = 9; G.flash = 0.15; G.flashCol = '#ffd23f';
        spawnRing(f.x + f.facing * 34, f.y - 46, '#ffd23f', 62, 0.4, 14);
        spawnRing(f.x + f.facing * 34, f.y - 46, '#ffffff', 38, 0.28, 8);
        spawnSparks(f.x + f.facing * 40, f.y - 48, 24, HIT_COLS, { spMax: 380, vx: f.facing * 180 });
        spawnEmbers(f.x + f.facing * 36, f.y - 30, 16, ['#ffd23f', '#ff8a1f', '#ff4b2b'], { vx: f.facing * 140 });
      }
    } else {
      const A = ATTACKS[kind];
      if (kind === 'firepunch' && f.stateT < 0.34) {
        f.x = clamp(f.x + f.facing * 95 * dt, STAGE_MIN, STAGE_MAX);
        if (Math.random() < dt * 90) spawnEmbers(f.x + f.facing * 30, f.y - rnd(20, 58), 1, ['#ffd23f', '#ff8a1f', '#ff4b2b']);
      }
      if (!a.hitDone && f.stateT >= A.hit0 && f.stateT <= A.hit1 + 0.012) {
        if (opp && opp.state !== 'ko' && opp.invuln <= 0) {
          const hb = attackBox(f), tb = hurtbox(opp);
          if (rectsOverlap(hb, tb)) {
            a.hitDone = true;
            applyHit(f, opp, {
              dir: f.facing, dmg: A.dmg, chip: A.chip, kb: A.kb, stun: A.stun, heavy: A.heavy,
              fx: kind === 'firepunch' ? 'fire' : null, launch: A.launch || 0,
              cx: f.x + f.facing * Math.min(A.reach1 - 4, Math.abs(opp.x - f.x) + 8),
              cy: opp.y - (kind === 'sweep' ? 12 : opp.state === 'crouch' ? 30 : 44)
            });
          }
        }
      }
    }
    if (f.stateT >= ATTACKS[kind].dur) {
      f.state = f.onGround ? 'idle' : 'jump';
      f.stateT = 0; f.attack = null;
    }
  }

  // ---------- обновление бойца ----------
  // ctl = { left, right, crouch, block, press: { punch, kick, firepunch, fireball, teleport, ult, jump } }
  function updateFighter(f, opp, dt, ctl) {
    f.animT += dt;
    f.stateT += dt;
    for (const k in f.cd) if (f.cd[k] > 0) f.cd[k] = Math.max(0, f.cd[k] - dt);
    if (f.flash > 0) f.flash = Math.max(0, f.flash - dt);
    if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
    if (f.blockStun > 0) f.blockStun = Math.max(0, f.blockStun - dt);
    const grounded = f.onGround;
    const press = ctl.press || {};

    if (f.state === 'ko' || f.state === 'victory') {
      if (f.state === 'ko' && f.stateT > 1.2) f.flash = 0;
      physics(f, dt);
      return;
    }

    if (f.state === 'hurt') {
      if (f.stateT >= f.hurtT && f.hp > 0) { f.state = f.onGround ? 'idle' : 'jump'; f.stateT = 0; }
      physics(f, dt);
      return;
    }

    if (f.state === 'teleport') {
      const A = { vanish: 0.17, appear: 0.24 };
      if (!f.teleDone) {
        f.hidden = true;
        if (Math.random() < dt * 80) spawnEmbers(f.x, f.y - 40, 1, ['#ffd23f', '#ff8a1f', '#ff4b2b']);
        if (f.stateT >= A.vanish) {
          let tx = opp.x - opp.facing * 58; // за спиной противника
          tx = clamp(tx, STAGE_MIN + 4, STAGE_MAX - 4);
          spawnRing(f.x, f.y - 40, '#ffd23f', 40, 0.3, 10);
          spawnSparks(f.x, f.y - 40, 16, HIT_COLS, { spMax: 260 });
          f.x = tx;
          f.facing = opp.x >= f.x ? 1 : -1;
          f.hidden = false; f.teleDone = true;
          spawnRing(f.x, f.y - 40, '#ff8a1f', 46, 0.34, 10);
          spawnSparks(f.x, f.y - 40, 18, HIT_COLS, { spMax: 260 });
          spawnEmbers(f.x, f.y - 40, 10, ['#ffd23f', '#ff8a1f', '#ff4b2b']);
        }
      }
      if (f.teleDone && f.stateT >= A.vanish + A.appear) { f.state = 'idle'; f.stateT = 0; f.hidden = false; }
      return;
    }

    if (f.state === 'attack') { updateAttack(f, opp, dt); physics(f, dt); return; }

    if (grounded) {
      // ---- блок: в блоке боец не разворачивается, поэтому удар в спину его пробивает ----
      if (ctl.block) {
        if (f.state !== 'block') { f.state = 'block'; f.stateT = 0; }
        f.crouchHold = !!ctl.crouch;
        f.vx = 0;
        return;
      }
      if (f.state === 'block') { f.state = 'idle'; f.stateT = 0; }
      if (opp) f.facing = opp.x >= f.x ? 1 : -1;
      const castKind = f.id === 'ilya' ? 'fireball' : 'iceball';

      // ---- присед ----
      if (ctl.crouch) {
        if (f.state !== 'crouch') { f.state = 'crouch'; f.stateT = 0; }
        f.vx = 0;
        if (press.kick) { if (startAttack(f, 'sweep')) return; }
        else if (press.punch) { if (startAttack(f, 'punch')) return; }
        else if (press.fireball) { if (startAttack(f, castKind)) return; }
        return;
      }
      if (f.state === 'crouch') { f.state = 'idle'; f.stateT = 0; }

      // ---- спецприёмы и удары ----
      if (press.ult && startAttack(f, 'ult')) return;
      if (press.fireball && startAttack(f, castKind)) return;
      if (press.teleport && startTeleport(f)) return;
      if (press.firepunch && startAttack(f, 'firepunch')) return;
      if (press.kick && startAttack(f, 'kick')) return;
      if (press.punch && startAttack(f, 'punch')) return;

      // ---- прыжок ----
      if (press.jump) {
        f.vy = JUMP_V; f.onGround = false; f.state = 'jump'; f.stateT = 0; f.vx = 0;
        f.y -= 1;
        Sound.jump();
        spawnSparks(f.x, f.y - 2, 5, ['#8a80a8', '#5a5175'], { spMax: 60, up: 10, grav: 200 });
        return;
      }

      // ---- ходьба ----
      const dir = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0);
      if (dir !== 0) {
        f.vx = dir * (dir === f.facing ? WALK_F : WALK_B);
        if (f.state !== 'walk') { f.state = 'walk'; f.stateT = 0; }
      } else {
        f.vx = 0;
        if (f.state !== 'idle') { f.state = 'idle'; f.stateT = 0; }
      }
      f.x = clamp(f.x + f.vx * dt, STAGE_MIN, STAGE_MAX);
    } else {
      // ---- в воздухе ----
      f.state = 'jump';
      const dir = (ctl.right ? 1 : 0) - (ctl.left ? 1 : 0);
      if (dir) f.vx = lerp(f.vx, dir * AIR_SPD, Math.min(1, dt * 6));
      if (press.kick) { if (startAttack(f, 'kick')) { physics(f, dt); return; } }
      if (press.punch) { if (startAttack(f, 'punch')) { physics(f, dt); return; } }
      physics(f, dt);
    }
  }

  // ---------- снаряды ----------
  function updateProjectiles(dt) {
    for (const pr of G.projectiles) {
      if (pr.dead) continue;
      pr.t += dt;
      pr.x += pr.vx * dt;
      const dir = sgn(pr.vx) || 1;
      if (pr.kind === 'wave') {
        if (Math.random() < dt * 80) spawnEmbers(pr.x - dir * rnd(0, 26), GROUND - rnd(6, 96), 1, ['#ffd23f', '#ff8a1f', '#ff4b2b'], { vx: -dir * 60 });
        if (pr.t < 0.7) G.shake = Math.max(G.shake, 2.4);
      } else if (pr.kind === 'fire') {
        if (Math.random() < dt * 60) addFx({ type: 'spark', x: pr.x - dir * 10, y: pr.y + rnd(-5, 5), vx: rnd(-25, 25) - pr.vx * 0.12, vy: rnd(-40, 5), max: rnd(0.22, 0.45), size: 2, col: Math.random() < 0.5 ? '#ffd23f' : '#ff8a1f', grav: -40, drag: 1.5 });
      } else if (pr.kind === 'ice') {
        if (Math.random() < dt * 55) addFx({ type: 'spark', x: pr.x - dir * 10, y: pr.y + rnd(-6, 6), vx: rnd(-20, 20) - pr.vx * 0.08, vy: rnd(-30, 20), max: rnd(0.18, 0.36), size: 1, col: Math.random() < 0.5 ? '#c8f4ff' : '#5fc8ff', grav: 50, drag: 1 });
      }
      if (pr.x < -50 || pr.x > W + 50) { pr.dead = true; continue; }

      // столкновение снарядов
      for (const o of G.projectiles) {
        if (o === pr || o.dead || o.owner === pr.owner) continue;
        if (Math.abs(o.x - pr.x) < (o.w + pr.w) * 0.45 && Math.abs(o.y - pr.y) < (o.h + pr.h) * 0.4) {
          if (pr.kind === 'wave') { o.dead = true; spawnSparks(o.x, o.y, 10, GUARD_COLS, { spMax: 200 }); }
          else if (o.kind === 'wave') { pr.dead = true; spawnSparks(pr.x, pr.y, 10, HIT_COLS, { spMax: 200 }); }
          else {
            pr.dead = true; o.dead = true;
            const mx = (pr.x + o.x) / 2, my = (pr.y + o.y) / 2;
            spawnFlash(mx, my, 20, '#ffffff', 0.15);
            spawnSparks(mx, my, 18, ['#ffffff', '#ffd23f', '#9fe8ff', '#ff8a1f'], { spMax: 250 });
            spawnRing(mx, my, '#ffffff', 32, 0.3, 8);
            G.shake = Math.max(G.shake, 3.5);
            Sound.block();
          }
          break;
        }
      }
      if (pr.dead) continue;

      // попадание в противника
      const def = pr.owner === G.player ? G.enemy : G.player;
      if (def.state !== 'ko' && def.invuln <= 0) {
        const hb = { x0: pr.x - pr.w / 2, x1: pr.x + pr.w / 2, yTop: pr.y - pr.h / 2, yBot: pr.y + pr.h / 2 };
        const tb = hurtbox(def);
        if (rectsOverlap(hb, tb)) {
          const res = applyHit(pr.owner, def, {
            dir, dmg: pr.dmg, chip: pr.chip, kb: pr.kb, stun: pr.stun, heavy: pr.heavy, fx: pr.fx, launch: pr.launch || 0,
            cx: pr.x - dir * 4, cy: clamp(pr.y, tb.yTop + 10, tb.yBot - 10)
          });
          if (res !== 'none') {
            pr.dead = true;
            if (pr.kind === 'wave') {
              spawnFlash(pr.x, pr.y, 32, '#ffd23f', 0.18);
              spawnRing(pr.x, pr.y, '#ff8a1f', 60, 0.36, 12);
              spawnEmbers(pr.x, pr.y, 18, ['#ffd23f', '#ff8a1f', '#ff4b2b']);
            }
          }
        }
      }
    }
    if (G.projectiles.length) G.projectiles = G.projectiles.filter(p => !p.dead);
  }

  // ============================================================
  //  УПРАВЛЕНИЕ ИГРОКОМ И ИИ ПРОТИВНИКА
  // ============================================================
  let prev = { left: false, right: false, jump: false, crouch: false, punch: false, kick: false, fireball: false, teleport: false, ult: false, block: false };

  function playerCtl() {
    const press = {
      punch: btn.punch && !prev.punch,
      kick: btn.kick && !prev.kick,
      fireball: btn.fireball && !prev.fireball,
      teleport: btn.teleport && !prev.teleport,
      ult: btn.ult && !prev.ult,
      jump: btn.jump && !prev.jump,
      firepunch: false
    };
    // J вместе с D (вперёд) — огненный удар
    if (press.punch && btn.right) { press.firepunch = true; press.punch = false; }
    return { left: btn.left, right: btn.right, crouch: btn.crouch, block: btn.block, press };
  }

  function makeAI() {
    return {
      think: 0.4, moveDir: 0, moveT: 0, guardT: 0, guardPending: 0, guardDelay: 0, guardCd: 0.4,
      attackCd: 0.7, airAtk: false, reactProj: null, reactAtk: null,
      press: { punch: false, kick: false, firepunch: false, fireball: false, teleport: false, ult: false, jump: false }
    };
  }
  G.ai = makeAI();

  const AI_GUARD_MELEE = 0.45;   // шанс поставить блок от удара
  const AI_GUARD_PROJ = 0.6;     // шанс заблокировать огненный шар
  const AI_GUARD_WAVE = 0.8;     // шанс заблокировать ультимейт

  function aiUpdate(f, opp, dt) {
    const ai = G.ai;
    const p = ai.press;
    p.punch = p.kick = p.fireball = p.jump = false;

    ai.guardCd = Math.max(0, ai.guardCd - dt);
    ai.guardT = Math.max(0, ai.guardT - dt);
    ai.attackCd = Math.max(0, ai.attackCd - dt);
    ai.moveT = Math.max(0, ai.moveT - dt);
    if (ai.moveT <= 0) { ai.moveDir = 0; ai.airAtk = false; }
    ai.think -= dt;

    // отложенная реакция блока (чтобы ИИ не читал удар мгновенно)
    if (ai.guardDelay > 0) {
      ai.guardDelay -= dt;
      if (ai.guardDelay <= 0) { ai.guardT = Math.max(ai.guardT, ai.guardPending); ai.guardPending = 0; }
    }

    if (!f.onGround || f.state === 'ko' || f.state === 'victory' || f.state === 'hurt' || f.state === 'teleport') {
      // в воздухе — только воздушная атака при сближении
      if (ai.airAtk && !f.onGround && f.vy > -80 && Math.abs(opp.x - f.x) < 78) { p.kick = true; ai.airAtk = false; }
      return { left: ai.moveDir < 0, right: ai.moveDir > 0, crouch: false, block: false, press: p };
    }

    const dx = opp.x - f.x, ad = Math.abs(dx), dir = sgn(dx) || 1;
    const busy = f.state === 'attack';

    // ---- реакция на снаряды и огненную волну ----
    if (!busy && ai.guardCd <= 0) {
      for (const pr of G.projectiles) {
        if (pr.owner !== opp || pr.dead) continue;
        const prDir = sgn(pr.vx) || 1;
        const dist = (f.x - pr.x) * prDir;
        const range = pr.kind === 'wave' ? 250 : 185;
        if (dist > 0 && dist < range) {
          ai.guardCd = pr.kind === 'wave' ? 1.4 : 0.7;
          const chance = pr.kind === 'wave' ? AI_GUARD_WAVE : AI_GUARD_PROJ;
          if (Math.random() < chance) {
            const t = dist / Math.max(120, Math.abs(pr.vx)) + 0.24;
            ai.guardDelay = Math.max(ai.guardDelay, 0.1);
            ai.guardPending = Math.max(ai.guardPending, t);
          } else if (pr.kind !== 'wave' && Math.random() < 0.3) {
            // попытка перепрыгнуть огненный шар
            p.jump = true; ai.moveDir = -dir; ai.moveT = 0.3;
          }
          break;
        }
      }
    }

    // ---- реакция на ближнюю атаку ----
    if (!busy && opp.state === 'attack' && opp.attack) {
      const kind = opp.attack.kind;
      const melee = kind === 'punch' || kind === 'kick' || kind === 'sweep' || kind === 'firepunch';
      const key = opp.attack;
      if (melee && key !== ai.reactAtk) {
        ai.reactAtk = key;
        const reach = kind === 'firepunch' ? 96 : kind === 'sweep' ? 84 : 82;
        if (ad < reach && ai.guardCd <= 0 && Math.random() < AI_GUARD_MELEE) {
          ai.guardCd = 0.32;
          ai.guardDelay = Math.max(ai.guardDelay, 0.115);
          ai.guardPending = Math.max(ai.guardPending, 0.4);
        }
      }
    }

    // ---- основное поведение ----
    if (ai.think <= 0 && ai.guardT <= 0 && ai.guardDelay <= 0 && !busy && ai.attackCd <= 0) {
      ai.think = rnd(0.18, 0.34);
      const r = Math.random();
      const cornered = (f.x < STAGE_MIN + 34 && dir > 0) || (f.x > STAGE_MAX - 34 && dir < 0);
      const canIce = f.cd.ice <= 0;

      if (ad < 64) {
        // ближний бой: не каждая «мысль» заканчивается ударом — бывают паузы и шаги
        if (r < 0.29) { p.punch = true; ai.attackCd = rnd(0.42, 0.72); }
        else if (r < 0.52) { p.kick = true; ai.attackCd = rnd(0.5, 0.85); }
        else if (r < 0.64 && !cornered) { ai.moveDir = -dir; ai.moveT = rnd(0.2, 0.38); }
        else if (r < 0.74 && canIce) { p.fireball = true; ai.attackCd = rnd(0.55, 0.9); }
        else if (r < 0.87) { ai.moveDir = dir; ai.moveT = rnd(0.14, 0.28); }
        else { ai.think = rnd(0.28, 0.5); }
      } else if (ad < 150) {
        if (r < 0.28) { ai.moveDir = dir; ai.moveT = rnd(0.2, 0.36); }
        else if (r < 0.44 && !cornered) { ai.moveDir = -dir; ai.moveT = rnd(0.2, 0.34); }
        else if (r < 0.68 && canIce) { p.fireball = true; ai.attackCd = rnd(0.6, 0.95); }
        else if (r < 0.8) { p.jump = true; ai.moveDir = dir; ai.moveT = 0.6; ai.airAtk = true; ai.attackCd = 0.4; }
        else if (r < 0.9) { p.jump = true; ai.moveDir = dir; ai.moveT = 0.16; ai.attackCd = rnd(0.3, 0.5); }
        else { ai.think = rnd(0.25, 0.45); }
      } else {
        if (r < 0.42 && canIce) { p.fireball = true; ai.attackCd = rnd(0.6, 0.95); }
        else if (r < 0.8) { ai.moveDir = dir; ai.moveT = rnd(0.24, 0.46); }
        else if (r < 0.9) { p.jump = true; ai.moveDir = dir; ai.moveT = 0.3; ai.airAtk = true; ai.attackCd = rnd(0.3, 0.5); }
        else { ai.think = rnd(0.25, 0.45); }
      }
    }

    // воздушная атака (если прыгнули)
    if (ai.airAtk && f.vy > -80 && ad < 80) { p.kick = true; ai.airAtk = false; }

    return { left: ai.moveDir < 0, right: ai.moveDir > 0, crouch: false, block: ai.guardT > 0, press: p };
  }

  // ============================================================
  //  РАУНДЫ, ТАЙМЕР И ХОД МАТЧА
  // ============================================================
  const EMPTY_CTL = { left: false, right: false, crouch: false, block: false, press: {} };

  function prevUpdate() {
    prev.left = btn.left; prev.right = btn.right; prev.jump = btn.jump; prev.crouch = btn.crouch;
    prev.punch = btn.punch; prev.kick = btn.kick; prev.fireball = btn.fireball;
    prev.teleport = btn.teleport; prev.ult = btn.ult; prev.block = btn.block;
  }

  function idleAnim(dt) {
    G.player.animT += dt; G.enemy.animT += dt;
  }

  function startRound() {
    resetFighter(G.player, 168, 1);
    resetFighter(G.enemy, 312, -1);
    G.projectiles = []; G.fx = [];
    G.ai = makeAI();
    G.timer = ROUND_TIME; G.roundWinner = null; G.matchWinner = null;
    G.perfect = false; G.koByTime = false; G.introSfx = false; G.awarded = false;
    G.slowT = 0; G.hitstop = 0; G.flash = 0; G.shake = 0;
    G.phase = 'intro'; G.phaseT = 0;
    prevUpdate();
    hideButton();
    Sound.ensure();
    Sound.roundStart();
  }

  function startMatch() {
    Sound.ensure();
    G.round = 1; G.winsP = 0; G.winsE = 0; G.matchWinner = null;
    G.stats = { punches: 0, maxCombo: 0 };
    Sound.startMusic();
    startRound();
  }

  function goTitle() {
    resetFighter(G.player, 168, 1);
    resetFighter(G.enemy, 312, -1);
    G.round = 1; G.winsP = 0; G.winsE = 0; G.matchWinner = null; G.roundWinner = null;
    G.projectiles = []; G.fx = [];
    G.timer = ROUND_TIME; G.phase = 'title'; G.phaseT = 0; G.paused = false;
    G.slowT = 0; G.hitstop = 0; G.flash = 0; G.shake = 0;
    Sound.stopMusic();
    showButton('START');
  }

  function matchEnd() {
    G.phase = 'matchend'; G.phaseT = 0;
    G.matchWinner = G.winsP > G.winsE ? 'p' : 'e';
    const w = G.matchWinner === 'p' ? G.player : G.enemy;
    w.state = 'victory'; w.stateT = 0; w.attack = null; w.vx = 0; w.hidden = false; w.flash = 0; w.crouchHold = false;
    G.projectiles = [];
    Sound.stopMusic();
    if (G.matchWinner === 'p') Sound.win(); else Sound.lose();
    showButton('RESTART');
  }

  function timeUp() {
    if (G.phase !== 'fight') return;
    const p = G.player, e = G.enemy;
    if (p.hp === e.hp) {
      G.phase = 'draw'; G.phaseT = 0;
      p.attack = null; e.attack = null; p.state = 'idle'; e.state = 'idle'; p.vx = 0; e.vx = 0;
      G.projectiles = [];
      return;
    }
    const loser = p.hp < e.hp ? p : e;
    const winner = loser === p ? e : p;
    G.phase = 'ko'; G.phaseT = 0;
    G.roundWinner = loser === p ? 'e' : 'p';
    G.koByTime = true; G.perfect = false; G.awarded = false;
    loser.state = 'ko'; loser.stateT = 0; loser.attack = null; loser.hurtT = 0;
    loser.vx = -loser.facing * 70; loser.vy = -160; loser.onGround = false;
    winner.attack = null;
    G.slowT = 0.5; G.projectiles = [];
    Sound.ko();
  }

  // бойцы не проходят сквозь друг друга (сквозь можно только перепрыгнуть или телепортироваться)
  function separate() {
    const p = G.player, e = G.enemy;
    if (p.state === 'ko' || e.state === 'ko' || p.state === 'teleport' || e.state === 'teleport' || p.hidden || e.hidden) return;
    const minD = 23;
    const dx = e.x - p.x, ad = Math.abs(dx);
    if (ad >= minD) return;
    const dir = dx > 0 ? 1 : dx < 0 ? -1 : (p.facing || 1);
    const push = minD - ad;
    let pMove = 0.5, eMove = 0.5;
    if (p.state === 'attack') { pMove = 0.15; eMove = 0.85; }
    if (e.state === 'attack') { eMove = 0.15; pMove = 0.85; }
    if (p.state === 'hurt') { pMove = 1; eMove = 0; }
    if (e.state === 'hurt') { eMove = 1; pMove = 0; }
    p.x = clamp(p.x - dir * push * pMove, STAGE_MIN, STAGE_MAX);
    e.x = clamp(e.x + dir * push * eMove, STAGE_MIN, STAGE_MAX);
    // если один прижат к стене — отодвигаем второго
    if (e.x - p.x < minD) {
      if (e.x > STAGE_MAX - 0.5) p.x = clamp(e.x - minD, STAGE_MIN, STAGE_MAX);
      else if (p.x < STAGE_MIN + 0.5) e.x = clamp(p.x + minD, STAGE_MIN, STAGE_MAX);
    }
  }

  function updateFight(dt) {
    G.timer -= dt;
    if (G.timer < 0) G.timer = 0;
    const pc = playerCtl();
    const ec = G.aiFrozen ? EMPTY_CTL : aiUpdate(G.enemy, G.player, dt);
    updateFighter(G.player, G.enemy, dt, pc);
    if (G.phase === 'fight') updateFighter(G.enemy, G.player, dt, ec);
    if (G.phase === 'fight') separate();
    if (G.phase === 'fight') updateProjectiles(dt);
    prevUpdate();
    if (G.phase === 'fight' && G.timer <= 0) timeUp();
  }

  function introUpdate(dt) {
    idleAnim(dt);
    if (!G.introSfx && G.phaseT >= 0.86) { G.introSfx = true; Sound.fight(); }
    if (G.phaseT >= 1.78) {
      G.phase = 'fight'; G.phaseT = 0; G.timer = ROUND_TIME;
      prevUpdate();
      if (G.enemy) G.enemy.facing = -1;
    }
  }

  function koUpdate(dt) {
    G.slowT = Math.max(0, G.slowT - dt);
    const dtW = dt * (G.slowT > 0 ? 0.35 : 1);
    updateFighter(G.player, G.enemy, dtW, EMPTY_CTL);
    updateFighter(G.enemy, G.player, dtW, EMPTY_CTL);
    updateProjectiles(dtW);
    prevUpdate();
    const w = G.roundWinner === 'p' ? G.player : G.enemy;
    if (G.phaseT >= 0.9 && w.state !== 'victory' && w.onGround && w.state !== 'ko') {
      w.state = 'victory'; w.stateT = 0; w.attack = null; w.vx = 0; w.hidden = false; w.crouchHold = false;
      spawnEmbers(w.x, w.y - 50, 16, w.id === 'ilya' ? ['#ffd23f', '#ff8a1f', '#ff4b2b'] : ['#ffffff', '#c8f4ff', '#5fc8ff']);
    }
    if (G.phaseT >= 2.15 && !G.awarded) {
      G.awarded = true;
      if (G.roundWinner === 'p') G.winsP++; else G.winsE++;
      if (G.winsP >= WINS_NEEDED || G.winsE >= WINS_NEEDED) matchEnd();
      else { G.round++; startRound(); }
    }
  }

  function drawUpdate(dt) {
    idleAnim(dt);
    updateProjectiles(dt);
    prevUpdate();
    if (G.phaseT >= 1.8) startRound();
  }

  function endUpdate(dt) {
    updateFighter(G.player, G.enemy, dt, EMPTY_CTL);
    updateFighter(G.enemy, G.player, dt, EMPTY_CTL);
    updateProjectiles(dt);
  }

  function updateFX(dt) {
    const fx = G.fx;
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.life += dt;
      if (p.life >= p.max) { fx.splice(i, 1); continue; }
      if (p.type === 'spark') {
        const dr = Math.pow(0.5, (p.drag || 1) * dt);
        p.vx *= dr; p.vy = p.vy * dr + (p.grav || 0) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    }
    if (fx.length > 0 && G.phase !== 'fight') {
      // частицы не должны копиться в паузах
    }
  }

  function update(dt) {
    G.t += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt);
    // плавно догоняющая полоска урона
    for (const f of [G.player, G.enemy]) {
      if (f.hpShown > f.hp) f.hpShown = Math.max(f.hp, f.hpShown - 42 * dt);
      else if (f.hpShown < f.hp) f.hpShown = f.hp;
    }
    Arena.update(dt);
    if (G.paused) { return; }
    if (G.hitstop > 0) { G.hitstop -= dt; updateFX(dt * 0.2); return; }
    G.phaseT += dt;
    switch (G.phase) {
      case 'title': idleAnim(dt); break;
      case 'intro': introUpdate(dt); break;
      case 'fight': updateFight(dt); break;
      case 'ko': koUpdate(dt); break;
      case 'draw': drawUpdate(dt); break;
      case 'matchend': endUpdate(dt); break;
      default: break;
    }
    updateFX(dt);
  }

  // ============================================================
  //  ОТРИСОВКА: HUD, СООБЩЕНИЯ, ЭФФЕКТЫ
  // ============================================================
  let canvas = null, ctx = null, actionBtn = null, soundBtn = null;

  function drawProjectiles() {
    for (const pr of G.projectiles) {
      const dir = sgn(pr.vx) || 1;
      if (pr.kind === 'fire') FF.drawFireball(ctx, pr.x, pr.y, dir, G.t, false);
      else if (pr.kind === 'ice') FF.drawIceball(ctx, pr.x, pr.y, dir, G.t);
      else if (pr.kind === 'wave') FF.drawWave(ctx, pr.x, GROUND - 1, dir, G.t, pr.t);
    }
  }

  function drawFX() {
    for (const p of G.fx) {
      const k = p.life / p.max;
      if (p.type === 'spark') {
        ctx.globalAlpha = k > 0.6 ? Math.max(0, (1 - k) / 0.4) : 1;
        const s = k > 0.72 ? Math.max(1, Math.round(p.size * (1 - k) / 0.28)) : p.size;
        px(ctx, p.x - s / 2, p.y - s / 2, s, s, p.col);
      } else if (p.type === 'ring') {
        ctx.globalAlpha = Math.max(0, (1 - k)) * 0.9;
        const r = p.r0 + (p.r1 - p.r0) * easeOut(k);
        const steps = Math.max(14, Math.round(r * 1.7));
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          px(ctx, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.92, 2, 2, p.col);
        }
      } else if (p.type === 'flash') {
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
        const r = p.r * (0.55 + k * 0.6);
        for (let dy = -r; dy <= r; dy++) {
          const half = r - Math.abs(dy);
          px(ctx, p.x - half, p.y + dy, half * 2, 1, p.col);
        }
        const lr = r * 1.55 + 5;
        px(ctx, p.x - lr, p.y - 1, lr * 2, 2, p.col);
        px(ctx, p.x - 1, p.y - lr * 0.8, 2, lr * 1.6, p.col);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawBarFrame(x, y, w, h) {
    px(ctx, x, y, w, h, '#0b0712');
    px(ctx, x + 1, y + 1, w - 2, h - 2, '#c9912a');
    px(ctx, x + 1, y + 1, w - 2, 1, '#f0c75e');
    px(ctx, x + 2, y + 2, w - 4, h - 4, '#140d1c');
  }

  function drawHealthBar(f, right) {
    const barW = 178, barH = 11, y = 23;
    const fx0 = right ? W - 15 - barW : 15;
    const frac = clamp(f.hp / f.maxHp, 0, 1);
    const fracShown = clamp(f.hpShown / f.maxHp, 0, 1);
    drawBarFrame(fx0 - 3, y - 3, barW + 6, barH + 6);
    // «призрак» урона
    const wGhost = Math.round(barW * fracShown), wFill = Math.round(barW * frac);
    // полосы заполняются от внешнего края к центру: левая — слева, правая — справа
    const anchor = (w) => right ? fx0 + barW - w : fx0;
    if (wGhost > 0) px(ctx, anchor(wGhost), y, wGhost, barH, '#f4f0ff');
    if (wGhost > wFill) px(ctx, anchor(wGhost), y, wGhost - wFill, barH, '#ff5a4a');
    // заливка
    if (wFill > 0) {
      let c1 = '#ffd23f', c2 = '#fff3b0', c3 = '#e08a1e';
      if (frac <= 0.25) {
        const on = Math.sin(G.t * 22) > 0;
        c1 = on ? '#ff3b2b' : '#ff7a5a'; c2 = on ? '#ffb0a0' : '#ffd0c0'; c3 = '#a01410';
      } else if (frac <= 0.5) { c1 = '#ff8a1f'; c2 = '#ffd08a'; c3 = '#c05a10'; }
      const x0 = anchor(wFill);
      px(ctx, x0, y, wFill, barH, c1);
      px(ctx, x0, y, wFill, 2, c2);
      px(ctx, x0, y + barH - 2, wFill, 2, c3);
      // насечки каждые 25%
      for (let i = 1; i < 4; i++) {
        const nx = fx0 + Math.round(barW * i / 4);
        px(ctx, nx, y, 1, barH, 'rgba(11,7,18,0.35)');
      }
    }
  }

  function drawPips(x, y, wins, alignRight) {
    for (let i = 0; i < WINS_NEEDED; i++) {
      const on = wins > i;
      const cx = alignRight ? x - i * 14 - 5 : x + i * 14 + 5;
      const col = on ? '#ffd23f' : '#2a2038';
      const edge = on ? '#fff3b0' : '#4a3d5e';
      // ромбик 9x9
      const rows = [1, 3, 5, 7, 9, 7, 5, 3, 1];
      for (let r = 0; r < rows.length; r++) {
        const hw = rows[r] / 2;
        px(ctx, cx - hw, y + r - 1, hw * 2, 1, on ? col : col);
      }
      px(ctx, cx - 1, y + 1, 2, 2, edge);
    }
  }

  function drawCooldowns() {
    const p = G.player;
    const items = [
      { ch: 'L', cd: p.cd.fire, max: ATTACKS.fireball.cd, col: '#ff8a1f', col2: '#ffd23f' },
      { ch: 'U', cd: p.cd.tele, max: 1.5, col: '#b05cff', col2: '#e0b0ff' },
      { ch: 'I', cd: p.cd.ult, max: ATTACKS.ult.cd, col: '#ffd23f', col2: '#fff3b0' }
    ];
    const bx = 15, by = 43;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const x = bx + i * 32;
      const ready = it.cd <= 0.0001;
      px(ctx, x, by, 24, 13, '#0b0712');
      px(ctx, x + 1, by + 1, 22, 11, ready ? '#2a1a12' : '#15101c');
      px(ctx, x + 1, by + 1, 22, 1, ready ? it.col : '#3a3050');
      px(ctx, x + 1, by + 11, 22, 1, ready ? '#7a4a10' : '#241c30');
      drawText(ctx, it.ch, x + 12, by + 3, { scale: 1, color: ready ? it.col2 : '#5a5070', align: 'center' });
      // мини-шкала перезарядки
      const prog = ready ? 1 : clamp(1 - it.cd / it.max, 0, 1);
      px(ctx, x, by + 14, 24, 2, '#241c30');
      px(ctx, x, by + 14, Math.round(24 * prog), 2, ready ? it.col : '#6a5a8a');
    }
  }

  function drawHUD() {
    const p = G.player, e = G.enemy;
    // имена
    drawText(ctx, p.name, 14, 6, { scale: 2, color: '#ffd23f', outline: '#3a0a10', outlineW: 1, shadow: '#000000', shadowX: 2, shadowY: 2 });
    drawText(ctx, e.name, W - 14, 6, { scale: 2, color: '#7fd8ff', outline: '#0a1a44', outlineW: 1, shadow: '#000000', shadowX: 2, shadowY: 2, align: 'right' });
    drawHealthBar(p, false);
    drawHealthBar(e, true);
    // счёт побед
    drawPips(16, 39, G.winsP, false);
    drawPips(W - 16, 39, G.winsE, true);
    drawCooldowns();

    // таймер
    const secs = Math.max(0, Math.ceil(G.timer));
    const tstr = (secs < 10 ? '0' : '') + secs;
    const low = secs <= 10 && (G.phase === 'fight' || G.phase === 'intro');
    const tcol = low ? (Math.sin(G.t * 16) > 0 ? '#ff4b4b' : '#ffd23f') : '#ffffff';
    drawText(ctx, tstr, W / 2, 7, { scale: 3, color: tcol, outline: '#0b0712', outlineW: 2, shadow: '#000000', shadowX: 2, shadowY: 2, align: 'center' });
    drawText(ctx, 'РАУНД ' + G.round, W / 2, 33, { scale: 1, color: '#d8c8f0', outline: '#120a1c', outlineW: 1, align: 'center' });
  }

  function drawMessages() {
    const ph = G.phase, pt = G.phaseT;
    if (ph === 'intro') {
      if (pt < 0.86) {
        const k = Math.min(1, pt / 0.16);
        const sc = k < 0.5 ? 5 : 4;
        const al = pt > 0.76 ? Math.max(0, (0.86 - pt) / 0.1) : 1;
        drawText(ctx, 'РАУНД ' + G.round, W / 2, 98, { scale: sc, color: '#ffd23f', outline: '#5a0a10', outlineW: 2, shadow: '#000000', shadowX: 3, shadowY: 3, align: 'center', alpha: al });
      } else {
        const k = pt - 0.86;
        const sc = k < 0.07 ? 7 : k < 0.14 ? 6 : 5;
        drawText(ctx, 'FIGHT!', W / 2, 88, { scale: sc, color: '#ffd23f', outline: '#8a1010', outlineW: 2, shadow: '#2a0000', shadowX: 3, shadowY: 3, align: 'center' });
      }
    } else if (ph === 'ko') {
      if (pt < 1.75) {
        const al = pt > 1.45 ? Math.max(0, (1.75 - pt) / 0.3) : 1;
        if (G.koByTime) {
          drawText(ctx, 'TIME UP', W / 2, 66, { scale: 3, color: '#ffffff', outline: '#3a0a44', outlineW: 2, shadow: '#000000', shadowX: 2, shadowY: 2, align: 'center', alpha: al });
        }
        const sc = pt < 0.1 ? 8 : pt < 0.2 ? 7 : 6;
        drawText(ctx, 'K.O.', W / 2, G.koByTime ? 92 : 96, { scale: sc, color: '#ff3b2b', outline: '#ffffff', outlineW: 1, shadow: '#3a0000', shadowX: 4, shadowY: 4, align: 'center', alpha: al });
      }
    } else if (ph === 'draw') {
      drawText(ctx, 'DRAW', W / 2, 92, { scale: 6, color: '#ffd23f', outline: '#3a0a44', outlineW: 2, shadow: '#000000', shadowX: 3, shadowY: 3, align: 'center' });
      drawText(ctx, 'РАУНД ЗАНОВО!', W / 2, 140, { scale: 2, color: '#ffffff', outline: '#1a0a2a', outlineW: 1, align: 'center' });
    } else if (ph === 'matchend') {
      const win = G.matchWinner === 'p';
      if (pt > 0.25) {
        const k = (pt - 0.25) / 0.2;
        const sc = k < 1 ? 6 : 5;
        const label = win ? 'YOU WIN!' : 'GAME OVER!';
        drawText(ctx, label, W / 2, 74, { scale: sc, color: win ? '#ffd23f' : '#ff3b2b', outline: win ? '#7a0e18' : '#24040a', outlineW: 2, shadow: '#000000', shadowX: 4, shadowY: 4, align: 'center' });
      }
      if (G.perfect && Math.sin(G.t * 10) > -0.3) {
        drawText(ctx, 'PERFECT!', W / 2, 112, { scale: 3, color: '#fff3b0', outline: '#8a1010', outlineW: 2, shadow: '#000000', shadowX: 2, shadowY: 2, align: 'center' });
      } else if (!G.perfect) {
        drawText(ctx, 'СЧЁТ ПОБЕД ' + G.winsP + ' : ' + G.winsE, W / 2, 114, { scale: 1, color: '#e8dcff', outline: '#120a1c', outlineW: 1, align: 'center' });
      }
    } else if (ph === 'title') {
      // лёгкое затемнение, чтобы заголовок читался на фоне арены
      ctx.globalAlpha = 0.42; px(ctx, 0, 60, W, 120, '#05030c'); ctx.globalAlpha = 1;
      px(ctx, 70, 62, W - 140, 1, '#c9912a'); px(ctx, 70, 178, W - 140, 1, '#c9912a');
      drawText(ctx, 'ИЛЬЯ', W / 2, 70, { scale: 5, color: '#ffd23f', outline: '#7a0e18', outlineW: 2, shadow: '#000000', shadowX: 3, shadowY: 3, align: 'center' });
      const fl = Math.sin(G.t * 5) * 0.5 + 0.5;
      drawText(ctx, 'ОГОНЬ И ЛЁД', W / 2 + 1, 112, { scale: 2, color: fl > 0.5 ? '#ff8a1f' : '#ffd23f', outline: '#3a0a10', outlineW: 1, shadow: '#000000', shadowX: 2, shadowY: 2, align: 'center' });
      drawText(ctx, 'РЕТРО-ФАЙТИНГ · ИЛЬЯ ПРОТИВ КРИО', W / 2, 132, { scale: 1, color: '#e8dcff', outline: '#120a1c', outlineW: 1, align: 'center' });
      if (Math.sin(G.t * 5) > -0.25) {
        drawText(ctx, 'НАЖМИ ENTER', W / 2, 154, { scale: 2, color: '#fff3b0', outline: '#3a0a10', outlineW: 1, align: 'center' });
      }
    }
  }

  function drawPause() {
    ctx.globalAlpha = 0.62; px(ctx, 0, 0, W, H, '#05040c'); ctx.globalAlpha = 1;
    drawText(ctx, 'ПАУЗА', W / 2, 96, { scale: 5, color: '#ffd23f', outline: '#3a0a10', outlineW: 2, shadow: '#000000', shadowX: 3, shadowY: 3, align: 'center' });
    drawText(ctx, 'P — ПРОДОЛЖИТЬ   R — ЗАНОВО', W / 2, 150, { scale: 1, color: '#ffffff', outline: '#120a1c', outlineW: 1, align: 'center' });
  }

  function render() {
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04050d';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    const sh = G.shake;
    const ox = sh > 0.4 ? (Math.random() * 2 - 1) * sh : 0;
    const oy = sh > 0.4 ? (Math.random() * 2 - 1) * sh : 0;
    ctx.translate(Math.round(ox), Math.round(oy));
    Arena.draw(ctx);
    // тени
    FF.drawShadow(ctx, G.player, GROUND);
    FF.drawShadow(ctx, G.enemy, GROUND);
    // затемнение фона при сборе ультимейта
    const p = G.player;
    if (p.state === 'attack' && p.attack && p.attack.kind === 'ult' && p.stateT < ATTACKS.ult.windup) {
      ctx.globalAlpha = 0.38 * Math.min(1, p.stateT / ATTACKS.ult.windup);
      px(ctx, -10, -10, W + 20, H + 20, '#06030c');
      ctx.globalAlpha = 1;
    }
    // бойцы
    FF.drawFighter(ctx, G.player, G.t, GROUND);
    FF.drawFighter(ctx, G.enemy, G.t, GROUND);
    drawProjectiles();
    drawFX();
    ctx.restore();
    // вспышка экрана
    if (G.flash > 0) {
      ctx.globalAlpha = Math.min(0.42, G.flash * 2.4);
      px(ctx, 0, 0, W, H, G.flashCol);
      ctx.globalAlpha = 1;
    }
    drawHUD();
    drawMessages();
    if (G.paused) drawPause();
  }

  // ============================================================
  //  КНОПКИ, ВВОД, ГЛАВНЫЙ ЦИКЛ
  // ============================================================
  function showButton(label) {
    if (!actionBtn) return;
    actionBtn.textContent = label;
    actionBtn.classList.remove('hidden');
  }
  function hideButton() {
    if (actionBtn) actionBtn.classList.add('hidden');
  }
  function updateSoundBtn() {
    if (soundBtn) soundBtn.textContent = 'ЗВУК: ' + (Sound.enabled ? 'ВКЛ' : 'ВЫКЛ');
  }

  function togglePause(force) {
    if (G.phase === 'title' || G.phase === 'matchend') return;
    const want = force != null ? force : !G.paused;
    if (want === G.paused) return;
    G.paused = want;
    prevUpdate();
    if (G.paused) Sound.stopMusic();
    else { Sound.ensure(); if (Sound.enabled) Sound.startMusic(); }
  }

  function onKeyDown(e) {
    const code = e.code;
    if (KEYMAP[code]) {
      e.preventDefault();
      if (e.repeat) return;
      btn[KEYMAP[code]] = true;
      Sound.ensure();
      return;
    }
    if (e.repeat) return;
    if (code === 'Enter' || code === 'NumpadEnter') {
      e.preventDefault();
      if (G.phase === 'title' || G.phase === 'matchend') { Sound.ensure(); Sound.ui(); startMatch(); }
      else if (G.paused) togglePause(false);
      return;
    }
    if (code === 'KeyR') {
      if (G.phase !== 'title') { Sound.ensure(); Sound.ui(); startMatch(); }
      return;
    }
    if (code === 'KeyP' || code === 'Escape') { togglePause(); return; }
    if (code === 'KeyM') {
      const on = Sound.toggle();
      if (on) {
        Sound.ensure();
        if (G.phase === 'intro' || G.phase === 'fight' || G.phase === 'ko') Sound.startMusic();
      }
      updateSoundBtn();
      return;
    }
  }

  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) { btn[action] = false; e.preventDefault(); }
  }

  let auto = true, acc = 0, lastNow = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!lastNow) lastNow = now;
    let dt = (now - lastNow) / 1000;
    lastNow = now;
    if (dt > 0.1) dt = 0.1;
    if (auto) {
      acc += dt;
      const stepDt = 1 / 60;
      let guard = 0;
      while (acc >= stepDt && guard < 6) { update(stepDt); acc -= stepDt; guard++; }
      if (guard >= 6) acc = 0;
    }
    render();
  }

  function snap(f) {
    return {
      x: Math.round(f.x), y: Math.round(f.y), hp: f.hp, state: f.state, facing: f.facing, onGround: f.onGround,
      hidden: f.hidden, invuln: +f.invuln.toFixed(2), cd: { fire: +f.cd.fire.toFixed(2), tele: +f.cd.tele.toFixed(2), ult: +f.cd.ult.toFixed(2), ice: +f.cd.ice.toFixed(2), fp: +f.cd.fp.toFixed(2) }
    };
  }

  // подгоняем размер экрана под окно (целые пиксели канваса 480x270 растягиваются без сглаживания)
  function fit() {
    if (!canvas) return;
    const panel = document.getElementById('controls-panel');
    const panelH = panel ? panel.offsetHeight : 0;
    const availW = Math.max(300, window.innerWidth - 28);
    const availH = Math.max(180, window.innerHeight - panelH - 62);
    const scale = Math.max(0.4, Math.min(availW / W, availH / H));
    const cw = Math.floor(W * scale), ch = Math.floor(H * scale);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    const wrap = document.getElementById('screen-wrap');
    if (wrap) wrap.style.setProperty('--sh', ch + 'px');
  }

  function init() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    actionBtn = document.getElementById('action-btn');
    soundBtn = document.getElementById('sound-btn');
    fit();
    window.addEventListener('resize', fit);
    if (actionBtn) {
      actionBtn.addEventListener('click', () => {
        actionBtn.blur();
        Sound.ui();
        if (G.phase === 'title' || G.phase === 'matchend') startMatch();
      });
    }
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        soundBtn.blur();
        const on = Sound.toggle();
        if (on) {
          Sound.ensure();
          if (G.phase === 'intro' || G.phase === 'fight' || G.phase === 'ko') Sound.startMusic();
        }
        updateSoundBtn();
      });
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => { for (const k in btn) btn[k] = false; });
    document.addEventListener('visibilitychange', () => {
      // если вкладку свернули посреди боя — ставим паузу; на титульном экране и в интро не мешаем
      if (document.hidden && !G.paused && (G.phase === 'fight' || G.phase === 'ko')) togglePause(true);
    });
    updateSoundBtn();
    goTitle();
    requestAnimationFrame(frame);
  }

  // ---------- отладочный интерфейс для автотестов ----------
  window.__fight = {
    G, btn, ATTACKS, Sound, startMatch, goTitle,
    setAuto(v) { auto = !!v; if (!auto) acc = 0; },
    aiFrozen: false,
    freezeAI(v) { G.aiFrozen = !!v; },
    step(dt, n) { dt = dt || 1 / 60; n = n || 1; for (let i = 0; i < n; i++) update(dt); },
    setKeys(obj) { for (const k in obj) if (k in btn) btn[k] = !!obj[k]; },
    clearKeys() { for (const k in btn) btn[k] = false; },
    get state() {
      return {
        phase: G.phase, phaseT: +G.phaseT.toFixed(2), round: G.round, winsP: G.winsP, winsE: G.winsE, timer: +G.timer.toFixed(1),
        matchWinner: G.matchWinner, roundWinner: G.roundWinner, perfect: G.perfect, koByTime: G.koByTime, paused: G.paused,
        player: snap(G.player), enemy: snap(G.enemy),
        projectiles: G.projectiles.map(p => ({ kind: p.kind, owner: p.owner.id, x: Math.round(p.x), y: Math.round(p.y), vx: p.vx })),
        fx: G.fx.length
      };
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
