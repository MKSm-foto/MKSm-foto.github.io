/* ============================================================
   ЗИМА: снежинки с физикой + новогодний фон (пресет «Новый год»)
   Модуль самостоятельный: рисует на собственных canvas,
   в основной скрипт не лезет (только один хук при выборе пресета).
   ============================================================ */
(function () {
  'use strict';

  var NY_KEY = 'wheel-newyear-on';
  var nyOn = false;
  try { nyOn = localStorage.getItem(NY_KEY) === '1'; } catch (e) {}

  /* --- пункт «Новый год» в списке пресетов --- */
  function addPresetOption() {
    var sel = document.getElementById('presetSel');
    if (!sel || sel.querySelector('option[value="newyear"]')) return;
    var o = document.createElement('option');
    o.value = 'newyear';
    o.textContent = 'Новый год';
    sel.appendChild(o);
  }
  addPresetOption();
  setTimeout(addPresetOption, 500);

  /* --- основной скрипт зовёт это при выборе пресета --- */
  window.__nyHook = function (p) {
    nyOn = !!(p && p.ny);
    try { localStorage.setItem(NY_KEY, nyOn ? '1' : '0'); } catch (e) {}
  };

  /* --- холсты --- */
  function mkCanvas(cls) {
    var c = document.createElement('canvas');
    c.className = cls;
    c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;';
    return c;
  }
  var bgCanvas = mkCanvas('ny-bg');          // новогодний фон — за барабаном
  var backCanvas = mkCanvas('snow-back');    // дальние снежинки — за барабаном
  var frontCanvas = mkCanvas('snow-front');  // ближние снежинки — поверх барабана
  frontCanvas.style.zIndex = '10';

  var stageEl = document.querySelector('.stage');
  if (stageEl && stageEl.parentNode) {
    stageEl.parentNode.insertBefore(bgCanvas, stageEl);
    stageEl.parentNode.insertBefore(backCanvas, stageEl);
  } else {
    document.body.appendChild(bgCanvas);
    document.body.appendChild(backCanvas);
  }
  document.body.appendChild(frontCanvas);

  var bgCtx = bgCanvas.getContext('2d');
  var backCtx = backCanvas.getContext('2d');
  var frontCtx = frontCanvas.getContext('2d');

  var W = 0, H = 0, DPR = 1;
  var TAU = Math.PI * 2;

  /* ---------- геометрия барабана и его угловая скорость ---------- */
  var wheelEl = document.getElementById('wheel');
  var wheelCtx2d = null;
  try { wheelCtx2d = wheelEl ? wheelEl.getContext('2d') : null; } catch (e) {}

  var geoCache = null, geoT = 0;
  function wheelGeo() {
    var now = performance.now();
    if (now - geoT < 100) return geoCache;
    geoT = now;
    geoCache = null;
    if (document.body.classList.contains('dice-mode')) return null;
    if (wheelEl && wheelEl.getClientRects().length && wheelCtx2d) {
      var r = wheelEl.getBoundingClientRect();
      if (r.width > 40) {
        geoCache = {
          canvas: wheelEl, ctx: wheelCtx2d, k: wheelEl.width / r.width,
          cx: r.left + r.width / 2, cy: r.top + r.height / 2,
          R: r.width / 2 * 0.955
        };
        return geoCache;
      }
    }
    // зеркало (?screen=1): барабан нарисован по центру полноэкранного canvas
    var list = document.querySelectorAll('canvas');
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c === bgCanvas || c === backCanvas || c === frontCanvas || c === wheelEl) continue;
      var rc = c.getBoundingClientRect();
      if (rc.width >= window.innerWidth - 2 && rc.height >= window.innerHeight - 2 && c.width > 100) {
        var size = Math.min(window.innerHeight * 0.94, window.innerWidth * 0.56);
        geoCache = {
          canvas: c, ctx: c.getContext('2d'), k: c.width / rc.width,
          cx: rc.left + rc.width / 2, cy: rc.top + rc.height / 2,
          R: size / 2 * 0.955
        };
        return geoCache;
      }
    }
    return null;
  }

  // профиль яркости вдоль верхней кромки барабана: по нему видно, куда и как быстро он крутится
  var PROF_N = 32, PROF_HALF = 46, PROF_R = 0.62;
  function sampleProfile(g) {
    if (!g || !g.ctx) return null;
    var r0 = g.R * PROF_R;
    var x0 = Math.round((g.cx - PROF_HALF) * g.k);
    var y0 = Math.round((g.cy - r0 - 4) * g.k);
    var w = Math.round(PROF_HALF * 2 * g.k);
    var h = Math.max(1, Math.round(8 * g.k));
    if (w < 8 || x0 < 0 || y0 < 0 || x0 + w > g.canvas.width || y0 + h > g.canvas.height) return null;
    var d;
    try { d = g.ctx.getImageData(x0, y0, w, h).data; } catch (e) { return null; }
    var prof = new Float32Array(PROF_N), i, j;
    for (i = 0; i < PROF_N; i++) {
      var col = Math.min(w - 1, Math.floor((i + 0.5) / PROF_N * w));
      var s = 0;
      for (j = 0; j < h; j++) {
        var q = (j * w + col) * 4;
        s += d[q] * 0.3 + d[q + 1] * 0.59 + d[q + 2] * 0.11;
      }
      prof[i] = s / h;
    }
    return prof;
  }

  var profPrev = null, profT = 0, omega = 0, lastSign = 1;

  // Угол барабана знает основной скрипт (window.__wheelAngle) — берём скорость оттуда.
  // Пиксельный способ ниже врёт, когда колесо смазано движением: смаз стирает рисунок,
  // и снежинки перестают срываться. Поэтому сначала пробуем готовый угол.
  var angPrev = null, angT = 0;
  function updateOmegaMain(now) {
    var a = window.__wheelAngle;
    if (typeof a !== 'number' || !isFinite(a)) return false;
    if (angPrev === null) { angPrev = a; angT = now; return true; }
    var dt = (now - angT) / 1000;
    if (dt < 0.008) return true;
    var w = (a - angPrev) / dt;
    angPrev = a; angT = now;
    omega = isFinite(w) ? w : 0;
    return true;
  }

  function updateOmega(now) {
    var g = wheelGeo();
    if (!g) { omega = 0; profPrev = null; return; }
    if (now - profT < 33) return;
    var prof = sampleProfile(g);
    var dtn = Math.max(0.012, (now - profT) / 1000);
    profT = now;
    if (!prof) { profPrev = null; omega = 0; return; }
    if (!profPrev) { profPrev = prof; return; }

    var N = PROF_N, s, i, j, err, cnt;
    var best = 0, bestErr = 1e18;
    for (s = -9; s <= 9; s++) {
      err = 0; cnt = 0;
      for (i = 0; i < N; i++) {
        j = i - s;
        if (j < 0 || j >= N) continue;
        var dv = prof[i] - profPrev[j];
        err += dv * dv; cnt++;
      }
      if (!cnt) continue;
      err /= cnt;
      if (err < bestErr) { bestErr = err; best = s; }
    }
    var diff = 0;
    for (i = 0; i < N; i++) { var dd = prof[i] - profPrev[i]; diff += dd * dd; }
    diff /= N;

    var cell = (PROF_HALF * 2 / PROF_N) / (g.R * PROF_R);   // радиан поворота на одну «ячейку» сдвига
    var wv = best * cell / dtn;
    if (best !== 0) lastSign = best > 0 ? 1 : -1;
    if (diff < 16) wv = 0;
    else if (Math.abs(best) >= 9) wv = lastSign * 9 * cell / dtn;   // быстрее, чем успеваем измерять
    omega = wv;
    profPrev = prof;
  }

  /* ---------- снежинки ---------- */
  var nearFlakes = [], farFlakes = [];

  function flakeInit(far) {
    return {
      far: far,
      x: Math.random() * W,
      y: Math.random() * H,
      r: far ? (1.1 + Math.random() * 1.6) : (2.3 + Math.random() * 3.2),
      vy: 0, vx: 0,
      sway: 10 + Math.random() * 24,
      swaySpeed: 0.5 + Math.random() * 0.9,
      phase: Math.random() * TAU,
      rot: Math.random() * TAU,
      vrot: (Math.random() - 0.5) * 1.8,
      rest: false, restAt: 0, ang: 0, rad: 0,
      fly: false, flyT: 0,
      fade: false,
      alpha: far ? (0.30 + Math.random() * 0.25) : (0.72 + Math.random() * 0.28)
    };
  }
  function flakeVel(f) {
    return (f.far ? 24 : 46) + Math.random() * (f.far ? 26 : 54) + f.r * 5;
  }
  function resetSnow() {
    nearFlakes = []; farFlakes = [];
    var nn = Math.max(14, Math.min(46, Math.round(W * H / 26000)));
    var nf = Math.max(16, Math.min(54, Math.round(W * H / 21000)));
    var i, f;
    for (i = 0; i < nn; i++) { f = flakeInit(false); f.vy = flakeVel(f); nearFlakes.push(f); }
    for (i = 0; i < nf; i++) { f = flakeInit(true); f.vy = flakeVel(f); farFlakes.push(f); }
  }
  function recycle(f) {
    f.rest = false; f.fly = false; f.flyT = 0; f.fade = false;
    f.x = Math.random() * W;
    f.y = -10 - Math.random() * 70;
    f.vy = flakeVel(f);
    f.vx = 0;
    f.alpha = f.far ? (0.30 + Math.random() * 0.25) : (0.72 + Math.random() * 0.28);
    f.rot = Math.random() * TAU;
  }

  function updateFar(dt, now) {
    for (var i = 0; i < farFlakes.length; i++) {
      var f = farFlakes[i];
      f.y += f.vy * dt;
      f.x += Math.sin(now * 0.001 * f.swaySpeed + f.phase) * f.sway * 0.55 * dt;
      f.rot += f.vrot * dt;
      if (f.y > H + 12) { f.y = -8; f.x = Math.random() * W; }
    }
  }

  var GRAV = 900;

  function updateNear(dt, now, g) {
    for (var i = 0; i < nearFlakes.length; i++) {
      var f = nearFlakes[i];

      if (f.fly) {
        f.vy += GRAV * dt;
        f.vx *= (1 - 0.5 * dt);
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += f.vrot * dt * 4;
        f.flyT += dt;
        if (f.flyT > 3 || f.y > H + 30 || f.x < -40 || f.x > W + 40) recycle(f);
        continue;
      }

      if (f.rest) {
        if (g && omega) {
          f.ang += omega * dt;
          f.x = g.cx + Math.cos(f.ang) * f.rad;
          f.y = g.cy + Math.sin(f.ang) * f.rad;
          if (Math.abs(omega) > 1.1) {                 // барабан крутанули — снежинку срывает
            var rx = f.x - g.cx, ry = f.y - g.cy;
            f.fly = true; f.rest = false; f.flyT = 0;
            f.vx = -omega * ry * 1.1 + rx * 0.35 + (Math.random() - 0.5) * 50;
            f.vy = omega * rx * 1.1 + ry * 0.35 - 70 + (Math.random() - 0.5) * 50;
            continue;
          }
        }
        if (!f.fade && now - f.restAt > 6500) f.fade = true;   // полежала и растаяла
        if (f.fade) {
          f.alpha -= dt * 1.4;
          if (f.alpha <= 0.03) recycle(f);
        }
        continue;
      }

      // обычный полёт вниз
      f.y += f.vy * dt;
      f.x += Math.sin(now * 0.001 * f.swaySpeed + f.phase) * f.sway * 0.55 * dt;
      f.rot += f.vrot * dt;

      if (g) {
        var dx = f.x - g.cx, dy = f.y - g.cy;
        var d2 = dx * dx + dy * dy;
        if (d2 < g.R * g.R * 0.94) {              // легла на барабан
          f.rest = true; f.restAt = now;
          f.ang = Math.atan2(dy, dx);
          f.rad = Math.sqrt(d2);
          f.vx = 0; f.vy = 0;
          continue;
        }
      }
      if (f.y > H + 24) recycle(f);
    }
  }

  function drawFlake(g, f) {
    var r = f.r;
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.rot);
    g.globalAlpha = Math.max(0, Math.min(1, f.alpha));
    if (r < 2.3) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
    } else {
      g.strokeStyle = '#ffffff';
      g.lineCap = 'round';
      g.lineWidth = Math.max(0.9, r * 0.24);
      var i, a;
      for (i = 0; i < 3; i++) {
        a = i * Math.PI / 3;
        g.beginPath();
        g.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        g.stroke();
      }
      g.lineWidth = Math.max(0.7, r * 0.18);
      for (i = 0; i < 6; i++) {
        a = i * Math.PI / 3;
        var bx = Math.cos(a) * r * 0.60, by = Math.sin(a) * r * 0.60;
        for (var s = -1; s <= 1; s += 2) {
          var a2 = a + s * 0.95;
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx + Math.cos(a2) * r * 0.36, by + Math.sin(a2) * r * 0.36);
          g.stroke();
        }
      }
    }
    g.restore();
  }

  function drawSnow() {
    var i;
    frontCtx.clearRect(0, 0, W, H);
    for (i = 0; i < nearFlakes.length; i++) drawFlake(frontCtx, nearFlakes[i]);
    backCtx.clearRect(0, 0, W, H);
    for (i = 0; i < farFlakes.length; i++) drawFlake(backCtx, farFlakes[i]);
  }

  /* ---------- новогодний фон: хвойные лапы + гирлянда ---------- */
  function rnd32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function drawPaw(g, x0, y0, ang, len, seed) {
    var rnd = rnd32(seed);
    g.save();
    g.translate(x0, y0);
    g.rotate(ang);
    var bend = -len * 0.10;
    g.strokeStyle = '#173f2a';
    g.lineWidth = Math.max(2.5, len * 0.024);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, bend, len, 0);
    g.stroke();

    var n = Math.max(12, Math.round(len / 3.4));
    for (var i = 2; i < n; i++) {
      var u = i / n;
      var px = u * len;
      var py = bend * 2 * u * (1 - u);
      var ll = len * 0.15 * (1 - u * 0.5);
      for (var s = -1; s <= 1; s += 2) {
        var a = s * (0.72 + rnd() * 0.34);
        var nx = px + Math.cos(a) * ll;
        var ny = py + Math.sin(a) * ll;
        g.strokeStyle = rnd() < 0.30 ? '#2c6b45' : '#1a4630';
        g.lineWidth = Math.max(1.2, len * 0.011);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(nx, ny);
        g.stroke();
      }
    }
    g.restore();
  }

  var BULB_COLORS = ['#ff5a5a', '#ffd166', '#7cf29b', '#6ec6ff', '#ffffff', '#ff9f43', '#c084fc'];
  var bgStatic = null, garlands = [], bulbSprites = {};

  function makeGarland(x0, y0, x1, y1, sag, spacing) {
    var pts = [], bulbs = [];
    var n = Math.max(8, Math.round(Math.abs(x1 - x0) / 6));
    var i, k, u, x, y;
    for (i = 0; i <= n; i++) {
      u = i / n;
      x = x0 + (x1 - x0) * u;
      y = y0 + (y1 - y0) * u + sag * Math.sin(Math.PI * u);
      pts.push([x, y]);
    }
    var next = spacing * 0.5, acc = 0, bi = 0;
    for (k = 1; k < pts.length; k++) {
      var d = Math.sqrt(Math.pow(pts[k][0] - pts[k - 1][0], 2) + Math.pow(pts[k][1] - pts[k - 1][1], 2)) || 1;
      while (acc + d >= next) {
        var t = (next - acc) / d;
        bulbs.push({
          x: pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t,
          y: pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t,
          col: BULB_COLORS[bi % BULB_COLORS.length],
          ph: bi * 1.7,
          sp: 0.55 + (bi % 5) * 0.14
        });
        bi++;
        next += spacing;
      }
      acc += d;
    }
    return { pts: pts, bulbs: bulbs };
  }

  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function bulbSprite(col) {
    if (bulbSprites[col]) return bulbSprites[col];
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, hexA(col, 0.95));
    gr.addColorStop(0.25, hexA(col, 0.55));
    gr.addColorStop(0.6, hexA(col, 0.16));
    gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    bulbSprites[col] = c;
    return c;
  }

  function buildBackdrop() {
    if (!W || !H) return;
    var c = document.createElement('canvas');
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
    var g = c.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);

    var vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30, W / 2, H / 2, Math.max(W, H) * 0.80);
    vg.addColorStop(0, 'rgba(2,16,10,0)');
    vg.addColorStop(1, 'rgba(2,16,10,0.62)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);

    var S = Math.min(W, H);
    drawPaw(g, -S * 0.03, S * 0.10, 0.30, S * 0.50, 11);
    drawPaw(g, W + S * 0.03, S * 0.10, Math.PI - 0.30, S * 0.50, 23);
    drawPaw(g, -S * 0.02, H - S * 0.10, -0.36, S * 0.36, 37);
    drawPaw(g, W + S * 0.02, H - S * 0.10, Math.PI + 0.36, S * 0.36, 41);
    drawPaw(g, W * 0.28, -S * 0.04, 1.12, S * 0.26, 53);
    drawPaw(g, W * 0.72, -S * 0.04, Math.PI - 1.12, S * 0.26, 59);

    bgStatic = c;
    garlands = [
      makeGarland(-10, H * 0.07, W + 10, H * 0.13, H * 0.10, 36),
      makeGarland(-10, H * 0.93, W + 10, H * 0.87, -H * 0.09, 42)
    ];
  }

  function drawBackdrop(now) {
    bgCtx.clearRect(0, 0, W, H);
    var lg = bgCtx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, '#0b3a2a');
    lg.addColorStop(0.55, '#0e4631');
    lg.addColorStop(1, '#082a1f');
    bgCtx.fillStyle = lg;
    bgCtx.fillRect(0, 0, W, H);
    if (bgStatic) bgCtx.drawImage(bgStatic, 0, 0, W, H);

    var t = now * 0.001, gi, i, b;
    for (gi = 0; gi < garlands.length; gi++) {
      var gl = garlands[gi];
      bgCtx.beginPath();
      bgCtx.moveTo(gl.pts[0][0], gl.pts[0][1]);
      for (i = 1; i < gl.pts.length; i++) bgCtx.lineTo(gl.pts[i][0], gl.pts[i][1]);
      bgCtx.strokeStyle = 'rgba(10,36,24,0.95)';
      bgCtx.lineWidth = 2;
      bgCtx.stroke();
      for (b = 0; b < gl.bulbs.length; b++) {
        var bu = gl.bulbs[b];
        var br = 0.55 + 0.45 * Math.sin(t * 1.9 * bu.sp + bu.ph);
        var spr = bulbSprite(bu.col);
        var size = 46;
        bgCtx.globalAlpha = 0.25 + 0.55 * br;
        bgCtx.drawImage(spr, bu.x - size / 2, bu.y - size / 2, size, size);
        bgCtx.globalAlpha = 0.8 + 0.2 * br;
        bgCtx.beginPath();
        bgCtx.arc(bu.x, bu.y, 3.4, 0, TAU);
        bgCtx.fillStyle = bu.col;
        bgCtx.fill();
        bgCtx.globalAlpha = 1;
      }
    }
  }

  var bgShown = false;

  /* ---------- размеры и цикл ---------- */
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    [bgCanvas, backCanvas, frontCanvas].forEach(function (c) {
      c.width = Math.max(1, Math.round(W * DPR));
      c.height = Math.max(1, Math.round(H * DPR));
      c.style.width = W + 'px';
      c.style.height = H + 'px';
    });
    bgCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    backCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    frontCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    buildBackdrop();
    resetSnow();
    bgShown = false;
  }

  var lastNow = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    if (!W) return;
    var dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
    lastNow = now;

    if (!updateOmegaMain(now)) updateOmega(now);

    if (nyOn) {
      drawBackdrop(now);
      bgShown = true;
    } else if (bgShown) {
      bgCtx.clearRect(0, 0, W, H);
      bgShown = false;
    }

    var g = wheelGeo();
    updateFar(dt, now);
    updateNear(dt, now, g);
    drawSnow();
  }

  var rszT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rszT);
    rszT = setTimeout(resize, 120);
  });

  window.__snowStats = function () {
    var i, fly = 0, rest = 0;
    for (i = 0; i < nearFlakes.length; i++) {
      if (nearFlakes[i].fly) fly++;
      else if (nearFlakes[i].rest) rest++;
    }
    return { fly: fly, rest: rest, omega: omega };
  };

  resize();
  requestAnimationFrame(tick);
})();
