/* ============================================================
   ИЛЬЯ: ОГОНЬ И ЛЁД — арена «Ночной храм ниндзя»
   ============================================================ */
(function () {
  'use strict';
  const FF = (window.FF = window.FF || {});
  const px = FF.px;
  const W = 480, H = 270, GROUND = 234;

  // ---- детерминированный генератор для декора ----
  let seed = 20261222;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

  // ---- звёзды ----
  const stars = [];
  for (let i = 0; i < 95; i++) {
    stars.push({
      x: rnd() * W, y: rnd() * 118, s: rnd() < 0.22 ? 2 : 1, ph: rnd() * 6.28, sp: 1.2 + rnd() * 2.8,
      c: rnd() < 0.3 ? '#ffd9c8' : rnd() < 0.5 ? '#cfd8ff' : '#ffffff'
    });
  }

  // ---- силуэты гор (высота по колонкам) ----
  function makeRidge(baseY, amp, f1, f2, p1, p2, spikes) {
    const a = [];
    for (let x = 0; x < W; x++) {
      let v = baseY - amp * (0.55 + 0.3 * Math.sin(x * f1 + p1) + 0.15 * Math.sin(x * f2 + p2));
      if (spikes) {
        const k = (x + spikes.off) % spikes.step;
        if (k < spikes.w) v -= (spikes.w - k) * spikes.slope;
      }
      a.push(Math.round(v));
    }
    return a;
  }
  const ridgeFar = makeRidge(152, 26, 0.021, 0.055, 0.8, 2.1, null);
  const ridgeNear = makeRidge(160, 16, 0.034, 0.011, 2.4, 0.3, { step: 46, w: 16, slope: 1.8, off: 6 });

  // ---- кирпичи стены ----
  const bricks = [];
  for (let r = 0; r < 8; r++) {
    const y = 157 + r * 10;
    const off = (r % 2) * 13;
    for (let c = -1; c < 20; c++) {
      const x = c * 26 + off;
      bricks.push({ x, y, w: 25, h: 9, c: ['#1d1630', '#211935', '#1a1429', '#241c3a'][Math.floor(rnd() * 4)] });
    }
  }

  // ---- плиты пола ----
  const floorRows = [{ y: 234, h: 12 }, { y: 246, h: 11 }, { y: 257, h: 13 }];
  const floorTiles = [];
  const floorCols = ['#2b2439', '#332b45', '#2e2740', '#38304c', '#2a2337'];
  for (let r = 0; r < floorRows.length; r++) {
    const row = floorRows[r];
    const tw = r === 0 ? 30 : r === 1 ? 36 : 44;
    const off = r === 0 ? 0 : r === 1 ? 14 : 7;
    for (let x = -off; x < W; x += tw) {
      floorTiles.push({ x: x + 1, y: row.y + (r === 0 ? 2 : 1), w: tw - 2, h: row.h - 2, c: floorCols[Math.floor(rnd() * floorCols.length)] });
    }
  }

  // ================= отрисовка фона =================
  function drawSky(ctx, t) {
    const bands = ['#04050d', '#070818', '#0a0a20', '#100b28', '#180d2d', '#230f31', '#321132', '#421431'];
    const bh = 20;
    for (let i = 0; i < bands.length; i++) px(ctx, 0, i * bh, W, bh, bands[i]);
    // дизеринг на переходах
    for (let i = 1; i < bands.length; i++) {
      for (let x = (i % 2); x < W; x += 2) px(ctx, x, i * bh - 1, 1, 1, bands[i]);
    }
    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * s.sp + s.ph));
      ctx.globalAlpha = a;
      px(ctx, s.x, s.y, s.s, s.s, s.c);
    }
    ctx.globalAlpha = 1;
  }

  function drawMoon(ctx, t) {
    const cx = 352, cy = 60, r = 29;
    // ореол
    const glow = [[r + 26, 0.05], [r + 17, 0.07], [r + 9, 0.1], [r + 4, 0.14]];
    for (const [rr, a] of glow) {
      ctx.globalAlpha = a + Math.sin(t * 1.3) * 0.015;
      px(ctx, cx - rr, cy - rr, rr * 2, rr * 2, '#ff5a3c');
    }
    ctx.globalAlpha = 1;
    // диск
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.sqrt(r * r - dy * dy);
      px(ctx, cx - half, cy + dy, half * 2, 1, '#e8352a');
    }
    // тень снизу
    for (let dy = 4; dy <= r; dy++) {
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      px(ctx, cx - half, cy + dy, half * 2, 1, '#c22520');
    }
    // кратеры
    const craters = [[-9, -8, 7, 5], [8, -3, 5, 4], [-3, 9, 9, 4], [12, 11, 4, 3], [-14, 4, 4, 3], [3, -14, 4, 2]];
    for (const [dx, dy, w, h] of craters) {
      px(ctx, cx + dx - w / 2, cy + dy - h / 2, w, h, '#b5201d');
      px(ctx, cx + dx - w / 2 + 1, cy + dy - h / 2 + 1, w - 2, 1, '#a01a1a');
    }
  }

  function drawPagoda(ctx, cx, baseY, tiers, w, tierH, color, t, lit) {
    let y = baseY, ww = w;
    for (let i = 0; i < tiers; i++) {
      px(ctx, cx - ww / 2, y - tierH, ww, tierH, color);
      if (lit) {
        for (let k = -1; k <= 1; k += 2) {
          const on = Math.sin(t * 2.2 + i * 1.7 + k * 2.1 + cx) > -0.45;
          px(ctx, cx + k * ww * 0.22 - 1, y - tierH * 0.64, 3, 4, on ? '#ffb347' : '#7d4a1c');
        }
      }
      const rw = ww + 14;
      const ry = y - tierH;
      px(ctx, cx - rw / 2 + 3, ry - 3, rw - 6, 2, color);
      px(ctx, cx - rw / 2, ry - 1, rw, 3, color);
      px(ctx, cx - rw / 2 - 4, ry - 3, 3, 3, color);
      px(ctx, cx + rw / 2 + 1, ry - 3, 3, 3, color);
      y = ry - 3;
      ww = Math.max(8, ww - 11);
    }
    px(ctx, cx - 1, y - 12, 2, 12, color);
    px(ctx, cx - 3, y - 7, 6, 2, color);
  }

  function drawSilhouettes(ctx, t) {
    // дальние горы
    for (let x = 0; x < W; x++) px(ctx, x, ridgeFar[x], 1, 156 - ridgeFar[x], '#1a0e2c');
    // пагоды на дальнем плане
    drawPagoda(ctx, 92, 152, 4, 30, 13, '#120a20', t, true);
    drawPagoda(ctx, 268, 152, 3, 22, 11, '#140b22', t, true);
    drawPagoda(ctx, 438, 152, 4, 26, 12, '#120a20', t, true);
    // ближние горы
    for (let x = 0; x < W; x++) px(ctx, x, ridgeNear[x], 1, 160 - ridgeNear[x], '#0f0819');
  }

  function drawFlame(ctx, cx, baseY, w, h, t, sd, cols, speed, rows) {
    rows = rows || 5;
    const n = cols.length;
    for (let k = 0; k < n; k++) {
      const f = 1 - (k / n) * 0.7;
      const ww = w * f, hh = h * f;
      const flick = 1 + Math.sin(t * speed * (1 + k * 0.19) + sd * 1.7 + k * 1.1) * 0.08;
      const lean = Math.sin(t * 5.2 + sd * 0.7) * 0.12 + 0.06;
      for (let i = 0; i < rows; i++) {
        const p = i / (rows - 1);
        const rw = Math.max(1, ww * (1 - Math.pow(p, 1.45)) * (0.82 + 0.18 * Math.sin(t * 12 + sd + i * 1.9 + k * 0.8)));
        const jit = Math.sin(t * 9 + sd + i * 2.3 + k * 0.9) * ww * 0.16 * p + lean * ww * p * p * 2;
        const y0 = baseY - (i + 1) * (hh / rows) * flick;
        px(ctx, cx + jit - rw / 2, y0, rw, (hh / rows) * flick + 1, cols[k]);
      }
    }
  }
  const FIRE = ['#7a1208', '#d92a12', '#ff7a1a', '#ffc93a', '#fff3b0'];

  function drawBrazier(ctx, x, bowlY, t, sd) {
    // стойка
    px(ctx, x - 3, bowlY + 10, 6, GROUND - bowlY - 10, '#1c1626');
    px(ctx, x - 1, bowlY + 10, 2, GROUND - bowlY - 10, '#3a3048');
    px(ctx, x - 9, GROUND - 6, 18, 6, '#231c2e');
    px(ctx, x - 6, GROUND - 9, 12, 3, '#2c2439');
    px(ctx, x - 8, bowlY + 14, 16, 3, '#2c2439');
    // чаша
    px(ctx, x - 13, bowlY, 26, 4, '#2b2236');
    px(ctx, x - 11, bowlY + 4, 22, 4, '#1e1828');
    px(ctx, x - 7, bowlY + 8, 14, 3, '#16111f');
    px(ctx, x - 13, bowlY, 26, 1, '#5a4a6e');
    px(ctx, x - 9, bowlY - 3, 18, 3, '#3a1a10');
    // свечение
    const gl = 0.10 + 0.03 * Math.sin(t * 11 + sd);
    ctx.globalAlpha = gl;
    px(ctx, x - 40, bowlY - 46, 80, 76, '#ff8a1f');
    ctx.globalAlpha = gl * 1.1;
    px(ctx, x - 24, bowlY - 30, 48, 44, '#ffd23f');
    ctx.globalAlpha = 1;
    // пламя (три языка)
    drawFlame(ctx, x, bowlY - 2, 22, 34 + Math.sin(t * 7 + sd) * 3, t, sd, FIRE, 15, 6);
    drawFlame(ctx, x - 6, bowlY - 2, 11, 20, t, sd + 2.2, FIRE, 19, 4);
    drawFlame(ctx, x + 7, bowlY - 2, 10, 17, t, sd + 4.1, FIRE, 21, 4);
  }

  function drawTemple(ctx, t) {
    // стена
    px(ctx, 0, 150, W, GROUND - 150, '#1a1428');
    // карниз / крыша стены
    px(ctx, 0, 145, W, 7, '#0c0814');
    px(ctx, 0, 152, W, 3, '#0a0710');
    for (let x = 0; x < W; x += 10) {
      px(ctx, x + 1, 145, 5, 2, '#231a33');
      px(ctx, x, 150, 10, 2, '#181226');
      px(ctx, x + 4, 152, 2, 2, '#07050c');
    }
    // кирпичи
    for (const b of bricks) px(ctx, b.x, b.y, b.w, b.h, b.c);
    // тёмные швы
    for (let r = 0; r < 8; r++) px(ctx, 0, 156 + r * 10, W, 1, '#120d1e');

    // колонны
    for (const cx of [122, 358]) {
      px(ctx, cx - 8, 158, 16, GROUND - 158, '#3c1622');
      px(ctx, cx - 8, 158, 4, GROUND - 158, '#260c15');
      px(ctx, cx + 3, 158, 3, GROUND - 158, '#5e2536');
      px(ctx, cx - 11, 152, 22, 7, '#241028');
      px(ctx, cx - 11, 224, 22, 10, '#2b2236');
      px(ctx, cx - 11, 224, 22, 2, '#4a3d5e');
    }

    // круговая эмблема за спинами бойцов
    const ex = 240, ey = 193, er = 27;
    ctx.globalAlpha = 0.85;
    for (let dy = -er; dy <= er; dy++) {
      const half = Math.sqrt(er * er - dy * dy);
      const inner = er - 5;
      const ihalf = dy > -inner && dy < inner ? Math.sqrt(inner * inner - dy * dy) : 0;
      px(ctx, ex - half, ey + dy, half - ihalf, 1, '#4a1526');
      px(ctx, ex + ihalf, ey + dy, half - ihalf, 1, '#4a1526');
    }
    ctx.globalAlpha = 1;
    // «пламя» внутри эмблемы
    px(ctx, ex - 2, ey - 12, 4, 20, '#6a1c2e');
    px(ctx, ex - 8, ey - 2, 6, 10, '#6a1c2e');
    px(ctx, ex + 2, ey - 4, 6, 12, '#6a1c2e');
    px(ctx, ex - 12, ey + 8, 24, 3, '#6a1c2e');

    // знамёна
    for (const bx of [154, 304]) {
      const top = 160, bw = 22, bh = 46;
      px(ctx, bx - 2, top - 3, bw + 4, 3, '#3a2a1e');
      for (let yy = 0; yy < bh; yy++) {
        const wav = Math.round(Math.sin(t * 3 + yy * 0.25 + bx) * 2);
        px(ctx, bx + wav, top + yy, bw, 1, yy % 8 === 0 ? '#5e0f1c' : '#7d1626');
        px(ctx, bx + wav, top + yy, 3, 1, '#93202f');
        px(ctx, bx + wav + bw - 3, top + yy, 3, 1, '#5a0e1a');
      }
      // раздвоенный низ
      const wv = Math.round(Math.sin(t * 3 + bh * 0.25 + bx) * 2);
      px(ctx, bx + wv, top + bh, 7, 5, '#6e1320');
      px(ctx, bx + wv + 15, top + bh, 7, 4, '#6e1320');
      // золотая эмблема-ромб
      const mx = bx + 11, my = top + 22;
      for (let dy = -7; dy <= 7; dy++) {
        const half = Math.round(7 - Math.abs(dy));
        px(ctx, mx - half, my + dy, half * 2 + 1, 1, Math.abs(dy) === 7 ? '#7a5216' : '#e0a52e');
      }
      px(ctx, mx - 2, my - 4, 5, 8, '#a3222a');
    }

    // факелы-чаши по краям
    drawBrazier(ctx, 36, 176, t, 0.3);
    drawBrazier(ctx, 444, 176, t, 2.4);
  }

  function drawFloor(ctx, t) {
    px(ctx, 0, GROUND, W, 2, '#8a80a8');
    px(ctx, 0, GROUND + 2, W, 1, '#4b4263');
    px(ctx, 0, GROUND + 3, W, H - GROUND - 3, '#15101f');
    for (const tl of floorTiles) px(ctx, tl.x, tl.y, tl.w, tl.h, tl.c);
    // трещины и выбоины
    px(ctx, 88, 241, 10, 1, '#15101f'); px(ctx, 94, 242, 1, 4, '#15101f'); px(ctx, 95, 245, 6, 1, '#15101f');
    px(ctx, 268, 250, 12, 1, '#15101f'); px(ctx, 274, 251, 1, 5, '#15101f');
    px(ctx, 398, 240, 8, 1, '#15101f'); px(ctx, 402, 241, 1, 3, '#15101f');
    px(ctx, 186, 262, 10, 1, '#15101f'); px(ctx, 192, 261, 1, 3, '#15101f');
    // тёплый отсвет факелов на полу
    const fl = 0.13 + 0.04 * Math.sin(t * 9.5);
    ctx.globalAlpha = fl; px(ctx, 0, GROUND + 1, 92, H - GROUND - 1, '#ff8a1f');
    ctx.globalAlpha = fl * 0.8; px(ctx, 0, GROUND + 1, 46, H - GROUND - 1, '#ffd23f');
    ctx.globalAlpha = fl; px(ctx, W - 92, GROUND + 1, 92, H - GROUND - 1, '#ff8a1f');
    ctx.globalAlpha = fl * 0.8; px(ctx, W - 46, GROUND + 1, 46, H - GROUND - 1, '#ffd23f');
    ctx.globalAlpha = 1;
    // холодный блик луны в центре
    ctx.globalAlpha = 0.06; px(ctx, 220, GROUND + 1, 140, H - GROUND - 1, '#ff7a6a'); ctx.globalAlpha = 1;
  }

  // ================= частицы атмосферы =================
  const Arena = {
    t: 0,
    embers: [], smoke: [],
    reset() { this.embers.length = 0; this.smoke.length = 0; },
    update(dt) {
      this.t += dt;
      const t = this.t;
      for (const tx of [36, 444]) {
        if (Math.random() < dt * 26) {
          this.embers.push({
            x: tx + (Math.random() - 0.5) * 14, y: 168 - Math.random() * 22,
            vx: (Math.random() - 0.5) * 16 + (tx < 240 ? 6 : -6), vy: -24 - Math.random() * 34,
            life: 0, max: 0.6 + Math.random() * 1.0, size: Math.random() < 0.3 ? 2 : 1,
            col: Math.random() < 0.4 ? '#ffd23f' : Math.random() < 0.6 ? '#ff8a1f' : '#ff4b2b'
          });
        }
        if (Math.random() < dt * 5) {
          this.smoke.push({
            x: tx + (Math.random() - 0.5) * 8, y: 140 - Math.random() * 10,
            vx: (tx < 240 ? 1 : -1) * (4 + Math.random() * 8), vy: -9 - Math.random() * 8,
            life: 0, max: 2.6 + Math.random() * 1.6, size: 6 + Math.random() * 5, col: '#2c2438'
          });
        }
      }
      if (Math.random() < dt * 6) {
        this.embers.push({
          x: Math.random() * W, y: 246 + Math.random() * 22, vx: (Math.random() - 0.5) * 12 + 5, vy: -9 - Math.random() * 13,
          life: 0, max: 2 + Math.random() * 2, size: 1, col: Math.random() < 0.5 ? '#ff8a1f' : '#ffd23f'
        });
      }
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const e = this.embers[i]; e.life += dt; e.x += e.vx * dt; e.y += e.vy * dt;
        e.vx += Math.sin(t * 6 + e.max * 10) * 10 * dt;
        if (e.life > e.max) this.embers.splice(i, 1);
      }
      for (let i = this.smoke.length - 1; i >= 0; i--) {
        const s = this.smoke[i]; s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.size += dt * 4;
        if (s.life > s.max) this.smoke.splice(i, 1);
      }
    },
    draw(ctx) {
      const t = this.t;
      drawSky(ctx, t);
      drawMoon(ctx, t);
      drawSilhouettes(ctx, t);
      drawTemple(ctx, t);
      drawFloor(ctx, t);
      // дым
      for (const s of this.smoke) {
        const k = s.life / s.max;
        ctx.globalAlpha = (1 - k) * 0.22 * Math.min(1, k * 6);
        const sz = s.size;
        px(ctx, s.x - sz / 2, s.y - sz / 2, sz, sz, s.col);
        px(ctx, s.x - sz * 0.2, s.y - sz * 0.75, sz * 0.7, sz * 0.5, s.col);
        px(ctx, s.x - sz * 0.8, s.y - sz * 0.1, sz * 0.6, sz * 0.5, s.col);
      }
      ctx.globalAlpha = 1;
      // искры
      for (const e of this.embers) {
        const k = e.life / e.max;
        ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        px(ctx, e.x, e.y, e.size, e.size, k < 0.15 ? '#fff3b0' : e.col);
      }
      ctx.globalAlpha = 1;
    }
  };

  FF.Arena = Arena;
  FF.view = { W, H, GROUND };
})();
