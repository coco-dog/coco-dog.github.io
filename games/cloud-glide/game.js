/* ============================================================
   云端漫游 · Cloud Glide
   俯视角无限飞行小游戏，纯 Canvas 程序化绘制，无外部素材。
   ============================================================ */
(function () {
  'use strict';

  // ---------------- 基础 ----------------
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 800, H = 600, DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mod(n, m) { return ((n % m) + m) % m; }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function rgb(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function ellipse(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); g.fill(); }

  // ---------------- 预渲染精灵 ----------------
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  var glowSprite = (function () {
    var c = makeCanvas(160, 160), g = c.getContext('2d');
    var grd = g.createRadialGradient(80, 80, 0, 80, 80, 80);
    grd.addColorStop(0, 'rgba(255,234,186,0.95)');
    grd.addColorStop(0.35, 'rgba(255,214,140,0.42)');
    grd.addColorStop(0.7, 'rgba(255,198,116,0.12)');
    grd.addColorStop(1, 'rgba(255,190,100,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 160, 160);
    return c;
  })();

  var cloudSprite = (function () {
    var c = makeCanvas(320, 180), g = c.getContext('2d');
    function puff(cx, cy, r) {
      var grd = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.6, 'rgba(255,255,255,0.97)');
      grd.addColorStop(0.85, 'rgba(252,253,255,0.5)');
      grd.addColorStop(1, 'rgba(250,252,255,0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    }
    var puffs = [[160, 96, 54], [108, 108, 40], [212, 106, 38], [136, 74, 38], [188, 72, 33], [162, 114, 42]];
    for (var i = 0; i < puffs.length; i++) puff(puffs[i][0], puffs[i][1], puffs[i][2]);
    return c;
  })();

  var cloudShadowSprite = (function () {
    var c = makeCanvas(200, 120), g = c.getContext('2d');
    var grd = g.createRadialGradient(100, 60, 0, 100, 60, 100);
    grd.addColorStop(0, 'rgba(88,110,128,0.30)');
    grd.addColorStop(0.55, 'rgba(88,110,128,0.13)');
    grd.addColorStop(1, 'rgba(88,110,128,0)');
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(100, 60, 100, 60, 0, 0, TAU); g.fill();
    return c;
  })();

  var grainPattern = (function () {
    var c = makeCanvas(128, 128), g = c.getContext('2d');
    var img = g.createImageData(128, 128);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = 120 + Math.random() * 120;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.random() * 26;
    }
    g.putImageData(img, 0, 0);
    return ctx.createPattern(c, 'repeat');
  })();

  // ---------------- 生物群系 ----------------
  var BIOMES = [
    {
      key: 'snow', name: '雪境',
      base: [231, 238, 244],
      tex: [[214, 227, 236], [243, 248, 251], [222, 233, 241]],
      river: null, road: null,
      riverCurve: { m: 0.55, a1: 0.06, p1: 0.4, q1: 0.0026, a2: 0.03, p2: 1.1, q2: 0.0081 },
      roadCurve: { m: 0.42, a1: 0.05, p1: 1.2, q1: 0.0031, a2: 0.02, p2: 0.3, q2: 0.0072 }
    },
    {
      key: 'farm', name: '田园',
      base: [205, 220, 186],
      tex: [[190, 209, 168], [214, 226, 194], [176, 199, 158]],
      river: { c1: [146, 178, 202], c2: [124, 160, 190], bank: [204, 214, 196] },
      road: { c: [211, 193, 157], edge: [188, 168, 137] },
      riverCurve: { m: 0.70, a1: 0.15, p1: 2.1, q1: 0.0038, a2: 0.045, p2: 0.7, q2: 0.0092 },
      roadCurve: { m: 0.38, a1: 0.07, p1: 0.8, q1: 0.0029, a2: 0.025, p2: 2.4, q2: 0.0079 }
    },
    {
      key: 'savanna', name: '荒原',
      base: [226, 188, 156],
      tex: [[214, 172, 140], [238, 206, 178], [204, 162, 130]],
      river: { c1: [143, 202, 196], c2: [116, 184, 178], bank: [232, 210, 182] },
      road: { c: [214, 188, 152], edge: [190, 163, 132] },
      riverCurve: { m: 0.76, a1: 0.14, p1: 1.3, q1: 0.0036, a2: 0.05, p2: 2.9, q2: 0.0088 },
      roadCurve: { m: 0.34, a1: 0.06, p1: 2.2, q1: 0.0033, a2: 0.03, p2: 1.6, q2: 0.0086 }
    },
    {
      key: 'autumn', name: '秋林',
      base: [223, 208, 180],
      tex: [[211, 193, 164], [232, 219, 194], [204, 180, 148]],
      river: { c1: [150, 178, 190], c2: [128, 158, 176], bank: [220, 208, 184] },
      road: { c: [204, 179, 145], edge: [181, 156, 126] },
      riverCurve: { m: 0.63, a1: 0.16, p1: 0.2, q1: 0.0032, a2: 0.05, p2: 1.9, q2: 0.0079 },
      roadCurve: { m: 0.46, a1: 0.08, p1: 2.7, q1: 0.0027, a2: 0.03, p2: 0.9, q2: 0.0083 }
    }
  ];
  var BIOME_N = BIOMES.length;
  var BAND_LEN = 2200;
  var BLEND = 520; // 群系过渡宽度（飞行坐标）

  // ---------------- 世界数据 ----------------
  var bands = new Map();

  function sy(f) { return H * 0.62 + state.travel - f; }

  function blendAt(f) {
    var i = Math.floor(f / BAND_LEN);
    var local = f - i * BAND_LEN;
    var t = smoothstep(BAND_LEN - BLEND, BAND_LEN, local);
    return { a: BIOMES[mod(i, BIOME_N)], b: BIOMES[mod(i + 1, BIOME_N)], t: t };
  }

  function groundColorAt(f) {
    var w = blendAt(f);
    return rgb(mix(w.a.base, w.b.base, w.t));
  }

  function buildBand(i) {
    var rnd = mulberry32(i * 9781 + 1237);
    var bi = mod(i, BIOME_N);
    var bm = BIOMES[bi];
    var band = {
      i: i, bi: bi, bm: bm,
      f0: i * BAND_LEN, f1: (i + 1) * BAND_LEN,
      tex: [], props: [], stars: [], fields: [], patches: []
    };

    // 底纹（细碎颗粒，避免大块色斑）
    for (var k = 0; k < 54; k++) {
      band.tex.push({
        xf: rnd(), f: band.f0 + rnd() * BAND_LEN,
        rx: 19 + rnd() * 58, ry: 13 + rnd() * 44,
        c: bm.tex[(rnd() * bm.tex.length) | 0], a: 0.05 + rnd() * 0.09
      });
    }

    // 地表色斑（打破平坦感）
    if (bi === 0) {
      for (var q0 = 0; q0 < 14; q0++) {
        band.patches.push({
          xf: rnd(), f: band.f0 + rnd() * BAND_LEN,
          rx: 70 + rnd() * 120, ry: 40 + rnd() * 80,
          rot: rnd() * 3, c: [214, 229, 240], a: 0.10 + rnd() * 0.10
        });
      }
    } else if (bi === 2) {
      for (var q2 = 0; q2 < 16; q2++) {
        band.patches.push({
          xf: rnd(), f: band.f0 + rnd() * BAND_LEN,
          rx: 70 + rnd() * 140, ry: 40 + rnd() * 90,
          rot: rnd() * 3, c: [212, 171, 139], a: 0.06 + rnd() * 0.08
        });
      }
    } else if (bi === 3) {
      for (var q3 = 0; q3 < 12; q3++) {
        band.patches.push({
          xf: rnd(), f: band.f0 + rnd() * BAND_LEN,
          rx: 70 + rnd() * 130, ry: 45 + rnd() * 80,
          rot: rnd() * 3, c: [209, 190, 160], a: 0.06 + rnd() * 0.07
        });
      }
    }

    // 田园格子田
    if (bi === 1) {
      var pal = [[211, 199, 152], [190, 208, 170], [172, 194, 200], [224, 211, 174], [184, 202, 158], [202, 188, 155], [166, 190, 172]];
      var fcur = band.f0 - 40;
      while (fcur < band.f1 + 40) {
        var hh = 96 + rnd() * 84;
        var x = -0.08;
        while (x < 1.08) {
          var ww = 0.11 + rnd() * 0.16;
          band.fields.push({
            xf: x + ww / 2, f: fcur + hh / 2, wf: ww, hf: hh,
            c: pal[(rnd() * pal.length) | 0], stripes: rnd() < 0.42,
            ang: (rnd() - 0.5) * 0.10, alpha: 0.5 + rnd() * 0.35
          });
          x += ww + 0.004;
        }
        fcur += hh + 5;
      }
    }

    // 装饰物
    function push(type, extra) {
      var p = { type: type, xf: 0.04 + rnd() * 0.92, f: band.f0 + rnd() * BAND_LEN, s: 0.8 + rnd() * 0.5 };
      if (extra) for (var q in extra) p[q] = extra[q];
      band.props.push(p);
    }

    if (bi === 0) {
      for (var a1 = 0; a1 < 22; a1++) push('pine', { s: 0.85 + rnd() * 0.55, glow: rnd() < 0.4, snow: rnd() < 0.85 });
      for (var a2 = 0; a2 < 26; a2++) push('pine', { s: 0.42 + rnd() * 0.3, glow: false, snow: rnd() < 0.7 });
      for (var a3 = 0; a3 < 22; a3++) push('bush', { s: 0.5 + rnd() * 0.6, berries: rnd() < 0.55 });
      for (var a4 = 0; a4 < 5; a4++) push('hut', { s: 0.75 + rnd() * 0.45, warm: true });
      for (var a5 = 0; a5 < 4; a5++) push('snowman', { s: 0.7 + rnd() * 0.4 });
      for (var a6 = 0; a6 < 5; a6++) push('fence', { s: 0.7 + rnd() * 0.5, rot: (rnd() - 0.5) * 0.5 });
      for (var a7 = 0; a7 < 16; a7++) push('rock', { s: 0.4 + rnd() * 0.4 });
      for (var a8 = 0; a8 < 46; a8++) push('pebble', { s: 0.6 + rnd() * 0.9 });
    } else if (bi === 1) {
      for (var b1 = 0; b1 < 20; b1++) push('tree', { s: 0.8 + rnd() * 0.5, c: rnd() < 0.5 ? 1 : 0 });
      for (var b2 = 0; b2 < 14; b2++) push('bush', { s: 0.55 + rnd() * 0.5, berries: false });
      for (var b3 = 0; b3 < 3; b3++) push('farmhouse', { s: 0.7 + rnd() * 0.35 });
      for (var b4 = 0; b4 < 12; b4++) push('rock', { s: 0.35 + rnd() * 0.3 });
      for (var b5 = 0; b5 < 30; b5++) push('pebble', { s: 0.6 + rnd() * 0.8 });
    } else if (bi === 2) {
      for (var c1 = 0; c1 < 20; c1++) push('acacia', { s: 0.8 + rnd() * 0.55 });
      for (var c2 = 0; c2 < 40; c2++) push('drybush', { s: 0.5 + rnd() * 0.5 });
      for (var c3 = 0; c3 < 64; c3++) push('tuft', { s: 0.5 + rnd() * 0.6 });
      for (var c4 = 0; c4 < 10; c4++) push('rock', { s: 0.4 + rnd() * 0.5 });
      for (var c5 = 0; c5 < 26; c5++) push('pebble', { s: 0.6 + rnd() * 0.8 });
    } else {
      for (var d1 = 0; d1 < 24; d1++) push('autumn', { s: 0.75 + rnd() * 0.55, c: (rnd() * 3) | 0 });
      for (var d2 = 0; d2 < 16; d2++) push('bush', { s: 0.5 + rnd() * 0.5, berries: false });
      for (var d3 = 0; d3 < 10; d3++) push('mushroom', { s: 0.6 + rnd() * 0.5 });
      for (var d4 = 0; d4 < 6; d4++) push('log', { s: 0.7 + rnd() * 0.4, rot: 0.2 + rnd() * 0.8 });
      for (var d5 = 0; d5 < 30; d5++) push('pebble', { s: 0.6 + rnd() * 0.8 });
    }

    band.props.sort(function (p, q) { return q.f - p.f; });

    // 收集物
    var nStars = 2 + ((rnd() * 2) | 0);
    for (var s1 = 0; s1 < nStars; s1++) {
      band.stars.push({
        xf: 0.08 + rnd() * 0.84,
        f: band.f0 + 200 + rnd() * (BAND_LEN - 400),
        phase: rnd() * TAU, taken: false
      });
    }

    return band;
  }

  function getBand(i) {
    var b = bands.get(i);
    if (b) return b;
    b = buildBand(i);
    bands.set(i, b);
    if (bands.size > 9) {
      var oldest = null, far = -1;
      bands.forEach(function (v, k) {
        var d = Math.abs(k * BAND_LEN - state.travel);
        if (d > far) { far = d; oldest = k; }
      });
      if (oldest !== null) bands.delete(oldest);
    }
    return b;
  }

  // ---------------- 状态 ----------------
  var state = {
    travel: BAND_LEN * 0.55,
    speed: 350, targetSpeed: 350,
    score: 0, dist: 0,
    paused: false, started: false
  };
  var plane = { x: W / 2, vx: 0, angle: 0, propPhase: 0 };
  var keys = { left: false, right: false, boost: false, brake: false };
  var pointer = { active: false, x: 0 };
  var clouds = [], frontClouds = [], dust = [], pops = [], sparks = [];
  var time = 0, ambientAcc = 0;

  function resetWorld() {
    state.travel = BAND_LEN * 0.55;
    state.speed = state.targetSpeed = 350;
    state.score = 0;
    state.dist = 0;
    plane.x = W / 2; plane.vx = 0; plane.angle = 0;
    bands.clear();
    pops.length = 0; sparks.length = 0; dust.length = 0;
    updateHud();
  }

  function initClouds() {
    clouds.length = 0; frontClouds.length = 0;
    for (var i = 0; i < 6; i++) {
      clouds.push({
        x: Math.random() * W, y: Math.random() * H,
        s: 0.42 + Math.random() * 0.5, a: 0.48 + Math.random() * 0.28,
        vx: (Math.random() - 0.5) * 14, rot: (Math.random() - 0.5) * 0.12
      });
    }
    for (var j = 0; j < 2; j++) {
      frontClouds.push({
        x: Math.random() * W, y: Math.random() * H,
        s: 1.15 + Math.random() * 0.7, a: 0.20 + Math.random() * 0.16,
        vx: (Math.random() - 0.5) * 22, rot: (Math.random() - 0.5) * 0.2
      });
    }
  }

  function updateHud() {
    var sc = document.getElementById('score');
    var ds = document.getElementById('dist');
    if (sc) sc.textContent = state.score;
    if (ds) ds.textContent = Math.floor(state.dist).toLocaleString('en-US');
  }

  // ---------------- 绘制：地面 ----------------
  function drawGround() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    var step = 90;
    for (var y = 0; y <= H + step; y += step) {
      var f = H * 0.62 + state.travel - y;
      g.addColorStop(clamp(y / H, 0, 1), groundColorAt(f));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var light = ctx.createRadialGradient(W * 0.28, -H * 0.15, 0, W * 0.28, -H * 0.15, Math.max(W, H) * 0.95);
    light.addColorStop(0, 'rgba(255,255,255,0.20)');
    light.addColorStop(0.55, 'rgba(255,255,255,0.04)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, W, H);
  }

  // ---------------- 绘制：装饰 ----------------
  function shadow(x, y, rx, ry, a) {
    ctx.fillStyle = 'rgba(60,82,96,' + (a || 0.10) + ')';
    ellipse(ctx, x, y, rx, ry);
  }

  var DRAW = {
    pine: function (p, x, y, s) {
      shadow(x + 9 * s, y + 2 * s, 15 * s, 6 * s);
      var h = 58 * s, w = 34 * s;
      if (p.glow) {
        ctx.globalAlpha *= 0.72;
        ctx.drawImage(glowSprite, x - 46 * s, y - 34 * s, 92 * s, 92 * s);
      }
      ctx.fillStyle = '#7a5a44';
      ctx.fillRect(x - 2.4 * s, y - h * 0.14, 4.8 * s, h * 0.14);
      var greens = ['#2b6a52', '#33765a', '#3c8464'];
      for (var i = 0; i < 3; i++) {
        var ly = y - h * 0.13 - i * h * 0.25;
        var lw = w * (1 - i * 0.22);
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.moveTo(x, ly - h * 0.36);
        ctx.lineTo(x - lw / 2, ly);
        ctx.lineTo(x + lw / 2, ly);
        ctx.closePath();
        ctx.fill();
        if (p.snow) {
          ctx.fillStyle = 'rgba(247,251,254,0.88)';
          ctx.beginPath();
          ctx.moveTo(x, ly - h * 0.36 + h * 0.03);
          ctx.lineTo(x - lw * 0.25, ly - lw * 0.12);
          ctx.quadraticCurveTo(x, ly - lw * 0.2, x + lw * 0.25, ly - lw * 0.12);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (p.glow) {
        ctx.fillStyle = 'rgba(255,224,150,0.95)';
        for (var k = 0; k < 3; k++) {
          var ang = (k / 3) * TAU + p.f * 0.01;
          ctx.beginPath();
          ctx.arc(x + Math.cos(ang) * w * 0.26, y - h * 0.32 + Math.sin(ang) * w * 0.16, 1.7 * s, 0, TAU);
          ctx.fill();
        }
      }
    },

    bush: function (p, x, y, s) {
      shadow(x + 4 * s, y + 3 * s, 13 * s, 5.5 * s, 0.08);
      var r = 8 * s;
      ctx.fillStyle = '#3f7a5b';
      ellipse(ctx, x - r * 0.8, y - r * 0.2, r, r * 0.85);
      ellipse(ctx, x + r * 0.85, y - r * 0.1, r * 0.9, r * 0.8);
      ctx.fillStyle = '#4a8b66';
      ellipse(ctx, x, y - r * 0.7, r * 1.05, r * 0.95);
      ctx.fillStyle = 'rgba(126,175,145,0.55)';
      ellipse(ctx, x - r * 0.2, y - r * 1.0, r * 0.55, r * 0.4);
      if (p.berries) {
        ctx.fillStyle = '#cf5b52';
        var pts = [[-0.7, 0.1], [0.6, -0.2], [0.1, -0.9], [-0.4, -0.8]];
        for (var i = 0; i < pts.length; i++) {
          ctx.beginPath();
          ctx.arc(x + pts[i][0] * r, y + pts[i][1] * r, 1.8 * s, 0, TAU);
          ctx.fill();
        }
      }
    },

    hut: function (p, x, y, s) {
      shadow(x + 6 * s, y + 3 * s, 22 * s, 8 * s);
      var w = 34 * s, h = 22 * s;
      ctx.fillStyle = '#f0e7d6';
      rr(ctx, x - w / 2, y - h, w, h, 2 * s); ctx.fill();
      ctx.fillStyle = 'rgba(190,175,155,0.35)';
      ctx.fillRect(x - w / 2, y - h * 0.32, w, h * 0.14);
      ctx.fillStyle = '#a2705a';
      ctx.beginPath();
      ctx.moveTo(x, y - h - 16 * s);
      ctx.lineTo(x + w * 0.62, y - h + 2 * s);
      ctx.lineTo(x - w * 0.62, y - h + 2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(248,252,255,0.92)';
      ctx.beginPath();
      ctx.moveTo(x, y - h - 16 * s);
      ctx.lineTo(x + w * 0.3, y - h - 6.5 * s);
      ctx.lineTo(x - w * 0.3, y - h - 6.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,214,142,0.95)';
      ctx.fillRect(x - 4 * s, y - h * 0.62, 8 * s, 7 * s);
      ctx.fillStyle = '#8a6a54';
      ctx.fillRect(x + w * 0.18, y - h * 0.55, 6 * s, h * 0.55);
      if (p.warm) {
        ctx.globalAlpha *= 0.45;
        ctx.drawImage(glowSprite, x - 34 * s, y - h - 20 * s, 68 * s, 68 * s);
      }
    },

    farmhouse: function (p, x, y, s) {
      shadow(x + 8 * s, y + 4 * s, 30 * s, 11 * s);
      var w = 52 * s, h = 30 * s;
      ctx.fillStyle = '#f4ecdc';
      rr(ctx, x - w / 2, y - h, w, h, 2 * s); ctx.fill();
      ctx.fillStyle = '#b26a55';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.56, y - h + 3 * s);
      ctx.lineTo(x, y - h - 20 * s);
      ctx.lineTo(x + w * 0.56, y - h + 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(120,80,60,0.3)';
      ctx.fillRect(x - w * 0.5, y - h * 0.5, w, 2 * s);
      ctx.fillStyle = 'rgba(255,214,142,0.9)';
      ctx.fillRect(x - w * 0.3, y - h * 0.72, 8 * s, 8 * s);
      ctx.fillRect(x + w * 0.12, y - h * 0.72, 8 * s, 8 * s);
      ctx.fillStyle = '#8d6b52';
      ctx.fillRect(x - 5 * s, y - h * 0.42, 10 * s, h * 0.42);
    },

    snowman: function (p, x, y, s) {
      shadow(x + 5 * s, y + 2 * s, 12 * s, 5 * s, 0.09);
      ctx.fillStyle = '#f7fbfe';
      ellipse(ctx, x, y - 6 * s, 9 * s, 8 * s);
      ellipse(ctx, x, y - 17 * s, 6.6 * s, 6 * s);
      ellipse(ctx, x, y - 25 * s, 5 * s, 4.6 * s);
      ctx.fillStyle = '#3b4a52';
      ctx.fillRect(x - 3.4 * s, y - 31 * s, 6.8 * s, 4 * s);
      ctx.fillRect(x - 5.4 * s, y - 28 * s, 10.8 * s, 1.8 * s);
      ctx.fillStyle = '#e08a4e';
      ctx.beginPath();
      ctx.moveTo(x, y - 25 * s);
      ctx.lineTo(x + 4.5 * s, y - 24.2 * s);
      ctx.lineTo(x, y - 23.4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3b4a52';
      ctx.beginPath(); ctx.arc(x - 1.6 * s, y - 26 * s, 0.9 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 1.6 * s, y - 26 * s, 0.9 * s, 0, TAU); ctx.fill();
    },

    fence: function (p, x, y, s) {
      var len = 120 * s;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rot || 0);
      ctx.strokeStyle = 'rgba(120,112,104,0.4)';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.quadraticCurveTo(0, 10 * s, len / 2, 0);
      ctx.stroke();
      for (var i = 0; i < 9; i++) {
        var t = i / 8;
        var px = -len / 2 + t * len;
        var py = Math.sin(t * Math.PI) * 5 * s;
        var fw = 5.5 * s, fh = 11 * s;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate((i % 2 === 0 ? 1 : -1) * 0.06);
        ctx.fillStyle = i % 2 === 0 ? '#c9584a' : '#f4efe4';
        rr(ctx, -fw / 2, 0, fw, fh, 1.2 * s);
        ctx.fill();
        if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.fillRect(-fw / 2, fh * 0.32, fw, fh * 0.2);
        }
        ctx.restore();
      }
      ctx.restore();
    },

    rock: function (p, x, y, s) {
      shadow(x + 3 * s, y + 2 * s, 8 * s, 3.5 * s, 0.08);
      ctx.fillStyle = '#b9b8b2';
      ellipse(ctx, x, y - 3 * s, 8 * s, 5.5 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ellipse(ctx, x - 2 * s, y - 5 * s, 4 * s, 2.4 * s);
    },

    pebble: function (p, x, y, s) {
      ctx.fillStyle = 'rgba(150,136,116,0.26)';
      ctx.beginPath(); ctx.ellipse(x, y, 1.9 * s, 1.5 * s, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(170,158,138,0.20)';
      ctx.beginPath(); ctx.ellipse(x + 3.8 * s, y + 1.6 * s, 1.2 * s, 1 * s, 0, 0, TAU); ctx.fill();
    },

    tree: function (p, x, y, s) {
      shadow(x + 7 * s, y + 2 * s, 16 * s, 6 * s);
      ctx.fillStyle = '#8a6a4e';
      ctx.fillRect(x - 2 * s, y - 16 * s, 4 * s, 16 * s);
      var c = p.c === 1 ? ['#4e8a5c', '#5c9a68', '#71ac7a'] : ['#3f7f57', '#4d8f61', '#5fa06e'];
      ctx.fillStyle = c[0];
      ellipse(ctx, x - 9 * s, y - 24 * s, 11 * s, 9 * s);
      ellipse(ctx, x + 9 * s, y - 24 * s, 10 * s, 8.5 * s);
      ctx.fillStyle = c[1];
      ellipse(ctx, x, y - 32 * s, 13 * s, 11 * s);
      ctx.fillStyle = c[2];
      ellipse(ctx, x - 3 * s, y - 36 * s, 7 * s, 5 * s);
    },

    autumn: function (p, x, y, s) {
      shadow(x + 8 * s, y + 2 * s, 18 * s, 7 * s);
      ctx.fillStyle = '#8a6647';
      ctx.fillRect(x - 2.6 * s, y - 14 * s, 5.2 * s, 14 * s);
      var pal = [['#c9743f', '#d98b4d', '#e8a663'], ['#b85f43', '#c97556', '#dc8f6b'], ['#c9a24a', '#d9b45c', '#e8c878']][p.c || 0];
      ctx.fillStyle = pal[0];
      ellipse(ctx, x - 11 * s, y - 22 * s, 12 * s, 10 * s);
      ellipse(ctx, x + 11 * s, y - 21 * s, 11 * s, 9.5 * s);
      ctx.fillStyle = pal[1];
      ellipse(ctx, x, y - 28 * s, 15 * s, 12 * s);
      ctx.fillStyle = pal[2];
      ellipse(ctx, x - 4 * s, y - 32 * s, 8 * s, 5.5 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ellipse(ctx, x + 5 * s, y - 30 * s, 4 * s, 2.6 * s);
    },

    acacia: function (p, x, y, s) {
      shadow(x + 10 * s, y + 1 * s, 20 * s, 6 * s);
      ctx.strokeStyle = '#8c6b4d';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2 * s, y - 24 * s);
      ctx.stroke();
      ctx.fillStyle = '#7f9a5c';
      ellipse(ctx, x - 10 * s, y - 28 * s, 14 * s, 6 * s);
      ctx.fillStyle = '#8aa864';
      ellipse(ctx, x + 10 * s, y - 30 * s, 13 * s, 5.6 * s);
      ctx.fillStyle = '#96b06d';
      ellipse(ctx, x, y - 34 * s, 15 * s, 6 * s);
    },

    drybush: function (p, x, y, s) {
      shadow(x + 4 * s, y + 2 * s, 12 * s, 4.5 * s, 0.08);
      ctx.fillStyle = '#9c8a55';
      ellipse(ctx, x - 6 * s, y - 5 * s, 8 * s, 6 * s);
      ellipse(ctx, x + 6 * s, y - 4 * s, 7 * s, 5.4 * s);
      ctx.fillStyle = '#ab9a63';
      ellipse(ctx, x, y - 8 * s, 9 * s, 7 * s);
      ctx.fillStyle = 'rgba(196,183,133,0.6)';
      ellipse(ctx, x - 2 * s, y - 10 * s, 4.5 * s, 3 * s);
    },

    tuft: function (p, x, y, s) {
      ctx.strokeStyle = 'rgba(146,124,74,0.55)';
      ctx.lineWidth = 1.4 * s;
      for (var i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 2.2 * s, y);
        ctx.quadraticCurveTo(x + i * 3.4 * s, y - 5 * s, x + i * 4.6 * s, y - 8 * s);
        ctx.stroke();
      }
    },

    mushroom: function (p, x, y, s) {
      shadow(x + 2 * s, y + 1 * s, 5 * s, 2 * s, 0.07);
      ctx.fillStyle = '#f1e6d6';
      ctx.fillRect(x - 1.2 * s, y - 5 * s, 2.4 * s, 5 * s);
      ctx.fillStyle = '#c4674f';
      ctx.beginPath();
      ctx.ellipse(x, y - 5 * s, 5 * s, 3.4 * s, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.arc(x - 1.5 * s, y - 6.4 * s, 0.9 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 1.8 * s, y - 5.8 * s, 0.7 * s, 0, TAU); ctx.fill();
    },

    log: function (p, x, y, s) {
      shadow(x + 3 * s, y + 2 * s, 12 * s, 4 * s, 0.08);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rot || 0.3);
      ctx.fillStyle = '#a8836a';
      rr(ctx, -13 * s, -5 * s, 26 * s, 10 * s, 5 * s);
      ctx.fill();
      ctx.fillStyle = '#c3a184';
      ctx.beginPath(); ctx.ellipse(-13 * s, 0, 3 * s, 5 * s, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  };

  // ---------------- 绘制：地面层（底纹 + 田地） ----------------
  function drawBandGround(band) {
    var yTop = sy(band.f1), yBot = sy(band.f0);
    if (yBot < -140 || yTop > H + 140) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-40, yTop, W + 80, yBot - yTop);
    ctx.clip();

    function edge(f) {
      return clamp(Math.min((f - band.f0) / 190, (band.f1 - f) / 190), 0, 1);
    }

    for (var i = 0; i < band.tex.length; i++) {
      var t = band.tex[i];
      var a = edge(t.f) * t.a;
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = rgb(t.c);
      var y = sy(t.f);
      if (y < -200 || y > H + 200) continue;
      ellipse(ctx, t.xf * W, y, t.rx * (W / 1100), t.ry * (W / 1100));
    }
    ctx.globalAlpha = 1;

    for (var q = 0; q < band.patches.length; q++) {
      var pt = band.patches[q];
      var py2 = sy(pt.f);
      if (py2 < -220 || py2 > H + 220) continue;
      var pa = edge(pt.f) * pt.a;
      if (pa <= 0.01) continue;
      ctx.globalAlpha = pa;
      ctx.fillStyle = rgb(pt.c);
      ctx.save();
      ctx.translate(pt.xf * W, py2);
      ctx.rotate(pt.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.rx * (W / 1100), pt.ry * (W / 1100), 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    for (var j = 0; j < band.fields.length; j++) {
      var fd = band.fields[j];
      var fy = sy(fd.f);
      if (fy < -180 || fy > H + 180) continue;
      var a2 = edge(fd.f) * fd.alpha;
      if (a2 <= 0.02) continue;
      ctx.globalAlpha = a2;
      ctx.save();
      ctx.translate(fd.xf * W, fy);
      ctx.rotate(fd.ang);
      var w = fd.wf * W, h = fd.hf;
      ctx.fillStyle = rgb(fd.c);
      rr(ctx, -w / 2, -h / 2, w, h, 7);
      ctx.fill();
      if (fd.stripes) {
        ctx.save();
        rr(ctx, -w / 2, -h / 2, w, h, 7);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        for (var k = -w; k < w; k += 9) {
          ctx.beginPath();
          ctx.moveTo(k, -h / 2);
          ctx.lineTo(k, h / 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---------------- 绘制：河流 / 道路（连续带状） ----------------
  function ribbonX(f, kind) {
    var w = blendAt(f);
    var A = w.a[kind + 'Curve'], B = w.b[kind + 'Curve'];
    var m = lerp(A.m, B.m, w.t);
    var a1 = lerp(A.a1, B.a1, w.t), p1 = lerp(A.p1, B.p1, w.t), q1 = lerp(A.q1, B.q1, w.t);
    var a2 = lerp(A.a2, B.a2, w.t), p2 = lerp(A.p2, B.p2, w.t), q2 = lerp(A.q2, B.q2, w.t);
    return W * (m + a1 * Math.sin(f * q1 + p1) + a2 * Math.sin(f * q2 + p2));
  }

  function ribbonWidth(f, kind, maxW, extra) {
    var w = blendAt(f);
    var fa = w.a[kind] ? 1 : 0;
    var fb = w.b[kind] ? 1 : 0;
    return Math.max(0, maxW * lerp(fa, fb, w.t) + (extra || 0));
  }

  function ribbonColor(f, kind, slot) {
    var w = blendAt(f);
    var ca = w.a[kind] ? w.a[kind][slot] : w.a.base;
    var cb = w.b[kind] ? w.b[kind][slot] : w.b.base;
    return mix(ca, cb, w.t);
  }

  function buildRibbonPath(kind, maxW, extra) {
    var N = 46;
    var fTop = state.travel + 1.55 * H, fBot = state.travel - 1.05 * H;
    var left = [], right = [];
    for (var i = 0; i <= N; i++) {
      var f = lerp(fTop, fBot, i / N);
      var x = ribbonX(f, kind);
      var w = ribbonWidth(f, kind, maxW, extra) / 2;
      var y = sy(f);
      left.push([x - w, y]);
      right.push([x + w, y]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (var a = 1; a < left.length; a++) ctx.lineTo(left[a][0], left[a][1]);
    for (var b = right.length - 1; b >= 0; b--) ctx.lineTo(right[b][0], right[b][1]);
    ctx.closePath();
  }

  function verticalGradient(kind, slot, minAlpha) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    for (var y = 0; y <= H; y += 56) {
      var f = state.travel + 0.62 * H - y;
      g.addColorStop(clamp(y / H, 0, 1), rgb(ribbonColor(f, kind, slot)));
    }
    return g;
  }

  function drawRibbons() {
    var riverW = Math.max(56, W * 0.076);
    var roadW = Math.max(18, W * 0.024);

    // 道路：先描边再填充
    buildRibbonPath('road', roadW, 5);
    ctx.fillStyle = verticalGradient('road', 'edge', 0);
    ctx.fill();
    buildRibbonPath('road', roadW, 0);
    ctx.fillStyle = verticalGradient('road', 'c', 0);
    ctx.fill();

    // 河流
    buildRibbonPath('river', riverW, 11);
    ctx.fillStyle = verticalGradient('river', 'bank', 0);
    ctx.fill();
    buildRibbonPath('river', riverW, 0);
    ctx.fillStyle = verticalGradient('river', 'c1', 0);
    ctx.fill();

    // 水面高光
    ctx.save();
    buildRibbonPath('river', riverW * 0.45, 0);
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.fill();
    ctx.restore();
  }

  // ---------------- 绘制：装饰层 ----------------
  function drawBandProps(band) {
    var yTop = sy(band.f1), yBot = sy(band.f0);
    if (yBot < -160 || yTop > H + 160) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-60, yTop, W + 120, yBot - yTop);
    ctx.clip();

    function edge(f) {
      return clamp(Math.min((f - band.f0) / 170, (band.f1 - f) / 170), 0, 1);
    }

    for (var m = 0; m < band.props.length; m++) {
      var p = band.props[m];
      var py = sy(p.f);
      if (py < -150 || py > H + 150) continue;
      var e = edge(p.f);
      if (e <= 0.02) continue;
      var fn = DRAW[p.type];
      if (!fn) continue;
      ctx.save();
      ctx.globalAlpha = e;
      fn(p, p.xf * W, py, p.s);
      ctx.restore();
    }

    for (var n = 0; n < band.stars.length; n++) {
      var st = band.stars[n];
      if (st.taken) continue;
      var syy = sy(st.f);
      if (syy < -80 || syy > H + 80) continue;
      var e2 = edge(st.f);
      if (e2 <= 0.02) continue;
      var bob = Math.sin(time * 2 + st.phase) * 4;
      drawSparkle(st.xf * W, syy + bob, 9 + Math.sin(time * 3 + st.phase) * 1.2, time * 0.7 + st.phase, e2);
    }

    ctx.restore();
  }

  function drawSparkle(x, y, s, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.92;
    ctx.drawImage(glowSprite, -s * 3.4, -s * 3.4, s * 6.8, s * 6.8);
    ctx.rotate(rot);
    ctx.fillStyle = '#fffbee';
    ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var a1 = (i / 4) * TAU;
      ctx.lineTo(Math.cos(a1) * s, Math.sin(a1) * s);
      var a2 = a1 + Math.PI / 4;
      ctx.lineTo(Math.cos(a2) * s * 0.26, Math.sin(a2) * s * 0.26);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd77e';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // ---------------- 云 ----------------
  function drawCloudList(list, alphaMul) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var w = 340 * c.s, h = 200 * c.s;
      ctx.save();
      ctx.globalAlpha = c.a * alphaMul;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = c.a * alphaMul * 0.9;
      ctx.drawImage(cloudShadowSprite, -w * 0.38 + 8, -h * 0.3 + 18, w * 0.78, h * 0.62);
      ctx.globalAlpha = c.a * alphaMul;
      ctx.drawImage(cloudSprite, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  // ---------------- 飞机 ----------------
  function drawPlane() {
    var px = plane.x;
    var py = H * 0.62 + Math.sin(time * 1.4) * 1.8;
    var OUT = 'rgba(104,82,62,0.65)';

    // 地面投影
    ctx.save();
    ctx.translate(px + 12, py + 33);
    ctx.rotate(plane.angle * 0.6);
    ctx.fillStyle = 'rgba(56,78,94,0.15)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 27, 11, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(plane.angle);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUT;

    // 尾翼
    ctx.fillStyle = '#e6d7bd';
    ctx.beginPath();
    ctx.moveTo(-14, 19); ctx.lineTo(0, 16.5); ctx.lineTo(14, 19);
    ctx.lineTo(14, 24); ctx.lineTo(0, 21.5); ctx.lineTo(-14, 24);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 主翼（后掠）
    ctx.fillStyle = '#e9dcc4';
    ctx.beginPath();
    ctx.moveTo(-35, 3); ctx.lineTo(-7, -6.5); ctx.lineTo(7, -6.5); ctx.lineTo(35, 3);
    ctx.lineTo(33, 8.5); ctx.lineTo(0, 3.6); ctx.lineTo(-33, 8.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(-30, 2.4); ctx.lineTo(-7, -5.2); ctx.lineTo(7, -5.2); ctx.lineTo(30, 2.4);
    ctx.lineTo(28, 4.4); ctx.lineTo(0, -1.4); ctx.lineTo(-28, 4.4);
    ctx.closePath();
    ctx.fill();

    // 机身
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.bezierCurveTo(5.4, -24, 7.6, -12, 7.2, 0);
    ctx.bezierCurveTo(6.8, 12, 4.6, 21, 0, 25);
    ctx.bezierCurveTo(-4.6, 21, -6.8, 12, -7.2, 0);
    ctx.bezierCurveTo(-7.6, -12, -5.4, -24, 0, -27);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 红色腰线
    ctx.fillStyle = 'rgba(201,88,74,0.9)';
    ctx.beginPath();
    ctx.moveTo(-6.9, 8.5); ctx.lineTo(6.9, 8.5); ctx.lineTo(6.6, 12.5); ctx.lineTo(-6.6, 12.5);
    ctx.closePath();
    ctx.fill();

    // 机头
    ctx.fillStyle = '#c9584a';
    ctx.beginPath();
    ctx.moveTo(-5.6, -17.5);
    ctx.quadraticCurveTo(0, -27.4, 5.6, -17.5);
    ctx.closePath();
    ctx.fill();

    // 驾驶舱
    ctx.fillStyle = '#7a93a2';
    ctx.beginPath();
    ctx.ellipse(0, -6, 4.2, 7.4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(-1.2, -8, 1.6, 2.6, 0, 0, TAU);
    ctx.fill();

    // 螺旋桨
    var ph = Math.abs(Math.sin(plane.propPhase));
    ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.32 * ph) + ')';
    ctx.beginPath();
    ctx.ellipse(0, -27, 12 + ph * 2, 3.2 + ph * 1.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(110,132,146,0.55)';
    ctx.beginPath();
    ctx.arc(0, -27, 2, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  // ---------------- 环境粒子 ----------------
  function currentBiomeKey() {
    var w = blendAt(state.travel + H * 0.62);
    return (w.t > 0.5 ? w.b : w.a).key;
  }

  function updateAmbient(dt) {
    var key = currentBiomeKey();
    var cap = key === 'snow' ? 95 : 55;
    ambientAcc += dt * (key === 'snow' ? 32 : 13);
    while (ambientAcc > 1) {
      ambientAcc -= 1;
      if (dust.length < cap) {
        dust.push({
          x: Math.random() * W,
          y: -20 - Math.random() * 70,
          vy: key === 'snow' ? 55 + Math.random() * 75 : 16 + Math.random() * 30,
          vx: (Math.random() - 0.5) * (key === 'savanna' ? 40 : 16) - 8,
          r: key === 'snow' ? 1.1 + Math.random() * 1.8 : 1 + Math.random() * 1.5,
          a: 0.32 + Math.random() * 0.5,
          ph: Math.random() * TAU,
          key: key
        });
      }
    }
    for (var i = dust.length - 1; i >= 0; i--) {
      var d = dust[i];
      d.ph += dt * 2;
      d.x += (d.vx + Math.sin(d.ph) * 13) * dt;
      d.y += d.vy * dt;
      if (d.y > H + 30 || d.x < -50 || d.x > W + 50) dust.splice(i, 1);
    }
  }

  function drawAmbient() {
    for (var i = 0; i < dust.length; i++) {
      var d = dust[i];
      ctx.globalAlpha = d.a;
      if (d.key === 'autumn') {
        ctx.fillStyle = '#cf9257';
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.ph);
        ctx.beginPath();
        ctx.ellipse(0, 0, d.r * 1.9, d.r * 0.9, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = d.key === 'savanna' ? '#eccfa8' : '#ffffff';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- 更新 ----------------
  function update(dt) {
    if (keys.boost) state.targetSpeed = 560;
    else if (keys.brake) state.targetSpeed = 175;
    else state.targetSpeed = 350;
    state.speed += (state.targetSpeed - state.speed) * Math.min(1, dt * 2.6);
    state.travel += state.speed * dt;
    state.dist += state.speed * dt / 6;

    var dir = 0;
    if (keys.left) dir -= 1;
    if (keys.right) dir += 1;
    if (pointer.active) dir = clamp((pointer.x - plane.x) / 90, -1, 1);

    var targetVx = dir * 320;
    plane.vx += (targetVx - plane.vx) * Math.min(1, dt * 6.5);
    plane.x += plane.vx * dt;
    var margin = 44;
    if (plane.x < margin) { plane.x = margin; plane.vx *= -0.15; }
    if (plane.x > W - margin) { plane.x = W - margin; plane.vx *= -0.15; }
    plane.angle += ((plane.vx / 320) * 0.32 - plane.angle) * Math.min(1, dt * 7);
    plane.propPhase += dt * 48;

    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      c.y += state.speed * 0.24 * dt;
      c.x += c.vx * dt;
      if (c.y - 130 * c.s > H) { c.y = -170 * c.s; c.x = Math.random() * W; }
      if (c.x < -280 * c.s) c.x = W + 240 * c.s;
      if (c.x > W + 280 * c.s) c.x = -240 * c.s;
    }
    for (var j = 0; j < frontClouds.length; j++) {
      var fc = frontClouds[j];
      fc.y += state.speed * 0.5 * dt;
      fc.x += fc.vx * dt;
      if (fc.y - 170 * fc.s > H) { fc.y = -250 * fc.s; fc.x = Math.random() * W; }
    }

    updateAmbient(dt);

    var planeY = H * 0.62;
    var i0 = Math.floor((state.travel - H) / BAND_LEN) - 1;
    var i1 = Math.floor((state.travel + H) / BAND_LEN) + 1;
    for (var bi = i0; bi <= i1; bi++) {
      var band = getBand(bi);
      for (var s = 0; s < band.stars.length; s++) {
        var st = band.stars[s];
        if (st.taken) continue;
        var px = st.xf * W, py = sy(st.f);
        if (Math.abs(py - planeY) < 42 && Math.abs(px - plane.x) < 46) {
          st.taken = true;
          state.score++;
          updateHud();
          pops.push({ x: px, y: py, life: 1 });
          for (var q = 0; q < 9; q++) {
            sparks.push({
              x: px, y: py,
              vx: (Math.random() - 0.5) * 170,
              vy: (Math.random() - 0.5) * 170 - 30,
              life: 1, r: 1.4 + Math.random() * 2
            });
          }
          chime();
        }
      }
    }

    for (var k = pops.length - 1; k >= 0; k--) {
      pops[k].life -= dt * 1.3;
      pops[k].y -= dt * 42;
      if (pops[k].life <= 0) pops.splice(k, 1);
    }
    for (var m = sparks.length - 1; m >= 0; m--) {
      var sp = sparks[m];
      sp.life -= dt * 1.6;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 120 * dt;
      if (sp.life <= 0) sparks.splice(m, 1);
    }
  }

  function drawFx() {
    for (var i = 0; i < sparks.length; i++) {
      var s = sparks[i];
      ctx.globalAlpha = Math.max(0, s.life) * 0.9;
      ctx.fillStyle = '#ffe0a0';
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(0.2, s.r * s.life), 0, TAU);
      ctx.fill();
    }
    for (var j = 0; j < pops.length; j++) {
      var p = pops[j];
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 15px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+1', p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawOverlayFx() {
    var v = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.32, W / 2, H * 0.5, Math.max(W, H) * 0.78);
    v.addColorStop(0, 'rgba(120,140,155,0)');
    v.addColorStop(1, 'rgba(96,118,134,0.20)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    if (grainPattern) {
      ctx.globalAlpha = 0.045;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    drawGround();

    var first = Math.floor((state.travel - H * 0.95) / BAND_LEN);
    var last = Math.floor((state.travel + H * 1.5) / BAND_LEN) + 1;

    for (var i = first; i <= last; i++) drawBandGround(getBand(i));

    drawRibbons();

    for (var j = first; j <= last; j++) drawBandProps(getBand(j));

    drawAmbient();
    drawCloudList(clouds, 1);
    drawPlane();
    drawCloudList(frontClouds, 0.85);
    drawFx();
    drawOverlayFx();
  }

  // ---------------- 声音 ----------------
  var audioCtx = null, masterGain = null, muted = true, noiseSrc = null;

  function ensureAudio() {
    if (audioCtx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(audioCtx.destination);
  }

  function startWind() {
    if (!audioCtx || noiseSrc) return;
    var len = Math.floor(audioCtx.sampleRate * 2);
    var buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = buf;
    noiseSrc.loop = true;
    var lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    var g = audioCtx.createGain();
    g.gain.value = 0.15;
    noiseSrc.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    noiseSrc.start();
  }

  function chime() {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;
    var t = audioCtx.currentTime;
    [880, 1320].forEach(function (f, i) {
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(i === 0 ? 0.09 : 0.05, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g);
      g.connect(masterGain);
      o.start(t);
      o.stop(t + 0.6);
    });
  }

  function applyMute() {
    var icon = document.getElementById('sound-mute');
    var wave = document.getElementById('sound-wave');
    var btn = document.getElementById('btn-sound');
    if (icon) icon.style.display = muted ? '' : 'none';
    if (wave) wave.style.display = muted ? 'none' : '';
    if (btn) btn.classList.toggle('off', muted);
    ensureAudio();
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (!muted) startWind();
      if (masterGain) masterGain.gain.setTargetAtTime(muted ? 0 : 0.55, audioCtx.currentTime, 0.2);
    }
  }

  // ---------------- 交互 ----------------
  var intro = document.getElementById('intro');
  var pauseEl = document.getElementById('paused');

  function dismissIntro() {
    if (state.started) return;
    state.started = true;
    if (intro) {
      intro.classList.add('hidden');
      setTimeout(function () { if (intro) intro.style.display = 'none'; }, 780);
    }
  }

  function setPaused(v) {
    state.paused = v;
    if (pauseEl) pauseEl.classList.toggle('hidden', !v);
    if (v) dismissIntro();
  }

  document.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].indexOf(k) >= 0) e.preventDefault();
    if (k === 'arrowleft' || k === 'a') { keys.left = true; dismissIntro(); }
    if (k === 'arrowright' || k === 'd') { keys.right = true; dismissIntro(); }
    if (k === 'arrowup' || k === 'w') { keys.boost = true; dismissIntro(); }
    if (k === 'arrowdown' || k === 's') { keys.brake = true; dismissIntro(); }
    if (k === ' ') { dismissIntro(); setPaused(!state.paused); }
    if (k === 'r') { resetWorld(); setPaused(false); dismissIntro(); }
    if (k === 'm') { muted = !muted; applyMute(); }
    if (k === 'f') toggleFull();
    if (k === 'enter') { dismissIntro(); if (state.paused) setPaused(false); }
  });

  document.addEventListener('keyup', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
    if (k === 'arrowup' || k === 'w') keys.boost = false;
    if (k === 'arrowdown' || k === 's') keys.brake = false;
  });

  function pointerX(e) {
    var r = canvas.getBoundingClientRect();
    return e.clientX - r.left;
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    pointer.active = true;
    pointer.x = pointerX(e);
    dismissIntro();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!pointer.active) return;
    pointer.x = pointerX(e);
  });
  canvas.addEventListener('pointerup', function () { pointer.active = false; });
  canvas.addEventListener('pointercancel', function () { pointer.active = false; });

  if (intro) intro.addEventListener('click', function () {
    dismissIntro();
    ensureAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  });
  if (pauseEl) pauseEl.addEventListener('click', function () { setPaused(false); });

  document.getElementById('btn-sound').addEventListener('click', function () {
    muted = !muted; applyMute(); dismissIntro();
  });
  document.getElementById('btn-pause').addEventListener('click', function () {
    setPaused(!state.paused); dismissIntro();
  });
  document.getElementById('btn-restart').addEventListener('click', function () {
    resetWorld(); setPaused(false); dismissIntro();
  });

  function toggleFull() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }
  document.getElementById('btn-full').addEventListener('click', function () { toggleFull(); dismissIntro(); });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && !state.paused) setPaused(true);
  });

  // ---------------- 主循环 ----------------
  var lastT = 0;
  function frame(now) {
    if (!lastT) lastT = now;
    var dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    time += dt;

    if (!state.paused) update(dt);
    render();

    requestAnimationFrame(frame);
  }

  var hintEl = document.getElementById('start-hint');
  if (hintEl && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
    hintEl.textContent = '左右拖动屏幕 · 起飞';
  }

  initClouds();
  resetWorld();

  // 方便跳转到指定地貌预览：?f=3300&nointro
  try {
    var params = new URLSearchParams(location.search);
    if (params.has('f')) {
      var fv = parseFloat(params.get('f'));
      if (!isNaN(fv)) { state.travel = fv; bands.clear(); }
    }
    if (params.has('nointro')) dismissIntro();
  } catch (err) { /* ignore */ }

  applyMute();
  requestAnimationFrame(frame);
})();
