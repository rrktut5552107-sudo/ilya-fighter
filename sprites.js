/* ============================================================
   ИЛЬЯ: ОГОНЬ И ЛЁД — бойцы, позы, огонь и снаряды
   Локальные координаты: x — вперёд (по взгляду), y — вверх от ног.
   ============================================================ */
(function () {
  'use strict';
  const FF = (window.FF = window.FF || {});
  const px = FF.px;

  // ---------- параметры приёмов ----------
  const ATTACKS = {
    punch:     { dur: 0.30, hit0: 0.09, hit1: 0.18, dmg: 6,  chip: 1, kb: 110, stun: 0.27, heavy: false, reach0: 6, reach1: 50, top: 62, bottom: 26, sfx: 'hit' },
    firepunch: { dur: 0.50, hit0: 0.17, hit1: 0.28, dmg: 13, chip: 2, kb: 270, stun: 0.44, heavy: true,  reach0: 6, reach1: 64, top: 64, bottom: 22, launch: -170, cd: 0.55, sfx: 'firehit' },
    kick:      { dur: 0.38, hit0: 0.13, hit1: 0.22, dmg: 9,  chip: 1, kb: 175, stun: 0.33, heavy: true,  reach0: 6, reach1: 62, top: 58, bottom: 24, sfx: 'hit' },
    sweep:     { dur: 0.42, hit0: 0.12, hit1: 0.22, dmg: 8,  chip: 1, kb: 130, stun: 0.46, heavy: false, reach0: 6, reach1: 62, top: 24, bottom: 0, low: true, trip: true, sfx: 'hit' },
    fireball:  { dur: 0.50, cast: 0.20, cd: 0.85 },
    iceball:   { dur: 0.55, cast: 0.24, cd: 1.7 },
    ult:       { dur: 1.20, windup: 0.55, cd: 6.0 }
  };

  // ---------- палитры ----------
  const PAL = {
    ilya: {
      suit: '#201f2e', suitD: '#101018', suitL: '#3a3a56', trim: '#d0202e', trimL: '#ff4b4b', trimD: '#7a0e18',
      glove: '#c81e2b', gloveD: '#7a0e18', boot: '#c81e2b', bootD: '#7a0e18',
      belt: '#d0202e', beltD: '#7a0e18',
      head: '#28283c', headD: '#13131e', mask: '#0b0b12', band: '#e82634', bandD: '#8a0f1a',
      eye: '#3a2214', eyeCore: '#ff9a3c', glow: '#ff5a2a',
      skin: '#f2b98a', skinL: '#ffd9b0', skinD: '#c98a5e',
      hair: '#bf8a48', hairL: '#e3b56c', hairD: '#84552a', brow: '#6b4220',
      teeth: '#fff8ee', mouth: '#7a2a20',
      aura: ['#7a1208', '#d92a12', '#ff7a1a', '#ffc93a', '#fff3b0']
    },
    krio: {
      suit: '#17223f', suitD: '#0b1124', suitL: '#2c3d6e', trim: '#2a5fd0', trimL: '#6fc4ff', trimD: '#122a6a',
      glove: '#2554c0', gloveD: '#122a6a', boot: '#2554c0', bootD: '#122a6a',
      belt: '#2a5fd0', beltD: '#122a6a',
      head: '#1c2949', headD: '#0c142c', mask: '#070a14', band: '#2f6fd8', bandD: '#16357a',
      eye: '#55d8ff', eyeCore: '#e8fbff', glow: '#55d8ff',
      aura: ['#183a86', '#2f7bff', '#5fc8ff', '#b8f0ff', '#ffffff']
    }
  };
  const FLASH = {
    suit: '#ffffff', suitD: '#ffe9e9', suitL: '#ffffff', trim: '#ffc8c8', trimL: '#ffffff', trimD: '#ffb0b0',
    glove: '#ffffff', gloveD: '#ffc8c8', boot: '#ffffff', bootD: '#ffc8c8', belt: '#ffffff', beltD: '#ffc8c8',
    head: '#ffffff', headD: '#ffe0e0', mask: '#ffd8d8', band: '#ffffff', bandD: '#ffd0d0',
    eye: '#ffffff', eyeCore: '#ffffff', glow: '#ffffff',
    skin: '#fff4ea', skinL: '#ffffff', skinD: '#ffe0cc',
    hair: '#fff2d8', hairL: '#ffffff', hairD: '#ffdca8', brow: '#ffe6c8',
    teeth: '#ffffff', mouth: '#ffd8d0',
    aura: ['#ffe9a0', '#fff3b0', '#ffd23f', '#ff8a1f', '#e8321e']
  };

  // ---------- лицо Ильи (как у героя на фото: короткие русые волосы, открытая улыбка) ----------
  // Сетка 14x14: r0 — макушка, r13 — шея; колонки 0..13 — от затылка к лицу (герой смотрит вправо).
  // H/L/D — волосы (основной/блик/тень), B/b/t — красная повязка, S/s/d — кожа (свет/блик/тень),
  // K — брови, E/e — глаза (карий + огненный блик), W — зубы, M — открытый рот.
  const ILYA_FACE = [
    '..HHLLHHHHH...',
    '.HHHLHHHLHHH..',
    'HHHLHHHHHLHHH.',
    'HtBBBBBBBBBBb.',
    'Hbbbbbbbbbbbb.',
    'HHdDSDSDSSSSS.',
    'HdSSKKKSSKKKS.',
    'HdSSEESSSSEES.',
    'HdSSEeSSSSEeS.',
    'HdSSSSSSSSSsS.',
    'HdSSMWWWWWWMS.',
    'HdSSSMMMMMMSS.',
    '.ddSSSSSSSSS..',
    '...dddddddd...'
  ];
  // выражения лица: решительный крик в атаке и перекошенное от боли лицо при уроне
  const ILYA_FACE_ALT = {
    shout: { 7: 'HdSSSSSSSSSSS.', 8: 'HdSSEESSSSEES.', 11: 'HdSSMMMMMMMMS.' },
    pain:  { 7: 'HdSSSSSSSSSSS.', 8: 'HdSSKKSSSSKKSS', 10: 'HdSSSMMMMMMSS.', 11: 'HdSSSSMMMMSSS.' }
  };
  function ilyaExpression(f) {
    if (f.state === 'hurt' || f.state === 'ko') return 'pain';
    if (f.state === 'attack' && f.attack) return 'shout';
    return 'calm';
  }
  function faceColor(ch, C) {
    switch (ch) {
      case 'H': return C.hair;
      case 'L': return C.hairL;
      case 'D': return C.hairD;
      case 'B': return C.band;
      case 'b': return C.bandD;
      case 't': return C.trimL;
      case 'S': return C.skin;
      case 's': return C.skinL;
      case 'd': return C.skinD;
      case 'K': return C.brow;
      case 'E': return C.eye;
      case 'e': return C.eyeCore;
      case 'W': return C.teeth;
      case 'M': return C.mouth;
      default: return null;
    }
  }
  function drawIlyaFace(ctx, hx, hy, fl, C, expr) {
    const alt = ILYA_FACE_ALT[expr];
    for (let r = 0; r < ILYA_FACE.length; r++) {
      const row = (alt && alt[r]) || ILYA_FACE[r];
      for (let c = 0; c < 14; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        const col = faceColor(ch, C);
        if (!col) continue;
        const lx = c - 7;
        const sx = fl > 0 ? hx + lx : hx - lx - 1;
        px(ctx, sx, hy - 7 + r, 1, 1, col);
      }
    }
  }

  // ---------- позы ----------
  // mk(hip, neck, head, elF, haF, elB, haB, knF, ftF, knB, ftB)
  function mk(hip, neck, head, elF, haF, elB, haB, knF, ftF, knB, ftB) {
    return { hip, neck, head, elF, haF, elB, haB, knF, ftF, knB, ftB };
  }
  function mixPose(a, b, k) {
    const o = {};
    for (const key in a) o[key] = [a[key][0] + (b[key][0] - a[key][0]) * k, a[key][1] + (b[key][1] - a[key][1]) * k];
    return o;
  }
  function strike(p, w, a, h) {
    if (p < w) return -0.45 * (p / w);
    if (p < w + a) { const k = (p - w) / a; return -0.45 + 1.45 * (1 - Math.pow(1 - k, 3)); }
    if (p < w + a + h) return 1;
    const k = Math.min(1, (p - w - a - h) / Math.max(0.0001, 1 - w - a - h));
    return 1 - k * k * (3 - 2 * k);
  }

  function poseIdle(f) {
    const b = Math.sin(f.animT * 3.4) * 1.2;
    const sw = Math.sin(f.animT * 1.7) * 0.6;
    return mk([0, 30 + b], [-2, 52 + b], [0, 60 + b],
      [6 + sw, 42 + b], [13 + sw, 46 + b], [-8, 41 + b], [-2 + sw, 43 + b],
      [7, 18 + b], [11, 0], [-8, 17 + b], [-11, 0]);
  }
  function poseWalk(f) {
    const ph = f.animT * 11, s = Math.sin(ph), c = Math.cos(ph);
    const b = Math.abs(s) * 1.2 + 0.4;
    return mk([0, 29.5 + b * 0.4], [-2, 51.5 + b * 0.5], [0, 59.5 + b * 0.5],
      [6 - s * 3, 42 + b * 0.4], [13 - s * 4, 46 - Math.abs(s) * 2 + b * 0.4], [-8 + s * 3, 41 + b * 0.4], [-2 + s * 4, 43 + b * 0.4],
      [6 + s * 7, 17 + Math.max(0, c) * 2], [9.5 + s * 9, Math.max(0, c) * 4],
      [-7 - s * 7, 17 + Math.max(0, -c) * 2], [-10.5 - s * 9, Math.max(0, -c) * 4]);
  }
  function poseJump(f) {
    if (f.vy < 0) {
      return mk([0, 32], [-1, 53], [1, 61], [8, 50], [11, 60], [-8, 49], [-11, 57],
        [8, 26], [9, 16], [-7, 25], [-10, 17]);
    }
    return mk([0, 31], [-2, 52], [0, 60], [8, 45], [15, 50], [-9, 44], [-14, 50],
      [7, 19], [9, 3], [-8, 18], [-11, 4]);
  }
  function poseCrouch() {
    return mk([-1, 16], [-1, 34], [1, 42], [7, 29], [14, 31], [-7, 28], [-2, 26],
      [11, 15], [9, 0], [-8, 14], [-10, 0]);
  }
  function poseBlock(f) {
    const j = Math.sin(f.animT * 26) * 0.5;
    const lo = f.crouchHold ? 10 : 0;
    return mk([-1, 28 - lo], [-3, 50 - lo], [-1, 58 - lo],
      [7, 44 - lo], [11, 56 - lo * 0.8 + j], [-7, 40 - lo], [7, 45 - lo * 0.8],
      [8, 18 - lo * 0.6], [12 + lo * 0.3, 0], [-9, 17 - lo * 0.6], [-12, 0]);
  }
  function posePunch(f) {
    const A = ATTACKS.punch, p = Math.min(1, f.stateT / A.dur), e = strike(p, 0.16, 0.12, 0.14);
    const eb = Math.max(0, e);
    return mk([1 + eb * 2, 30], [-1 + eb * 4, 52], [1 + eb * 5, 60],
      [6 + eb * 14, 46], [12 + e * 32, 47], [-8 - eb * 2, 41], [-2 - eb * 2, 44],
      [7, 18], [11 + eb * 3, 0], [-8 - eb * 2, 17], [-11 - eb * 4, 0]);
  }
  function poseFirepunch(f) {
    const A = ATTACKS.firepunch, p = Math.min(1, f.stateT / A.dur), e = strike(p, 0.26, 0.14, 0.18);
    const eb = Math.max(0, e);
    return mk([1 + eb * 4, 29], [-1 + eb * 6, 51], [1 + eb * 7, 59],
      [5 + eb * 15, 48], [10 + e * 42, 48], [-9 - eb * 4, 42], [-5 - e * 9, 46],
      [8 + eb * 2, 18], [12 + eb * 9, 0], [-9 - eb * 5, 16], [-12 - eb * 9, 0]);
  }
  function poseKick(f) {
    const A = ATTACKS.kick, p = Math.min(1, f.stateT / A.dur), e = strike(p, 0.20, 0.14, 0.16);
    const eb = Math.max(0, e);
    return mk([-2 - eb * 2, 31], [-5 - eb * 5, 52], [-4 - eb * 6, 60],
      [-1 - eb * 2, 45], [-8 - eb * 4, 49], [-6 - eb * 3, 46], [0 - eb * 3, 52],
      [8 + eb * 5, 28 - eb * 3], [10 + e * 36, 30 - eb * 4], [-6, 16], [-8 - eb * 2, 0]);
  }
  function poseSweep(f) {
    const A = ATTACKS.sweep, p = Math.min(1, f.stateT / A.dur), e = strike(p, 0.18, 0.12, 0.16);
    const eb = Math.max(0, e);
    return mk([-2 - eb * 2, 16], [-5 - eb * 3, 34], [-3 - eb * 3, 42],
      [6, 28], [11, 24], [-6, 27], [-10, 16],
      [8 + eb * 6, 12], [10 + e * 40, 3], [-8, 14], [-11, 0]);
  }
  function poseCast(f) {
    const A = f.attack.kind === 'iceball' ? ATTACKS.iceball : ATTACKS.fireball;
    const p = Math.min(1, f.stateT / A.dur);
    let e;
    if (p < 0.28) e = -0.8 * (p / 0.28);
    else if (p < 0.48) { const k = (p - 0.28) / 0.2; e = -0.8 + 1.8 * (1 - Math.pow(1 - k, 3)); }
    else if (p < 0.70) e = 1;
    else { const k = (p - 0.70) / 0.30; e = 1 - k * k * (3 - 2 * k); }
    const eb = Math.max(0, e), wb = Math.max(0, -e);
    return mk([1 - wb * 2 + eb, 29], [-3 - wb * 2 + eb * 3, 51], [-2 - wb * 2 + eb * 4, 59],
      [4 + eb * 14 - wb * 6, 46 - wb * 3], [10 + e * 23, 47 - wb * 7], [-2 + eb * 12 - wb * 5, 44 - wb * 2], [4 + e * 21, 45 - wb * 6],
      [8, 17], [12 + eb * 3, 0], [-8 - eb * 3, 16], [-13 - eb * 5, 0]);
  }
  function poseTeleport(f) {
    const k = Math.sin(Math.min(1, f.stateT / 0.24) * Math.PI);
    return mk([0, 29 - k * 8], [-2, 51 - k * 10], [0, 59 - k * 11],
      [5, 42 - k * 6], [11, 46 - k * 9], [-5, 41 - k * 6], [7, 45 - k * 9],
      [8 + k * 2, 17 - k * 3], [11, 0], [-8 - k * 2, 16 - k * 3], [-11, 0]);
  }
  function poseUlt(f) {
    const A = ATTACKS.ult, st = f.stateT;
    if (st < A.windup) {
      const k = Math.min(1, st / A.windup);
      const j = Math.sin(st * 58) * 0.9 * k;
      return mk([-1 + j, 25 - k * 2], [-3 + j, 47 - k * 2], [-1 + j, 55 - k * 2],
        [-6 - k * 4, 44], [-15 - k * 6, 36 - k * 5], [-9 - k * 3, 42], [-17 - k * 5, 33 - k * 4],
        [9, 16], [11, 0], [-8, 15], [-12, 0]);
    }
    const r = Math.min(1, Math.max(0, (st - A.windup) / 0.14));
    const back = Math.min(1, Math.max(0, (st - A.windup - 0.42) / 0.22));
    const e = r * (1 - back);
    return mk([1 + e * 2, 27], [e * 3, 49], [2 + e * 4, 57],
      [8 + e * 11, 46], [14 + e * 27, 47], [6 + e * 10, 45], [12 + e * 25, 46],
      [9 + e * 2, 17], [13 + e * 4, 0], [-9 - e * 3, 16], [-13 - e * 5, 0]);
  }
  const HURT_POSE = mk([-4, 28], [-12, 49], [-17, 55], [1, 44], [7, 51], [-15, 43], [-21, 46],
    [7, 18], [9, 0], [-12, 17], [-16, 0]);
  const KO_POSE = mk([-8, 7], [-28, 9], [-36, 11], [-24, 16], [-14, 10], [-30, 18], [-40, 8],
    [6, 9], [20, 3], [2, 5], [16, 2]);
  function poseHurt(f) {
    const total = f.hurtT || 0.3;
    const kin = Math.min(1, f.stateT / 0.09);
    const kout = Math.min(1, Math.max(0, (f.stateT - 0.12) / Math.max(0.06, total - 0.12)));
    const k = kin * (1 - kout);
    const w = Math.sin(f.stateT * 34) * 0.9 * k;
    const p = mixPose(poseIdle(f), HURT_POSE, k);
    p.head[1] += w; p.haF[1] += w; p.haB[1] += w;
    return p;
  }
  function poseKo(f) {
    const k = Math.min(1, f.stateT / 0.5);
    const ks = k * k * (3 - 2 * k);
    return mixPose(HURT_POSE, KO_POSE, ks);
  }
  function poseVictory(f) {
    const b = Math.abs(Math.sin(f.animT * 4.6)) * 2.5;
    return mk([0, 30 + b * 0.4], [-1, 53 + b * 0.4], [1, 61 + b * 0.4],
      [9, 56 + b], [11, 70 + b], [-8, 41], [-1, 36],
      [8, 18 + b * 0.2], [11, b > 1.5 ? 3 : 0], [-8, 17 + b * 0.2], [-11, 0]);
  }
  function poseVictoryB(f) {
    const b = Math.sin(f.animT * 3) * 1;
    return mk([0, 30 + b], [-1, 53 + b], [1, 61 + b],
      [9, 43 + b], [-3, 45 + b], [-9, 43 + b], [5, 46 + b],
      [8, 18], [11, 0], [-8, 17], [-11, 0]);
  }

  function getPose(f) {
    switch (f.state) {
      case 'walk': return poseWalk(f);
      case 'jump': case 'air': return poseJump(f);
      case 'crouch': return poseCrouch(f);
      case 'block': return poseBlock(f);
      case 'attack': {
        const k = f.attack.kind;
        if (k === 'punch') return posePunch(f);
        if (k === 'firepunch') return poseFirepunch(f);
        if (k === 'kick') return poseKick(f);
        if (k === 'sweep') return poseSweep(f);
        if (k === 'fireball' || k === 'iceball') return poseCast(f);
        if (k === 'ult') return poseUlt(f);
        return poseIdle(f);
      }
      case 'teleport': return poseTeleport(f);
      case 'hurt': return poseHurt(f);
      case 'ko': return poseKo(f);
      case 'victory': return f.id === 'ilya' ? poseVictory(f) : poseVictoryB(f);
      default: return poseIdle(f);
    }
  }

  // ---------- пиксельные примитивы ----------
  function stamp(ctx, x0, y0, x1, y1, thick, color) {
    const dx = x1 - x0, dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    const h = thick / 2;
    ctx.fillStyle = color;
    for (let i = 0; i <= steps; i++) {
      ctx.fillRect(Math.round(x0 + dx * i / steps - h), Math.round(y0 + dy * i / steps - h), thick, thick);
    }
  }
  function circlePx(ctx, cx, cy, r, color) {
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), Math.max(1, Math.round(half * 2)), 1);
    }
  }
  function drawFlame(ctx, cx, baseY, w, h, t, sd, cols, speed, rows) {
    rows = rows || 4;
    const n = cols.length;
    for (let k = 0; k < n; k++) {
      const f = 1 - (k / n) * 0.68;
      const ww = w * f, hh = h * f;
      const flick = 1 + Math.sin(t * speed * (1 + k * 0.19) + sd * 1.7 + k * 1.1) * 0.1;
      for (let i = 0; i < rows; i++) {
        const p = i / (rows - 1);
        const rw = Math.max(1, ww * (1 - Math.pow(p, 1.35)) * (0.82 + 0.18 * Math.sin(t * 13 + sd + i * 1.9 + k * 0.8)));
        const jit = Math.sin(t * 10 + sd + i * 2.3 + k * 0.9) * ww * 0.2 * p;
        const y0 = baseY - (i + 1) * (hh / rows) * flick;
        px(ctx, cx + jit - rw / 2, y0, rw, (hh / rows) * flick + 1, cols[k]);
      }
    }
  }

  // ---------- аура рук ----------
  function ilyaHandFlames(f, t) {
    let size = 6 + Math.sin(t * 13 + f.animT) * 1.5;
    if (f.state === 'attack') {
      const k = f.attack.kind, p = f.stateT;
      if (k === 'firepunch') {
        const e = strike(Math.min(1, p / ATTACKS.firepunch.dur), 0.26, 0.14, 0.18);
        size = 7 + 13 * Math.max(0, e) + 4 * Math.max(0, -e);
      } else if (k === 'fireball') size = 7 + 8 * Math.max(0, Math.sin(Math.min(1, p / 0.42) * Math.PI));
      else if (k === 'ult') size = p < ATTACKS.ult.windup ? 10 + 20 * (p / ATTACKS.ult.windup) : 26 * Math.max(0, 1 - (p - ATTACKS.ult.windup) / 0.45);
      else if (k === 'punch' || k === 'kick' || k === 'sweep') size = 4.5;
    } else if (f.state === 'teleport') size = 10 + 8 * Math.sin(Math.min(1, f.stateT / 0.38) * Math.PI);
    else if (f.state === 'victory') size = 14 + Math.sin(t * 15) * 3;
    else if (f.state === 'block') size = 3;
    return size;
  }
  function krioHandIce(f, t) {
    let size = 4 + Math.sin(t * 9 + f.animT) * 1;
    if (f.state === 'attack') {
      const k = f.attack.kind, p = f.stateT;
      if (k === 'iceball') size = 5 + 9 * Math.max(0, Math.sin(Math.min(1, p / 0.45) * Math.PI));
      else size = 3;
    } else if (f.state === 'victory') size = 8;
    else if (f.state === 'ko') size = 0;
    return size;
  }
  function drawIceSparkle(ctx, x, y, size, t, sd, cols) {
    if (size <= 0.5) return;
    ctx.globalAlpha = 0.22;
    px(ctx, x - size, y - size, size * 2, size * 2, cols[1]);
    ctx.globalAlpha = 1;
    const r = Math.max(1, Math.round(size * 0.6));
    px(ctx, x - r, y, r * 2 + 1, 1, cols[2]);
    px(ctx, x, y - r, 1, r * 2 + 1, cols[2]);
    const c = Math.max(1, Math.round(size * 0.3));
    px(ctx, x - c, y, c * 2 + 1, 1, cols[4]);
    px(ctx, x, y - c, 1, c * 2 + 1, cols[4]);
    // две искорки-спутника
    const a1 = t * 4 + sd, a2 = t * 3.1 + sd + 2.1;
    px(ctx, x + Math.cos(a1) * size * 1.4, y + Math.sin(a1) * size * 1.1, 2, 2, cols[4]);
    px(ctx, x + Math.cos(a2) * size * 1.7, y + Math.sin(a2) * size * 1.2, 1, 1, cols[3]);
  }

  // ---------- тень ----------
  function drawShadow(ctx, f, groundY) {
    const h = Math.max(0, groundY - f.y);
    const k = Math.max(0.35, 1 - h / 160);
    const w = Math.round(38 * k);
    ctx.globalAlpha = 0.34 * k;
    px(ctx, f.x - w / 2, groundY - 3, w, 4, '#000000');
    ctx.globalAlpha = 0.2 * k;
    px(ctx, f.x - w / 2 - 4, groundY - 2, w + 8, 2, '#000000');
    ctx.globalAlpha = 1;
  }

  // ---------- отрисовка бойца ----------
  function drawFighter(ctx, f, t, groundY) {
    if (f.hidden) return;
    const C = f.flash > 0 ? FLASH : PAL[f.id];
    const pose = getPose(f, t);
    const fl = f.facing;
    const ox = f.x, oy = f.y;
    const S = (p) => [ox + fl * p[0], oy - p[1]];
    const L = (a, b, th, col) => { const A = S(a), B = S(b); stamp(ctx, A[0], A[1], B[0], B[1], th, col); };
    const B = (p, w, h, col) => { const q = S(p); px(ctx, q[0] - w / 2, q[1] - h / 2, w, h, col); };
    const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

    const shF = [pose.neck[0] + 2, pose.neck[1] - 4];
    const shB = [pose.neck[0] - 3, pose.neck[1] - 4];
    const hpF = [pose.hip[0] + 2, pose.hip[1]];
    const hpB = [pose.hip[0] - 2, pose.hip[1]];
    const handF = S(pose.haF), handB = S(pose.haB);

    // --- дальняя рука ---
    L(shB, pose.elB, 5, C.suitD);
    L(pose.elB, pose.haB, 4, C.trimD);
    B(pose.haB, 5, 5, C.gloveD);
    // --- дальняя нога ---
    L(hpB, pose.knB, 6, C.suitD);
    L(pose.knB, pose.ftB, 5, C.suitD);
    L(lerp2(pose.knB, pose.ftB, 0.6), pose.ftB, 5, C.bootD);
    B([pose.ftB[0] + 1, pose.ftB[1] + 1], 9, 4, C.bootD);

    // --- торс ---
    L([pose.hip[0], pose.hip[1] + 1], pose.neck, 11, C.suit);
    L([pose.hip[0] - 3, pose.hip[1] + 2], [pose.neck[0] - 3, pose.neck[1] + 1], 4, C.suitD);
    L([pose.hip[0] + 3, pose.hip[1] + 3], [pose.neck[0] + 3, pose.neck[1] + 0.5], 3, C.suitL);
    // нагрудная вставка
    L(lerp2(pose.hip, pose.neck, 0.38), lerp2(pose.hip, pose.neck, 0.88), 4, C.trim);
    L(lerp2(pose.hip, pose.neck, 0.55), lerp2(pose.hip, pose.neck, 0.8), 2, C.trimL);
    // пояс-кушак
    const hpS = S([pose.hip[0] - 6, pose.hip[1] + 1]);
    const hpE = S([pose.hip[0] + 6, pose.hip[1] + 1]);
    stamp(ctx, hpS[0], hpS[1], hpE[0], hpE[1], 5, C.belt);
    B([pose.hip[0] + 1, pose.hip[1] + 2], 6, 3, C.trimL);
    // развевающиеся концы пояса (назад)
    const knot = S([pose.hip[0] - 5, pose.hip[1]]);
    for (let k = 0; k < 4; k++) {
      const wv = Math.sin(t * 6 + k * 1.1 + f.animT * 2) * (1 + k * 0.6);
      px(ctx, knot[0] - fl * (k * 3 + 1), knot[1] + k * 2.2 + wv * 0.6, 3, 4, k < 2 ? C.trim : C.trimD);
    }

    // --- ближняя нога ---
    L(hpF, pose.knF, 6, C.suit);
    L(lerp2(hpF, pose.knF, 0.15), lerp2(hpF, pose.knF, 0.75), 2, C.suitL);
    L(pose.knF, pose.ftF, 5, C.suit);
    L(lerp2(pose.knF, pose.ftF, 0.58), pose.ftF, 5, C.boot);
    B([pose.knF[0], pose.knF[1]], 5, 5, C.trim);
    B([pose.ftF[0] + 1.5, pose.ftF[1] + 1], 10, 4, C.boot);
    const toe = S([pose.ftF[0] + 4.5, pose.ftF[1] + 1]);
    px(ctx, toe[0] - 1, toe[1] - 2, 3, 2, C.trimL);

    // --- голова ---
    const H = S(pose.head);
    if (f.id === 'ilya') {
      // Илья без маски: открытое лицо героя, короткие русые волосы, красная повязка и улыбка.
      // Сначала тёмный воротник комбинезона за шеей, затем само лицо по пиксельной сетке.
      const col0 = fl > 0 ? H[0] - 6 : H[0] - 4;
      px(ctx, col0, H[1] + 4, 10, 3, C.suit);
      px(ctx, col0, H[1] + 4, 10, 1, C.headD);
      drawIlyaFace(ctx, H[0], H[1], fl, C, ilyaExpression(f));
    } else {
      px(ctx, H[0] - 6, H[1] - 6, 12, 12, C.head);
      px(ctx, H[0] - 4, H[1] - 6, 8, 2, C.suitL);
      px(ctx, H[0] - 6, H[1] - 3, 2, 8, C.headD);
      // маска
      px(ctx, H[0] - 4, H[1] + 0, 9, 5, C.mask);
      px(ctx, H[0] - 2, H[1] + 2, 1, 2, C.trimD);
      px(ctx, H[0] + 1, H[1] + 2, 1, 2, C.trimD);
      // глаза (светятся)
      ctx.globalAlpha = 0.28;
      px(ctx, H[0] - 4, H[1] - 3, 10, 5, C.glow);
      ctx.globalAlpha = 1;
      px(ctx, H[0] - 2, H[1] - 1, 3, 2, C.eye);
      px(ctx, H[0] + 2, H[1] - 1, 4, 2, C.eye);
      px(ctx, H[0] - 1, H[1] - 1, 1, 2, C.eyeCore);
      px(ctx, H[0] + 4, H[1] - 1, 1, 2, C.eyeCore);
      // повязка на лбу
      px(ctx, H[0] - 6, H[1] - 6, 12, 3, C.band);
      px(ctx, H[0] - 6, H[1] - 6, 12, 1, C.trimL);
    }
    // развевающиеся концы повязки
    const tail = f.id === 'ilya' ? S([pose.head[0] - 7, pose.head[1] + 3]) : S([pose.head[0] - 6, pose.head[1] + 4]);
    for (let k = 0; k < 6; k++) {
      const wv = Math.sin(t * 7 + k * 0.9 + f.animT * 3) * (0.8 + k * 0.45);
      px(ctx, tail[0] - fl * (k * 3 + 1), tail[1] + k * 1.4 + wv, 3, 2, k < 2 ? C.band : C.bandD);
    }

    // --- наплечник и ближняя рука ---
    B([shF[0], shF[1]], 7, 7, C.suitL);
    B([shF[0], shF[1] + 2], 6, 2, C.trim);
    L(shF, pose.elF, 5, C.suit);
    L(lerp2(shF, pose.elF, 0.2), lerp2(shF, pose.elF, 0.7), 2, C.suitL);
    L(pose.elF, pose.haF, 4, C.trim);
    L(lerp2(pose.elF, pose.haF, 0.55), pose.haF, 4, C.trim);
    B([pose.elF[0], pose.elF[1]], 5, 5, C.trimD);
    B(pose.haF, 6, 6, C.glove);
    const hl = S([pose.haF[0] + 1, pose.haF[1] + 2]);
    px(ctx, hl[0] - 1, hl[1] - 1, 3, 2, C.trimL);

    // --- аура рук ---
    if (f.id === 'ilya') {
      const size = ilyaHandFlames(f, t);
      if (size > 0.5) {
        const hf = S([pose.haF[0], pose.haF[1] + 2]);
        const hb = S([pose.haB[0], pose.haB[1] + 2]);
        let big = false;
        if (f.state === 'attack') {
          const k = f.attack.kind;
          if (k === 'firepunch' || k === 'fireball' || k === 'ult') big = true;
        }
        if (f.state === 'victory') big = true;
        if (big) {
          drawFlame(ctx, hf[0], hf[1] + size * 0.45, size * 1.25, size * 1.9, t, 0.7, C.aura, 22, 5);
          drawFlame(ctx, hb[0], hb[1] + size * 0.4, size * 1.05, size * 1.6, t, 3.3, C.aura, 24, 5);
        } else {
          drawFlame(ctx, hf[0], hf[1] + 3, size, size * 1.7, t, 0.7, C.aura, 19, 3);
          drawFlame(ctx, hb[0], hb[1] + 3, size * 0.85, size * 1.5, t, 3.3, C.aura, 21, 3);
        }
      }
    } else {
      const size = krioHandIce(f, t);
      drawIceSparkle(ctx, handF[0], handF[1] - 1, size, t, 0.4, C.aura);
      drawIceSparkle(ctx, handB[0], handB[1] - 1, size * 0.8, t + 1.3, 2.2, C.aura);
    }
  }

  // ---------- снаряды ----------
  function drawFireball(ctx, x, y, dir, t, hot) {
    // хвост
    for (let i = 6; i >= 1; i--) {
      const tx = x - dir * (9 + i * 6);
      const ty = y + Math.sin(t * 34 + i * 1.4) * (1 + i * 0.5);
      const sz = Math.max(2, 9 - i);
      ctx.globalAlpha = 0.85 - i * 0.1;
      px(ctx, tx - sz / 2, ty - sz / 2, sz, sz, i < 3 ? '#ffd23f' : i < 5 ? '#ff8a1f' : '#d92a12');
    }
    ctx.globalAlpha = 1;
    ctx.globalAlpha = 0.22;
    circlePx(ctx, x, y, 13 + Math.sin(t * 30) * 1.2, '#ff7a1a');
    ctx.globalAlpha = 1;
    circlePx(ctx, x, y, 8, '#d92a12');
    circlePx(ctx, x + dir * 0.8, y, 6.5, '#ff8a1f');
    circlePx(ctx, x + dir * 1.4, y, 4.5, '#ffd23f');
    circlePx(ctx, x + dir * 1.8, y, 2.4, '#fff8d6');
    // искры
    px(ctx, x - dir * 8, y - 7 + Math.sin(t * 40) * 2, 2, 2, '#ffd23f');
    px(ctx, x - dir * 13, y + 5 + Math.cos(t * 33) * 2, 2, 2, '#ff8a1f');
    if (hot) {
      ctx.globalAlpha = 0.35; circlePx(ctx, x, y, 16, '#ffb347'); ctx.globalAlpha = 1;
    }
  }

  function drawIceball(ctx, x, y, dir, t) {
    for (let i = 5; i >= 1; i--) {
      const tx = x - dir * (8 + i * 7), ty = y + Math.sin(t * 20 + i * 1.9) * (2 + i * 0.4);
      px(ctx, tx, ty, i < 3 ? 4 : 2, i < 3 ? 3 : 2, i < 3 ? '#c8f4ff' : '#5fc8ff');
    }
    ctx.globalAlpha = 0.22; circlePx(ctx, x, y, 12, '#55d8ff'); ctx.globalAlpha = 1;
    // кристалл
    for (let dy = -8; dy <= 8; dy++) {
      const half = Math.round(6.5 * (1 - Math.abs(dy) / 9));
      if (half < 1) continue;
      px(ctx, x - half + dir * 1.5, y + dy, half * 2, 1, '#2f7bff');
      const ih = Math.max(0, Math.round(half * 0.62));
      px(ctx, x - ih + dir * 1.5, y + dy, ih * 2, 1, '#9fe8ff');
      px(ctx, x - 1 + dir * 1.5, y + dy, 2, 1, '#ffffff');
    }
    // блик и снежинки
    px(ctx, x + dir * 3, y - 4 + Math.sin(t * 25) * 1, 2, 2, '#ffffff');
    px(ctx, x - dir * 4 + Math.cos(t * 18) * 2, y - 7, 2, 2, '#c8f4ff');
    px(ctx, x + dir * 2, y + 8 + Math.sin(t * 22) * 1.5, 1, 2, '#c8f4ff');
  }

  // Огненная волна ультимейта: x — центр, yBottom — низ волны
  function drawWave(ctx, x, yBottom, dir, t, age) {
    const h = 96;
    const grow = Math.min(1, age / 0.12);
    // задние языки
    drawFlame(ctx, x - dir * 16, yBottom, 24, h * grow * 0.9, t, 1.2, PAL.ilya.aura, 17, 7);
    drawFlame(ctx, x - dir * 5, yBottom, 30, h * grow, t, 3.7, PAL.ilya.aura, 19, 8);
    drawFlame(ctx, x + dir * 8, yBottom, 26, h * grow * 0.86, t, 5.1, PAL.ilya.aura, 22, 7);
    // раскалённое ядро у земли
    ctx.globalAlpha = 0.3; px(ctx, x - 20, yBottom - h * 0.8, 40, h * 0.8, '#ffb347'); ctx.globalAlpha = 1;
    for (let i = 0; i < 9; i++) {
      const p = i / 8;
      const yy = yBottom - 4 - p * (h * grow - 10);
      const w = 10 - p * 6 + Math.sin(t * 30 + i * 1.3) * 2;
      px(ctx, x + dir * (5 + Math.sin(t * 24 + i * 1.1) * 3) - w / 2, yy, w, 7, p > 0.75 ? '#ff8a1f' : '#ffd23f');
      px(ctx, x + dir * (7 + Math.sin(t * 24 + i * 1.1) * 3) - w / 5, yy + 1, Math.max(2, w * 0.45), 4, '#fff8d6');
    }
    // летящие искры
    for (let i = 0; i < 8; i++) {
      const ph = i * 1.7;
      const ex = x + Math.sin(t * 17 + ph) * 22 + dir * 12;
      const ey = yBottom - 8 - ((t * 90 + i * 37) % (h * 0.95));
      px(ctx, ex, ey, 2, 2, i % 2 ? '#ffd23f' : '#ff8a1f');
    }
  }

  FF.ATTACKS = ATTACKS;
  FF.PAL = PAL;
  FF.getPose = getPose;
  FF.drawFighter = drawFighter;
  FF.drawShadow = drawShadow;
  FF.drawFireball = drawFireball;
  FF.drawIceball = drawIceball;
  FF.drawWave = drawWave;
  FF.drawFlame = drawFlame;
})();
