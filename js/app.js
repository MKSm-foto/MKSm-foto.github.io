(function () {
  'use strict';

  // canvas не умеет разрешать CSS-переменные: строку семейства приходится
  // дублировать здесь вручную, иначе браузер молча оставляет дефолтный
  // 10px sans-serif и весь текст на барабане вырождается в мелкий
  var FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

  var isScreen = new URLSearchParams(location.search).has('screen');
  var canvas = document.getElementById('wheel');
  var ctx = canvas.getContext('2d');
  var input = document.getElementById('input');
  var hiddenInput = document.getElementById('hiddenInput');
  var countEl = document.getElementById('count');
  var modal = document.getElementById('modal');
  var cardEl = document.querySelector('.card');
  var questionEl = document.getElementById('question');
  var resultBig = document.getElementById('resultBig');
  var historyEl = document.getElementById('history');
  var panel = document.getElementById('panel');
  // всё, кроме шапки и нижней кнопки, уезжает в прокручиваемую середину панели
  (function () {
    var pact = panel.querySelector('.pact');
    if (!pact || panel.querySelector('.panel-body') || !document.createElement) return;
    var body = document.createElement('div');
    body.className = 'panel-body';
    var kids = Array.prototype.slice.call(panel.children), i, k;
    for (i = 0; i < kids.length; i++) {
      k = kids[i];
      if (k === pact || k.classList.contains('panel-head')) continue;
      body.appendChild(k);
    }
    panel.insertBefore(body, pact);
  })();
  var backdrop = document.getElementById('backdrop');
  var fabBtn = document.getElementById('fabBtn');
  var badge = document.getElementById('badge');
  var cardMetaEl = document.getElementById('cardMeta');
  var cardTimerWrap = document.getElementById('cardTimerWrap');
  var timerNumEl = document.getElementById('cardTimerNum');
  var barFillEl = document.getElementById('barFill');
  var closeBtnEl = document.getElementById('closeBtn');
  var applyBtn = document.getElementById('applyBtn');
  var confettiCanvas = document.getElementById('confetti');
  var hudEl = document.getElementById('hud');
  var progFill = document.getElementById('progFill');
  var secPlayers = document.getElementById('secPlayers');
  var modeSeg = document.getElementById('modeSeg');
  var prizeHintEl = document.getElementById('prizeHint');
  var winnersBtn = document.getElementById('winnersBtn');
  var testBtn = document.getElementById('testBtn');
  var exportBtn = document.getElementById('exportBtn');
  var importBtn = document.getElementById('importBtn');
  var importFile = document.getElementById('importFile');
  var resetWinsBtn = document.getElementById('resetWinsBtn');
  var diceStageEl = document.getElementById('diceStage');
  var diceSumEl = document.getElementById('diceSum');
  var secDiceEl = document.getElementById('secDice');
  var fldInputEl = document.getElementById('fldInput');
  var sheet = document.getElementById('sheet');
  var sheetBodyEl = document.getElementById('sheetBody');
  var sheetCloseBtn = document.getElementById('sheetClose');

  // ---------- темы ----------
  var THEME_KEY = 'wheel-theme-v12';
  var theme = {
    bg: '#9d92e1',        // базовый цвет фона = середина градиента
    mode: 'random',       // two | random | linear
    a: '#ef476f',         // два цвета для «чередования»
    b: '#ffd166',
    base: '#8338ec',      // базовый цвет барабана и кубиков
    range: 100,           // разброс оттенка в градусах, в каждую сторону
    satSpread: 12,        // разброс насыщенности, в процентах
    lightSpread: 9,       // разброс яркости, в процентах
    wheelFont: 100,       // кегль подписей на барабане, проценты от базового
    saved: []             // цвета из картинки; сама картинка нигде не хранится
  };

  var palette = [];       // цвета секторов, ровно по числу секторов
  var paletteDirty = true;
  var ink = '#2b2450';    // тёмный цвет для обводок и ступицы
  var inkSoft = '#3a3070';
  var lastThemeSig = '';

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // во сколько раз подписи на барабане крупнее базового кегля
  function wheelFontScale() {
    return clamp((theme.wheelFont || 100) / 100, 0.5, 2.5);
  }

  function hexToHsl(hex) {
    var hh = String(hex || '').replace('#', '');
    if (hh.length === 3) hh = hh[0] + hh[0] + hh[1] + hh[1] + hh[2] + hh[2];
    var n = parseInt(hh, 16);
    if (isNaN(n)) return { h: 0, s: 0, l: 50 };
    var r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var l = (max + min) / 2, h = 0, sat = 0;
    if (max !== min) {
      var d = max - min;
      sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: sat * 100, l: l * 100 };
  }

  function hsl(h, sat, l, a) {
    h = (h % 360 + 360) % 360;
    return 'hsla(' + h.toFixed(1) + ',' + clamp(sat, 0, 100).toFixed(1) + '%,' +
           clamp(l, 0, 100).toFixed(1) + '%,' + (a === undefined ? 1 : a) + ')';
  }

  function cssToRgb(css) {
    var m = /^#/.test(css) ? null : String(css).match(/[\d.]+/g);
    if (m) {
      var hh = (+m[0]) / 60, sat = (+m[1]) / 100, ll = (+m[2]) / 100;
      var c = (1 - Math.abs(2 * ll - 1)) * sat;
      var x = c * (1 - Math.abs((hh % 2) - 1));
      var r = 0, g = 0, b = 0;
      if (hh < 1) { r = c; g = x; }
      else if (hh < 2) { r = x; g = c; }
      else if (hh < 3) { g = c; b = x; }
      else if (hh < 4) { g = x; b = c; }
      else if (hh < 5) { r = x; b = c; }
      else { r = c; b = x; }
      var mm = ll - c / 2;
      return [(r + mm) * 255, (g + mm) * 255, (b + mm) * 255];
    }
    var hex = String(css).replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    var v = parseInt(hex, 16);
    if (isNaN(v)) return [255, 255, 255];
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  // чёрный или белый текст — что читается на этом секторе
  function readableInk(css) {
    var c = cssToRgb(css);
    function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var Y = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    return Y > 0.19 ? '#111111' : '#ffffff';
  }

  // один случайный сектор в заданной гамме
  // насыщенность и яркость работают как оттенок: задают разброс вокруг
  // базового цвета, а не сдвигают всю палитру разом
  function spreadRand(amount) {
    return (Math.random() * 2 - 1) * amount;
  }

  function randomSectorColor() {
    var base = hexToHsl(theme.base);
    var sat = clamp(clamp(base.s, 45, 90) + spreadRand(theme.satSpread), 20, 96);
    var light = clamp(clamp(base.l + 10, 60, 78) + spreadRand(theme.lightSpread), 30, 88);
    return hsl(base.h + spreadRand(theme.range), sat, light);
  }

  function computePalette(n) {
    var base = hexToHsl(theme.mode === 'two' ? theme.a : theme.base);
    var sat = clamp(base.s, 45, 90);
    var light = clamp(base.l + 10, 60, 78);
    var out = [], i;
    for (i = 0; i < n; i++) {
      if (theme.mode === 'two') {
        out.push(i % 2 ? theme.b : theme.a);
      } else if (theme.mode === 'linear') {
        // 0..1 по кругу: база в середине, края — плюс/минус диапазон
        var t = n > 1 ? i / (n - 1) : 0.5;
        var sm = clamp(sat + (t - 0.5) * 2 * theme.satSpread, 18, 96);
        var lm = clamp(light + (0.5 - t) * 2 * theme.lightSpread, 30, 90);
        out.push(hsl(base.h + (t - 0.5) * 2 * theme.range, sm, lm));
      } else {
        out.push(randomSectorColor());
      }
    }
    return out;
  }

  // цвет категории: устойчивый оттенок из имени, один и тот же во всех сессиях
  function categoryColor(cat) {
    var h = 0;
    for (var i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) | 0;
    h = Math.abs(h);
    // оттенок задаёт категория, разброс насыщенности и яркости — ползунки темы;
    // вычет детерминированный, чтобы цвет категории не мигал от кадра к кадру
    var k = (h % 200) / 100 - 1;
    var sat = clamp(66 + k * theme.satSpread, 22, 96);
    var light = clamp(63 - k * theme.lightSpread, 28, 88);
    return hsl((h * 137.508) % 360, sat, light);
  }

  function syncCategoryColors() {
    for (var i = 0; i < slots.length && i < palette.length; i++) {
      var s = slots[i];
      if (s && s.cat) palette[i] = categoryColor(s.cat);
    }
  }

  // палитра всегда совпадает по длине с числом секторов
  function ensurePalette() {
    var n = slots.length;
    if (n === 0) { palette = []; paletteDirty = false; return; }
    if (paletteDirty || !palette.length) {
      palette = computePalette(n);
      paletteDirty = false;
    } else if (palette.length !== n) {
      if (theme.mode === 'random' && palette.length < n) {
        while (palette.length < n) palette.push(randomSectorColor());   // добор без перекраски всего
      } else if (theme.mode === 'random') {
        palette = palette.slice(0, n);
      } else {
        palette = computePalette(n);
      }
    }
    syncCategoryColors();
  }

  // фон: градиент строится вокруг базового цвета, он же — ровно 50%
  function applyTheme() {
    var root = document.documentElement.style;
    var b = hexToHsl(theme.bg);
    var hh = hexToHsl(theme.mode === 'two' ? theme.a : theme.base).h;

    // соседние стопы отходят от базового цвета и по тону, и по светлоте
    root.setProperty('--bg1', hsl(b.h - 18, b.s + 6, b.l - 6));
    root.setProperty('--bg2', hsl(b.h - 8, b.s + 2, b.l - 2.5));
    root.setProperty('--bg3', theme.bg);
    root.setProperty('--bg4', hsl(b.h + 7, b.s - 3, b.l + 4.5));
    root.setProperty('--bg5', hsl(b.h + 12, b.s - 7, b.l + 9));

    // на очень светлом фоне белый текст пропадёт — переключаем на тёмный
    root.setProperty('--txt', b.l > 84 ? hsl(b.h, 32, 22) : '#ffffff');
    // HUD лежит прямо на фоне страницы, а не на карточке — ему нужен
    // более решительный порог: белый по сиреневому даёт всего 2.7:1
    root.setProperty('--hud-ink', b.l > 55 ? hsl(b.h, 38, 16) : '#ffffff');

    root.setProperty('--glow1', hsl(b.h - 24, b.s + 8, b.l + 10));
    root.setProperty('--glow1t', hsl(b.h - 24, b.s + 8, b.l + 10, 0));
    root.setProperty('--glow2', hsl(b.h + 28, b.s - 6, b.l + 12));
    root.setProperty('--glow2t', hsl(b.h + 28, b.s - 6, b.l + 12, 0));

    ink = hsl(hh, 34, 18);
    inkSoft = hsl(hh, 30, 26);
    root.setProperty('--ink', ink);
    root.setProperty('--ink-bg', hsl(hh, 34, 18, 0.95));
    root.setProperty('--ink-soft', inkSoft);
    root.setProperty('--accent', hsl(hh, 40, 32));
    root.setProperty('--shadow', hsl(hh, 40, 14, 0.6));
    root.setProperty('--veil', hsl(hh, 40, 14, 0.42));
    root.setProperty('--veil2', hsl(hh, 40, 14, 0.55));

    // кости красятся по той же теме: смена палитры перекрашивает и их
    if (settings.deck === 'dice' && diceState && !diceState.rolling && diceState.colors) {
      diceState.colors = diceColors(diceState.n);
      renderDice();
    }
  }

  function saveTheme() {
    try { localStorage.setItem(THEME_KEY, JSON.stringify(theme)); } catch (e) {}
  }

  // ---------- палитра из картинки ----------
  // Файл не сохраняется: картинка живёт только в памяти, из неё берутся
  // усреднённые цвета, а в настройках остаются строки вида #a1b2c3.
  var paletteBtnEl = document.getElementById('paletteBtn');
  var paletteFileEl = document.getElementById('paletteFile');
  var paletteNoteEl = document.getElementById('paletteNote');
  var swatchesEl = document.getElementById('swatches');

  var PALETTE_LIMIT = 480;     // рабочая копия по длинной стороне, px
  var PALETTE_CENTER = 0.30;   // доля центральной зоны квадратика
  var PALETTE_FALLBACK = 5;    // если границы не распознались — делим на 5 зон

  function rgb2hex(c) {
    function h(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + h(c[0]) + h(c[1]) + h(c[2]);
  }

  function hslHex(h, s, l) {
    h = (h % 360 + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return rgb2hex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
  }

  function plural(n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function hueGap(a, b) {
    var d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  function decodeImage(file) {
    return new Promise(function (resolve, reject) {
      function viaTag() {
        var url = URL.createObjectURL(file);
        var im = new Image();
        im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
        im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
        im.src = url;
      }
      if (window.createImageBitmap) {
        createImageBitmap(file, { imageOrientation: 'from-image' })
          .then(function (bmp) { resolve(bmp); })
          .catch(viaTag);
      } else viaTag();
    });
  }

  // разбиение на зоны: ищем перепады цвета вдоль длинной стороны картинки
  function paletteFromImage(img) {
    var iw = img.width || img.naturalWidth || 0;
    var ih = img.height || img.naturalHeight || 0;
    if (!iw || !ih) throw new Error('size');

    var k = Math.min(1, PALETTE_LIMIT / Math.max(iw, ih));
    var w = Math.max(8, Math.round(iw * k));
    var h = Math.max(8, Math.round(ih * k));
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    var px = ctx.getImageData(0, 0, w, h).data;

    function at(x, y) {
      var o = (y * w + x) * 4;
      if (px[o + 3] < 24) return null;
      return [px[o], px[o + 1], px[o + 2]];
    }

    var horiz = w >= h;                 // квадратики в ряд или в столбик
    var len = horiz ? w : h;
    var cross = horiz ? h : w;
    var i, j, p;

    // профиль: средний цвет полоски по центральной части кадра
    var prof = [];
    var c0 = Math.floor(cross * 0.28), c1 = Math.ceil(cross * 0.72);
    for (i = 0; i < len; i++) {
      var sr = 0, sg = 0, sb = 0, n = 0;
      for (j = c0; j < c1; j++) {
        p = horiz ? at(i, j) : at(j, i);
        if (!p) continue;
        sr += p[0]; sg += p[1]; sb += p[2]; n++;
      }
      prof.push(n ? [sr / n, sg / n, sb / n] : null);
    }

    // границы квадратиков
    var minGap = Math.max(6, Math.round(len * 0.05));
    var cuts = [0];
    for (i = 1; i < len; i++) {
      var a = prof[i - 1], b = prof[i];
      if (!a || !b) continue;
      var diff = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      if (diff > 70 && i - cuts[cuts.length - 1] >= minGap) cuts.push(i);
    }
    if (len - cuts[cuts.length - 1] < minGap) cuts.pop();
    cuts.push(len);

    // зоны должны быть похожи по ширине, иначе верить границам нельзя
    var zones = cuts.length - 1, widths = [], mean = len / zones;
    var okZones = zones >= 2 && zones <= 8;
    for (i = 1; i < cuts.length; i++) widths.push(cuts[i] - cuts[i - 1]);
    for (i = 0; i < widths.length && okZones; i++) {
      if (widths[i] < mean * 0.4 || widths[i] > mean * 1.9) okZones = false;
    }
    if (!okZones) {
      cuts = [0];
      for (i = 1; i <= PALETTE_FALLBACK; i++) cuts.push(Math.round(len * i / PALETTE_FALLBACK));
    }

    // цвет зоны — среднее по центральным 30% площади, без выбросов
    function zoneColor(from, to) {
      var pad = (to - from) * (0.5 - PALETTE_CENTER / 2);
      var a0 = Math.round(from + pad), a1 = Math.round(to - pad);
      var b0 = Math.round(cross * (0.5 - PALETTE_CENTER / 2));
      var b1 = Math.round(cross * (0.5 + PALETTE_CENTER / 2));
      var list = [], x, y;
      for (x = a0; x < a1; x++) {
        for (y = b0; y < b1; y++) {
          var q = horiz ? at(x, y) : at(y, x);
          if (q) list.push(q);
        }
      }
      if (!list.length) return [200, 200, 200];
      var m = [0, 0, 0], t;
      for (t = 0; t < list.length; t++) { m[0] += list[t][0]; m[1] += list[t][1]; m[2] += list[t][2]; }
      m = [m[0] / list.length, m[1] / list.length, m[2] / list.length];
      var sum = [0, 0, 0], cnt = 0, d;
      for (t = 0; t < list.length; t++) {
        d = Math.abs(list[t][0] - m[0]) + Math.abs(list[t][1] - m[1]) + Math.abs(list[t][2] - m[2]);
        if (d > 60) continue;                     // шум и антиалиасинг по краям
        sum[0] += list[t][0]; sum[1] += list[t][1]; sum[2] += list[t][2]; cnt++;
      }
      return cnt ? [sum[0] / cnt, sum[1] / cnt, sum[2] / cnt] : m;
    }

    var out = [];
    for (i = 1; i < cuts.length; i++) out.push(zoneColor(cuts[i - 1], cuts[i]));
    return out;
  }

  // самый светлый — фон, самые насыщенные и разные по оттенку — барабан
  function applyPalette(hexes) {
    var items = hexes.map(function (hx) {
      var c = hexToHsl(hx);
      return { hex: hx, h: c.h, s: c.s, l: c.l };
    });
    var byLight = items.slice().sort(function (a, b) { return a.l - b.l; });
    var lightest = byLight[byLight.length - 1];
    theme.bg = hslHex(lightest.h, clamp(lightest.s, 20, 70), clamp(lightest.l, 56, 88));

    var rest = items.filter(function (c) { return c !== lightest; })
      .sort(function (a, b) { return b.s - a.s; });
    var picked = [];
    rest.forEach(function (c) {
      if (picked.length >= 3) return;
      var distinct = picked.every(function (p) { return hueGap(p.h, c.h) >= 26; });
      if (distinct) picked.push(c);
    });
    while (picked.length < 3) picked.push(picked[picked.length - 1] || lightest);

    theme.base = picked[0].hex;
    theme.a = picked[1].hex;
    theme.b = picked[2].hex;
    theme.mode = 'random';
    theme.range = 100;
    theme.satSpread = 12;
    theme.lightSpread = 9;
    theme.saved = hexes.slice(0, 8);

    themeChanged();
    broadcastState();
  }

  paletteBtnEl.addEventListener('click', function () { paletteFileEl.click(); });

  paletteFileEl.addEventListener('change', function () {
    var file = paletteFileEl.files && paletteFileEl.files[0];
    if (!file) return;
    paletteNoteEl.textContent = 'читаю…';
    decodeImage(file).then(function (img) {
      var hexes = paletteFromImage(img).map(rgb2hex);
      if (hexes.length < 2) throw new Error('few');
      applyPalette(hexes);
      paletteNoteEl.textContent = hexes.length + ' ' + plural(hexes.length, 'цвет', 'цвета', 'цветов');
      toast('Палитра взята из картинки');
    }).catch(function () {
      paletteNoteEl.textContent = 'не вышло';
      toast('Не удалось прочитать картинку');
    }).then(function () { paletteFileEl.value = ''; });
  });

  swatchesEl.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.sw') : null;
    if (!b) return;
    theme.base = b.getAttribute('data-hex');
    themeChanged();
    broadcastState();
  });

  function loadTheme() {
    try {
      var raw = localStorage.getItem(THEME_KEY);
      if (!raw) return;
      var t = JSON.parse(raw);
      if (!t) return;
      ['bg', 'mode', 'a', 'b', 'base'].forEach(function (k) {
        if (typeof t[k] === 'string' && t[k]) theme[k] = t[k];
      });
      if (Array.isArray(t.saved)) {
        theme.saved = t.saved.filter(function (h) {
          return typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
        }).slice(0, 8);
      }
      if (typeof t.range === 'number' && isFinite(t.range)) theme.range = clamp(t.range, 0, 180);
      if (typeof t.satSpread === 'number' && isFinite(t.satSpread)) theme.satSpread = clamp(t.satSpread, 0, 60);
      if (typeof t.lightSpread === 'number' && isFinite(t.lightSpread)) theme.lightSpread = clamp(t.lightSpread, 0, 50);
      if (typeof t.wheelFont === 'number' && isFinite(t.wheelFont)) {
        theme.wheelFont = clamp(Math.round(t.wheelFont / 5) * 5, 70, 200);
      }
      // старые настройки хранили сдвиг со знаком — переводим его в разброс
      if (typeof t.satAdj === 'number' && isFinite(t.satAdj) && typeof t.satSpread !== 'number') {
        theme.satSpread = clamp(Math.abs(t.satAdj), 0, 60);
      }
      if (typeof t.lightAdj === 'number' && isFinite(t.lightAdj) && typeof t.lightSpread !== 'number') {
        theme.lightSpread = clamp(Math.abs(t.lightAdj), 0, 50);
      }
      if (['two', 'random', 'linear'].indexOf(theme.mode) < 0) theme.mode = 'random';
    } catch (e) {}
  }
  var TWO_PI = Math.PI * 2;
  var STORAGE_KEY = 'wheel-questions-v10';

  var channel = ('BroadcastChannel' in window) ? new BroadcastChannel('wheel-sync') : null;

  var slots = [];
  var totalSlots = 0;
  var drawn = [];
  var angle = 0;
  var mode = 'idle';
  var dragTravel = 0;
  var samples = [];
  var lastRenderedBlur = false;
  var lastA = 0;
  var center = { x: 0, y: 0 };
  var radius = 0;
  var resultQuestion = null;
  var winnerLines = null;   // [метка, имя, фраза] или null для обычной карточки
  var resultImage = null;   // выпавшая картинка: { id, src, w, h } или null
  var sentImgId = null;     // какую картинку уже передали на большой экран
  var pendingIdx = null;

  // ---------- состояние сессии ----------
  var SETTINGS_KEY = 'wheel-settings-v13';
  var PLAYERS_KEY = 'wheel-players-v13';
  var WINS_KEY = 'wheel-wins-v13';
  var HIDDEN_KEY = STORAGE_KEY + '-hidden';

  var settings = {
    deck: 'questions', sound: true, timer: 0, weighLevel: true, confetti: true,
    prizeMode: 'prize', diceCount: 2, diceFaces: 6, dice3d: true,   // объёмные кости; выкл — плоские грани без вращения
    imageFullscreen: false,      // картинку вопроса сразу на весь экран
    showClock: false,            // часы на большом экране
    recFormat: 'mp4',            // формат записи: mp4 | webm | gif
    recAuto: true                // автозапись: ролик начинается сам, как только крутят барабан
  };
  var diceState = { n: 2, faces: 6, values: [], sum: 0, rolling: false, offsets: [], dimAt: 0 };
  var diceDimRaf = 0;     // плавное «затенение» невыпавших цифр после остановки
  var diceToken = 0;
  var wins = {};          // сколько раз выигрывал каждый
  var marked = {};        // кому уже вручили приз: имя -> метка времени
  var winLog = [];        // история побед: { n: имя, t: время }
  var roster = [];        // все участники из поля, включая награждённых
  var lastWinner = null;
  var spin = null;            // идёт доводка колеса к выбранному сектору
  var spinSpeed = 0;          // рад/кадр — для смаза и стрёкота
  var plannedIdx = null;      // сектор, выбранный по весам
  var lastTickSector = 0;
  var lastTickAt = 0;
  var cardTimer = null;
  var lastTimerPush = 0;
  var lastCardMeta = '';
  var bigTimerLeft = null;
  var slotsLeft = 0;

  // ---------- панель ----------
  // панель не должна уезжать под экранную клавиатуру: считаем по visualViewport
  function fitPanel() {
    if (!panel.classList.contains('open')) {
      panel.style.maxHeight = '';
      panel.style.bottom = '';
      return;
    }
    var vv = window.visualViewport;
    var visH = vv ? vv.height : window.innerHeight;
    var hidden = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    // на широком экране панель сбоку — там клавиатура ничего не перекрывает
    if (window.innerWidth >= 820) {
      panel.style.maxHeight = '';
      panel.style.bottom = '';
      return;
    }
    panel.style.maxHeight = Math.round(Math.min(visH * 0.92, visH - 6)) + 'px';
    panel.style.bottom = Math.round(hidden) + 'px';
  }

  function openPanel() {
    panel.classList.add('open');
    backdrop.classList.add('show');
    fabBtn.classList.add('hidden');
    document.body.classList.add('panel-open');
    fitPanel();
  }
  function closePanel() {
    panel.classList.remove('open');
    backdrop.classList.remove('show');
    fabBtn.classList.remove('hidden');
    document.body.classList.remove('panel-open');
    fitPanel();
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fitPanel);
    window.visualViewport.addEventListener('scroll', fitPanel);
  }
  window.addEventListener('resize', fitPanel);
  function panelIsOpen() { return panel.classList.contains('open'); }

  fabBtn.addEventListener('click', openPanel);
  document.getElementById('closePanelBtn').addEventListener('click', closePanel);
  backdrop.addEventListener('click', closePanel);

  /* ============================================================
     АВТОПОДСТРОЙКА ПОД КОРПОРАТИВНЫЙ ВИДЖЕТ
     ------------------------------------------------------------
     Портал навешивает чат-бота после загрузки страницы, поэтому заранее
     место под него не занять. Работаем от факта: ждём мутацию DOM, ищем
     в правом нижнем углу элемент с position:fixed и меряем, сколько он
     занимает. Нашли — ставим body.corp-widget и две переменные;
     убрали — снимаем всё обратно.

     Свои fixed-элементы перечислены в OWN_SEL и в поиск не попадают,
     иначе детектор нашёл бы собственную панель или тост. Открытые
     shadow root тоже обходим: виджеты часто живут там.
     ============================================================ */
  (function watchCorpWidget() {
    var CORNER = 200;     // насколько близко к правому/нижнему краю искать
    var MIN_SIDE = 16;    // мельче — не виджет, а служебный мусор
    var MAX_ITER = 4000;  // предохранитель на очень большие страницы

    var OWN_SEL = '.stage, #rollFab, #fabBtn, #backdrop, #panel, #sheet, #modal, .toast, #hud, #confetti';

    function isOwn(el) {
      return !!(el.closest && el.closest(OWN_SEL));
    }

    // элемент похож на виджет: фиксирован, не наша деталь, торчит в правом нижнем углу
    function looksLikeWidget(el) {
      if (!el || el.nodeType !== 1 || isOwn(el)) return false;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      var r = el.getBoundingClientRect();
      if (r.width < MIN_SIDE || r.height < MIN_SIDE) return false;
      // полноэкранные слои нас не интересуют: они под нами, а не над нами
      if (r.width > window.innerWidth * 0.9 || r.height > window.innerHeight * 0.9) return false;
      if (r.right < window.innerWidth - CORNER) return false;
      if (r.bottom < window.innerHeight - CORNER) return false;
      return true;
    }

    function findWidget() {
      var stack = [document.body], iter = 0;
      while (stack.length && iter < MAX_ITER) {
        var el = stack.pop();
        if (!el || el.nodeType !== 1) continue;
        iter++;
        if (isOwn(el)) continue;
        if (looksLikeWidget(el)) return el;
        if (el.shadowRoot) {
          var sr = el.shadowRoot;
          for (var i = sr.children.length - 1; i >= 0; i--) stack.push(sr.children[i]);
        }
        for (var j = el.children.length - 1; j >= 0; j--) stack.push(el.children[j]);
      }
      return null;
    }

    var found = null, curW = -1, curH = -1, lastScan = 0;

    function apply(w, h) {
      if (w === curW && h === curH) return;
      curW = w; curH = h;
      document.documentElement.style.setProperty('--corp-w', w + 'px');
      document.documentElement.style.setProperty('--corp-h', h + 'px');
      document.body.classList.add('corp-widget');
      if (typeof fitPanel === 'function') fitPanel();
      console.info('[wheel] корпоративный виджет: занимает ' + w + '×' + h + ' px в правом нижнем углу');
    }

    function clear() {
      if (curW === -1) return;
      curW = curH = -1;
      document.body.classList.remove('corp-widget');
      document.documentElement.style.removeProperty('--corp-w');
      document.documentElement.style.removeProperty('--corp-h');
      if (typeof fitPanel === 'function') fitPanel();
    }

    function scan() {
      if (found && found.isConnected) {
        var r = found.getBoundingClientRect();
        apply(Math.round(window.innerWidth - r.left), Math.round(window.innerHeight - r.top));
        return;
      }
      found = null;
      var now = Date.now();
      if (now - lastScan < 400) return;   // полный обход — не чаще 2.5 раз в секунду
      lastScan = now;
      var el = findWidget();
      if (el) {
        found = el;
        var b = el.getBoundingClientRect();
        apply(Math.round(window.innerWidth - b.left), Math.round(window.innerHeight - b.top));
      } else {
        clear();
      }
    }

    var queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; scan(); });
    }

    if (window.MutationObserver) {
      new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    }
    window.addEventListener('load', schedule);
    window.addEventListener('resize', schedule);

    // Опрос нужен дважды: виджет всплывает позже загрузки, а ещё он умеет
    // разворачиваться в панель по клику — это изменение размера, а не мутация
    // DOM, поэтому observer его не поймает.
    var tries = 0;
    var poll = setInterval(function () {
      scan();
      if (!found && ++tries > 40) clearInterval(poll);   // 20 с поиска, дальше ждём только мутаций
    }, 500);

    window.__corpScan = scan;   // ручной вызов из консоли для проверки
    schedule();
  })();
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (imgFsEl && imgFsEl.classList.contains('show')) { closeImgFull(); return; }
      if (sheet.classList.contains('show')) { closeSheet(); return; }
      // важно: карточку закрываем через commitPending, иначе pendingIdx
      // останется висеть и колесо перестанет крутиться
      if (modal.classList.contains('show')) commitPending();
      else if (panel.classList.contains('open')) closePanel();
      return;
    }
    var tag = (e.target && e.target.tagName) || '';
    if ((e.key === ' ' || e.key === 'Spacebar') && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      if (isScreen || panelIsOpen() || modal.classList.contains('show')) return;
      e.preventDefault();
      beginSpin(Math.random() < 0.5 ? -1 : 1, 0.55);
    }
  });

  // ---------- геометрия ----------
  function pointerAngle(e) {
    var r = canvas.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  }

  // ---------- отрисовка ----------
  // Неподвижное колесо рисуется один раз в кэш, а каждый кадр мы его только
  // поворачиваем. Благодаря этому кадр стоит одного drawImage, и мы можем
  // позволить себе наложить несколько копий подряд — так и получается смаз.
  var wheelCache = document.createElement('canvas');
  var wheelCtx = wheelCache.getContext('2d');
  var cacheKey = '';

  var BLUR_MAX = 0.36;     // максимальный «угол затвора», в радианах (~20°)
  var BLUR_REF = 0.28;     // скорость (рад/кадр), на которой смаз максимален
  var BLUR_MIN_N = 4;      // копий при лёгком смазе
  var BLUR_MAX_N = 12;     // копий на полной скорости

  function wrapText(g, text, maxWidth) {
    var words = text.split(' ');
    var lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (g.measureText(test).width > maxWidth && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;      // обрезку делает подгонка кегля, а не переносчик
  }

  // рисует неподвижное (не повёрнутое) колесо в квадрат W x W
  // поле по краю канваса: снизу оно шире — там живёт борт и тень объёмного барабана
  function wheelPad(W) { return Math.max(12, W * 0.05); }

  function drawFace(g, W) {
    var cx = W / 2, cy = W / 2, R = W / 2 - wheelPad(W);
    var n = slots.length;
    var i;

    if (n === 0) {
      g.beginPath();
      g.arc(cx, cy, R, 0, TWO_PI);
      g.fillStyle = inkSoft;
      g.fill();
      g.lineWidth = 6;
      g.strokeStyle = '#ffffff40';
      g.stroke();

      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 42px ' + FONT;
      g.fillText(totalSlots ? 'Вопросы закончились' : 'Добавьте вопросы', cx, cy);
      if (totalSlots) {
        g.font = '400 24px ' + FONT;
        g.fillStyle = '#ffffffaa';
        g.fillText('кнопка в левом нижнем углу', cx, cy + 52);
      }
      return;
    }

    var seg = TWO_PI / n;
    g.save();
    g.translate(cx, cy);

    for (i = 0; i < n; i++) {
      var start = i * seg;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, R, start, start + seg);
      g.closePath();
      g.fillStyle = palette[i] || inkSoft;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = ink;
      g.stroke();

      // никаких визуальных отличий у тех, кто уже получил приз:
      // на барабане все сектора выглядят одинаково
      var slot = slots[i];

      if (slot.kind === 'hidden') {
        g.save();
        g.rotate(start + seg / 2);
        var qRoom = (R - 40) * seg;
        var qSize = clamp(qRoom / 1.1, 24, 80) * wheelFontScale();
        qSize = Math.min(qSize, qRoom * 0.9);       // «?» не должен вылезать за сектор
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.font = '700 ' + qSize + 'px ' + FONT;
        var qInk = readableInk(palette[i] || inkSoft);
        g.lineWidth = Math.max(3, qSize * 0.11);
        g.strokeStyle = qInk === '#ffffff' ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.85)';
        g.lineJoin = 'round';
        g.strokeText('?', R - 30, 0);
        g.fillStyle = qInk;
        g.fillText('?', R - 30, 0);
        g.restore();
        continue;
      }

      // картинка-вопрос: сектор заполняется размытым кадром, без подписи
      if (slot.kind === 'image' && slot.img) {
        g.save();
        g.clip();
        var pic = blurredSector(slot.img, W);
        // сдвиг по золотому углу: каждый сектор показывает свой кусок кадра,
        // иначе все картинки вставали бы одинаковым центром
        var picAng = i * 2.39996;
        var picDist = R * 0.2;
        var picSize = W * 1.3;
        g.drawImage(pic,
          -picSize / 2 + Math.cos(picAng) * picDist,
          -picSize / 2 + Math.sin(picAng) * picDist,
          picSize, picSize);
        g.fillStyle = 'rgba(22, 14, 44, 0.14)';     // лёгкое затемнение под белый обод
        g.fillRect(-W / 2, -W / 2, W, W);
        g.restore();

        // обод рисуем заново: картинка перекрыла его вместе с заливкой
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, R, start, start + seg);
        g.closePath();
        g.lineWidth = 3;
        g.strokeStyle = ink;
        g.stroke();
        continue;
      }

      g.save();
      g.clip();
      g.rotate(start + seg / 2);

      var arcRoom = (R - 24) * seg;
      var sectorColor = palette[i] || inkSoft;
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillStyle = readableInk(sectorColor);

      var label = slot.text.length > 46 ? slot.text.slice(0, 44) + '…' : slot.text;

      // Кегль считается от площади сектора, а не от прежнего потолка в 28 px,
      // и умножается на настройку из темы. Потом подгоняем вниз до тех пор,
      // пока текст не уложится и по ширине, и по высоте сектора.
      var baseSize = Math.min(42, 520 / Math.max(n, 6), arcRoom / 1.15);
      var want = Math.max(9, baseSize * wheelFontScale());
      var maxLines = 4;
      var halfTan = Math.tan(seg / 2);

      // Сектор — клин: чем левее строка, тем он уже. Поэтому у блока текста
      // есть оптимум ширины: узкий блок влезает выше и позволяет крупнее кегль.
      // Перебираем несколько ширин и для каждой ищем максимальный кегль, при
      // котором блок ещё не вылезает за стенки. Допуск в треть кегля оставляет
      // лёгкий срез уголка — так же вёл себя прежний, уже проверенный вид.
      var widths = [R * 0.74, R * 0.64, R * 0.54, R * 0.44];
      var chosen = 8, chosenLines = null, bestSize = 0;

      for (var wi = 0; wi < widths.length; wi++) {
        var mw = widths[wi];
        for (var attempt = 0; attempt < 18; attempt++) {
          var probe = Math.max(8, want * Math.pow(0.93, attempt));
          if (probe <= bestSize + 0.2) break;          // мельче уже не интересно
          g.font = '700 ' + probe.toFixed(1) + 'px ' + FONT;
          var pl = wrapText(g, label, mw);
          if (pl.length > maxLines) continue;

          var widest = 0;
          for (var wq = 0; wq < pl.length; wq++) {
            widest = Math.max(widest, g.measureText(pl[wq]).width);
          }
          var halfBlock = pl.length * probe * 1.12 / 2;
          var room = (R - 24 - widest) * halfTan + 0.3 * probe;
          if (halfBlock <= room) {
            bestSize = probe; chosen = probe; chosenLines = pl;
            break;
          }
        }
      }
      if (!chosenLines) {
        chosen = 8;
        chosenLines = wrapText(g, label, R * 0.6).slice(0, maxLines);
      }

      g.font = '700 ' + chosen.toFixed(1) + 'px ' + FONT;
      var lines = chosenLines || wrapText(g, label, maxLineW);
      if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        var tail = lines[lines.length - 1];
        while (tail.length > 1 && g.measureText(tail + '…').width > maxLineW) tail = tail.slice(0, -1);
        lines[lines.length - 1] = tail + '…';
      }

      var lh = chosen * 1.12;
      for (var k = 0; k < lines.length; k++) {
        g.fillText(lines[k], R - 24, (k - (lines.length - 1) / 2) * lh);
      }

      // уровень сложности — точки у самого обода
      if (slot.level && n <= 26 && R > 200) {
        var dotR = Math.max(2.6, R * 0.011);
        var dotGap = dotR * 2.8;
        g.fillStyle = readableInk(sectorColor);
        for (var d = 0; d < slot.level; d++) {
          g.beginPath();
          g.arc(R - 12, (d - (slot.level - 1) / 2) * dotGap, dotR, 0, TWO_PI);
          g.fill();
        }
      }
      g.restore();
    }

    g.restore();

  }

  // текущая угловая скорость в радианах на кадр
  function currentSpeed() {
    if (mode === 'spin') return spinSpeed;
    if (mode === 'drag' && samples.length >= 2) {
      var last = samples[samples.length - 1];
      if (performance.now() - last.t > 90) return 0;
      var first = samples[0];
      var dt = last.t - first.t;
      if (dt > 0) return Math.abs((last.a - first.a) / dt) * (1000 / 60);
    }
    return 0;
  }

  // длина смаза в радианах: 0 — колесо стоит и рисуется резко
  function blurSpan() {
    var s = currentSpeed();
    if (s < 0.008) return 0;
    var t = Math.min(1, s / BLUR_REF);
    t = t * t * (3 - 2 * t);            // плавное появление и затухание
    return BLUR_MAX * t;
  }

  function faceKey(W) {
    var k = W + '|' + totalSlots + '|' + slots.length;
    for (var i = 0; i < slots.length; i++) {
      k += '|' + slots[i].kind + slots[i].text + '~' + (slots[i].cat || '') + '~' + (slots[i].level || 0) +
           '~' + (slots[i].img ? slots[i].img.id : '');
    }
    // кегль подписей — часть внешнего вида: при движении ползунка кэш сбрасывается
    return k + '#' + palette.join(',') + '#' + theme.wheelFont;
  }

  // ---------- кубики ----------
  function applyDeckClass() {
    document.body.classList.toggle('dice-mode', settings.deck === 'dice');
    syncRecUI();          // у кубиков видеозаписи нет — прячем кнопки и снимаем запись
  }

  // ---------- кубики: только те, что бывают на самом деле ----------
  // Монета (2), d4, d6, d8, d10, d12, d20 — других игральных костей нет.
  var DICE_TYPES = [2, 4, 6, 8, 10, 12, 20];

  function snapFaces(v) {
    var n = Math.round(Number(v) || 6), best = 6, bd = 1e9, i, d;
    for (i = 0; i < DICE_TYPES.length; i++) {
      d = Math.abs(DICE_TYPES[i] - n);
      if (d < bd) { bd = d; best = DICE_TYPES[i]; }
    }
    return best;
  }

  function diceName(f) { return f === 2 ? 'монета' : 'd' + f; }

  // кнопка броска говорит по-человечески: кубик бросают, монету подбрасывают
  function diceRollAction() {
    if (snapFaces(settings.diceFaces) !== 2) return 'Бросить кубик';
    return settings.diceCount > 1 ? 'Подбросить монеты' : 'Подбросить монету';
  }
  function syncDiceRollLabel() {
    if (rollFabEl) rollFabEl.textContent = diceRollAction();
  }

  // цвет костей — та же логика, что у секторов барабана
  function diceColors(n) {
    var out = [], i, t;
    // «чередование двух»: кости красятся теми же двумя цветами, что и сектора
    if (theme.mode === 'two') {
      for (i = 0; i < n; i++) out.push(hexToHsl(i % 2 ? theme.b : theme.a));
      return out;
    }
    var base = hexToHsl(theme.base);
    for (i = 0; i < n; i++) {
      t = n > 1 ? i / (n - 1) : 0.5;
      out.push({
        h: base.h + (t - 0.5) * 2 * Math.min(theme.range, 140) * 0.7 + spreadRand(6),
        s: clamp(clamp(base.s, 45, 90) + spreadRand(theme.satSpread), 25, 96),
        l: clamp(clamp(base.l + 12, 42, 80) + spreadRand(theme.lightSpread), 30, 88)
      });
    }
    return out;
  }

  // ---------- раскладка костей по строкам ----------
  // компьютер: 2 строки — 1 / 2 / 3 / 2+2 / 3+2 / 3+3 / 4+3 / 4+4
  // телефон: до 3 строк — 1 / 1+1 / 2+1 / 2+2 / 2+2+1 / 2+2+2 / 2+3+2 / 3+2+3
  var DICE_ROWS_WIDE = [[1], [2], [3], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]];
  var DICE_ROWS_PHONE = [[1], [1, 1], [2, 1], [2, 2], [2, 2, 1], [2, 2, 2], [2, 3, 2], [3, 2, 3]];

  function diceRows(n) {
    n = clamp(n, 1, 8);
    var phone = window.innerWidth < 820;
    return (phone ? DICE_ROWS_PHONE : DICE_ROWS_WIDE)[n - 1];
  }

  // кость занимает столько места, сколько даёт окно: на большом экране крупная,
  // на маленьком — не меньше прежнего минимума
  // доля от «потолка» окна: 1 кость — самая большая, к восьми мельчает почти вдвое
  var DICE_COUNT_SHRINK = [1, 0.86, 0.76, 0.68, 0.62, 0.57, 0.53, 0.50];

  function dicePx(n) {
    n = clamp(n, 1, 8);
    var rows = diceRows(n);
    var maxRow = Math.max.apply(null, rows);
    var gap = clamp(window.innerWidth * 0.02, 10, 30);
    var availW = Math.min(window.innerWidth * 0.94, 1560);
    var availH = Math.max(150, window.innerHeight * 0.72);
    var byW = (availW - gap * (maxRow - 1)) / maxRow;
    var byH = (availH - gap * (rows.length - 1)) / rows.length;
    var top = clamp(Math.min(window.innerWidth, window.innerHeight) * 0.40, 110, 280);
    top *= DICE_COUNT_SHRINK[n - 1];
    return Math.round(clamp(Math.min(byW, byH) * 0.94, 46, top));
  }

  function diceSummaryText() {
    var st = diceState;
    if (!st.values.length) return '';
    if (st.faces === 2) {
      if (st.n === 1) return st.values[0] === 1 ? 'Орёл' : 'Решка';
      var heads = 0;
      for (var i = 0; i < st.values.length; i++) if (st.values[i] === 1) heads++;
      return 'Орёл: ' + heads + ' · Решка: ' + (st.values.length - heads);
    }
    return st.n > 1 ? 'сумма ' + st.sum : String(st.values[0]);
  }

  function resetDiceState() {
    diceToken++;
    var n = clamp(settings.diceCount, 1, 8);
    if (diceRaf) { cancelAnimationFrame(diceRaf); diceRaf = 0; }
    diceSim = null;
    diceState = {
      n: n,
      faces: snapFaces(settings.diceFaces),
      colors: diceColors(n),            // цвет назначается один раз и не меняется при броске
      values: [], sum: 0, rolling: false, offsets: [], quats: [], dimAt: 0
    };
    if (diceDimRaf) { cancelAnimationFrame(diceDimRaf); diceDimRaf = 0; }
    renderDice();
  }

  // ============================================================
  //  ВЕКТОРНАЯ АРИФМЕТИКА ДЛЯ МНОГОГРАННИКОВ
  // ============================================================
  function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function vlen(a) { return Math.sqrt(vdot(a, a)); }
  function vnorm(a) { var l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  var IDENT3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

  // поворот, переводящий нормаль грани n в +Z — «эта грань смотрит на зрителя»
  function rotToZ(n) {
    var c = n[2], ax, s, K, K2 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], i, j, k;
    if (c > 0.999999) return IDENT3;
    if (c < -0.999999) return [[1, 0, 0], [0, -1, 0], [0, 0, -1]];
    ax = vcross(n, [0, 0, 1]);
    s = vlen(ax);
    ax = [ax[0] / s, ax[1] / s, ax[2] / s];
    K = [[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]];
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) for (k = 0; k < 3; k++) K2[i][j] += K[i][k] * K[k][j];
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) R[i][j] = (i === j ? 1 : 0) + s * K[i][j] + (1 - c) * K2[i][j];
    return R;
  }

  // матрица 4×4 в формате CSS (колонки: x→u, y→w, z→n, перенос t)
  function cssMat4(R, t) {
    var tx = t ? t[0] : 0, ty = t ? t[1] : 0, tz = t ? t[2] : 0;
    return 'matrix3d(' + [
      R[0][0], R[1][0], R[2][0], 0,
      R[0][1], R[1][1], R[2][1], 0,
      R[0][2], R[1][2], R[2][2], 0,
      tx, ty, tz, 1
    ].join(',') + ')';
  }

  // вершины многогранника (радиус 1); CSS-ось Y смотрит вниз, поэтому y сразу зеркалим
  function polyVerts(faces) {
    var out = [], i, phi = (1 + Math.sqrt(5)) / 2, a, b, t, k;
    function add(x, y, z) { out.push([x, -y, z]); }

    if (faces === 4) {                                   // тетраэдр
      add(1, 1, 1); add(1, -1, -1); add(-1, 1, -1); add(-1, -1, 1);
    } else if (faces === 8) {                            // октаэдр
      add(1, 0, 0); add(-1, 0, 0); add(0, 1, 0); add(0, -1, 0); add(0, 0, 1); add(0, 0, -1);
    } else if (faces === 12) {                           // додекаэдр
      for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) for (t = -1; t <= 1; t += 2) add(a, b, t);
      for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) {
        add(0, a / phi, b * phi); add(a / phi, b * phi, 0); add(b * phi, 0, a / phi);
      }
    } else if (faces === 20) {                           // икосаэдр
      for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) {
        add(0, a, b * phi); add(a, b * phi, 0); add(b * phi, 0, a);
      }
    } else if (faces === 10) {                           // пятиугольный трапецоэдр
      // высота колец, при которой «кайты» плоские: a/h = (2·sin36 − sin72)/(sin72 + 2·sin36)
      var ratio = (2 * Math.sin(36 * Math.PI / 180) - Math.sin(72 * Math.PI / 180)) /
                  (Math.sin(72 * Math.PI / 180) + 2 * Math.sin(36 * Math.PI / 180));
      var off = ratio / Math.sqrt(1 - ratio * ratio);
      var hgt = off / ratio;
      add(0, 0, hgt); add(0, 0, -hgt);
      for (i = 0; i < 5; i++) { k = i * 72 * Math.PI / 180; add(Math.cos(k), Math.sin(k), off); }
      for (i = 0; i < 5; i++) { k = (36 + i * 72) * Math.PI / 180; add(Math.cos(k), Math.sin(k), -off); }
    }
    return out.map(function (v) { return vnorm(v); });
  }

  // грани = опорные плоскости: все прочие вершины строго ближе к центру
  function polyFaceList(V) {
    var n = V.length, out = [], seen = {}, i, j, k, m, d, dd, on, ok, nr, L;
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) for (k = j + 1; k < n; k++) {
      nr = vcross(vsub(V[j], V[i]), vsub(V[k], V[i]));
      L = vlen(nr);
      if (L < 1e-6) continue;
      nr = [nr[0] / L, nr[1] / L, nr[2] / L];
      d = vdot(nr, V[i]);
      if (d < 0) { nr = [-nr[0], -nr[1], -nr[2]]; d = -d; }
      on = []; ok = true;
      for (m = 0; m < n; m++) {
        dd = vdot(nr, V[m]);
        if (dd > d + 1e-6) { ok = false; break; }
        if (Math.abs(dd - d) <= 1e-6) on.push(m);
      }
      if (!ok || on.length < 3) continue;
      var key = on.join(',');
      if (seen[key]) continue;
      seen[key] = 1;
      out.push({ idx: on, n: nr });
    }
    return out;
  }

  var POLY_CACHE = {};

  function polyModel(faces) {
    var key = 'p' + faces;
    if (POLY_CACHE[key]) return POLY_CACHE[key];

    var V = polyVerts(faces);
    var list = polyFaceList(V);
    var i, j, used = {}, val = 1;

    if (faces === 4) {
      for (i = 0; i < list.length; i++) list[i].value = i + 1;
    } else {
      // противоположные грани в сумме дают N+1 — как на настоящих костях
      for (i = 0; i < list.length; i++) {
        if (used[i]) continue;
        var opp = -1;
        for (j = 0; j < list.length; j++) {
          if (j !== i && !used[j] && vdot(list[i].n, list[j].n) < -0.999) { opp = j; break; }
        }
        list[i].value = val; used[i] = 1;
        if (opp >= 0) { list[opp].value = faces + 1 - val; used[opp] = 1; }
        val++;
      }
    }

    for (i = 0; i < list.length; i++) {
      var f = list[i], k = f.idx.length, m, cx = 0, cy = 0, cz = 0, v;
      for (m = 0; m < k; m++) { v = V[f.idx[m]]; cx += v[0]; cy += v[1]; cz += v[2]; }
      f.c = [cx / k, cy / k, cz / k];

      var u = vnorm(vsub(V[f.idx[0]], f.c));
      var w = vcross(f.n, u);
      f.u = u; f.w = w; f.n = f.n;

      var pts = [], R = 0, px, py, rel;
      for (m = 0; m < k; m++) {
        rel = vsub(V[f.idx[m]], f.c);
        px = vdot(rel, u); py = vdot(rel, w);
        pts.push([px, py]);
        R = Math.max(R, Math.sqrt(px * px + py * py));
      }
      pts.sort(function (a, b) { return Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]); });
      f.pts = pts; f.r = R;
      f.mat = cssMat4(rotToZ(f.n));                   // «эта грань к зрителю»
    }

    var model = { verts: V, faces: list, byValue: {} };
    for (i = 0; i < list.length; i++) model.byValue[list[i].value] = list[i];
    POLY_CACHE[key] = model;
    return model;
  }

  // точки на гранях кубика: позиции в сетке 3×3 (0 — левый верх)
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  // ============================================================
  //  МОНЕТА: пятирублёвка — орёл (аверс) и «5 РУБЛЕЙ» (реверс)
  // ============================================================
  var COIN_INK = '#39445a';

  // половина силуэта двуглавого орла: крыло и клюв; вторая половина — зеркальная
  var COIN_EAGLE_WING = 'M 47.4 41.4 L 33.2 32.2 L 36.6 41.2 L 28.2 42.2 L 36.2 47.4 L 31.4 54.8 L 40.4 52.2 L 44.6 57.6 L 47.8 48.6 Z';
  var COIN_EAGLE_BEAK = 'M 44.6 39.4 L 41.2 38.9 L 44.8 37.4 Z';

  function coinFaceSvg(isHeads, uid) {
    var gid = 'cg' + uid + (isHeads ? 'h' : 't');
    var arcId = 'ca' + uid + (isHeads ? 'h' : 't');
    var dots = '', i, a, x, y;
    for (i = 0; i < 28; i++) {
      a = i * Math.PI * 2 / 28;
      x = 50 + 43.1 * Math.cos(a);
      y = 50 + 43.1 * Math.sin(a);
      dots += '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r=".85"/>';
    }

    var body;
    if (isHeads) {
      // аверс: «БАНК РОССИИ» по дуге, двуглавый орёл, «ПЯТЬ РУБЛЕЙ» внизу
      var mirror = '<g fill="' + COIN_INK + '" opacity=".82" transform="translate(100,0) scale(-1,1)">' +
        '<path d="' + COIN_EAGLE_WING + '"/><circle cx="46.6" cy="38.6" r="2.5"/><path d="' + COIN_EAGLE_BEAK + '"/>' +
        '<path d="M 44.8 35.4 L 46.6 32.4 L 48.2 35.4 Z"/></g>';
      body = '<defs><path id="' + arcId + '" d="M 20.5 49 A 29.5 29.5 0 0 1 79.5 49"/></defs>' +
        '<text font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="7.2" letter-spacing="1.1" fill="' + COIN_INK + '">' +
          '<textPath href="#' + arcId + '" startOffset="50%" text-anchor="middle">БАНК РОССИИ</textPath></text>' +
        '<g fill="' + COIN_INK + '" opacity=".82">' +
          '<path d="' + COIN_EAGLE_WING + '"/><circle cx="46.6" cy="38.6" r="2.5"/><path d="' + COIN_EAGLE_BEAK + '"/>' +
          '<path d="M 44.8 35.4 L 46.6 32.4 L 48.2 35.4 Z"/>' +
          '<ellipse cx="50" cy="49.4" rx="5" ry="9.4"/>' +
          '<path d="M 48.2 57.4 L 50 65.4 L 51.8 57.4 Z"/>' +
          '<path d="M 47 33.4 L 50 27.4 L 53 33.4 Z"/>' +
          '<circle cx="46.6" cy="39.6" r=".7" fill="#eef2f8"/><circle cx="53.4" cy="39.6" r=".7" fill="#eef2f8"/>' +
        '</g>' + mirror +
        '<text x="50" y="79.5" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" ' +
          'font-size="6.4" letter-spacing=".9" fill="' + COIN_INK + '" opacity=".9">ПЯТЬ РУБЛЕЙ</text>';
    } else {
      // реверс: «5 РУБЛЕЙ» и ветвь орнамента по нижнему и правому краю
      body = '<text x="45" y="48" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" ' +
          'font-size="30" fill="' + COIN_INK + '">5</text>' +
        '<text x="45" y="67" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" ' +
          'font-size="7.2" letter-spacing="1.7" fill="' + COIN_INK + '" opacity=".9">РУБЛЕЙ</text>' +
        '<g fill="none" stroke="' + COIN_INK + '" stroke-width="1.1" stroke-linecap="round" opacity=".55">' +
          '<path d="M 14 59 C 21 72 37 82 55 80 C 69 78 80 68 85 54"/>' +
          '<path d="M 22 68 C 32 78 48 85 64 82 C 74 80 82 73 87 62"/>' +
        '</g>' +
        '<g fill="' + COIN_INK + '" opacity=".55">' +
          '<ellipse cx="27" cy="74" rx="1.3" ry="3.2" transform="rotate(-38 27 74)"/>' +
          '<ellipse cx="39" cy="80" rx="1.3" ry="3.2" transform="rotate(-16 39 80)"/>' +
          '<ellipse cx="52" cy="82" rx="1.3" ry="3.2" transform="rotate(4 52 82)"/>' +
          '<ellipse cx="65" cy="80" rx="1.3" ry="3.2" transform="rotate(24 65 80)"/>' +
          '<ellipse cx="76" cy="73" rx="1.3" ry="3.2" transform="rotate(46 76 73)"/>' +
          '<ellipse cx="83" cy="62" rx="1.3" ry="3.2" transform="rotate(68 83 62)"/>' +
        '</g>';
    }

    return '<svg viewBox="0 0 100 100" role="img" aria-label="' + (isHeads ? 'орёл' : 'решка') + '">' +
      '<defs><radialGradient id="' + gid + '" cx=".36" cy=".3" r=".86">' +
        '<stop offset="0" stop-color="#ffffff"/><stop offset=".42" stop-color="#e3e8f0"/>' +
        '<stop offset=".76" stop-color="#aeb9c9"/><stop offset="1" stop-color="#7f8b9d"/>' +
      '</radialGradient></defs>' +
      '<circle cx="50" cy="50" r="48.8" fill="#5d697b"/>' +
      '<circle cx="50" cy="50" r="47" fill="url(#' + gid + ')" stroke="#eef2f8" stroke-width="1.3"/>' +
      '<circle cx="50" cy="50" r="43.2" fill="none" stroke="#7c8799" stroke-width="1" opacity=".5"/>' +
      '<g fill="#7c8799" opacity=".6">' + dots + '</g>' +
      '<circle cx="50" cy="50" r="35.2" fill="none" stroke="' + COIN_INK + '" stroke-width="1.2" opacity=".45"/>' +
      '<circle cx="50" cy="50" r="33.7" fill="none" stroke="#ffffff" stroke-width=".9" opacity=".65"/>' +
      '<path d="M 20.5 34.5 A 32 32 0 0 1 60 17.6" fill="none" stroke="rgba(255,255,255,.6)" ' +
        'stroke-width="2.6" stroke-linecap="round"/>' +
      body + '</svg>';
  }

  // ============================================================
  //  КОСТИ 3D — собственный рендер на canvas 2D + физика.
  //  Один и тот же код работает в Chrome/Яндексе/встроенных браузерах Android,
  //  в Safari на iPhone и в браузерах на компьютере: ни WebGL, ни CSS-3D —
  //  только canvas 2D, который есть везде.
  // ============================================================
  var diceCanvas = document.getElementById('diceCanvas');
  var diceG = diceCanvas ? diceCanvas.getContext('2d') : null;
  var diceView = { W: 0, H: 0, dpr: 1, side: 0, cx: 0, cy: 0, F: 1, pos: [], rows: [], gap: 0 };
  var diceSim = null;             // тела костей, пока идёт бросок
  var diceRaf = 0;                // кадр анимации броска
  var DICE_TILT = 16 * Math.PI / 180;
  var DICE_COS = Math.cos(DICE_TILT), DICE_SIN = Math.sin(DICE_TILT);
  var DICE_LIGHT = [-0.40, -0.55, 0.73];
  (function () {
    var l = Math.sqrt(DICE_LIGHT[0] * DICE_LIGHT[0] + DICE_LIGHT[1] * DICE_LIGHT[1] + DICE_LIGHT[2] * DICE_LIGHT[2]) || 1;
    DICE_LIGHT[0] /= l; DICE_LIGHT[1] /= l; DICE_LIGHT[2] /= l;
  })();

  // ---------- кватернионы: q = [w, x, y, z] ----------
  function qMul(a, b) {
    return [
      a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
      a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
      a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
      a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
    ];
  }
  function qNorm(q) {
    var l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  function qAxis(ax, ay, az, ang) {
    var l = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
    var s = Math.sin(ang / 2) / l;
    return [Math.cos(ang / 2), ax * s, ay * s, az * s];
  }
  function qRot(q, v) {
    var ux = q[1], uy = q[2], uz = q[3], w = q[0];
    var cx = uy * v[2] - uz * v[1], cy = uz * v[0] - ux * v[2], cz = ux * v[1] - uy * v[0];
    var ccx = uy * cz - uz * cy, ccy = uz * cx - ux * cz, ccz = ux * cy - uy * cx;
    return [v[0] + 2 * (w * cx + ccx), v[1] + 2 * (w * cy + ccy), v[2] + 2 * (w * cz + ccz)];
  }
  function qSlerp(a, b, t) {
    var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
    if (d < 0) { d = -d; bb = [-b[0], -b[1], -b[2], -b[3]]; }
    if (d > 0.9995) {
      return qNorm([a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t,
                    a[2] + (bb[2] - a[2]) * t, a[3] + (bb[3] - a[3]) * t]);
    }
    var th = Math.acos(clamp(d, -1, 1)), st = Math.sin(th) || 1e-6;
    var s1 = Math.sin((1 - t) * th) / st, s2 = Math.sin(t * th) / st;
    return [a[0] * s1 + bb[0] * s2, a[1] * s1 + bb[1] * s2, a[2] * s1 + bb[2] * s2, a[3] * s1 + bb[3] * s2];
  }
  function qAngle(a, b) {
    var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    return 2 * Math.acos(clamp(Math.abs(d), 0, 1));
  }
  // кратчайший поворот, совмещающий единичные векторы a и b
  function qFromTo(a, b) {
    var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (d > 0.999999) return [1, 0, 0, 0];
    if (d < -0.999999) {
      var ax = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      var c = [a[1] * ax[2] - a[2] * ax[1], a[2] * ax[0] - a[0] * ax[2], a[0] * ax[1] - a[1] * ax[0]];
      return qAxis(c[0], c[1], c[2], Math.PI);
    }
    var cr = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return qNorm([1 + d, cr[0], cr[1], cr[2]]);
  }
  // интегрирование ориентации по угловой скорости (мировые оси)
  function qSpin(q, wx, wy, wz, dt) {
    var dq = qMul([0, wx, wy, wz], q);
    return qNorm([q[0] + 0.5 * dq[0] * dt, q[1] + 0.5 * dq[1] * dt, q[2] + 0.5 * dq[2] * dt, q[3] + 0.5 * dq[3] * dt]);
  }
  function qRandom() {
    var u1 = Math.random(), u2 = Math.random() * TWO_PI, u3 = Math.random() * TWO_PI;
    var s1 = Math.sqrt(1 - u1), s2 = Math.sqrt(u1);
    return [s2 * Math.cos(u3), s1 * Math.sin(u2), s1 * Math.cos(u2), s2 * Math.sin(u3)];
  }

  // ---------- камера: смотрим на стол сверху под небольшим углом ----------
  function dView(x, y, z, V) {
    return [x - V.cx, (y - V.cy) * DICE_COS - z * DICE_SIN, (y - V.cy) * DICE_SIN + z * DICE_COS];
  }
  function dViewDir(n) {
    return [n[0], n[1] * DICE_COS - n[2] * DICE_SIN, n[1] * DICE_SIN + n[2] * DICE_COS];
  }
  function dProj(v, V) {
    var k = V.F / (V.F - v[2]);
    return [V.cx + v[0] * k, V.cy + v[1] * k, k];
  }
  // экранная точка -> место на столе (на высоте z), обратное к dView/dProj
  function dUnproject(sx, sy, z, V) {
    var a = sy - V.cy, F = V.F;
    var d = (a * F + F * z * DICE_SIN - a * z * DICE_COS) / (F * DICE_COS + a * DICE_SIN);
    var Z = d * DICE_SIN + z * DICE_COS;
    return [V.cx + (sx - V.cx) * (F - Z) / F, V.cy + d];
  }

  // ---------- 2D-геометрия ----------
  function tracePoly(g, pts) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }
  function traceRoundPoly(g, pts, trim) {
    var n = pts.length, i = 0, cur, prev, next, l1, l2, tr, x1, y1, x2, y2;
    if (n < 3) { tracePoly(g, pts); return; }
    g.beginPath();
    for (i = 0; i < n; i++) {
      cur = pts[i]; prev = pts[(i + n - 1) % n]; next = pts[(i + 1) % n];
      l1 = Math.sqrt((prev[0] - cur[0]) * (prev[0] - cur[0]) + (prev[1] - cur[1]) * (prev[1] - cur[1]));
      l2 = Math.sqrt((next[0] - cur[0]) * (next[0] - cur[0]) + (next[1] - cur[1]) * (next[1] - cur[1]));
      if (l1 < 1e-6 || l2 < 1e-6) {
        if (i) g.lineTo(cur[0], cur[1]); else g.moveTo(cur[0], cur[1]);
        continue;
      }
      tr = Math.min(trim, l1 * 0.45, l2 * 0.45);
      x1 = cur[0] + (prev[0] - cur[0]) * tr / l1; y1 = cur[1] + (prev[1] - cur[1]) * tr / l1;
      x2 = cur[0] + (next[0] - cur[0]) * tr / l2; y2 = cur[1] + (next[1] - cur[1]) * tr / l2;
      if (i) g.lineTo(x1, y1); else g.moveTo(x1, y1);
      g.quadraticCurveTo(cur[0], cur[1], x2, y2);
    }
    g.closePath();
  }
  function roundRectPath(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function hull2(pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var n = p.length, h = [], i, k = 0, o;
    if (n < 3) return p;
    for (i = 0; i < n; i++) {
      while (k >= 2 && (p[i][0] - h[k - 2][0]) * (h[k - 1][1] - h[k - 2][1]) -
                       (p[i][1] - h[k - 2][1]) * (h[k - 1][0] - h[k - 2][0]) <= 0) k--;
      h[k++] = p[i];
    }
    for (i = n - 2, o = k + 1; i >= 0; i--) {
      while (k >= o && (p[i][0] - h[k - 2][0]) * (h[k - 1][1] - h[k - 2][1]) -
                       (p[i][1] - h[k - 2][1]) * (h[k - 1][0] - h[k - 2][0]) <= 0) k--;
      h[k++] = p[i];
    }
    h.length = k - 1;
    return h;
  }
  function sortAround(pts) {
    var cx0 = 0, cy0 = 0, i, out;
    for (i = 0; i < pts.length; i++) { cx0 += pts[i][0]; cy0 += pts[i][1]; }
    cx0 /= pts.length; cy0 /= pts.length;
    out = pts.slice();
    out.sort(function (a, b) { return Math.atan2(a[1] - cy0, a[0] - cx0) - Math.atan2(b[1] - cy0, b[0] - cx0); });
    return out;
  }

  // ---------- цвет и свет ----------
  function diceShade(col, d) {
    return hsl(col.h, clamp(col.s + (d < 0 ? -5 : 3), 0, 100), clamp(col.l + d, 6, 96));
  }
  function diceInk(col) {
    return col.l > 56 ? hsl(col.h, Math.min(72, col.s + 26), 13) : '#ffffff';
  }
  function diceFaceFill(col, lam) {
    return hsl(col.h, col.s, clamp(col.l * (0.72 + 0.5 * lam) + 6, 8, 95));
  }

  // ---------- грани куба: значение -> нормаль и оси «в плоскости» ----------
  // u — вправо, w — вниз (если смотреть на грань снаружи); u x w = n
  var CUBE_FACES = [
    { v: 1, n: [0, 0, 1], u: [1, 0, 0], w: [0, 1, 0] },
    { v: 6, n: [0, 0, -1], u: [-1, 0, 0], w: [0, 1, 0] },
    { v: 3, n: [1, 0, 0], u: [0, 0, -1], w: [0, 1, 0] },
    { v: 4, n: [-1, 0, 0], u: [0, 0, 1], w: [0, 1, 0] },
    { v: 2, n: [0, -1, 0], u: [1, 0, 0], w: [0, 0, 1] },
    { v: 5, n: [0, 1, 0], u: [-1, 0, 0], w: [0, 0, 1] }
  ];

  // размеры кости и ориентация, при которой нужная грань смотрит вверх
  function diceSpec(faces, value, side) {
    var spec = { faces: faces, side: side, kind: faces === 6 ? 'cube' : faces === 2 ? 'coin' : 'poly' };
    var i, f, q = [1, 0, 0, 0], r, pm;
    if (faces === 6) {
      f = CUBE_FACES[0];
      for (i = 0; i < 6; i++) if (CUBE_FACES[i].v === value) { f = CUBE_FACES[i]; break; }
      q = qFromTo(f.n, [0, 0, 1]);
      spec.restH = side / 2;
      spec.R = side * 0.60;
    } else if (faces === 2) {
      q = value === 2 ? qAxis(1, 0, 0, Math.PI) : [1, 0, 0, 0];
      spec.restH = Math.max(1.4, side * 0.0425);
      spec.R = side * 0.47;
      spec.T = Math.max(2.4, side * 0.085);
    } else {
      pm = polyModel(faces);
      f = pm.byValue[value] || pm.faces[0];
      q = qFromTo(f.n, [0, 0, 1]);
      spec.restH = 0;
      for (i = 0; i < pm.verts.length; i++) {
        r = qRot(q, pm.verts[i])[2] * side * 0.46;
        if (-r > spec.restH) spec.restH = -r;
      }
      spec.R = side * 0.50;
    }
    spec.topQ = q;
    return spec;
  }

  // ---------- раскладка костей и размер холста ----------
  function diceLayout(n) {
    if (!diceCanvas || !diceG) return null;
    var W = window.innerWidth || document.documentElement.clientWidth;
    var H = window.innerHeight || document.documentElement.clientHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pw = Math.max(1, Math.round(W * dpr)), ph = Math.max(1, Math.round(H * dpr));
    if (diceCanvas.width !== pw || diceCanvas.height !== ph) { diceCanvas.width = pw; diceCanvas.height = ph; }
    var side = dicePx(n);
    var rows = diceRows(n);
    var gap = clamp(Math.min(W, H) * 0.026, 10, 28);
    var totalH = rows.length * side + (rows.length - 1) * gap;
    var top = Math.max(0, (H - totalH) / 2);
    var pos = [], r, c;
    for (r = 0; r < rows.length; r++) {
      var rowY = top + r * (side + gap) + side / 2;
      for (c = 0; c < rows[r]; c++) {
        pos.push([W / 2 + (c - (rows[r] - 1) / 2) * (side + gap), rowY]);
      }
    }
    diceView.W = W; diceView.H = H; diceView.dpr = dpr; diceView.side = side;
    diceView.cx = W / 2; diceView.cy = H / 2;
    diceView.F = Math.max(side * 7, 520);
    diceView.pos = pos; diceView.rows = rows; diceView.gap = gap; diceView.top = top;
    return diceView;
  }

  function diceBounds(V) {
    // кубик летает повёрнутым: его проекция выступает за центр почти на сторону,
    // поэтому по вертикали оставляем запас побольше — иначе кости улетают за край экрана
    var S = V.side, m = S * 0.62, my = S * 1.02;
    return {
      x0: m, x1: Math.max(m + 1, V.W - m),
      y0: Math.min(my, V.H * 0.32), y1: Math.max(V.H * 0.68, V.H - Math.max(my, 96))
    };
  }

  // ---------- тень на столе ----------
  function drawDiceShadow(g, V, s) {
    var v = dView(s.x, s.y, 0, V), k = V.F / (V.F - v[2]);
    var sx = V.cx + v[0] * k, sy = V.cy + v[1] * k;
    var lift = clamp((s.lift || 0) / V.side, 0, 2);
    var rr = (s.shadowR || V.side * 0.5) * k * (0.92 + lift * 0.30);
    var op = clamp(0.42 - lift * 0.17, 0.10, 0.42);
    g.save();
    g.translate(sx, sy);
    g.scale(1, Math.max(0.25, DICE_COS));
    var gr = g.createRadialGradient(0, 0, rr * 0.12, 0, 0, rr);
    gr.addColorStop(0, 'rgba(18,12,40,' + op.toFixed(3) + ')');
    gr.addColorStop(0.62, 'rgba(18,12,40,' + (op * 0.5).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(18,12,40,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, rr, 0, TWO_PI);
    g.fill();
    g.restore();
  }

  // ---------- куб ----------
  function drawCubeDice(g, V, st) {
    var S = V.side, h = S / 2, q = st.q, col = st.col, i, k;
    var local = [[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
                 [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]];
    var vs = [], ps = [], r, vv;
    for (i = 0; i < 8; i++) {
      r = qRot(q, local[i]);
      vv = dView(st.x + r[0], st.y + r[1], st.z + r[2], V);
      vs.push(vv);
      ps.push(dProj(vv, V));
    }

    // тёмная «подложка» силуэта — она видна в скруглённых рёбрах между гранями
    tracePoly(g, hull2(ps));
    g.fillStyle = diceShade(col, -26);
    g.fill();

    var vis = [];
    for (i = 0; i < 6; i++) {
      var f = CUBE_FACES[i];
      var nv = qRot(q, f.n);
      var nvv = dViewDir(nv);
      var cv = dView(st.x + nv[0] * h, st.y + nv[1] * h, st.z + nv[2] * h, V);
      if (nvv[0] * (-cv[0]) + nvv[1] * (-cv[1]) + nvv[2] * (V.F - cv[2]) <= 0) continue;
      var lam = nv[0] * DICE_LIGHT[0] + nv[1] * DICE_LIGHT[1] + nv[2] * DICE_LIGHT[2];
      vis.push({ f: f, nv: nv, nvv: nvv, cv: cv, lam: lam < 0 ? 0 : lam, depth: V.F - cv[2] });
    }
    vis.sort(function (a, b) { return b.depth - a.depth; });

    for (k = 0; k < vis.length; k++) {
      var ff = vis[k], j, corners = [];
      for (i = 0; i < 8; i++) {
        if (Math.abs((vs[i][0] - ff.cv[0]) * ff.nvv[0] + (vs[i][1] - ff.cv[1]) * ff.nvv[1] +
                     (vs[i][2] - ff.cv[2]) * ff.nvv[2]) < h * 0.3) corners.push([ps[i][0], ps[i][1]]);
      }
      if (corners.length < 3) continue;
      corners = sortAround(corners);

      var mx = 0, my = 0;
      for (i = 0; i < corners.length; i++) { mx += corners[i][0]; my += corners[i][1]; }
      mx /= corners.length; my /= corners.length;
      var ins = S * 0.018, poly = [], dx, dy, dl;
      for (i = 0; i < corners.length; i++) {
        dx = corners[i][0] - mx; dy = corners[i][1] - my;
        dl = Math.sqrt(dx * dx + dy * dy) || 1;
        poly.push([corners[i][0] - dx / dl * ins, corners[i][1] - dy / dl * ins]);
      }
      traceRoundPoly(g, poly, S * 0.17);
      g.fillStyle = diceFaceFill(col, ff.lam);
      g.fill();

      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (i = 0; i < poly.length; i++) {
        if (poly[i][0] < x0) x0 = poly[i][0];
        if (poly[i][0] > x1) x1 = poly[i][0];
        if (poly[i][1] < y0) y0 = poly[i][1];
        if (poly[i][1] > y1) y1 = poly[i][1];
      }
      var gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, 'rgba(255,255,255,0.20)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.02)');
      gr.addColorStop(1, 'rgba(0,0,0,0.16)');
      g.fillStyle = gr;
      g.fill();
      g.lineWidth = Math.max(1, S * 0.012);
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.stroke();

      // очки рисуем, только если грань достаточно «смотрит» на зрителя
      var tx = -ff.cv[0], ty = -ff.cv[1], tz = V.F - ff.cv[2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      if ((tx * ff.nvv[0] + ty * ff.nvv[1] + tz * ff.nvv[2]) / tl > 0.12) {
        var cells = PIPS[ff.f.v] || [];
        if (cells.length) {
          var P0 = dProj(ff.cv, V);
          var ru = qRot(q, ff.f.u), rw = qRot(q, ff.f.w);
          var bx = st.x + ff.nv[0] * h, by = st.y + ff.nv[1] * h, bz = st.z + ff.nv[2] * h;
          var Pu = dProj(dView(bx + ru[0] * h, by + ru[1] * h, bz + ru[2] * h, V), V);
          var Pw = dProj(dView(bx + rw[0] * h, by + rw[1] * h, bz + rw[2] * h, V), V);
          g.save();
          g.transform(Pu[0] - P0[0], Pu[1] - P0[1], Pw[0] - P0[0], Pw[1] - P0[1], P0[0], P0[1]);
          g.fillStyle = diceInk(col);
          // цифры на гранях, которые не выпали, гаснут до 10% — но только после остановки и за секунду
          g.globalAlpha = (st.value && ff.f.v !== st.value) ? 1 - 0.9 * clamp(st.dim || 0, 0, 1) : 1;
          for (i = 0; i < cells.length; i++) {
            g.beginPath();
            g.arc((cells[i] % 3 - 1) * 0.52, (Math.floor(cells[i] / 3) - 1) * 0.52, 0.175, 0, TWO_PI);
            g.fill();
          }
          g.restore();
        }
      }
    }
  }

  // ---------- многогранники: d4, d8, d10, d12, d20 ----------
  function drawPolyDice(g, V, st) {
    var pm = polyModel(st.faces), S0 = V.side * 0.46, q = st.q, col = st.col, i, k;
    var vs = [], ps = [], r, vv;
    for (i = 0; i < pm.verts.length; i++) {
      r = qRot(q, [pm.verts[i][0] * S0, pm.verts[i][1] * S0, pm.verts[i][2] * S0]);
      vv = dView(st.x + r[0], st.y + r[1], st.z + r[2], V);
      vs.push(vv);
      ps.push(dProj(vv, V));
    }

    tracePoly(g, hull2(ps));
    g.fillStyle = diceShade(col, -26);
    g.fill();

    var vis = [];
    for (i = 0; i < pm.faces.length; i++) {
      var f = pm.faces[i];
      var nv = qRot(q, f.n);
      var nvv = dViewDir(nv);
      var cw = qRot(q, [f.c[0] * S0, f.c[1] * S0, f.c[2] * S0]);
      var cv = dView(st.x + cw[0], st.y + cw[1], st.z + cw[2], V);
      if (nvv[0] * (-cv[0]) + nvv[1] * (-cv[1]) + nvv[2] * (V.F - cv[2]) <= 0) continue;
      var lam = nv[0] * DICE_LIGHT[0] + nv[1] * DICE_LIGHT[1] + nv[2] * DICE_LIGHT[2];
      vis.push({ f: f, nvv: nvv, cv: cv, cw: cw, lam: lam < 0 ? 0 : lam, depth: V.F - cv[2] });
    }
    vis.sort(function (a, b) { return b.depth - a.depth; });

    for (k = 0; k < vis.length; k++) {
      var ff = vis[k], poly = [], m;
      for (m = 0; m < ff.f.idx.length; m++) poly.push([ps[ff.f.idx[m]][0], ps[ff.f.idx[m]][1]]);
      poly = sortAround(poly);
      traceRoundPoly(g, poly, S0 * 0.10);
      g.fillStyle = diceFaceFill(col, ff.lam);
      g.fill();

      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (m = 0; m < poly.length; m++) {
        if (poly[m][0] < x0) x0 = poly[m][0];
        if (poly[m][0] > x1) x1 = poly[m][0];
        if (poly[m][1] < y0) y0 = poly[m][1];
        if (poly[m][1] > y1) y1 = poly[m][1];
      }
      var gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, 'rgba(255,255,255,0.20)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.02)');
      gr.addColorStop(1, 'rgba(0,0,0,0.16)');
      g.fillStyle = gr;
      g.fill();
      g.lineWidth = Math.max(1, V.side * 0.012);
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.stroke();

      // цифра на грани
      var tx = -ff.cv[0], ty = -ff.cv[1], tz = V.F - ff.cv[2];
      var tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      if ((tx * ff.nvv[0] + ty * ff.nvv[1] + tz * ff.nvv[2]) / tl > 0.16) {
        var P0 = dProj(ff.cv, V);
        var ru = qRot(q, ff.f.u), rw = qRot(q, ff.f.w);
        var Pu = dProj(dView(st.x + ff.cw[0] + ru[0] * S0, st.y + ff.cw[1] + ru[1] * S0,
                             st.z + ff.cw[2] + ru[2] * S0, V), V);
        var Pw = dProj(dView(st.x + ff.cw[0] + rw[0] * S0, st.y + ff.cw[1] + rw[1] * S0,
                             st.z + ff.cw[2] + rw[2] * S0, V), V);
        var e1x = (Pu[0] - P0[0]) / S0, e1y = (Pu[1] - P0[1]) / S0;
        var e2x = (Pw[0] - P0[0]) / S0, e2y = (Pw[1] - P0[1]) / S0;
        if (e1x * e2y - e1y * e2x < 0) { e2x = -e2x; e2y = -e2y; }
        var fs = ff.f.r * (ff.f.value > 9 ? 0.68 : 0.85) * S0;
        g.save();
        g.transform(e1x, e1y, e2x, e2y, P0[0], P0[1]);
        g.font = '700 ' + fs.toFixed(1) + 'px ' + FONT;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = diceInk(col);
        // цифра на грани, которая не выпала, гаснет до 10% — только после остановки и за секунду
        g.globalAlpha = (st.value && ff.f.value !== st.value) ? 1 - 0.9 * clamp(st.dim || 0, 0, 1) : 1;
        g.fillText(String(ff.f.value), 0, 0);
        g.restore();
      }
    }
  }

  // ---------- монета: тонкий цилиндр с чеканкой ----------
  // рисунок сторон — готовые картинки: белое поле = база (светлый цвет), чёрный штрих = оттенок
  var COIN_TEX_R = 1;                 // радиус рисунка относительно половины стороны (картинка заполняет квадрат)
  var COIN_IMG = window.COIN_IMG || { head: '', tail: '' };
  var coinImg = { head: null, tail: null, headBusy: false, tailBusy: false };
  var coinTex = { head: {}, tail: {} };   // раскрашенные текстуры: сторона -> цвет -> canvas

  function hslArr(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  // база — белое поле монеты (светлое, чуть в тон кости), оттенок — тёмный штрих по её цвету
  function coinBaseCss(col) { return hsl(col.h, Math.min(18, col.s), 96); }
  function coinPalette(col) {
    return {
      base: hslArr(col.h, Math.min(18, col.s), 96),
      ink: hslArr(col.h, Math.min(72, col.s + 26), 14)
    };
  }

  function coinTint(img, pal) {
    var n = 220, c = document.createElement('canvas');
    c.width = n; c.height = n;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0, n, n);
    try {
      var id = g.getImageData(0, 0, n, n), d = id.data, i, l;
      var br = pal.base[0], bg = pal.base[1], bb = pal.base[2];
      var ir = pal.ink[0], ig = pal.ink[1], ib = pal.ink[2];
      for (i = 0; i < d.length; i += 4) {
        l = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;   // 1 — белое поле, 0 — штрих
        d[i] = ir + (br - ir) * l;
        d[i + 1] = ig + (bg - ig) * l;
        d[i + 2] = ib + (bb - ib) * l;
        d[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
    } catch (e) {}
    return c;
  }

  function coinTexture(heads, col) {
    var key = heads ? 'head' : 'tail';
    var pal = coinPalette(col);
    var ck = pal.ink[0] + ',' + pal.ink[1] + ',' + pal.ink[2] + '|' + col.h.toFixed(0) + '|' + col.s.toFixed(0);
    var tex = coinTex[key][ck];
    if (tex) return tex;
    var img = coinImg[key];
    if (!img) {
      if (!coinImg[key + 'Busy']) {
        coinImg[key + 'Busy'] = true;
        var im = new Image();
        im.onload = function () {
          coinImg[key] = im;
          coinTex.head = {}; coinTex.tail = {};
          if (settings.deck === 'dice' && !diceState.rolling && !diceSim) renderDice();
        };
        im.onerror = function () { coinImg[key + 'Busy'] = false; };
        im.src = COIN_IMG[key];
      }
      return null;
    }
    tex = coinTint(img, pal);
    coinTex[key][ck] = tex;
    return tex;
  }

  function drawCoinDice(g, V, st) {
    var R = V.side * 0.47, T = Math.max(2.4, V.side * 0.085), ht = T / 2;
    var baseCss = coinBaseCss(st.col);
    var q = st.q, N = 28, i, j, k;
    var topV = [], botV = [], top = [], bot = [];
    for (i = 0; i < N; i++) {
      var a = i / N * TWO_PI, ca = Math.cos(a) * R, sa = Math.sin(a) * R;
      var rt = qRot(q, [ca, sa, ht]), rb = qRot(q, [ca, sa, -ht]);
      var vt = dView(st.x + rt[0], st.y + rt[1], st.z + rt[2], V);
      var vb = dView(st.x + rb[0], st.y + rb[1], st.z + rb[2], V);
      topV.push(vt); botV.push(vb);
      top.push(dProj(vt, V)); bot.push(dProj(vb, V));
    }

    // кромка (боковая поверхность цилиндра)
    var sides = [];
    for (i = 0; i < N; i++) {
      j = (i + 1) % N;
      var am = (i + 0.5) / N * TWO_PI;
      var nn = qRot(q, [Math.cos(am), Math.sin(am), 0]);
      var nvv = dViewDir(nn);
      var mx = (topV[i][0] + topV[j][0] + botV[i][0] + botV[j][0]) / 4;
      var my = (topV[i][1] + topV[j][1] + botV[i][1] + botV[j][1]) / 4;
      var mz = (topV[i][2] + topV[j][2] + botV[i][2] + botV[j][2]) / 4;
      if (nvv[0] * (-mx) + nvv[1] * (-my) + nvv[2] * (V.F - mz) <= 0) continue;
      var lam = nn[0] * DICE_LIGHT[0] + nn[1] * DICE_LIGHT[1] + nn[2] * DICE_LIGHT[2];
      sides.push({ i: i, j: j, d: V.F - mz, l: lam < 0 ? 0 : lam });
    }
    sides.sort(function (p1, p2) { return p2.d - p1.d; });
    for (k = 0; k < sides.length; k++) {
      var s = sides[k];
      tracePoly(g, [top[s.i], top[s.j], bot[s.j], bot[s.i]]);
      g.fillStyle = hsl(st.col.h, Math.min(26, st.col.s), 58 + s.l * 24);   // гурт — оттенок базы
      g.fill();
    }

    // видимая сторона монеты
    var upNV = dViewDir(qRot(q, [0, 0, 1]));
    var cT = qRot(q, [0, 0, ht]), cB = qRot(q, [0, 0, -ht]);
    var cwT = [st.x + cT[0], st.y + cT[1], st.z + cT[2]];
    var cwB = [st.x + cB[0], st.y + cB[1], st.z + cB[2]];
    var cTV = dView(cwT[0], cwT[1], cwT[2], V), cBV = dView(cwB[0], cwB[1], cwB[2], V);
    var topOn = upNV[0] * (-cTV[0]) + upNV[1] * (-cTV[1]) + upNV[2] * (V.F - cTV[2]);
    var botOn = (-upNV[0]) * (-cBV[0]) + (-upNV[1]) * (-cBV[1]) + (-upNV[2]) * (V.F - cBV[2]);
    if (topOn <= 0 && botOn <= 0) return;
    var isTop = topOn >= botOn;
    var pts = isTop ? top : bot;
    var cv = isTop ? cTV : cBV, cw = isTop ? cwT : cwB;
    var Pc = dProj(cv, V);

    tracePoly(g, pts);
    g.fillStyle = baseCss;
    g.fill();

    // рисунок на обеих сторонах читается «прямо»: у нижней грани ось картинки по y развёрнута
    // (иначе реверс после переворота монеты выглядел бы вверх ногами)
    var xr = qRot(q, [R * COIN_TEX_R, 0, 0]);
    var yr = qRot(q, [0, (isTop ? 1 : -1) * R * COIN_TEX_R, 0]);
    var Px = dProj(dView(cw[0] + xr[0], cw[1] + xr[1], cw[2] + xr[2], V), V);
    var Py = dProj(dView(cw[0] + yr[0], cw[1] + yr[1], cw[2] + yr[2], V), V);
    var axx = Px[0] - Pc[0], axy = Px[1] - Pc[1], ayx = Py[0] - Pc[0], ayy = Py[1] - Pc[1];
    var rad = Math.sqrt(axx * axx + axy * axy) || 1;
    var det = Math.abs(axx * ayy - axy * ayx) / (rad * rad);

    g.save();
    tracePoly(g, pts);
    g.clip();
    g.fillStyle = baseCss;
    g.fillRect(0, 0, V.W, V.H);
    var tex = det > 0.05 ? coinTexture(isTop, st.col) : null;
    if (tex) {
      g.transform(axx, axy, ayx, ayy, Pc[0], Pc[1]);
      g.drawImage(tex, -1, -1, 2, 2);
      g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    }
    var lg = g.createLinearGradient(Pc[0] - rad, Pc[1] - rad, Pc[0] + rad, Pc[1] + rad);
    lg.addColorStop(0, 'rgba(255,255,255,0.20)');
    lg.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    lg.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = lg;
    g.fillRect(0, 0, V.W, V.H);
    g.restore();
  }

  // ---------- плоский режим («3D выкл») ----------
  function drawFlatDice(g, V, st) {
    var S = V.side, col = st.col, i;
    g.save();
    g.translate(st.x, st.y);
    g.rotate((st.rot || 0) * Math.PI / 180);
    if (st.faces === 6) {
      var hs = S / 2;
      roundRectPath(g, -hs, -hs, S, S, S * 0.18);
      var lg = g.createLinearGradient(-hs, -hs, hs, hs);
      lg.addColorStop(0, diceShade(col, 18));
      lg.addColorStop(0.55, hsl(col.h, col.s, col.l));
      lg.addColorStop(1, diceShade(col, -22));
      g.fillStyle = lg;
      g.fill();
      g.lineWidth = Math.max(1, S * 0.02);
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.stroke();
      g.fillStyle = diceInk(col);
      var cells = PIPS[st.value] || [];
      for (i = 0; i < cells.length; i++) {
        g.beginPath();
        g.arc((cells[i] % 3 - 1) * S * 0.255, (Math.floor(cells[i] / 3) - 1) * S * 0.255, S * 0.088, 0, TWO_PI);
        g.fill();
      }
    } else if (st.faces === 2) {
      var R = S * 0.47;
      g.beginPath();
      g.arc(0, 0, R, 0, TWO_PI);
      g.fillStyle = coinBaseCss(st.col);
      g.fill();
      var tex = coinTexture(st.value !== 2, st.col);
      if (tex) {
        g.save();
        g.beginPath();
        g.arc(0, 0, R, 0, TWO_PI);
        g.clip();
        g.drawImage(tex, -R * COIN_TEX_R, -R * COIN_TEX_R, 2 * R * COIN_TEX_R, 2 * R * COIN_TEX_R);
        g.restore();
      }
    } else {
      var pm = polyModel(st.faces), f = pm.byValue[st.value] || pm.faces[0], S0 = S * 0.46, pts = [];
      for (i = 0; i < f.pts.length; i++) pts.push([f.pts[i][0] * S0, f.pts[i][1] * S0]);
      traceRoundPoly(g, pts, S0 * 0.10);
      var lg2 = g.createLinearGradient(-S0, -S0, S0, S0);
      lg2.addColorStop(0, diceShade(col, 18));
      lg2.addColorStop(0.55, hsl(col.h, col.s, col.l));
      lg2.addColorStop(1, diceShade(col, -22));
      g.fillStyle = lg2;
      g.fill();
      g.lineWidth = Math.max(1, S * 0.016);
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.stroke();
      g.fillStyle = diceInk(col);
      g.font = '700 ' + (f.r * S0 * (f.value > 9 ? 0.68 : 0.85)).toFixed(1) + 'px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(f.value), 0, 0);
    }
    g.restore();
  }

  // ---------- кадр: тени, сортировка по глубине, сами кости ----------
  function drawDiceFrame(states) {
    var V = diceView, g = diceG, i;
    if (!g) return;
    g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    g.clearRect(0, 0, V.W, V.H);
    if (!states.length) return;

    if (states[0].flat) {
      for (i = 0; i < states.length; i++) {
        var fs = states[i];
        g.save();
        g.translate(fs.x, fs.gy);
        g.scale(1, 0.38);
        var rg = g.createRadialGradient(0, 0, V.side * 0.08, 0, 0, V.side * 0.62);
        rg.addColorStop(0, 'rgba(18,12,40,0.32)');
        rg.addColorStop(1, 'rgba(18,12,40,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(0, 0, V.side * 0.62, 0, TWO_PI);
        g.fill();
        g.restore();
      }
      for (i = 0; i < states.length; i++) drawFlatDice(g, V, states[i]);
      return;
    }

    for (i = 0; i < states.length; i++) drawDiceShadow(g, V, states[i]);
    states.sort(function (a, b) {
      return (a.y * DICE_SIN + a.z * DICE_COS) - (b.y * DICE_SIN + b.z * DICE_COS);
    });
    for (i = 0; i < states.length; i++) {
      var s = states[i];
      if (s.faces === 6) drawCubeDice(g, V, s);
      else if (s.faces === 2) drawCoinDice(g, V, s);
      else drawPolyDice(g, V, s);
    }
  }

  // насколько уже «затенены» невыпавшие цифры: 0 — сразу после остановки, 1 — через секунду
  function diceDimNow() {
    var st = diceState;
    if (!st || !st.dimAt) return 0;
    return clamp((performance.now() - st.dimAt) / 1000, 0, 1);
  }

  function simToStates(sim) {
    var out = [], i, st;
    for (i = 0; i < sim.length; i++) {
      st = sim[i];
      out.push({
        x: st.x, y: st.y, z: st.z,
        lift: Math.max(0, st.z - st.spec.restH),
        q: st.q, col: st.col, faces: st.faces, value: st.val, shadowR: st.shadowR, dim: 0
      });
    }
    return out;
  }

  function updateDicePanel() {
    var st = diceState;
    if (diceSumEl) {
      diceSumEl.textContent = (!st.rolling && st.values && st.values.length) ? diceSummaryText() : '';
    }
    if (!diceResultEl) return;
    if (st.rolling) {
      diceResultEl.textContent = 'Бросок…';
    } else if (!st.values || !st.values.length) {
      diceResultEl.textContent = 'Нажмите «' + diceRollAction() + '» на главном экране';
    } else if (st.faces === 2) {
      diceResultEl.textContent = 'Выпало: ' + st.values.map(function (v) {
        return v === 1 ? 'орёл' : 'решка';
      }).join(' · ');
    } else {
      diceResultEl.textContent = 'Выпало: ' + st.values.join(' + ') + (st.n > 1 ? ' = ' + st.sum : '');
    }
  }

  function renderDice() {
    if (!diceCanvas || !diceG) return;
    var st = diceState, i;
    var n = clamp(st.n || settings.diceCount || 1, 1, 8);
    if (!st.colors || st.colors.length !== n) st.colors = diceColors(n);
    var faces = snapFaces(st.faces || settings.diceFaces);
    var V = diceLayout(n);
    if (!V) return;
    var S = V.side, flat = settings.dice3d === false;
    var dimNow = st.rolling ? 0 : diceDimNow();
    var states = [];
    for (i = 0; i < n; i++) {
      var val = (st.values && st.values.length > i) ? st.values[i] : 1;
      var off = (st.offsets && st.offsets[i]) || { x: 0, y: 0 };
      var gx = V.pos[i][0] + (off.x || 0) * S, gy = V.pos[i][1] + (off.y || 0) * S;
      var col = st.colors[i] || { h: 262, s: 52, l: 60 };
      var spec = diceSpec(faces, val, S);
      if (flat) {
        states.push({ flat: true, x: gx, y: gy, gy: gy + S * 0.44, rot: 0, value: val, col: col, faces: faces });
      } else {
        var w = dUnproject(gx, gy, spec.restH, V);
        states.push({
          x: w[0], y: w[1], z: spec.restH, lift: 0,
          q: (st.quats && st.quats[i]) || spec.topQ,
          col: col, faces: faces, value: val, shadowR: spec.R, dim: dimNow
        });
      }
    }
    drawDiceFrame(states);
    updateDicePanel();
  }

  // после остановки невыпавшие цифры гаснут до 10% за одну секунду
  function animateDiceDim() {
    if (diceDimRaf) cancelAnimationFrame(diceDimRaf);
    diceDimRaf = 0;
    function step() {
      diceDimRaf = 0;
      if (!diceState.dimAt || diceState.rolling) return;
      if (settings.deck === 'dice') renderDice();
      if (performance.now() - diceState.dimAt < 1000) diceDimRaf = requestAnimationFrame(step);
    }
    diceDimRaf = requestAnimationFrame(step);
  }

  function finishDiceRoll(vals, sum, quats, offs, same) {
    diceSim = null;
    diceRaf = 0;
    diceState.values = vals;
    diceState.sum = sum;
    diceState.rolling = false;
    diceState.quats = quats || [];
    diceState.offsets = offs || [];
    diceState.dimAt = performance.now();     // затенение стартует с момента остановки
    renderDice();
    animateDiceDim();
    showBig();
    broadcastState();
    if (settings.sound) {
      if (vals.length > 1 && same) playFanfare();
      else { beep(760, 0.09, 'triangle', 0.06); beep(520, 0.14, 'sine', 0.05); }
    }
  }

  function rollDice() {
    if (isScreen || mode !== 'idle' || pendingIdx !== null) return;
    rollDiceNow();
  }

  // плоский бросок: подскок, мелькание граней, остановка на выпавшем
  function rollFlat(token, vals, sum, same) {
    var n = vals.length, V = diceView, S = V.side, i;
    var t0 = performance.now(), dur = 900;
    var dirs = [], cur = vals.slice();
    for (i = 0; i < n; i++) dirs.push(Math.random() < 0.5 ? -1 : 1);
    var lastFlip = 0;
    function frame(now) {
      if (token !== diceToken) return;
      var t = Math.min(1, (now - t0) / dur);
      var arc = Math.sin(Math.PI * Math.min(1, t / 0.72));
      var e = 1 - Math.pow(1 - t, 3);
      if (t < 0.82 && now - lastFlip > 70) {
        lastFlip = now;
        // этот переворот — последний: он сразу и показывает итоговую сторону, без «смены» после остановки
        var isLast = t + 70 / dur >= 0.82;
        for (var k = 0; k < n; k++) cur[k] = isLast ? vals[k] : 1 + Math.floor(Math.random() * diceState.faces);
      }
      var states = [];
      for (i = 0; i < n; i++) {
        states.push({
          flat: true,
          x: V.pos[i][0], y: V.pos[i][1] - arc * S * 0.26, gy: V.pos[i][1] + S * 0.44,
          rot: (1 - e) * 70 * dirs[i],
          value: t < 0.82 ? cur[i] : vals[i],
          col: diceState.colors[i], faces: diceState.faces, dim: 0
        });
      }
      drawDiceFrame(states);
      if (t < 1) diceRaf = requestAnimationFrame(frame);
      else finishDiceRoll(vals, sum, [], [], same);
    }
    diceRaf = requestAnimationFrame(frame);
  }

  function rollDiceNow() {
    if (isScreen || mode !== 'idle' || pendingIdx !== null) return;

    var n = clamp(settings.diceCount, 1, 8);
    var f = snapFaces(settings.diceFaces);
    var token = ++diceToken;
    var flat = settings.dice3d === false;
    var vals = [], sum = 0, same = true, i;

    for (i = 0; i < n; i++) {
      var v = 1 + Math.floor(Math.random() * f);
      vals.push(v); sum += v;
      if (i && v !== vals[0]) same = false;
    }

    diceState = {
      n: n, faces: f,
      colors: (diceState.colors && diceState.colors.length === n) ? diceState.colors : diceColors(n),
      values: vals, sum: sum, rolling: true, offsets: [], quats: []
    };
    if (diceRaf) { cancelAnimationFrame(diceRaf); diceRaf = 0; }
    diceSim = null;
    updateDicePanel();

    var V = diceLayout(n);
    if (!V) { finishDiceRoll(vals, sum, [], [], same); return; }

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var quats0 = [], offs0 = [];
    if (reduce) {
      for (i = 0; i < n; i++) quats0.push(diceSpec(f, vals[i], V.side).topQ);
      finishDiceRoll(vals, sum, quats0, offs0, same);
      return;
    }
    if (flat) { rollFlat(token, vals, sum, same); return; }

    // ---- 3D-бросок: гравитация, отскоки, трение, столкновения ----
    var S = V.side, h = S / 2, G = S * 9.8, BND = diceBounds(V);
    var sim = [], st, spec, T;
    for (i = 0; i < n; i++) {
      spec = diceSpec(f, vals[i], S);
      st = {
        i: i, spec: spec, val: vals[i], col: diceState.colors[i], faces: f,
        restX: 0, restY: 0,
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        q: f === 2
          ? qMul(qAxis(1, 0, 0, Math.random() * TWO_PI), qAxis(0, 1, 0, Math.random() * TWO_PI))  // монета: только x/y
          : qRandom(),
        w: [0, 0, 0],
        phase: 0, t0: 0, q0: null, x0: 0, y0: 0, z0: 0, settleDur: 0.3,
        shadowR: spec.R,
        rc: f === 6 ? h * 1.10 : f === 2 ? spec.restH + S * 0.02 : S * 0.46 * 0.84,
        born: 0
      };
      // место покоя — своя позиция в раскладке + небольшой разброс
      var rw0 = dUnproject(V.pos[i][0], V.pos[i][1], spec.restH, V);
      var rx = rw0[0] + (Math.random() * 2 - 1) * S * 0.11;
      var ry = rw0[1] + (Math.random() * 2 - 1) * S * 0.09;
      st.restX = rx; st.restY = ry;
      // старт — рядом, но в воздухе
      st.x = rx + (Math.random() * 2 - 1) * S * 0.55;
      st.y = ry + (Math.random() * 2 - 1) * S * 0.30;
      st.x = clamp(st.x, BND.x0, BND.x1);
      st.y = clamp(st.y, BND.y0, BND.y1);
      st.z = st.rc + S * (0.7 + Math.random() * 0.8);
      T = 0.95 + Math.random() * 0.35;
      st.vx = (rx - st.x) / T + (Math.random() * 2 - 1) * S * 0.55;
      st.vy = (ry - st.y) / T + (Math.random() * 2 - 1) * S * 0.35;
      st.vz = S * (3.3 + Math.random() * 1.1);
      var am = 9 + Math.random() * 10;
      if (f === 2) {
        // монета кувыркается через ребро: ось вращения лежит в её плоскости (x/y), вокруг z — нельзя,
        // иначе она «крутится как тарелка», всё время показывая одну сторону
        var ca = Math.random() * TWO_PI, cs = Math.random() < 0.5 ? -1 : 1;
        st.w = [Math.cos(ca) * am * cs, Math.sin(ca) * am * cs, 0];
      } else {
        var ax = Math.random() * 2 - 1, ay = Math.random() * 2 - 1, az = (Math.random() * 2 - 1) * 0.6;
        var al = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
        st.w = [ax / al * am, ay / al * am, az / al * am];
      }
      sim.push(st);
    }
    diceSim = sim;

    var started = performance.now(), lastT = started, acc = 0, lastBounceAt = 0;
    for (i = 0; i < sim.length; i++) sim[i].born = started;

    // какая грань сейчас смотрит вверх — по фактической ориентации кости
    function topFaceNow(s) {
      var i, nz, bz = -2, best = null, pm;
      if (s.faces === 6) {
        for (i = 0; i < 6; i++) {
          nz = qRot(s.q, CUBE_FACES[i].n)[2];
          if (nz > bz) { bz = nz; best = CUBE_FACES[i]; }
        }
        return { value: best.v, n: best.n };
      }
      pm = polyModel(s.faces);
      for (i = 0; i < pm.faces.length; i++) {
        nz = qRot(s.q, pm.faces[i].n)[2];
        if (nz > bz) { bz = nz; best = pm.faces[i]; }
      }
      return { value: best.value, n: best.n };
    }

    function startSettle(s, now) {
      s.phase = 1;
      s.t0 = now;
      s.q0 = s.q;
      s.x0 = s.x; s.y0 = s.y; s.z0 = s.z;
      // кость остаётся там, где упала: доводим только наклон, без переезда в центр
      s.restX = s.x; s.restY = s.y;
      if (s.faces === 2) {
        // монета не переворачивается на «доводке»: какой стороной легла — та и выпала.
        // вместо жёсткой цели (орёл/решка) кладём её плашмя той же стороной вверх,
        // а рисунок доворачиваем в плоскости до ближайшего «прямого» положения (не больше 90°)
        var u = qRot(s.q, [0, 0, 1]);
        var up = u[2] >= 0 ? 1 : -1;
        var flat = qMul(qFromTo(u, [0, 0, up]), s.q);
        var xv = qRot(flat, [1, 0, 0]);
        var dyaw = Math.atan2(xv[1], xv[0]);
        if (dyaw > Math.PI / 2) dyaw -= Math.PI;
        else if (dyaw < -Math.PI / 2) dyaw += Math.PI;
        s.spec.topQ = qMul(qAxis(0, 0, 1, -dyaw), flat);
        s.val = up > 0 ? 1 : 2;
      }
      if (s.faces !== 2) {
        // ЧИСЛО — ПОСЛЕ ОСТАНОВКИ: смотрим, какая грань реально смотрит вверх,
        // и только подравниваем кость под неё (наклон всегда меньше 45°, без докрутки к заранее выбранному числу)
        var up = topFaceNow(s);
        var nWorld = qRot(s.q, up.n);
        var ns = diceSpec(s.faces, up.value, S);
        s.spec.topQ = qMul(qFromTo(nWorld, [0, 0, 1]), s.q);
        s.spec.restH = ns.restH;
        s.val = up.value;
      }
      s.settleDur = clamp(qAngle(s.q, s.spec.topQ) / 7.5, 0.12, 0.40);
    }

    function stepDie(s, dt, now) {
      if (s.phase === 2) return;
      if (s.phase === 1) {
        var tt = clamp((now - s.t0) / (s.settleDur * 1000), 0, 1);
        var ee = 1 - Math.pow(1 - tt, 3);
        s.q = qSlerp(s.q0, s.spec.topQ, ee);
        s.x = s.x0 + (s.restX - s.x0) * ee;
        s.y = s.y0 + (s.restY - s.y0) * ee;
        s.z = s.z0 + (s.spec.restH - s.z0) * ee;
        if (tt >= 1) {
          s.phase = 2;
          s.q = s.spec.topQ;
          s.x = s.restX; s.y = s.restY; s.z = s.spec.restH;
        }
        return;
      }

      // свободный полёт и отскоки
      s.vz -= G * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.q = qSpin(s.q, s.w[0], s.w[1], s.w[2], dt);

      // границы с учётом высоты полёта: чем выше кость, тем ближе к центру её проекция
      // (камера смотрит сверху под углом) — иначе кости «улетают» за край экрана
      // границы держим по спроецированной картинке: в перспективе высокая кость
      // кажется крупнее и выше, чем лежит, поэтому стена считается для её текущей высоты
      var wvp = dView(s.x, s.y, s.z, V);
      var wpk = V.F / Math.max(1, V.F - wvp[2]);
      var wpx = V.cx + wvp[0] * wpk, wpy = V.cy + wvp[1] * wpk;
      var wR = S * 0.95 * wpk;
      if (wpx < wR) { s.x += (wR - wpx) / wpk; s.vx = Math.abs(s.vx) * 0.6; }
      else if (wpx > V.W - wR) { s.x -= (wpx - (V.W - wR)) / wpk; s.vx = -Math.abs(s.vx) * 0.6; }
      if (wpy < wR) { s.y += (wR - wpy) / (DICE_COS * wpk); s.vy = Math.abs(s.vy) * 0.6; }
      else if (wpy > V.H - wR) { s.y -= (wpy - (V.H - wR)) / (DICE_COS * wpk); s.vy = -Math.abs(s.vy) * 0.6; }

      if (s.z <= s.rc && s.vz < 0) {
        var hit = -s.vz;
        s.z = s.rc;
        if (hit > S * 1.15) {
          s.vz = hit * 0.5;
          s.vx *= 0.78; s.vy *= 0.78;
          s.w[0] = s.w[0] * 0.7 + (Math.random() - 0.5) * 7;
          s.w[1] = s.w[1] * 0.7 + (Math.random() - 0.5) * 7;
          s.w[2] *= 0.7;
          if (s.faces === 2) s.w[2] = 0;             // у монеты вращения вокруг z нет и в отскоке
          if (settings.sound && now - lastBounceAt > 55) {
            lastBounceAt = now;
            var hk = clamp(hit / (S * 2.6), 0.18, 1);
            if (s.faces === 2) playCoinHit(hk);      // у монеты своё «дзинь»
            else playDiceHit(hk);                    // у кубиков и многогранников своё «клац»
          }
        } else {
          s.vz = 0;
          var sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
          var dec = G * 0.6 * dt;
          if (sp <= dec) { s.vx = 0; s.vy = 0; sp = 0; }
          else { s.vx -= s.vx / sp * dec; s.vy -= s.vy / sp * dec; sp -= dec; }
          var wd = Math.exp(-3.2 * dt);
          s.w[0] *= wd; s.w[1] *= wd; s.w[2] *= wd;
          var wm = Math.sqrt(s.w[0] * s.w[0] + s.w[1] * s.w[1] + s.w[2] * s.w[2]);
          if ((sp < S * 0.30 && wm < 3.4) || now - s.born > 3400) startSettle(s, now);
        }
      }
    }

    function collideDice() {
      var a, b, A, B, dx, dy, d, minD, push, nx, ny, rel, imp;
      for (a = 0; a < sim.length; a++) {
        for (b = a + 1; b < sim.length; b++) {
          A = sim[a]; B = sim[b];
          dx = B.x - A.x; dy = B.y - A.y;
          d = Math.sqrt(dx * dx + dy * dy);
          minD = (A.rc + B.rc) * 0.86;
          if (d >= minD || d < 0.0001) continue;
          nx = dx / d; ny = dy / d;
          push = (minD - d) / 2;
          A.x -= nx * push; A.y -= ny * push;
          B.x += nx * push; B.y += ny * push;
          if (A.phase === 2) { A.restX = A.x; A.restY = A.y; }
          else if (A.phase === 1) { A.x0 -= nx * push; A.y0 -= ny * push; A.restX -= nx * push; A.restY -= ny * push; }
          if (B.phase === 2) { B.restX = B.x; B.restY = B.y; }
          else if (B.phase === 1) { B.x0 += nx * push; B.y0 += ny * push; B.restX += nx * push; B.restY += ny * push; }
          rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
          if (rel < 0) {
            imp = -rel * 0.5;
            A.vx -= nx * imp; A.vy -= ny * imp;
            B.vx += nx * imp; B.vy += ny * imp;
          }
        }
      }
    }

    function frame(now) {
      if (token !== diceToken) return;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      acc += dt;
      var guard = 0, k;
      while (acc >= 0.008333 && guard++ < 10) {
        for (k = 0; k < sim.length; k++) stepDie(sim[k], 0.008333, now);
        collideDice();
        acc -= 0.008333;
      }
      var done = true;
      for (k = 0; k < sim.length; k++) if (sim[k].phase !== 2) { done = false; break; }
      drawDiceFrame(simToStates(sim));
      if (done) {
        var quats = [], offs = [], outVals = [], outSum = 0, outSame = true;
        for (k = 0; k < sim.length; k++) {
          // у монеты выпадает та сторона, которой она реально легла; у остальных — выбранное заранее
          var vk = sim[k].val;          // что реально выпало после остановки
          outVals.push(vk); outSum += vk;
          if (k && vk !== outVals[0]) outSame = false;
          var w0 = dUnproject(V.pos[k][0], V.pos[k][1], sim[k].spec.restH, V);
          quats.push(sim[k].spec.topQ);
          offs.push({ x: (sim[k].restX - w0[0]) / S, y: (sim[k].restY - w0[1]) / S });
        }
        finishDiceRoll(outVals, outSum, quats, offs, outSame);
        return;
      }
      diceRaf = requestAnimationFrame(frame);
    }
    diceRaf = requestAnimationFrame(frame);
  }

  // ============================================================
  //  ОБЪЁМ БАРАБАНА: борт, тень, фаска и глянец
  //  Само колесо рисуется сверху как обычно — поэтому сектор под стрелкой
  //  не сдвигается: глубина добавляется бортом снизу и фаской сверху.
  //  Слой статичный, поэтому рисуется один раз в запасной канвас.
  // ============================================================
  var bodyCache = null, bodyKey = '';
  var glossCache = null, glossKey = '';

  function wheelBodyLayer(W) {
    var key = W + '|' + theme.base + '|' + (slots.length ? 1 : 0);
    if (bodyCache && bodyKey === key && bodyCache.width === W) return bodyCache;

    var c = document.createElement('canvas');
    c.width = W; c.height = W;
    var g = c.getContext('2d');
    var cx = W / 2, cy = W / 2, R = W / 2 - wheelPad(W);
    var depth = slots.length ? Math.max(10, R * 0.085) : Math.max(6, R * 0.04);
    var b = hexToHsl(theme.base);
    var darkA = hsl(b.h - 8, 42, 14);
    var midA = hsl(b.h, 34, 34);
    var lightA = hsl(b.h, 40, 50);

    // мягкая тень под барабаном
    g.save();
    try { g.filter = 'blur(' + Math.max(4, Math.round(R * 0.045)) + 'px)'; } catch (e) {}
    g.beginPath();
    g.ellipse(cx, cy + depth + R * 0.045, R * 0.97, R * 0.95, 0, 0, TWO_PI);
    g.fillStyle = hsl(b.h, 40, 10, 0.52);
    g.fill();
    g.restore();

    // нижняя кромка: круг, сдвинутый вниз — его видно как борт цилиндра
    var sg = g.createLinearGradient(cx - R, 0, cx + R, 0);
    sg.addColorStop(0, darkA);
    sg.addColorStop(0.26, lightA);
    sg.addColorStop(0.52, midA);
    sg.addColorStop(0.8, darkA);
    sg.addColorStop(1, hsl(b.h - 10, 40, 9));
    g.beginPath();
    g.arc(cx, cy + depth, R, 0, TWO_PI);
    g.fillStyle = sg;
    g.fill();

    // рёбрышки на борту: видны только в нижней части
    g.save();
    g.beginPath();
    g.arc(cx, cy + depth, R, 0, TWO_PI);
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.13)';
    g.lineWidth = Math.max(1, R * 0.006);
    for (var ad = 0; ad <= 180; ad += 5) {
      var rr = ad * Math.PI / 180;
      var rx = cx + Math.cos(rr) * R;
      g.beginPath();
      g.moveTo(rx, cy + Math.sin(rr) * R);
      g.lineTo(rx, cy + depth + Math.sin(rr) * R + 2);
      g.stroke();
    }
    g.restore();

    // блик на борту слева
    g.save();
    g.beginPath();
    g.arc(cx, cy + depth, R, 0, TWO_PI);
    g.clip();
    var hgr = g.createLinearGradient(cx - R, 0, cx - R * 0.3, 0);
    hgr.addColorStop(0, 'rgba(255,255,255,0.30)');
    hgr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hgr;
    g.fillRect(cx - R, cy, R * 0.55, depth + R);
    g.restore();

    bodyCache = c; bodyKey = key;
    return c;
  }

  function wheelGlossLayer(W) {
    var key = W + '|' + (slots.length ? 1 : 0) + '|' + theme.base;
    if (glossCache && glossKey === key && glossCache.width === W) return glossCache;

    var c = document.createElement('canvas');
    c.width = W; c.height = W;
    var g = c.getContext('2d');
    var cx = W / 2, cy = W / 2, R = W / 2 - wheelPad(W);

    // фаска по кругу: светло сверху-слева, тень снизу-справа
    g.save();
    g.beginPath();
    g.arc(cx, cy, R - 1.5, 0, TWO_PI);
    g.lineWidth = Math.max(2, R * 0.018);
    var bg = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    bg.addColorStop(0, 'rgba(255,255,255,0.60)');
    bg.addColorStop(0.42, 'rgba(255,255,255,0.08)');
    bg.addColorStop(1, 'rgba(12,7,34,0.38)');
    g.strokeStyle = bg;
    g.stroke();

    if (slots.length) {
      g.beginPath();
      g.arc(cx, cy, R, 0, TWO_PI);
      g.clip();
      var gl = g.createRadialGradient(cx - R * 0.36, cy - R * 0.42, R * 0.04, cx, cy, R * 1.02);
      gl.addColorStop(0, 'rgba(255,255,255,0.17)');
      gl.addColorStop(0.42, 'rgba(255,255,255,0.05)');
      gl.addColorStop(0.72, 'rgba(255,255,255,0)');
      gl.addColorStop(1, 'rgba(16,10,42,0.24)');
      g.fillStyle = gl;
      g.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    g.restore();

    // ступица — объёмная шляпка: её тень и блик тоже стоят на месте,
    // поэтому свет кажется неподвижным, пока крутится сам барабан
    var hubR = clamp(R * 0.075, 14, 34);
    g.beginPath();
    g.arc(cx, cy + hubR * 0.22, hubR * 1.07, 0, TWO_PI);
    g.fillStyle = 'rgba(18, 12, 44, 0.30)';
    g.fill();
    var hubG = g.createRadialGradient(cx - hubR * 0.31, cy - hubR * 0.38, 2, cx, cy, hubR);
    hubG.addColorStop(0, '#8274cd');
    hubG.addColorStop(0.5, ink);
    hubG.addColorStop(1, '#161134');
    g.beginPath();
    g.arc(cx, cy, hubR, 0, TWO_PI);
    g.fillStyle = hubG;
    g.fill();
    g.lineWidth = Math.max(2, hubR * 0.09);
    g.strokeStyle = '#ffffffcc';
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, hubR * 0.38, 0, TWO_PI);
    g.fillStyle = 'rgba(255,255,255,0.26)';
    g.fill();

    // тёплый блик-отсвет на самом ободе тоже стоит: он часть света, а не барабана
    g.save();
    g.beginPath();
    g.arc(cx, cy, R - 1.5, 0, TWO_PI);
    g.lineWidth = Math.max(3, R * 0.03);
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy, R - 1.5, Math.PI * 1.08, Math.PI * 1.42);
    g.stroke();
    g.restore();

    glossCache = c; glossKey = key;
    return c;
  }

  function drawWheelBody(g, W) {
    g.drawImage(wheelBodyLayer(W), 0, 0);
  }

  function drawWheelGloss(g, W) {
    g.drawImage(wheelGlossLayer(W), 0, 0);
  }

  function render() {
    window.__wheelAngle = angle;      // снежинки по этому углу понимают, что барабан крутится
    var W = canvas.width;
    center = { x: W / 2, y: W / 2 };
    radius = W / 2 - wheelPad(W);

    ensurePalette();
    var key = faceKey(W);
    if (key !== cacheKey || wheelCache.width !== W) {
      wheelCache.width = W;
      wheelCache.height = W;
      drawFace(wheelCtx, W);
      cacheKey = key;
    }

    ctx.clearRect(0, 0, W, W);
    drawWheelBody(ctx, W);          // борт и тень под колесом

    var span = slots.length ? blurSpan() : 0;
    lastRenderedBlur = span >= 0.004;

    if (span < 0.004) {
      ctx.save();
      ctx.translate(center.x, center.y);
      if (slots.length) ctx.rotate(angle);   // у пустого колеса текст не крутим
      ctx.drawImage(wheelCache, -W / 2, -W / 2);
      ctx.restore();
    } else {
      var N = Math.round(BLUR_MIN_N + (BLUR_MAX_N - BLUR_MIN_N) * Math.min(1, span / BLUR_MAX));
      if (N < 2) N = 2;

      // копии идут от краёв смаза к центру — тогда последней ложится та,
      // что соответствует текущему углу, и колесо «стоит» ровно там, где надо
      var offs = [];
      for (var i = 0; i < N; i++) offs.push(i / (N - 1) - 0.5);
      offs.sort(function (a, b) { return Math.abs(b) - Math.abs(a); });

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.globalAlpha = 1 - Math.pow(0.03, 1 / N);
      for (var j = 0; j < offs.length; j++) {
        ctx.save();
        ctx.rotate(angle + offs[j] * span);
        ctx.drawImage(wheelCache, -W / 2, -W / 2);
        ctx.restore();
      }
      ctx.restore();
    }

    drawWheelGloss(ctx, W);         // фаска и глянец поверх всего

    updateControls();
    broadcastState();
    needFrame();          // перерисовка нужна, только пока есть что показать
  }

  function broadcastState() {
    // саму картинку отправляем только когда она сменилась: иначе таймер на
    // карточке гнал бы по 100 КБ четыре раза в секунду
    var idNow = resultImage ? resultImage.id : null;
    var imgOut = null;
    if (idNow && idNow !== sentImgId) {
      imgOut = { id: resultImage.id, src: resultImage.src, w: resultImage.w, h: resultImage.h };
    }
    sentImgId = idNow;

    broadcast({
      type: 'state', angle: angle, result: resultQuestion,
      lines: winnerLines ? winnerLines.slice() : null,
      img: imgOut, imgId: idNow,
      slots: slots.map(function (s) { return s.kind; }),
      palette: palette.slice(), theme: theme,
      deck: settings.deck,
      dice: diceState,
      left: slots.length, total: totalSlots,
      timer: cardTimer ? Math.max(0, Math.ceil((cardTimer.endsAt - performance.now()) / 1000)) : null,
      meta: lastCardMeta, winner: lastWinner,
      clock: !!settings.showClock
    });
  }

  function updateControls() {
    var played = totalSlots - slots.length;
    slotsLeft = slots.length;

    if (settings.deck === 'dice') {
      countEl.textContent = 'Кубиков: ' + settings.diceCount + ' · ' + diceName(snapFaces(settings.diceFaces));
      if (progFill) progFill.style.width = '0%';
      historyEl.textContent = '';
      badge.hidden = true;
      if (lastWinnerBtn) lastWinnerBtn.disabled = !lastWinner;
      return;
    }

    if (settings.deck === 'players') {
      var hiddenCount = roster.length - slots.length;
      if (!roster.length) {
        countEl.textContent = 'Добавьте участников';
      } else if (!slots.length) {
        countEl.textContent = 'Все получили приз — снимите отметку, чтобы вернуть';
      } else {
        countEl.textContent = 'Круток: ' + drawn.length + ' · на барабане: ' + slots.length +
          (hiddenCount > 0 ? ' из ' + roster.length : '');
      }
      if (progFill) progFill.style.width = '0%';
    } else {
      countEl.textContent = totalSlots
        ? 'Выпало: ' + played + ' · осталось ' + slots.length + ' из ' + totalSlots
        : '';
      if (progFill) progFill.style.width = totalSlots ? (100 * played / totalSlots) + '%' : '0%';
    }

    historyEl.textContent = drawn.length ? 'Выпали: ' + drawn.slice(-8).join(' · ') : '';

    if (totalSlots) {
      badge.hidden = false;
      badge.textContent = slots.length;
    } else {
      badge.hidden = true;
    }

    if (lastWinnerBtn) lastWinnerBtn.disabled = !lastWinner;
  }

  var toastEl = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function showBig() {
    if (!isScreen) return;
    if (settings.deck === 'dice') {
      resultBig.classList.remove('has-image');
      resultBig.textContent = diceState.rolling ? '' : diceSummaryText();
    } else if (resultImage) {
      // картинка на большом экране: пересобираем узел только при её смене
      resultBig.classList.add('has-image');
      var shown = resultBig.querySelector('img');
      if (!shown || shown.getAttribute('data-id') !== resultImage.id) {
        resultBig.innerHTML = '';
        shown = document.createElement('img');
        shown.setAttribute('data-id', resultImage.id);
        shown.src = resultImage.src;
        shown.width = resultImage.w;
        shown.height = resultImage.h;
        shown.alt = '';
        resultBig.appendChild(shown);
      }
    } else if (winnerLines) {
      // та же иерархия, что на телефоне: метка, имя, фраза
      resultBig.classList.remove('has-image');
      resultBig.innerHTML = '';
      winnerLineEls(winnerLines[1]).forEach(function (el) { resultBig.appendChild(el); });
      fitNameSoon(resultBig.querySelector('.ln2'), 2, 0.72);
    } else {
      resultBig.classList.remove('has-image');
      resultBig.innerHTML = '';
      resultBig.textContent = resultQuestion || '';
    }
    document.body.classList.toggle('has-result',
      !!(resultImage || resultBig.textContent || resultBig.children.length));
    document.body.classList.toggle('photo', !!resultImage);
    hudEl.textContent = hudText();
  }

  function nowClock() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function hudText() {
    var parts = [];
    if (settings.showClock) parts.push(nowClock());
    if (settings.deck === 'dice') {
      parts.push('Кубиков ' + diceState.n + ' × граней ' + diceState.faces);
      return parts.join('   ·   ');
    }
    if (totalSlots) {
      if (settings.deck === 'players') {
        parts.push('Участников ' + totalSlots);
      } else {
        parts.push('Осталось ' + slotsLeft + ' из ' + totalSlots);
      }
    }
    if (bigTimerLeft !== null && bigTimerLeft !== undefined) parts.push(bigTimerLeft + ' с');
    return parts.join('     ·     ');
  }

  function broadcast(msg) {
    if (channel && !isScreen) channel.postMessage(msg);
  }

  // ---------- данные ----------
  // Строка вопроса: "Текст | Категория | 2" — категория и уровень необязательны
  function parseQuestions(text) {
    return text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)
      .map(function (line) {
        var parts = line.split('|');
        var q = { text: (parts[0] || '').trim(), cat: '', level: 0 };
        if (parts.length > 1) q.cat = (parts[1] || '').trim();
        if (parts.length > 2) {
          var n = parseInt((parts[2] || '').replace(/[^\d]/g, ''), 10);
          if (!isNaN(n)) q.level = clamp(n, 1, 3);
        }
        return q;
      })
      .filter(function (q) { return q.text; });
  }

  var PRIZE_MARK = '\uD83C\uDFC6';

  // строка списка может нести знак приза — в имени его быть не должно
  function stripMarks(line) {
    return String(line || '')
      .replace(/\uD83C\uDFC6/g, '')
      .replace(/\s*[\u00d7x]\s*\d+\s*$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // Имя человека не зависит от порядка слов: «Харитонова Дина» и «Дина Харитонова» — один человек.
  // Ключ — отсортированные слова в нижнем регистре, «ё» приравнена к «е».
  function nameTokens(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[^a-zа-я0-9\s-]/g, ' ')
      .split(/\s+/).filter(Boolean);
  }

  function normName(s) {
    var t = nameTokens(s);
    t.sort();
    return t.join(' ');
  }

  var nameAlias = {};     // ключ нормировки -> как имя пишется в списке

  // возвращает каноническое написание: первое, что встретилось для этого ключа
  function canonName(s) {
    var clean = String(s || '').replace(/\s+/g, ' ').trim();
    if (!clean) return clean;
    var k = normName(clean);
    if (!k) return clean;
    if (!nameAlias[k]) nameAlias[k] = clean;
    return nameAlias[k];
  }

  // одинаковые имена (регистр, лишние пробелы, порядок слов) не должны двоиться
  function dedupeNames(list) {
    var seen = {}, out = [];
    (list || []).forEach(function (n) {
      var key = normName(n);
      if (!key || seen[key]) return;
      seen[key] = 1;
      out.push(canonName(n));
    });
    return out;
  }

  // склеивает историю, где одно и то же имя записано по-разному: победы суммируются,
  // приз остаётся, из дат берётся самая свежая
  function canonicalizeNames(prefer) {
    var order = [];
    (prefer || roster || []).forEach(function (n) { if (n) order.push(n); });
    Object.keys(wins).sort(function (a, b) { return (wins[b] || 0) - (wins[a] || 0); })
      .forEach(function (n) { order.push(n); });
    Object.keys(marked).forEach(function (n) { order.push(n); });
    winLog.forEach(function (e) { if (e && e.n) order.push(e.n); });
    order.forEach(function (n) {
      var k = normName(n);
      if (k && !nameAlias[k]) nameAlias[k] = String(n).replace(/\s+/g, ' ').trim();
    });

    function remap(obj, merge) {
      var out = {}, keys = Object.keys(obj || {});
      keys.forEach(function (n) {
        var disp = canonName(n);
        if (!Object.prototype.hasOwnProperty.call(out, disp)) out[disp] = obj[n];
        else out[disp] = merge(out[disp], obj[n]);
      });
      return out;
    }

    wins = remap(wins, function (a, b) { return (+a || 0) + (+b || 0); });
    marked = remap(marked, function (a, b) { return Math.max(+a || 0, +b || 0); });
    winLog.forEach(function (e) { if (e && e.n) e.n = canonName(e.n); });
    if (lastWinner) lastWinner = canonName(lastWinner);
  }

  function parseNames(text) {
    return text.split('\n').map(stripMarks).filter(Boolean)
      .map(function (s) { return { text: s, cat: '', level: 0 }; });
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------- картинки-вопросы ----------
  // Картинка живёт в localStorage уменьшенной копией: оригинал в 4 мегабайта
  // туда не влезет, а для барабана и карточки хватает 900 px по длинной стороне.
  var IMAGES_KEY = 'wheel-images-v13';
  var IMG_LIMIT = 20;
  var IMG_MAX_SIDE = 900;
  var IMG_QUALITY = 0.72;
  var qImages = [];      // [{ id, src, w, h, text }]
  var imgEls = {};       // id -> HTMLImageElement, чтобы не декодировать дважды
  var imgSeq = 0;

  function downscaleImage(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var k = Math.min(1, IMG_MAX_SIDE / Math.max(w, h));
    var tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
    var c = document.createElement('canvas');
    c.width = tw; c.height = th;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    // прозрачные PNG кладём на белое: иначе в JPEG они станут чёрными
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, tw, th);
    g.drawImage(img, 0, 0, tw, th);
    return { src: c.toDataURL('image/jpeg', IMG_QUALITY), w: tw, h: th };
  }

  function readImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || '')) { reject(new Error('not image')); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try { resolve(downscaleImage(img)); } catch (e) { reject(e); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function saveImages() {
    try {
      localStorage.setItem(IMAGES_KEY, JSON.stringify(qImages));
      return true;
    } catch (e) {
      // квота: картинки остаются в памяти, но до перезагрузки
      toast('Картинки не сохранены: в браузере кончилось место');
      return false;
    }
  }

  function loadImages() {
    try {
      var raw = localStorage.getItem(IMAGES_KEY);
      if (!raw) return;
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return;
      qImages = list.filter(function (r) {
        return r && typeof r.src === 'string' && /^data:image\//.test(r.src) &&
               typeof r.w === 'number' && r.w > 0 && typeof r.h === 'number' && r.h > 0;
      }).slice(0, IMG_LIMIT).map(function (r) {
        return { id: r.id || ('im' + (++imgSeq)), src: r.src, w: r.w, h: r.h, text: r.text || '' };
      });
      qImages.forEach(function (r) { if (r.id.indexOf('im') === 0) imgSeq = Math.max(imgSeq, +String(r.id).replace(/\D/g, '') || 0); });
    } catch (e) {}
  }

  // декодированный элемент картинки; пока не готов — просим перерисовать
  function imgElement(rec) {
    var el = imgEls[rec.id];
    if (!el) {
      el = new Image();
      el.decoding = 'async';
      el.onload = function () { cacheKey = ''; render(); };
      el.src = rec.src;
      imgEls[rec.id] = el;
    }
    return (el.complete && el.naturalWidth) ? el : null;
  }

  // ---------- размытие для сектора ----------
  // Три ступени уменьшения и обратного растяжения: результат мягкий и не
  // зависит от поддержки ctx.filter, которая есть не везде.
  var blurCache = {};
  function blurredSector(rec, W) {
    var key = rec.id + '@' + W;
    if (blurCache[key]) return blurCache[key];

    var out = document.createElement('canvas');
    out.width = W; out.height = W;
    var oc = out.getContext('2d');
    oc.imageSmoothingEnabled = true;
    oc.imageSmoothingQuality = 'high';

    var src = imgElement(rec);
    if (!src) return out;                       // ещё не загрузилась — пусто

    var small = document.createElement('canvas');
    small.width = 48;
    small.height = Math.max(1, Math.round(48 * rec.h / rec.w));
    var sc = small.getContext('2d');
    var k = Math.max(small.width / rec.w, small.height / rec.h);
    sc.drawImage(src, (small.width - rec.w * k) / 2, (small.height - rec.h * k) / 2, rec.w * k, rec.h * k);

    var mid = document.createElement('canvas');
    mid.width = Math.max(2, Math.round(W / 8));
    mid.height = mid.width;
    var mc = mid.getContext('2d');
    mc.imageSmoothingEnabled = true;
    mc.drawImage(small, 0, 0, mid.width, mid.height);

    oc.drawImage(mid, 0, 0, W, W);
    blurCache[key] = out;
    return out;
  }

  // картинки идут в общий котёл с текстовыми вопросами и перемешиваются вместе
  function questionItems() {
    var items = parseQuestions(input.value);
    qImages.forEach(function (im) {
      items.push({ kind: 'image', text: im.text || '', cat: '', level: 0, img: im });
    });
    return items;
  }

  function buildSlots(items, hidden) {
    var N = items.length + hidden.length;
    if (N === 0) return [];
    var arr = new Array(N);
    var i, h;

    for (h = 0; h < hidden.length; h++) {
      var idx = Math.round((h + 0.5) * N / hidden.length) - 1;
      if (idx < 0) idx = 0;
      if (idx > N - 1) idx = N - 1;
      var guard = 0;
      while (arr[idx] && guard < N) { idx = (idx + 1) % N; guard++; }
      var q = hidden[h];
      arr[idx] = { kind: 'hidden', text: q.text, cat: q.cat || '', level: q.level || 0 };
    }

    var shuffled = shuffle(items);
    var vi = 0;
    for (i = 0; i < N; i++) {
      if (!arr[i]) {
        var it = shuffled[vi++] || { text: '' };
        arr[i] = {
          kind: it.kind === 'image' ? 'image' : 'visible',
          text: it.text || '', cat: it.cat || '', level: it.level || 0,
          img: it.img || null
        };
      }
    }
    return arr;
  }

  function deckTextKey() { return settings.deck === 'players' ? PLAYERS_KEY : STORAGE_KEY; }

  // приз хранится как «имя -> время вручения»; 0 значит «время неизвестно»,
  // поэтому проверяем наличие ключа, а не истинность значения
  function hasPrize(name) {
    return Object.prototype.hasOwnProperty.call(marked, canonName(name));
  }

  // все участники всегда на барабане; в режиме «приз» награждённые
  // получают нулевой вес — они видны на колесе, но выпасть не могут
  function playersSlots() {
    return shuffle(roster).map(function (n) {
      return { kind: 'visible', text: n, cat: '', level: 0 };
    });
  }

  // пересобрать колесо, не сбрасывая счёт круток
  function rebuildPlayers() {
    if (settings.deck !== 'players' || mode !== 'idle' || pendingIdx !== null) { render(); return; }
    slots = playersSlots();
    totalSlots = roster.length;
    render();
  }

  function togglePrize(name) {
    if (!name || mode !== 'idle' || pendingIdx !== null) return;
    var pkey = canonName(name);
    if (hasPrize(pkey)) delete marked[pkey];
    else marked[pkey] = Date.now();
    saveWins();
    syncPlayerList();          // статус в панели
    renderRosterPreview();     // плашки под полем
    rebuildPlayers();          // вес на колесе
    if (sheet.classList.contains('show')) renderSheet();
  }

  function fmtDate(t) {
    if (!t) return '—';
    var d = new Date(t);
    function p2(v) { return v < 10 ? '0' + v : '' + v; }
    return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() +
           ', ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  function plainRoster(text) {
    return String(text || '').split('\n').map(stripMarks).filter(Boolean).join('\n');
  }

  // Под полем ввода — только счётчик призов. Второй список имён не нужен:
  // имена и так в поле, а выдача приза делается в панели «Победители».
  function renderRosterPreview() {
    if (!rosterPreviewEl) return;
    if (settings.deck !== 'players') { rosterPreviewEl.hidden = true; return; }

    var names = parseNames(input.value).map(function (p) { return p.text; });
    if (!names.length) {
      rosterPreviewEl.hidden = true;
      rosterPreviewEl.textContent = '';
      return;
    }

    var awarded = 0;
    names.forEach(function (n) { if (hasPrize(n) || winsOf(n) > 0) awarded++; });

    rosterPreviewEl.hidden = false;
    var label = 'С призом: ' + awarded + ' из ' + names.length;
    if (rosterPreviewEl.textContent !== label) rosterPreviewEl.textContent = label;
  }

  function syncPlayerList() {
    if (settings.deck !== 'players') return;
    // пока идёт правка — не трогаем текст, иначе прыгает курсор
    if (document.activeElement === input) return;
    // не сохранившиеся правки (поле разошлось со списком) тоже не затираем
    if (plainRoster(input.value) !== roster.join('\n')) return;

    // в поле только имена, без значков
    var next = roster.join('\n');
    if (input.value !== next) {
      input.value = next;
      try { localStorage.setItem(PLAYERS_KEY, next); } catch (e) {}
    }
  }

  // последняя победа: журнал хранится новее-первым
  function lastWinOf(name) {
    var key = canonName(name);
    for (var i = 0; i < winLog.length; i++) {
      if (winLog[i].n === key && winLog[i].t) return winLog[i].t;
    }
    return 0;
  }

  function winnerNames() {
    var seen = {}, out = [];
    function add(n) {
      if (!n) return;
      var k = normName(n);
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push(canonName(n));
    }
    roster.forEach(add);
    Object.keys(wins).forEach(add);
    Object.keys(marked).forEach(add);
    return out.sort(function (a, b) {
      return winsOf(b) - winsOf(a) || a.localeCompare(b);
    });
  }

  function sheetRow(name, dim) {
    var row = document.createElement('div');
    row.className = 'wrow2' + (dim ? ' dim' : '');

    var main = document.createElement('div');
    main.className = 'wmain';

    var nm = document.createElement('div');
    nm.className = 'wname';
    nm.textContent = name;

    var sub2 = document.createElement('div');
    sub2.className = 'wsub';
    var w = winsOf(name);
    var lw = lastWinOf(name);
    sub2.textContent = (w ? 'побед: ' + w : 'побед нет') +
      ' · последняя: ' + (lw ? fmtDate(lw) : '—');

    main.appendChild(nm);
    main.appendChild(sub2);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prize-btn' + (hasPrize(name) ? ' on' : '');
    btn.textContent = PRIZE_MARK;
    btn.title = hasPrize(name) ? 'Снять приз' : 'Вручить приз';
    btn.setAttribute('data-n', name);

    row.appendChild(main);
    row.appendChild(btn);
    return row;
  }

  function sheetSection(title, names, dim) {
    var h = document.createElement('div');
    h.className = 'wsec';
    h.textContent = title;
    sheetBodyEl.appendChild(h);
    names.forEach(function (n) { sheetBodyEl.appendChild(sheetRow(n, dim)); });
  }

  function renderSheet() {
    if (!sheetBodyEl) return;
    sheetBodyEl.innerHTML = '';

    // победители берутся из истории, а не из текущего списка — имя может
    // исчезнуть из списка, победа остаётся
    var all = winnerNames();
    if (!all.length) {
      var empty = document.createElement('div');
      empty.className = 'wempty';
      empty.textContent = 'Список пуст — впишите участников в панели';
      sheetBodyEl.appendChild(empty);
      return;
    }

    var won = [], rest = [];
    all.forEach(function (n) {
      if (winsOf(n) > 0 || hasPrize(n)) won.push(n);
      else rest.push(n);
    });

    if (won.length) sheetSection('Победители · ' + won.length, won, false);
    if (rest.length) sheetSection('Без побед · ' + rest.length, rest, true);
  }

  // ---------- экспорт / импорт / сброс ----------
  function pad2(v) { return v < 10 ? '0' + v : '' + v; }

  function exportWinners() {
    var d = new Date();
    var payload = {
      v: 1,
      exported: d.toISOString(),
      roster: winnerNames(),
      wins: wins,
      marked: marked,
      log: winLog
    };
    try {
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'pobediteli-' + d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('Файл с историей выгружен');
    } catch (e) {
      toast('Экспорт не удался');
    }
  }

  function currentPlayerText() {
    if (settings.deck === 'players') return plainRoster(input.value);
    try { return plainRoster(localStorage.getItem(PLAYERS_KEY) || ''); } catch (e) { return roster.join('\n'); }
  }

  // добавляет в список только незнакомые имена; возвращает, сколько добавилось
  function addToRoster(names) {
    var base = currentPlayerText();
    var list = base ? base.split('\n') : [];
    var seen = {};
    list.forEach(function (n) { seen[normName(n)] = 1; });

    var added = 0;
    names.forEach(function (n) {
      var clean = canonName(stripMarks(n));
      var key = normName(clean);
      if (!key || seen[key]) return;
      seen[key] = 1;
      list.push(clean);
      added++;
    });

    var text = list.join('\n');
    if (settings.deck === 'players') {
      roster = list.slice();
      slots = playersSlots();
      totalSlots = roster.length;
      if (input.value !== text) input.value = text;
    }
    try { localStorage.setItem(PLAYERS_KEY, text); } catch (e) {}
    return added;
  }

  function importWinners(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var o = JSON.parse(String(fr.result));
        if (!o || typeof o !== 'object') throw new Error('bad');

        // история только дополняется: своё не теряем, чужое вливаем
        if (o.wins && typeof o.wins === 'object') {
          Object.keys(o.wins).forEach(function (n) {
            var v = +o.wins[n] || 0;
            if (!Object.prototype.hasOwnProperty.call(wins, n) || v > (wins[n] || 0)) wins[n] = v;
          });
        }
        if (o.marked && typeof o.marked === 'object') {
          Object.keys(o.marked).forEach(function (n) {
            var t = +o.marked[n] || 0;
            if (!Object.prototype.hasOwnProperty.call(marked, n)) marked[n] = t;
            else if (!marked[n] && t) marked[n] = t;    // 0 — «время неизвестно», уточняем
          });
        }
        if (Array.isArray(o.log)) {
          var seenLog = {};
          winLog.forEach(function (e) { seenLog[e.n + '|' + (e.t || 0)] = 1; });
          o.log.forEach(function (e) {
            if (!e || typeof e.n !== 'string') return;
            var t = +e.t || 0;
            var key = e.n + '|' + t;
            if (seenLog[key]) return;
            seenLog[key] = 1;
            winLog.push({ n: e.n, t: t });
          });
          winLog.sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
          if (winLog.length > 300) winLog.length = 300;
        }

        canonicalizeNames(roster);

        // список участников: имена, которых в нём ещё нет
        var names = [];
        (Array.isArray(o.roster) ? o.roster : []).forEach(function (n) {
          if (typeof n === 'string') names.push(n);
        });
        if (o.wins && typeof o.wins === 'object') Object.keys(o.wins).forEach(function (n) { names.push(n); });
        if (o.marked && typeof o.marked === 'object') Object.keys(o.marked).forEach(function (n) { names.push(n); });

        var added = addToRoster(names);

        saveWins();
        syncPlayerList();
        renderRosterPreview();
        syncSettingsUI();
        rebuildPlayers();
        renderSheet();
        toast('Добавлено новых: ' + added + ' · уже были: ' + Math.max(0, names.length - added));
      } catch (e) {
        toast('Не удалось прочитать файл');
      }
    };
    fr.readAsText(file);
  }

  function resetWins() {
    wins = {};
    marked = {};
    winLog = [];
    lastWinner = null;
    drawn = [];
    saveWins();
    syncPlayerList();
    syncSettingsUI();
    updateControls();
    rebuildPlayers();
    if (sheet.classList.contains('show')) renderSheet();
  }

  function openSheet() { renderSheet(); sheet.classList.add('show'); }
  function closeSheet() { sheet.classList.remove('show'); }

  // вопросы, которые ещё не выпадали: список выпавших переживает перезагрузку
  function visibleQuestions() {
    return questionItems().filter(function (it) {
      return !it.text || drawn.indexOf(it.text) < 0;
    });
  }

  // выпавшие могли устареть: список вопросов правили руками
  function pruneDrawn() {
    var all = questionItems().map(function (it) { return it.text; });
    drawn = drawn.filter(function (t) { return all.indexOf(t) >= 0; });
  }

  function applyQuestions(keepOpen, keepDrawn) {
    if (mode !== 'idle') return;
    pendingIdx = null;
    plannedIdx = null;
    spin = null;
    if (recActive) stopRec();
    modal.classList.remove('show');
    cardTimerStop();

    if (!keepDrawn) { drawn = []; saveDrawn(); }
    clearUndo();

    if (settings.deck === 'dice') {
      roster = [];
      slots = [];
      totalSlots = 0;
      resetDiceState();               // число и тип костей — из настроек, а не из старта страницы
    } else if (settings.deck === 'players') {
      roster = dedupeNames(parseNames(input.value).map(function (p) { return p.text; }));
      canonicalizeNames(roster);
      roster = dedupeNames(roster.map(canonName));
      saveWins();
      input.value = roster.join('\n');       // список чистится от двойников с разным порядком слов
      slots = playersSlots();
      totalSlots = roster.length;
    } else {
      roster = [];
      slots = buildSlots(visibleQuestions(), parseQuestions(hiddenInput.value));
      totalSlots = slots.length + drawn.length;
    }

    syncPlayerList();
    resultQuestion = null;
    paletteDirty = true;

    try { localStorage.setItem(deckTextKey(), input.value); } catch (e) {}
    try { localStorage.setItem(HIDDEN_KEY, hiddenInput.value); } catch (e) {}

    syncSettingsUI();
    showBig();
    render();
    if (!keepOpen) closePanel();
  }

  // ---------- веса ----------
  function winsOf(name) { return wins[canonName(name)] || 0; }

  function slotWeight(i) {
    var s = slots[i];
    if (!s) return 1;
    if (settings.deck === 'players') {
      if (settings.prizeMode === 'prize' && hasPrize(s.text)) return 0;   // уже с призом
      // кто уже выигрывал — тому реже; мягкий пол, чтобы никто не «вымер»
      return Math.max(0.12, 1 / Math.pow(1 + winsOf(s.text), 1.9));
    }
    if (!settings.weighLevel) return 1;
    if (s.kind === 'hidden') return 1;
    var lv = s.level || 1;
    return lv === 3 ? 0.42 : lv === 2 ? 0.68 : 1;
  }

  function weightedPick() {
    var n = slots.length, total = 0, i, w = [];
    for (i = 0; i < n; i++) { w[i] = slotWeight(i); total += w[i]; }
    if (total <= 0) return -1;                 // крутить некого
    var r = Math.random() * total;
    for (i = 0; i < n; i++) {
      if (w[i] <= 0) continue;
      r -= w[i];
      if (r <= 0) return i;
    }
    for (i = n - 1; i >= 0; i--) if (w[i] > 0) return i;
    return -1;
  }

  // ---------- вращение ----------
  // Сектор выбирается заранее по весам, а колесо доводится до него.
  // Так исход управляем, а на глаз это обычное затухание: быстрый старт,
  // длинный хвост, смаз и точная остановка в середине сектора.
  function beginSpin(dir, power) {
    if (settings.deck === 'dice') { rollDice(); return; }
    if (!slots.length || pendingIdx !== null || mode !== 'idle') return;
    // автозапись: ролик начинается сам, как только барабан начали крутить
    if (settings.recAuto) {
      if (recActive) {
        recPendingSpin = { dir: dir, power: power };   // прошлый ролик ещё пишется — новый спин после его публикации
        stopRec();
        return;
      }
      if (!recGifBusy) startRec();
    }
    if (recActive && modal.classList.contains('show')) stopRec();   // прошлая плашка ещё на экране — ролик закрываем
    modal.classList.remove('show');
    resultQuestion = null;
    resultImage = null;
    cardTimerStop();
    showBig();

    var n = slots.length;
    var seg = TWO_PI / n;
    var idx = weightedPick();
    if (idx < 0) {
      toast('Все с призом — снимите отметку в «Победители»');
      return;
    }
    plannedIdx = idx;

    var jitter = (Math.random() - 0.5) * seg * 0.62;
    var target = -Math.PI / 2 - (idx + 0.5) * seg + jitter;

    var d = target - angle;
    if (dir > 0) d = ((d % TWO_PI) + TWO_PI) % TWO_PI;
    else d = ((d % TWO_PI) - TWO_PI) % TWO_PI;

    var turns = 3 + Math.round(clamp(power, 0, 1) * 3);
    var delta = d + dir * turns * TWO_PI;

    spin = {
      from: angle,
      delta: delta,
      t0: performance.now(),
      dur: clamp(1.5 + Math.abs(delta) * 0.06, 1.8, 3.4)
    };
    spinSpeed = 0;
    lastTickSector = Math.floor(angle / seg);
    mode = 'spin';
    render();
  }

  // ---------- результат ----------
  function renderCard(main, meta) {
    resultQuestion = main;
    winnerLines = null;
    resultImage = null;
    questionEl.classList.remove('has-image');
    cardEl.classList.remove('photo');
    questionEl.textContent = main;
    cardMetaEl.textContent = meta || '';
    cardMetaEl.style.display = meta ? '' : 'none';
    closeBtnEl.textContent = settings.deck === 'players' ? 'Дальше' : 'Закрыть';
    lastCardMeta = meta || '';
  }

  // карточка вопроса-картинки: та же карточка, но вместо текста кадр в его
  // собственном соотношении сторон — ограничивают только max-размеры
  function renderImageCard(rec, meta) {
    questionEl.innerHTML = '';
    questionEl.classList.add('has-image');
    cardEl.classList.add('photo');

    var shot = document.createElement('div');
    shot.className = 'shot';
    var pic = document.createElement('img');
    pic.src = rec.src;
    pic.alt = 'Вопрос с картинкой';
    pic.width = rec.w;
    pic.height = rec.h;
    shot.appendChild(pic);

    var fsBtn = document.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'fs-btn';
    fsBtn.setAttribute('aria-label', 'Открыть на весь экран');
    fsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6M15 21h6v-6M21 3l-7 7M3 21l7-7"/></svg>';
    fsBtn.addEventListener('click', function (e) { e.stopPropagation(); openImgFull(rec.src); });
    shot.appendChild(fsBtn);

    questionEl.appendChild(shot);
    if (settings.imageFullscreen) openImgFull(rec.src);

    resultQuestion = '';
    resultImage = { id: rec.id, src: rec.src, w: rec.w, h: rec.h };
    winnerLines = null;

    cardMetaEl.textContent = meta || '';
    cardMetaEl.style.display = meta ? '' : 'none';
    closeBtnEl.textContent = 'Закрыть';
    lastCardMeta = meta || '';
  }

  var WINNER_KICKER = 'Поздравляем!';
  var WINNER_VERDICT = 'вы стали победителем!';

  // три строки объявления и на карточке, и на большом экране. Имя идёт двумя
  // узлами: запятая отдельно, чтобы в крупном кегле её можно было приглушить.
  function winnerLineEls(name) {
    var l1 = document.createElement('span');
    l1.className = 'ln ln1';
    l1.textContent = WINNER_KICKER;

    var l2 = document.createElement('span');
    l2.className = 'ln ln2';
    var nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = name;
    var cm = document.createElement('span');
    cm.className = 'cm';
    cm.textContent = ',';
    l2.appendChild(nm);
    l2.appendChild(cm);

    var l3 = document.createElement('span');
    l3.className = 'ln ln3';
    l3.textContent = WINNER_VERDICT;

    return [l1, l2, l3];
  }

  // сколько визуальных строк занимает имя. Считаем только по самому имени:
  // запятая набрана мельче, её рамка выше, и она давала лишнюю «строку»
  function nameLineCount(el) {
    var target = el.querySelector('.nm') || el;
    var rng = document.createRange();
    rng.selectNodeContents(target);
    var tops = {};
    Array.prototype.forEach.call(rng.getClientRects(), function (r) {
      tops[Math.round(r.top)] = 1;
    });
    return Object.keys(tops).length;
  }

  // предохранитель для очень длинных ФИО: имя может занять до четырёх строк,
  // и только с пятой поджимаем кегль — и не ниже 90%, иначе рушится иерархия
  // (имя должно оставаться примерно вдвое крупнее подписи).
  function fitName(el, maxLines, minScale) {
    if (!el) return;
    el.style.fontSize = '';                          // вернуть кегль из CSS
    if (nameLineCount(el) <= maxLines) return;
    var base = parseFloat(getComputedStyle(el).fontSize) || 40;
    var min = base * (minScale || 0.8);
    var size = base;
    for (var i = 0; i < 16 && size > min; i++) {
      size = Math.max(min, size * 0.96);
      el.style.fontSize = size.toFixed(2) + 'px';
      if (nameLineCount(el) <= maxLines) break;
    }
  }

  // мерить можно только когда карточка уже видна: у скрытого узла нет строк
  function fitNameSoon(el, maxLines, minScale) {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { fitName(el, maxLines, minScale); });
    });
  }

  // карточка победителя: имя на отдельной строке и крупно
  function renderWinnerCard(name) {
    questionEl.innerHTML = '';
    questionEl.classList.remove('has-image');
    cardEl.classList.remove('photo');
    resultImage = null;
    winnerLineEls(name).forEach(function (el) { questionEl.appendChild(el); });
    fitNameSoon(questionEl.querySelector('.ln2'), 4, 0.9);
    winnerLines = [WINNER_KICKER, name, WINNER_VERDICT];

    resultQuestion = WINNER_KICKER + ' ' + name + ', ' + WINNER_VERDICT;
    lastCardMeta = '';
    cardMetaEl.textContent = '';
    cardMetaEl.style.display = 'none';
    closeBtnEl.textContent = 'Дальше';
  }

  function revealResult() {
    mode = 'idle';
    spin = null;
    if (slots.length === 0) { render(); return; }

    var idx = plannedIdx !== null ? plannedIdx : weightedPick();
    plannedIdx = null;
    if (idx < 0) { mode = 'idle'; render(); return; }
    if (idx >= slots.length) idx = slots.length - 1;
    pendingIdx = idx;

    var slot = slots[idx];

    if (settings.deck === 'players') {
      var wkey = canonName(slot.text);
      lastWinner = wkey;
      wins[wkey] = winsOf(wkey) + 1;
      marked[wkey] = Date.now();          // приз ставится автоматически
      winLog.unshift({ n: wkey, t: marked[wkey] });
      if (winLog.length > 300) winLog.length = 300;
      drawn.push(slot.text);
      saveWins();
      syncPlayerList();
      renderRosterPreview();
      renderWinnerCard(slot.text);
      playFanfare();
      confettiBurst(1);
      cardTimerStart();          // таймер на ответ победителя тоже бывает нужен
    } else {
      var meta = '';
      if (slot.cat) meta = slot.cat + (slot.level ? ' · уровень ' + slot.level : '');
      else if (slot.level) meta = 'уровень ' + slot.level;
      if (slot.kind === 'image' && slot.img) renderImageCard(slot.img, meta);
      else renderCard(slot.text, meta);
      cardTimerStart();
    }

    modal.classList.add('show');
    showBig();
    render();
    try { closeBtnEl.focus({ preventScroll: true }); } catch (e) {}
    recOnCard();          // запись идёт ещё 5 секунд после плашки, потом сама останавливается
  }

  function commitPending() {
    cardTimerStop();
    if (recActive) stopRec();          // ролик заканчивается на плашке, а не после неё
    if (pendingIdx === null) { modal.classList.remove('show'); return; }

    if (settings.deck === 'players') {
      pendingIdx = null;
      modal.classList.remove('show');
      // «вес» — победитель остаётся, просто реже выпадает; «приз» — уходит с барабана
      renderRosterPreview();
      if (settings.prizeMode === 'prize') rebuildPlayers(); else render();
      return;
    }

    if (resultQuestion) drawn.push(resultQuestion);
    var removedSlot = slots.splice(pendingIdx, 1)[0];
    if (removedSlot) setUndo(removedSlot, pendingIdx);
    pendingIdx = null;
    saveDrawn();
    modal.classList.remove('show');
    render();
  }

  function showLastWinner() {
    if (!lastWinner) return;
    renderWinnerCard(lastWinner);
    modal.classList.add('show');
    playFanfare();
    confettiBurst(0.85);
    showBig();
    render();
  }

  // ---------- таймер на карточке ----------
  function cardTimerStart() {
    cardTimerStop();
    if (!settings.timer) return;
    cardTimer = { dur: settings.timer, endsAt: performance.now() + settings.timer * 1000 };
    cardTimerWrap.hidden = false;
    updateTimerDOM(1);
    lastTimerPush = 0;
    needFrame();
  }

  function cardTimerStop() {
    cardTimer = null;
    if (cardTimerWrap) cardTimerWrap.hidden = true;
  }

  function updateTimerDOM(frac) {
    frac = clamp(frac, 0, 1);
    if (barFillEl) barFillEl.style.transform = 'scaleX(' + frac.toFixed(4) + ')';
    if (timerNumEl) timerNumEl.textContent = Math.max(0, Math.ceil(frac * settings.timer));
    if (cardTimerWrap) cardTimerWrap.classList.toggle('warn', frac <= 0.25);
  }

  // ---------- звук ----------
  var actx = null, audioBus = null, recAudioDest = null;

  function audioCtx() {
    if (!settings.sound || isScreen) return null;
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); } catch (e) { return null; }
    }
    if (!audioBus) {
      try {
        audioBus = actx.createGain();
        audioBus.gain.value = 1;
        audioBus.connect(actx.destination);
        // тот же звук уходит в дорожку записи: щелчки и фанфары слышны в видео
        if (actx.createMediaStreamDestination) {
          recAudioDest = actx.createMediaStreamDestination();
          audioBus.connect(recAudioDest);
        }
      } catch (e) { audioBus = null; recAudioDest = null; }
    }
    if (actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
    return actx;
  }

  function beep(freq, dur, type, vol, slideTo) {
    var ac = audioCtx();
    if (!ac) return;
    var t0 = ac.currentTime;
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(audioBus || ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  // ---------- звуки падения костей: у кубика «клац», у монеты «дзинь» ----------
  var hitNoise = null;
  function hitNoiseBuf(ac) {
    if (hitNoise && hitNoise.sampleRate === ac.sampleRate) return hitNoise;
    var len = Math.floor(ac.sampleRate * 0.35), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0), i;
    for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 7);
    hitNoise = b; return b;
  }

  // удар кубика о стол: короткий глухой «стук» — шумовой всплеск + низкий тон
  function playDiceHit(k) {
    if (!settings.sound || isScreen) return;
    var ac = audioCtx(); if (!ac) return;
    k = clamp(k || 0.5, 0.15, 1);
    var t0 = ac.currentTime;
    try {
      var src = ac.createBufferSource(); src.buffer = hitNoiseBuf(ac);
      var bp = ac.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 700 + 900 * k; bp.Q.value = 1.1;
      var gg = ac.createGain();
      gg.gain.setValueAtTime(0.0001, t0);
      gg.gain.exponentialRampToValueAtTime(0.05 + 0.13 * k, t0 + 0.004);
      gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055 + 0.03 * k);
      src.connect(bp); bp.connect(gg); gg.connect(audioBus || ac.destination);
      src.start(t0); src.stop(t0 + 0.16);
    } catch (e) {}
    beep(150 + 70 * k, 0.06 + 0.03 * k, 'sine', 0.05 + 0.08 * k, 70);
  }

  // падение монеты: звонкий металлический «дзинь» — три высоких обертона с разным затуханием
  function playCoinHit(k) {
    if (!settings.sound || isScreen) return;
    var ac = audioCtx(); if (!ac) return;
    k = clamp(k || 0.5, 0.15, 1);
    var t0 = ac.currentTime;
    var fr = [2280 + 520 * k, 3540 + 640 * k, 5090 + 300 * k];
    var vol = [0.055, 0.04, 0.026];
    var dur = [0.16 + 0.08 * k, 0.10 + 0.05 * k, 0.07];
    for (var i = 0; i < fr.length; i++) {
      try {
        var o = ac.createOscillator(), gg = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(fr[i], t0);
        o.frequency.exponentialRampToValueAtTime(fr[i] * 0.984, t0 + dur[i]);
        gg.gain.setValueAtTime(0.0001, t0);
        gg.gain.exponentialRampToValueAtTime(vol[i] * (0.35 + 0.65 * k), t0 + 0.003);
        gg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur[i]);
        o.connect(gg); gg.connect(audioBus || ac.destination);
        o.start(t0); o.stop(t0 + dur[i] + 0.03);
      } catch (e) {}
    }
  }

  // щелчок на каждой пройденной границе сектора
  function tickSound() {
    if (!settings.sound || isScreen || !slots.length) return;
    var now = performance.now();
    var seg = TWO_PI / slots.length;
    var k = Math.floor(angle / seg);
    if (k !== lastTickSector && now - lastTickAt > 42) {
      lastTickSector = k;
      lastTickAt = now;
      var sp = Math.min(1, spinSpeed / 0.30);
      beep(640 + 200 * sp, 0.028, 'square', 0.022 + 0.022 * sp);
      if (pointerEl) {
        pointerEl.classList.add('tick');
        setTimeout(function () { pointerEl.classList.remove('tick'); }, 70);
      }
    }
  }

  function playFanfare() {
    if (!settings.sound || isScreen) return;
    var notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach(function (f, i) {
      setTimeout(function () {
        beep(f, 0.32, 'triangle', 0.075);
        beep(f * 2, 0.20, 'sine', 0.026);
      }, i * 115);
    });
    setTimeout(function () { beep(1567.98, 0.55, 'triangle', 0.065); }, 520);
  }

  function playTimeUp() {
    if (!settings.sound || isScreen) return;
    beep(880, 0.13, 'square', 0.05);
    setTimeout(function () { beep(587, 0.22, 'square', 0.05); }, 145);
  }

  // ---------- конфетти ----------
  var confettiRaf = 0;

  function confettiBurst(scale) {
    if (!settings.confetti) return;
    scale = scale === undefined ? 1 : scale;
    var c = confettiCanvas;
    var W = c.width = Math.round(window.innerWidth);
    var H = c.height = Math.round(window.innerHeight);
    var g = c.getContext('2d');
    var cols = (palette.length ? palette.slice() : []).concat(['#ffffff', '#ffd166', '#ffffff']);
    var n = Math.round(90 * scale);
    var parts = [];
    var i;
    for (i = 0; i < n; i++) {
      parts.push({
        x: W * (0.14 + Math.random() * 0.72),
        y: H * (0.16 + Math.random() * 0.22),
        vx: (Math.random() - 0.5) * 10,
        vy: -3 - Math.random() * 8,
        w: 5 + Math.random() * 7,
        h: 8 + Math.random() * 11,
        rot: Math.random() * TWO_PI,
        vr: (Math.random() - 0.5) * 0.4,
        col: cols[i % cols.length]
      });
    }

    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    var start = performance.now();

    function step(t) {
      var dt = Math.min(3, (t - start) / 16.7);
      g.clearRect(0, 0, W, H);
      var alive = 0;
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.vy += 0.40;
        p.vx *= 0.995;
        p.x += p.vx * dt * 0.55;
        p.y += p.vy * dt * 0.55;
        p.rot += p.vr;
        if (p.y > H + 60) continue;
        alive++;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = p.col;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      if (alive && t - start < 4500) confettiRaf = requestAnimationFrame(step);
      else { g.clearRect(0, 0, W, H); confettiRaf = 0; }
    }
    confettiRaf = requestAnimationFrame(step);
  }

  // ---------- жесты ----------
  canvas.addEventListener('pointerdown', function (e) {
    if (isScreen || slots.length === 0 || pendingIdx !== null || panelIsOpen()) return;
    if (recHold) return;              // ещё пишется «секунда до вращения»
    audioCtx();                       // разблокировать звук на первом касании
    if (recArmed && !recActive) startRec();   // запись начинается до вращения
    mode = 'drag';
    spinSpeed = 0;
    dragTravel = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    canvas.classList.add('dragging');
    lastA = pointerAngle(e);
    samples = [{ t: performance.now(), a: angle }];
    needFrame();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (mode !== 'drag') return;
    var a = pointerAngle(e);
    var delta = a - lastA;
    if (delta > Math.PI) delta -= TWO_PI;
    if (delta < -Math.PI) delta += TWO_PI;
    angle += delta;
    dragTravel += Math.abs(delta);
    lastA = a;
    var now = performance.now();
    samples.push({ t: now, a: angle });
    while (samples.length > 2 && now - samples[0].t > 100) samples.shift();
    render();
  });

  function endDrag() {
    if (mode !== 'drag') return;
    canvas.classList.remove('dragging');

    var v = 0;
    if (samples.length >= 2) {
      var first = samples[0], last = samples[samples.length - 1];
      var dt = last.t - first.t;
      if (dt > 0 && performance.now() - last.t < 90) v = (last.a - first.a) / dt * (1000 / 60);
    }

    // Сектор никогда не выбирается пальцем: любое отпускание — это запуск
    // взвешенного выбора. Иначе можно «докрутить» до нужного человека.
    mode = 'idle';
    if (dragTravel < 0.02) {
      spinWhenRecReady(Math.random() < 0.5 ? -1 : 1, 0.55);
    } else {
      var dir = Math.abs(v) > 0.02 ? (v > 0 ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
      spinWhenRecReady(dir, clamp(Math.abs(v) / 0.35, 0.12, 1));
    }
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------- главный цикл ----------
  function frame() {
    rafId = null;
    var now = performance.now();

    // палец замер после быстрого движения — возвращаем колесу резкость
    if (mode === 'drag' && lastRenderedBlur && samples.length) {
      if (now - samples[samples.length - 1].t > 110) render();
    }

    if (mode === 'spin' && spin) {
      var u = (now - spin.t0) / (spin.dur * 1000);
      var prev = angle;
      if (u >= 1) {
        angle = spin.from + spin.delta;
        spinSpeed = Math.abs(angle - prev);
        spin = null;
        revealResult();
      } else {
        angle = spin.from + spin.delta * (1 - Math.pow(1 - u, 4));
        spinSpeed = Math.abs(angle - prev);
        tickSound();
        render();
      }
    }

    if (cardTimer && modal.classList.contains('show')) {
      var left = cardTimer.endsAt - now;
      if (left <= 0) {
        cardTimerStop();
        playTimeUp();
        commitPending();
      } else {
        updateTimerDOM(left / (cardTimer.dur * 1000));
        if (now - lastTimerPush > 240) { lastTimerPush = now; broadcastState(); }
      }
    }

    // цикл живёт, только пока есть движение или идёт таймер карточки:
    // планшет на сцене не должен крутить 60 пустых кадров в секунду
    if (mode === 'drag' || (mode === 'spin' && spin) ||
        (cardTimer && modal.classList.contains('show'))) {
      needFrame();
    }
  }

  // ---------- настройки ----------
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  function loadSettings() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s) return;
      if (s.deck === 'players' || s.deck === 'questions' || s.deck === 'dice') settings.deck = s.deck;
      if (typeof s.sound === 'boolean') settings.sound = s.sound;
      if (typeof s.confetti === 'boolean') settings.confetti = s.confetti;
      if (typeof s.weighLevel === 'boolean') settings.weighLevel = s.weighLevel;
      if (typeof s.timer === 'number' && isFinite(s.timer)) settings.timer = clamp(Math.round(s.timer / 5) * 5, 0, 180);
      if (s.prizeMode === 'weight' || s.prizeMode === 'prize') settings.prizeMode = s.prizeMode;
      if (typeof s.imageFullscreen === 'boolean') settings.imageFullscreen = s.imageFullscreen;
      if (typeof s.showClock === 'boolean') settings.showClock = s.showClock;
      if (typeof s.diceCount === 'number') settings.diceCount = clamp(Math.round(s.diceCount), 1, 8);
      if (typeof s.diceFaces === 'number') settings.diceFaces = snapFaces(s.diceFaces);
      if (typeof s.dice3d === 'boolean') settings.dice3d = s.dice3d;
      if (s.recFormat === 'mp4' || s.recFormat === 'webm' || s.recFormat === 'gif') settings.recFormat = s.recFormat;
      if (typeof s.recAuto === 'boolean') settings.recAuto = s.recAuto;
    } catch (e) {}
  }

  function saveWins() {
    try {
      localStorage.setItem(WINS_KEY, JSON.stringify({
        wins: wins, last: lastWinner,
        marked: marked, log: winLog.slice(0, 200)
      }));
    } catch (e) {}
  }

  function loadWins() {
    try {
      // ключ v13 читаем как запасной: история не должна пропасть при обновлении
      var raw = localStorage.getItem(WINS_KEY) || localStorage.getItem('wheel-wins-v13');
      if (!raw) return;
      var o = JSON.parse(raw) || {};
      if (o.wins && typeof o.wins === 'object') wins = o.wins;
      if (typeof o.last === 'string') lastWinner = o.last;
      if (o.marked && typeof o.marked === 'object') marked = o.marked;
      if (Array.isArray(o.log)) {
        winLog = o.log.filter(function (e) { return e && typeof e.n === 'string'; });
      }

      // старые победы без истории: переносим без даты, чтобы не выдумывать числа
      if (!winLog.length) {
        Object.keys(wins).forEach(function (n) {
          var times = Math.min(wins[n], 10);
          if (!hasPrize(n)) marked[n] = 0;
          for (var i = 0; i < times; i++) winLog.push({ n: n, t: 0 });
        });
      }
    } catch (e) {}
  }

  // ---------- UI: тема ----------
  var bgColorEl = document.getElementById('bgColor');
  var wheelModeEl = document.getElementById('wheelMode');
  var colAEl = document.getElementById('colA');
  var colBEl = document.getElementById('colB');
  var colBaseEl = document.getElementById('colBase');
  var hueRangeEl = document.getElementById('hueRange');
  var hueRangeValEl = document.getElementById('hueRangeVal');
  var rowTwoEl = document.getElementById('rowTwo');
  var rowHueEl = document.getElementById('rowHue');
  var rerollBtn = document.getElementById('rerollBtn');
  var satRangeEl = document.getElementById('satRange');
  var satValEl = document.getElementById('satVal');
  var lightRangeEl = document.getElementById('lightRange');
  var lightValEl = document.getElementById('lightVal');
  var wheelFontEl = document.getElementById('wheelFont');
  var wheelFontValEl = document.getElementById('wheelFontVal');
  var rowSatEl = document.getElementById('rowSat');
  var rowLightEl = document.getElementById('rowLight');

  function syncThemeUI() {
    bgColorEl.value = theme.bg;
    wheelModeEl.value = theme.mode;
    colAEl.value = theme.a;
    colBEl.value = theme.b;
    colBaseEl.value = theme.base;
    hueRangeEl.value = theme.range;
    hueRangeValEl.textContent = theme.range + '\u00b0';
    satRangeEl.value = String(theme.satSpread || 0);
    satValEl.textContent = '\u00b1' + Math.round(theme.satSpread || 0);
    lightRangeEl.value = String(theme.lightSpread || 0);
    lightValEl.textContent = '\u00b1' + Math.round(theme.lightSpread || 0);
    wheelFontEl.value = String(theme.wheelFont || 100);
    wheelFontValEl.textContent = (theme.wheelFont || 100) + '%';
    rowTwoEl.style.display = theme.mode === 'two' ? '' : 'none';
    rowHueEl.style.display = theme.mode === 'two' ? 'none' : '';
    rowSatEl.style.display = theme.mode === 'two' ? 'none' : '';
    rowLightEl.style.display = theme.mode === 'two' ? 'none' : '';
    rerollBtn.style.display = theme.mode === 'random' ? '' : 'none';
    renderSwatches();
  }

  function renderSwatches() {
    if (!swatchesEl) return;
    var list = theme.saved || [];
    swatchesEl.hidden = !list.length;
    swatchesEl.innerHTML = '';
    list.forEach(function (hex) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sw' + (String(hex).toLowerCase() === String(theme.base).toLowerCase() ? ' on' : '');
      b.style.background = hex;
      b.title = 'Сделать базовым: ' + hex;
      b.setAttribute('data-hex', hex);
      swatchesEl.appendChild(b);
    });
  }

  function themeChanged() {
    applyTheme();
    paletteDirty = true;
    ensurePalette();
    syncThemeUI();
    saveTheme();
    render();
  }

  bgColorEl.addEventListener('input', function () {
    theme.bg = bgColorEl.value;
    applyTheme();
    saveTheme();
  });
  wheelModeEl.addEventListener('change', function () {
    theme.mode = wheelModeEl.value;
    themeChanged();
  });
  colAEl.addEventListener('input', function () { theme.a = colAEl.value; themeChanged(); });
  colBEl.addEventListener('input', function () { theme.b = colBEl.value; themeChanged(); });
  colBaseEl.addEventListener('input', function () { theme.base = colBaseEl.value; themeChanged(); });
  hueRangeEl.addEventListener('input', function () { theme.range = +hueRangeEl.value; themeChanged(); });
  satRangeEl.addEventListener('input', function () {
    theme.satSpread = +satRangeEl.value;
    themeChanged();
  });
  lightRangeEl.addEventListener('input', function () {
    theme.lightSpread = +lightRangeEl.value;
    themeChanged();
  });
  // кегль подписей на барабане: кэш лица знает про theme.wheelFont,
  // поэтому достаточно перерисовать
  wheelFontEl.addEventListener('input', function () {
    theme.wheelFont = clamp(+wheelFontEl.value, 70, 200);
    wheelFontValEl.textContent = theme.wheelFont + '%';
    saveTheme();
    render();
  });
  rerollBtn.addEventListener('click', function () {
    paletteDirty = true;
    ensurePalette();
    saveTheme();
    render();
  });

  // ---------- UI: сессия ----------
  var deckSeg = document.getElementById('deckSeg');
  var fldHidden = document.getElementById('fldHidden');
  var fldImagesEl = document.getElementById('fldImages');
  var inputLabel = document.getElementById('inputLabel');
  var timerRange = document.getElementById('timerRange');
  var timerValEl = document.getElementById('timerVal');
  var soundBtn = document.getElementById('soundBtn');
  var rowWinner = secPlayers;
  var lastWinnerBtn = document.getElementById('lastWinnerBtn');
  var diceCountEl = document.getElementById('diceCount');
  var diceCountValEl = document.getElementById('diceCountVal');
  var diceFacesEl = document.getElementById('diceFaces');
  var diceFacesValEl = document.getElementById('diceFacesVal');
  var dice3dBtn = document.getElementById('dice3dBtn');
  var rosterPreviewEl = document.getElementById('rosterPreview');
  var rollFabEl = document.getElementById('rollFab');
  var diceResultEl = document.getElementById('diceResult');

  function fmtTimer(t) {
    if (!t) return 'выкл';
    if (t < 60) return t + ' сек';
    var m = Math.floor(t / 60), sec = t % 60;
    return m + ':' + (sec < 10 ? '0' + sec : sec);
  }
  var progWrap = document.getElementById('progWrap');

  function syncSettingsUI() {
    var btns = deckSeg.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', btns[i].getAttribute('data-deck') === settings.deck);
    }
    var players = settings.deck === 'players';
    var dice = settings.deck === 'dice';

    timerRange.value = String(settings.timer);
    timerValEl.textContent = fmtTimer(settings.timer);
    soundBtn.innerHTML = settings.sound ? '&#128266; вкл' : '&#128263; выкл';

    fldInputEl.hidden = dice;
    fldHidden.hidden = players || dice;
    fldImagesEl.hidden = players || dice;
    testBtn.hidden = dice;          // у кубика свои настройки — тест не нужен
    progWrap.hidden = players || dice;
    rowWinner.hidden = !players;
    secDiceEl.hidden = !dice;
    if (recRowEl) recRowEl.hidden = dice;        // запись есть только у барабана
    if (recFmtRowEl) recFmtRowEl.hidden = dice;
    applyBtn.hidden = false;                       // «Применить изменения» есть всегда
    lastWinnerBtn.disabled = !lastWinner;

    diceCountEl.value = String(settings.diceCount);
    diceCountValEl.textContent = settings.diceCount;

    // ползунок ходит по индексам настоящих костей, поэтому промежуточных нет
    var faceNow = snapFaces(settings.diceFaces);
    diceFacesEl.value = String(Math.max(0, DICE_TYPES.indexOf(faceNow)));
    diceFacesValEl.textContent = diceName(faceNow);
    if (dice3dBtn) {
      dice3dBtn.textContent = settings.dice3d ? '3D вкл' : '3D выкл';
      dice3dBtn.setAttribute('aria-pressed', settings.dice3d ? 'true' : 'false');
    }
    syncDiceRollLabel();      // «Бросить кубик» / «Подбросить монету»

    var mbtns = modeSeg.querySelectorAll('button');
    for (var j = 0; j < mbtns.length; j++) {
      mbtns[j].classList.toggle('on', mbtns[j].getAttribute('data-mode') === settings.prizeMode);
    }
    prizeHintEl.textContent = settings.prizeMode === 'prize'
      ? 'С призом остаются на колесе, но выпасть больше не могут'
      : 'С призом остаются и выпадают реже';

    syncPlayerList();
    renderRosterPreview();
    renderImageStrip();
    applyDeckClass();

    inputLabel.innerHTML = players
      ? 'Участники <b>(кто есть на барабане)</b>'
      : 'Вопросы на барабане <b>(перемешиваются)</b>';
    input.placeholder = players
      ? 'Одно имя на строку'
      : 'Один вопрос на строку\nКатегория и уровень: Вопрос | Тема | 2';

    applyBtn.textContent = 'Применить изменения';
  }

  function switchDeck(next) {
    if (next === settings.deck) return;
    try { localStorage.setItem(deckTextKey(), input.value); } catch (e) {}
    settings.deck = next;
    saveSettings();
    try { input.value = localStorage.getItem(deckTextKey()) || ''; } catch (e) {}

    mode = 'idle';
    spin = null;
    plannedIdx = null;
    syncSettingsUI();
    applyQuestions(true);
  }

  deckSeg.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    switchDeck(b.getAttribute('data-deck'));
  });

  timerRange.addEventListener('input', function () {
    settings.timer = +timerRange.value;
    timerValEl.textContent = fmtTimer(settings.timer);
    saveSettings();
  });

  soundBtn.addEventListener('click', function () {
    settings.sound = !settings.sound;
    saveSettings();
    syncSettingsUI();
    if (settings.sound) beep(880, 0.08, 'sine', 0.06);   // подтверждение, что звук включён
  });

  lastWinnerBtn.addEventListener('click', function () {
    showLastWinner();
    closePanel();
  });

  modeSeg.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    settings.prizeMode = b.getAttribute('data-mode');
    saveSettings();
    syncSettingsUI();
    rebuildPlayers();
  });

  winnersBtn.addEventListener('click', function () { renderSheet(); openSheet(); });

  // ---------- демонстрационный набор ----------
  // заполняет сразу оба списка: участников и вопросы. Текст кладётся в те же
  // ключи, что и ручной ввод, поэтому переключение режимов ничего не теряет
  var TEST_PLAYERS = [
    'Мельник Арина', 'Костин Богдан', 'Семёнова Влада', 'Назаров Глеб', 'Харитонова Дина',
    'Жуков Егор', 'Белова Мария', 'Титов Артём', 'Крылова Ника', 'Гордеев Лев'
  ];

  var TEST_QUESTIONS = [
    'В каком году началась Вторая мировая война? | История | 1',
    'Кто был первым президентом России? | История | 1',
    'В каком году отменили крепостное право? | История | 2',
    'Кто изобрёл печатный станок в Европе? | История | 2',
    'Кто написал роман «Война и мир»? | Литература | 1',
    'В каком городе родился Пушкин? | Литература | 2',
    'Какое произведение открывает «Евгения Онегина»? | Литература | 3',
    'Сколько планет в Солнечной системе? | Наука | 1',
    'Какой газ преобладает в атмосфере Земли? | Наука | 2',
    'Самая длинная река в мире | География | 1',
    'Столица Австралии | География | 2',
    'Сколько игроков одной команды на поле в футболе? | Спорт | 1',
    'Раз в сколько лет проходят летние Олимпийские игры? | Спорт | 1',
    'Какая страна принимала первые Олимпийские игры? | Спорт | 3'
  ];

  var TEST_HIDDEN = [
    'Сколько костей в теле взрослого человека? | Наука | 2',
    'Что означает слово «абракадабра»? | Литература | 3',
    'Какой фильм первым получил «Оскар» за лучший фильм? | Кино | 3'
  ];

  // демонстрационная картинка: без неё картинки-вопросы в тесте не увидеть,
  // а искать файл на созвоне — лишний шаг
  function demoImage(seed) {
    var c = document.createElement('canvas');
    c.width = 900; c.height = 600;
    var g = c.getContext('2d');
    var hues = seed === 1 ? [26, 8, 342] : [196, 212, 164];

    var grad = g.createLinearGradient(0, 0, 900, 600);
    grad.addColorStop(0, 'hsl(' + hues[0] + ',74%,58%)');
    grad.addColorStop(0.55, 'hsl(' + hues[1] + ',70%,44%)');
    grad.addColorStop(1, 'hsl(' + hues[2] + ',62%,30%)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 900, 600);

    g.globalAlpha = 0.55;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(660, 190, 118, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.26;
    g.beginPath(); g.arc(248, 430, 196, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(18,10,38,0.5)';
    g.fillRect(0, 468, 900, 132);

    return { src: c.toDataURL('image/jpeg', 0.82), w: 900, h: 600 };
  }

  // «тест» наполняет ту вкладку, на которой он нажат
  function loadTestData() {
    if (mode !== 'idle') return;                 // не мешаем идущему вращению

    if (settings.deck === 'players') {
      var names = TEST_PLAYERS.join('\n');
      try { localStorage.setItem(PLAYERS_KEY, names); } catch (e) {}
      input.value = names;
      renderRosterPreview();
      applyQuestions(true);
      toast('Тест: ' + TEST_PLAYERS.length + ' участников');
      return;
    }

    var qs = TEST_QUESTIONS.join('\n');
    var hid = TEST_HIDDEN.join('\n');

    // оба набора сохраняем сразу, иначе переключение режима затрёт чужой текст
    try {
      localStorage.setItem(STORAGE_KEY, qs);
      localStorage.setItem(HIDDEN_KEY, hid);
    } catch (e) {}

    input.value = qs;
    hiddenInput.value = hid;

    // свои загруженные картинки не трогаем: демо добавляем только в пустой набор
    var addedPics = 0;
    if (!qImages.length) {
      [1, 2].forEach(function (seed) {
        var d = demoImage(seed);
        d.id = 'demo' + seed;
        qImages.push(d);
        addedPics++;
      });
      saveImages();
    }

    renderImageStrip();
    applyQuestions(true);                        // пересобрать барабан, панель оставить открытой

    toast('Тест: ' + TEST_QUESTIONS.length + ' вопросов' +
      (addedPics ? ' и ' + addedPics + ' картинки' : ''));
  }

  // ---------- UI: картинки-вопросы ----------
  var pickImagesBtn = document.getElementById('pickImagesBtn');
  var clearImagesBtn = document.getElementById('clearImagesBtn');
  var imageFileEl = document.getElementById('imageFile');
  var imgStripEl = document.getElementById('imgStrip');
  var imgCountEl = document.getElementById('imgCount');

  function renderImageStrip() {
    if (!imgStripEl) return;
    imgCountEl.textContent = qImages.length
      ? qImages.length + ' / ' + IMG_LIMIT
      : 'нет';
    imgStripEl.hidden = !qImages.length;
    imgStripEl.innerHTML = '';

    qImages.forEach(function (rec) {
      var box = document.createElement('div');
      box.className = 'thumb';

      var pic = document.createElement('img');
      pic.src = rec.src;
      pic.alt = '';
      box.appendChild(pic);

      var del = document.createElement('button');
      del.type = 'button';
      del.textContent = '\u00d7';
      del.title = 'Убрать картинку';
      del.addEventListener('click', function () {
        qImages = qImages.filter(function (x) { return x.id !== rec.id; });
        delete imgEls[rec.id];
        delete blurCache[rec.id + '@' + canvas.width];
        saveImages();
        renderImageStrip();
        applyQuestions(true);
      });
      box.appendChild(del);

      imgStripEl.appendChild(box);
    });
  }

  function addImageFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;

    var room = IMG_LIMIT - qImages.length;
    if (room <= 0) { toast('Лимит: ' + IMG_LIMIT + ' картинок'); return; }

    var take = list.slice(0, room);
    var skipped = list.length - take.length;

    Promise.all(take.map(readImageFile)).then(function (recs) {
      recs.forEach(function (r) {
        r.id = 'im' + (++imgSeq) + '-' + Date.now().toString(36);
        qImages.push(r);
      });
      saveImages();
      renderImageStrip();
      applyQuestions(true);
      toast('Добавлено картинок: ' + recs.length + (skipped ? ' (остальные не влезли)' : ''));
    }).catch(function () {
      toast('Не удалось прочитать файл: нужен jpeg, png или webp');
    });
  }

  pickImagesBtn.addEventListener('click', function () { imageFileEl.click(); });

  imageFileEl.addEventListener('change', function () {
    addImageFiles(imageFileEl.files);
    imageFileEl.value = '';      // чтобы тот же файл можно было выбрать снова
  });

  clearImagesBtn.addEventListener('click', function () {
    if (!qImages.length) return;
    qImages = [];
    imgEls = {};
    blurCache = {};
    saveImages();
    renderImageStrip();
    applyQuestions(true);
  });

  testBtn.addEventListener('click', loadTestData);

  sheetBodyEl.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.prize-btn') : null;
    if (!b) return;
    togglePrize(b.getAttribute('data-n'));
  });

  // старые списки могли сохраниться со значком приза в строке — вычищаем его
  input.addEventListener('blur', function () {
    if (settings.deck !== 'players') return;
    var next = plainRoster(input.value);
    if (input.value === next) return;      // нечего чистить — не трогаем плашки
    input.value = next;
    renderRosterPreview();
  });

  input.addEventListener('input', function () {
    if (settings.deck !== 'players') return;
    renderRosterPreview();
  });

  sheetCloseBtn.addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });

  exportBtn.addEventListener('click', exportWinners);
  importBtn.addEventListener('click', function () { importFile.click(); });
  importFile.addEventListener('change', function () {
    if (importFile.files && importFile.files[0]) importWinners(importFile.files[0]);
    importFile.value = '';
  });
  resetWinsBtn.addEventListener('click', function () { resetWins(); toast('История побед сброшена'); });

  diceCountEl.addEventListener('input', function () {
    settings.diceCount = clamp(+diceCountEl.value, 1, 8);
    diceCountValEl.textContent = settings.diceCount;
    syncDiceRollLabel();
    saveSettings();
    if (settings.deck === 'dice') { updateControls(); resetDiceState(); }
  });

  diceFacesEl.addEventListener('input', function () {
    var i = clamp(Math.round(+diceFacesEl.value), 0, DICE_TYPES.length - 1);
    settings.diceFaces = DICE_TYPES[i];
    diceFacesValEl.textContent = diceName(settings.diceFaces);
    syncDiceRollLabel();
    saveSettings();
    if (settings.deck === 'dice') { updateControls(); resetDiceState(); showBig(); }
  });

  diceStageEl.addEventListener('click', function () { rollDice(); });

  // бросок запускается и тапом/свайпом по костям: экран костей — сам canvas, поэтому слушаем его
  if (diceCanvas) {
    diceCanvas.addEventListener('pointerdown', function (e) {
      if (settings.deck !== 'dice' || isScreen || panelIsOpen()) return;
      if (e.button !== undefined && e.button !== 0) return;
      if (!e.isPrimary) return;
      rollDice();
    });
  }

  dice3dBtn.addEventListener('click', function () {
    settings.dice3d = !settings.dice3d;
    saveSettings();
    syncSettingsUI();
    if (settings.deck === 'dice' && !diceState.rolling) renderDice();
  });
  rollFabEl.addEventListener('click', function () { rollDice(); });

  // применение настроек: кубики пересобираются, вопросы — перечитываются
  function applyDiceSettings() {
    saveSettings();
    resetDiceState();
    updateControls();
    showBig();
    broadcastState();
    toast('Настройки применены: ' + settings.diceCount + ' × ' + diceName(snapFaces(settings.diceFaces)));
    closePanel();          // «применить настройки» — панель уезжает
  }

  // ---------- UI ----------
  applyBtn.addEventListener('click', function () {
    if (settings.deck === 'dice') { applyDiceSettings(); return; }
    applyQuestions(false);
  });
  closeBtnEl.addEventListener('click', commitPending);
  modal.addEventListener('click', function (e) { if (e.target === modal) commitPending(); });
  window.addEventListener('resize', function () {
    fitCanvas(); render();
    if (settings.deck === 'dice' && !diceState.rolling) renderDice();
  }, { passive: true });

  if (channel) {
    channel.onmessage = function (ev) {
      var msg = ev.data;
      if (!msg) return;

      if (msg.type === 'request-state' && !isScreen) {
        broadcastState();
        return;
      }
      if (!isScreen || msg.type !== 'state') return;

      angle = msg.angle || 0;
      resultQuestion = msg.result || null;
      winnerLines = (msg.lines && msg.lines.length === 3) ? msg.lines : null;
      // imgId приходит всегда, src — только при смене картинки
      if (!msg.imgId) resultImage = null;
      else if (msg.img) resultImage = msg.img;
      lastCardMeta = msg.meta || '';
      slots = (msg.slots || []).map(function (kind) { return { kind: kind, text: '', cat: '', level: 0 }; });
      if (msg.palette && msg.palette.length === slots.length) {
        palette = msg.palette.slice();
        paletteDirty = false;
      }
      if (msg.theme) {
        var sig = JSON.stringify(msg.theme);
        if (sig !== lastThemeSig) { lastThemeSig = sig; theme = msg.theme; applyTheme(); }
      }
      if (typeof msg.left === 'number') slotsLeft = msg.left;
      if (typeof msg.total === 'number') totalSlots = msg.total;
      bigTimerLeft = (typeof msg.timer === 'number') ? msg.timer : null;
      settings.showClock = !!msg.clock;
      hudEl.textContent = hudText();
      if (typeof msg.winner === 'string') lastWinner = msg.winner;
      if (msg.deck === 'players' || msg.deck === 'questions' || msg.deck === 'dice') {
        settings.deck = msg.deck;
      }
      if (msg.dice && typeof msg.dice === 'object') {
        diceState = msg.dice;
        applyDeckClass();
        renderDice();
      }

      showBig();
      render();
    };
  }

  // ---------- старт ----------
  // ============================================================
  //  ПОЛНОЭКРАННЫЙ ПРОСМОТР КАРТИНКИ
  // ============================================================
  var imgFsEl = document.getElementById('imgFs');
  var imgFsPic = document.getElementById('imgFsPic');
  var imgFsClose = document.getElementById('imgFsClose');

  function openImgFull(src) {
    if (!imgFsEl || !src) return;
    imgFsPic.src = src;
    imgFsEl.classList.add('show');
    imgFsEl.setAttribute('aria-hidden', 'false');
    // есть настоящий полноэкранный режим — берём его, иначе остаётся слой поверх страницы
    if (imgFsEl.requestFullscreen) {
      try { imgFsEl.requestFullscreen().catch(function () {}); } catch (e) {}
    }
  }

  function closeImgFull() {
    if (!imgFsEl || !imgFsEl.classList.contains('show')) return;
    imgFsEl.classList.remove('show');
    imgFsEl.setAttribute('aria-hidden', 'true');
    if (document.fullscreenElement) {
      try { document.exitFullscreen().catch(function () {}); } catch (e) {}
    }
  }

  imgFsClose.addEventListener('click', closeImgFull);
  imgFsEl.addEventListener('click', function (e) { if (e.target === imgFsEl) closeImgFull(); });
  document.addEventListener('fullscreenchange', function () {
    if (!document.fullscreenElement && imgFsEl.classList.contains('show')) closeImgFull();
  });

  // ---------- часы ----------
  setInterval(function () {
    if (settings.showClock) hudEl.textContent = hudText();
  }, 1000);

  // ---------- отмена последнего выпавшего ----------
  var undoBtn = document.getElementById('undoBtn');
  var undoState = null, undoTimer = 0;

  function clearUndo() {
    undoState = null;
    if (undoBtn) undoBtn.hidden = true;
    clearTimeout(undoTimer);
  }

  function setUndo(slot, idx) {
    undoState = { slot: slot, idx: idx };
    undoBtn.hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(clearUndo, 15000);   // четверть минуты на то, чтобы передумать
  }

  undoBtn.addEventListener('click', function () {
    if (!undoState) return;
    var st = undoState;
    clearUndo();
    slots.splice(Math.min(st.idx, slots.length), 0, st.slot);
    var p = st.slot.text ? drawn.lastIndexOf(st.slot.text) : -1;
    if (p >= 0) drawn.splice(p, 1);
    saveDrawn();
    render();
  });

  // ---------- что уже выпало: переживает перезагрузку ----------
  var DRAWN_KEY = STORAGE_KEY + '-drawn';

  function saveDrawn() {
    try { localStorage.setItem(DRAWN_KEY, JSON.stringify(drawn.slice(-500))); } catch (e) {}
  }

  function loadDrawn() {
    try {
      var raw = localStorage.getItem(DRAWN_KEY);
      if (!raw) return;
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        drawn = arr.filter(function (x) { return typeof x === 'string' && x; });
      }
    } catch (e) {}
  }

  // ---------- пресеты оформления ----------
  var PRESETS = {
    classic: { bg: '#9d92e1', base: '#8338ec', a: '#ef476f', b: '#ffd166', range: 100, satSpread: 12, lightSpread: 9 },
    cappuccino: { bg: '#efe0cd', base: '#b07a52', a: '#d9a566', b: '#6f4e37', range: 0, satSpread: 10, lightSpread: 30, mode: 'linear' },
    newyear: { bg: '#0b3a2a', base: '#b3261e', a: '#ffffff', b: '#d62828', range: 0, satSpread: 0, lightSpread: 0, mode: 'two', ny: true },
    pastel:  { bg: '#efe9fb', base: '#b39ddb', a: '#f7a8b8', b: '#a8d8ea', range: 80,  satSpread: 16, lightSpread: 6 },
    stage:   { bg: '#14101f', base: '#5b4b8a', a: '#6c5ce7', b: '#00b894', range: 110, satSpread: 10, lightSpread: 6 }
  };
  var presetSel = document.getElementById('presetSel');

  function applyPreset(name) {
    var p = PRESETS[name];
    if (!p) return;
    theme.bg = p.bg; theme.base = p.base; theme.a = p.a; theme.b = p.b;
    theme.mode = p.mode || 'random'; theme.range = p.range;
    if (window.__nyHook) window.__nyHook(p);
    theme.satSpread = p.satSpread; theme.lightSpread = p.lightSpread;
    theme.saved = [];
    saveTheme();
    applyTheme();
    syncThemeUI();
    paletteDirty = true;
    render();
  }

  presetSel.addEventListener('change', function () { applyPreset(presetSel.value); });

  // ---------- плотность пикселей: рисуем по размеру экрана, а не в 900 ----------
  function fitCanvas() {
    var r = canvas.getBoundingClientRect();
    var d = Math.min(window.devicePixelRatio || 1, 2);
    var target = Math.round(Math.max(r.width, 320) * d);
    if (target > 2600) target = 2600;
    if (Math.abs(canvas.width - target) < 8) return;
    canvas.width = target;
    canvas.height = target;
  }

  // ---------- кадры: rAF крутится только при движении ----------
  var rafId = null;
  function needFrame() {
    if (rafId === null) rafId = requestAnimationFrame(frame);
  }

  // ---------- новые переключатели ----------
  var imgFsBtn = document.getElementById('imgFsBtn');
  var clockBtn = document.getElementById('clockBtn');

  function syncExtraUI() {
    imgFsBtn.textContent = settings.imageFullscreen ? 'вкл' : 'выкл';
    imgFsBtn.classList.toggle('on', !!settings.imageFullscreen);
    imgFsBtn.setAttribute('aria-pressed', settings.imageFullscreen ? 'true' : 'false');

    clockBtn.textContent = settings.showClock ? 'вкл' : 'выкл';
    clockBtn.classList.toggle('on', !!settings.showClock);
    clockBtn.setAttribute('aria-pressed', settings.showClock ? 'true' : 'false');
  }

  imgFsBtn.addEventListener('click', function () {
    settings.imageFullscreen = !settings.imageFullscreen;
    saveSettings();
    syncExtraUI();
  });

  clockBtn.addEventListener('click', function () {
    settings.showClock = !settings.showClock;
    saveSettings();
    syncExtraUI();
    hudEl.textContent = hudText();
    broadcastState();
  });

  // ============================================================
  //  СТРЕЛКА: всегда у края барабана
  // ============================================================
  var stageEl = document.querySelector('.stage');
  var pointerEl = document.querySelector('.pointer');

  function placePointer() {
    if (!stageEl || !pointerEl) return;
    var r = canvas.getBoundingClientRect();
    var st = stageEl.getBoundingClientRect();
    if (!r.width) return;
    var inset = r.width * (wheelPad(canvas.width) / (canvas.width || 1));   // колесо нарисовано с отступом wheelPad внутри канваса
    pointerEl.style.left = (r.left - st.left + r.width / 2) + 'px';
    // уголок стрелки заходит на колесо на 8 px
    pointerEl.style.top = (r.top - st.top + inset - 30 + 8) + 'px';
  }

  if (window.ResizeObserver) {
    try { new ResizeObserver(placePointer).observe(canvas); } catch (e) {}
  }
  window.addEventListener('resize', placePointer, { passive: true });
  window.addEventListener('orientationchange', function () { setTimeout(placePointer, 150); });
  placePointer();

  // ============================================================
  //  ЗАПИСЬ ВИДЕО: кручение барабана → файл
  // ============================================================
  var recBtn = document.getElementById('recBtn');
  var recDlP = document.getElementById('recDl');
  var recDelP = document.getElementById('recDelP');
  var recBarEl = document.getElementById('recBar');
  var recFab = document.getElementById('recFab');
  var recDel = document.getElementById('recDel');
  var recFmtEl = document.getElementById('recFmt');
  var recFmtNoteEl = document.getElementById('recFmtNote');
  var recMainBtn = document.getElementById('recMainBtn');   // запись на главном экране, под настройками
  var recRowEl = document.getElementById('recRow');         // строка «Видео» в настройках
  var recFmtRowEl = document.getElementById('recFmtRow');   // строка «Формат» в настройках
  var recCanvas = document.createElement('canvas');
  var recCtx = recCanvas.getContext('2d');
  var recStream = null, recRecorder = null, recChunks = [], recActive = false;
  var recRaf = 0, recMime = '';
  var recArmed = false;        // запись включена: стартует сама, как только тронут барабан
  var recStartedAt = 0;
  var recHold = 0;             // вращение придерживается, пока пишется «секунда до него»
  var recCardTimer = 0;
  var recPendingSpin = null;   // «Победитель»: спин, отложенный до конца публикации прошлого ролика
  var recCardAt = 0, recWasCard = false;
  var recGif = false, recFrames = [], recFrameAt = 0, recGifBusy = false;
  var recResult = { blob: null, url: '', name: '', mime: '' };

  var REC_W = 1280, REC_H = 720, REC_FPS = 30;
  var REC_PREROLL = 0;         // старт вращения сразу: статичного кадра в начале ролика нет
  var REC_AFTER = 2400;        // плашка в ролике: конфетти успевает опасть, кадр не замирает надолго
  var GIF_W = 480, GIF_H = 270, GIF_FPS = 12.5;

  // формат выбирается в панели: MP4 (если браузер умеет), WebM или GIF
  function pickRecMime(fmt) {
    if (!window.MediaRecorder) return '';
    // в MP4 звук кладём как Opus: с AAC не все браузеры умеют писать
    var mp4 = ['video/mp4;codecs=avc1, opus', 'video/mp4;codecs=avc1,opus', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
               'video/mp4;codecs=avc1.42E01E', 'video/mp4'];
    var webm = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    var list = fmt === 'webm' ? webm.concat(mp4) : mp4.concat(webm);
    for (var i = 0; i < list.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    }
    return '';
  }

  function recExt(mime) { return String(mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'; }

  function recName(ext) {
    return 'baraban-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.' + ext;
  }

  function syncRecFmt() {
    var fmt = settings.recFormat || 'mp4';
    if (recFmtEl) recFmtEl.value = fmt;
    if (!recFmtNoteEl) return;
    if (fmt === 'gif') { recFmtNoteEl.textContent = 'анимация ' + GIF_W + '×' + GIF_H; return; }
    var m = pickRecMime(fmt);
    var ok = m && m.indexOf(fmt) >= 0;
    recFmtNoteEl.textContent = !m ? 'запись не поддерживается' : ok ? fmt : 'браузер отдаст ' + recExt(m);
  }

  function cssVar(name, def) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || def;
    } catch (e) { return def; }
  }

  function recFont(px, weight) { return (weight || 700) + ' ' + Math.round(px) + 'px ' + FONT; }

  function recRoundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function recWrapLines(g, text, maxW) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (!cur || g.measureText(test).width <= maxW) cur = test;
      else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  var recImg = null;
  function recImageFor(rec) {
    if (!rec || !rec.src) return null;
    if (recImg && recImg.srcKey === rec.src) return recImg;
    var im = new Image();
    im.srcKey = rec.src;
    im.src = rec.src;
    recImg = im;
    return im;
  }

  // плашка результата теми же красками, что и карточка на экране
  function recDrawCard(g, W, H, ease) {
    var txt = cssVar('--txt', '#ffffff');
    var bg1 = cssVar('--bg1', '#3b2f77'), bg2 = cssVar('--bg2', '#4a3d85'), bg3 = cssVar('--bg3', '#2f2760'),
        bg4 = cssVar('--bg4', '#4a3d85'), bg5 = cssVar('--bg5', '#2c245c');
    var glow1 = cssVar('--glow1', '#6f5fc0'), glow2 = cssVar('--glow2', '#8d7bd6');

    var cw = Math.round(W * 0.56);
    var padX = Math.round(cw * 0.08);
    var innerW = cw - padX * 2;
    var padY = Math.round(H * 0.075);
    var sup = Math.round(H * 0.044);
    var win = !!(winnerLines && winnerLines.length === 3);

    var ns = 0, nameLh = 0, nlines = [], qs = 0, qlh = 0, qlines = [], chh = 0, imgBox = null;

    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    if (win) {
      ns = Math.round(H * 0.108);
      g.font = recFont(ns, 700);
      nlines = recWrapLines(g, winnerLines[1], innerW);
      while (ns > Math.round(H * 0.058) && nlines.length > 2) {
        ns -= 4;
        g.font = recFont(ns, 700);
        nlines = recWrapLines(g, winnerLines[1], innerW);
      }
      nameLh = Math.round(ns * 1.12);
      chh = padY * 0.95 + sup * 1.35 + nlines.length * nameLh + sup * 1.45 + padY * 0.9;
    } else if (resultImage) {
      var im = recImageFor(resultImage);
      var maxW = innerW, maxH = Math.round(H * 0.4);
      var iw = (im && im.naturalWidth) || resultImage.w || 4;
      var ih = (im && im.naturalHeight) || resultImage.h || 3;
      var k = Math.min(maxW / iw, maxH / ih);
      imgBox = { w: Math.round(iw * k), h: Math.round(ih * k), img: im };
      chh = padY + imgBox.h + padY;
    } else {
      qs = Math.round(H * 0.062);
      g.font = recFont(qs, 700);
      qlines = recWrapLines(g, resultQuestion || '', innerW);
      while (qs > Math.round(H * 0.03) && qlines.length > 5) {
        qs -= 2;
        g.font = recFont(qs, 700);
        qlines = recWrapLines(g, resultQuestion || '', innerW);
      }
      qlh = Math.round(qs * 1.22);
      chh = padY + Math.max(1, qlines.length) * qlh + padY;
    }

    var scale = 0.9 + 0.1 * ease;
    g.translate(W / 2, H / 2);
    g.scale(scale, scale);
    g.globalAlpha = ease;
    var x = -cw / 2, y = -chh / 2, rad = 34;

    // тень
    g.save();
    g.shadowColor = 'rgba(18, 10, 54, 0.55)';
    g.shadowBlur = 64;
    g.shadowOffsetY = 26;
    recRoundRect(g, x, y, cw, chh, rad);
    g.fillStyle = bg3;
    g.fill();
    g.restore();

    // заливка карточки: тот же градиент, что у .card
    g.save();
    recRoundRect(g, x, y, cw, chh, rad);
    g.clip();
    var lg = g.createLinearGradient(x, y, x + cw, y + chh);
    lg.addColorStop(0, bg1); lg.addColorStop(0.3, bg2); lg.addColorStop(0.5, bg3);
    lg.addColorStop(0.74, bg4); lg.addColorStop(1, bg5);
    g.fillStyle = lg;
    g.fillRect(x, y, cw, chh);

    var r1 = g.createRadialGradient(x + cw * 0.08, y, 0, x + cw * 0.08, y, cw * 1.25);
    r1.addColorStop(0, glow1);
    r1.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r1;
    g.fillRect(x, y, cw, chh);
    var r2 = g.createRadialGradient(x + cw, y + chh, 0, x + cw, y + chh, cw * 1.15);
    r2.addColorStop(0, glow2);
    r2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r2;
    g.fillRect(x, y, cw, chh);

    g.save();
    g.translate(x + cw * 0.34, y + chh / 2);
    g.rotate(0.2);
    var shg = g.createLinearGradient(-cw * 0.16, 0, cw * 0.16, 0);
    shg.addColorStop(0, 'rgba(255,255,255,0)');
    shg.addColorStop(0.5, 'rgba(255,255,255,0.13)');
    shg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shg;
    g.fillRect(-cw * 0.16, -chh, cw * 0.32, chh * 2);
    g.restore();
    g.restore();

    // ободок
    recRoundRect(g, x + 1, y + 1, cw - 2, chh - 2, rad - 1);
    g.strokeStyle = 'rgba(255,255,255,0.32)';
    g.lineWidth = 2;
    g.stroke();

    g.fillStyle = txt;

    if (win) {
      var yy = y + padY * 0.72 + sup * 0.55;
      g.globalAlpha = ease * 0.95;
      g.font = recFont(sup, 400);
      g.fillText(winnerLines[0], 0, yy);
      yy += sup * 0.8;

      g.globalAlpha = ease;
      g.font = recFont(ns, 700);
      for (var i = 0; i < nlines.length; i++) {
        var t = nlines[i] + (i === nlines.length - 1 ? ',' : '');
        g.fillText(t, 0, yy + nameLh * 0.5);
        yy += nameLh;
      }

      g.globalAlpha = ease * 0.95;
      g.font = recFont(sup, 400);
      g.fillText(winnerLines[2], 0, yy + sup * 0.75);
    } else if (imgBox) {
      if (imgBox.img && imgBox.img.complete) {
        recRoundRect(g, -imgBox.w / 2, -imgBox.h / 2, imgBox.w, imgBox.h, 18);
        g.save();
        g.clip();
        g.drawImage(imgBox.img, -imgBox.w / 2, -imgBox.h / 2, imgBox.w, imgBox.h);
        g.restore();
      }
    } else {
      g.font = recFont(qs, 700);
      var total = qlines.length * qlh;
      var qy = -total / 2 + qlh / 2;
      for (var j = 0; j < qlines.length; j++) {
        g.fillText(qlines[j], 0, qy);
        qy += qlh;
      }
    }
    g.restore();
  }

  // ------------------------------------------------------------
  //  кадр записи: фон, барабан с 3D-телом или кости, плашка, конфетти
  // ------------------------------------------------------------
  // слой-канвас со страницы (новогодний фон, снежинки) в координатах экрана
  function recLayer(g, sel, sw, sh) {
    var c = document.querySelector(sel);
    if (!c || !c.width || !c.height) return;
    try { g.drawImage(c, 0, 0, sw, sh); } catch (e) {}
  }

  // зерно: тот же шум, что у .grain на странице (mix-blend-mode: overlay, 12%)
  var recGrainCv = null;
  function recGrain(g, sw, sh) {
    if (!recGrainCv) {
      recGrainCv = document.createElement('canvas');
      recGrainCv.width = recGrainCv.height = 120;
      var cg = recGrainCv.getContext('2d');
      var id = cg.createImageData(120, 120), d = id.data, i, v;
      for (i = 0; i < d.length; i += 4) {
        v = 128 + (Math.random() * 2 - 1) * 46;
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
      }
      cg.putImageData(id, 0, 0);
    }
    g.save();
    g.globalAlpha = 0.12;
    g.globalCompositeOperation = 'overlay';
    g.fillStyle = g.createPattern(recGrainCv, 'repeat');
    g.fillRect(0, 0, sw, sh);
    g.restore();
  }

  function recPaint() {
    var g = recCtx, W = REC_W, H = REC_H;
    var bg1 = cssVar('--bg1', '#3b2f77'), bg2 = cssVar('--bg2', '#4a3d85'), bg3 = cssVar('--bg3', '#2f2760'),
        bg4 = cssVar('--bg4', '#4a3d85'), bg5 = cssVar('--bg5', '#2c245c');
    var glow1 = cssVar('--glow1', '#6f5fc0'), glow2 = cssVar('--glow2', '#8d7bd6');

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = bg3;
    g.fillRect(0, 0, W, H);
    var bgg = g.createLinearGradient(0, 0, W, H);
    bgg.addColorStop(0, bg1); bgg.addColorStop(0.3, bg2); bgg.addColorStop(0.5, bg3);
    bgg.addColorStop(0.74, bg4); bgg.addColorStop(1, bg5);
    g.fillStyle = bgg;
    g.fillRect(0, 0, W, H);
    var r1 = g.createRadialGradient(W * 0.08, 0, 0, W * 0.08, 0, W * 0.8);
    r1.addColorStop(0, glow1); r1.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r1; g.fillRect(0, 0, W, H);
    var r2 = g.createRadialGradient(W, H, 0, W, H, W * 0.8);
    r2.addColorStop(0, glow2); r2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r2; g.fillRect(0, 0, W, H);

    // новогодний фон тянем на весь кадр с обрезкой — иначе по краям остаются полосы
    var nyc = document.querySelector('.ny-bg');
    if (nyc && nyc.width && nyc.height) {
      var sw0 = window.innerWidth || W, sh0 = window.innerHeight || H;
      var kc = Math.max(W / sw0, H / sh0);
      var cw = sw0 * kc, ch = sh0 * kc;
      try { g.drawImage(nyc, (W - cw) / 2, (H - ch) / 2, cw, ch); } catch (e) {}
    }

    // дальше рисуем в координатах экрана: кадр — это экран, вписанный в 1280×720.
    // так в ролик попадает всё оформление: новогодний фон, снег, зерно, стрелка, конфетти
    var sw = window.innerWidth || W, sh = window.innerHeight || H;
    var k = Math.min(W / sw, H / sh);
    var ox = (W - sw * k) / 2, oy = (H - sh * k) / 2;
    g.save();
    g.setTransform(k, 0, 0, k, ox, oy);

    recLayer(g, '.ny-bg', sw, sh);          // ёлки и гирлянды (если включён «Новый год»)
    recLayer(g, '.snow-back', sw, sh);      // дальние снежинки — за барабаном

    // барабан ровно там же, где он на экране
    var rect = canvas.getBoundingClientRect();
    if (canvas.width && rect.width > 4) g.drawImage(canvas, rect.left, rect.top, rect.width, rect.height);

    // стрелка над барабаном
    var CW = canvas.width || 1;
    var topY = rect.top + rect.height / 2 - (CW / 2 - wheelPad(CW)) * (rect.width / CW);
    var triH = Math.max(22, Math.round(sh * 0.055)), triW = Math.round(triH * 1.15);
    var tcx = rect.left + rect.width / 2;
    g.save();
    g.beginPath();
    g.moveTo(tcx - triW / 2, topY - triH + 3);
    g.lineTo(tcx + triW / 2, topY - triH + 3);
    g.lineTo(tcx, topY + 3);
    g.closePath();
    var tgrad = g.createLinearGradient(0, topY - triH, 0, topY);
    tgrad.addColorStop(0, '#ffffff');
    tgrad.addColorStop(1, '#d6cfec');
    g.fillStyle = tgrad;
    g.shadowColor = 'rgba(20, 12, 60, 0.5)';
    g.shadowBlur = 10;
    g.shadowOffsetY = 4;
    g.fill();
    g.restore();

    recLayer(g, '.snow-front', sw, sh);     // ближние снежинки — поверх барабана

    // конфетти
    if (confettiCanvas && confettiCanvas.width && confettiCanvas.height) {
      try { g.drawImage(confettiCanvas, 0, 0, sw, sh); } catch (e) {}
    }

    recGrain(g, sw, sh);                    // зерно
    g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0);

    // плашка результата — в координатах кадра
    var cardOn = modal.classList.contains('show');
    if (cardOn && !recWasCard) recCardAt = performance.now();
    recWasCard = cardOn;
    if (cardOn && recCardAt) {
      var t = clamp((performance.now() - recCardAt) / 320, 0, 1);
      var ease = 1 - Math.pow(1 - t, 3);
      g.fillStyle = 'rgba(20, 12, 44,' + (0.55 * ease).toFixed(3) + ')';
      g.fillRect(0, 0, W, H);
      recDrawCard(g, W, H, ease);
    }
  }

  function recLoop() {
    if (!recActive) return;
    recPaint();
    if (recGif) recGifCapture(false);
    recRaf = requestAnimationFrame(recLoop);
  }

  // ---------- GIF: кадры в палитру и LZW ----------
  var GIF_PALETTE = (function () {
    var p = [], r, gg, b;
    for (r = 0; r < 6; r++) for (gg = 0; gg < 6; gg++) for (b = 0; b < 6; b++) p.push(r * 51, gg * 51, b * 51);
    while (p.length < 768) p.push(0);
    return p;
  })();
  var GIF_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  var recGifCanvas = null, recGifCtx = null;

  function recGifCapture(force) {
    var now = performance.now();
    if (!force && now - recFrameAt < 1000 / GIF_FPS) return;
    recFrameAt = now;
    if (!recGifCanvas) {
      recGifCanvas = document.createElement('canvas');
      recGifCanvas.width = GIF_W;
      recGifCanvas.height = GIF_H;
      recGifCtx = recGifCanvas.getContext('2d', { willReadFrequently: true });
    }
    recGifCtx.drawImage(recCanvas, 0, 0, GIF_W, GIF_H);
    var d = recGifCtx.getImageData(0, 0, GIF_W, GIF_H).data;
    var idx = new Uint8Array(GIF_W * GIF_H), i, p, x, y, n, dd;
    for (y = 0, i = 0, p = 0; y < GIF_H; y++) {
      for (x = 0; x < GIF_W; x++, i++, p += 4) {
        dd = (GIF_BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
        n = clamp(Math.round(d[p] / 51 + dd), 0, 5) * 36 +
            clamp(Math.round(d[p + 1] / 51 + dd), 0, 5) * 6 +
            clamp(Math.round(d[p + 2] / 51 + dd), 0, 5);
        idx[i] = n;
      }
    }
    recFrames.push(idx);
    if (recFrames.length > 400) recFrames.shift();
  }

  function gifLzw(indices, minBits) {
    var clearCode = 1 << minBits, eoi = clearCode + 1;
    var out = [], cur = 0, curBits = 0;
    var dict = new Map(), next = eoi + 1, size = minBits + 1, i;
    function emit(code) {
      cur |= code << curBits;
      curBits += size;
      while (curBits >= 8) { out.push(cur & 255); cur >>>= 8; curBits -= 8; }
      // код длиннее становится на шаг позже, чем пополняется словарь — так ждёт декодер
      if (next >= (1 << size) && size < 12) size++;
    }
    emit(clearCode);
    var prefix = indices[0];
    for (i = 1; i < indices.length; i++) {
      var c = indices[i], key = prefix * 256 + c, got = dict.get(key);
      if (got !== undefined) { prefix = got; continue; }
      emit(prefix);
      if (next < 4096) {
        dict.set(key, next++);
      } else {
        emit(clearCode);
        dict.clear();
        next = eoi + 1;
        size = minBits + 1;
      }
      prefix = c;
    }
    emit(prefix);
    emit(eoi);
    if (curBits > 0) out.push(cur & 255);

    var res = [minBits], p, j, chunk;
    for (p = 0; p < out.length; p += 255) {
      chunk = out.slice(p, p + 255);
      res.push(chunk.length);
      for (j = 0; j < chunk.length; j++) res.push(chunk[j]);
    }
    res.push(0);                   // конец блока
    return res;
  }

  function gifEncode(frames, w, h, delayCs) {
    var out = [], i, f;
    function push(str) { for (var k = 0; k < str.length; k++) out.push(str.charCodeAt(k) & 255); }
    function u16(v) { out.push(v & 255, (v >> 8) & 255); }
    push('GIF89a');
    u16(w); u16(h);
    out.push(0xF7, 0, 0);                               // общая палитра 256 цветов
    for (i = 0; i < 768; i++) out.push(GIF_PALETTE[i]);
    out.push(0x21, 0xFF, 0x0B); push('NETSCAPE2.0');    // зацикливание
    out.push(3, 1); u16(0); out.push(0);
    for (f = 0; f < frames.length; f++) {
      out.push(0x21, 0xF9, 4, 0, delayCs & 255, (delayCs >> 8) & 255, 0, 0);
      out.push(0x2C); u16(0); u16(0); u16(w); u16(h); out.push(0);
      var data = gifLzw(frames[f], 8);
      for (i = 0; i < data.length; i++) out.push(data[i]);
    }
    out.push(0x3B);
    return new Uint8Array(out);
  }

  function recGifBuild() {
    var frames = recFrames;
    recFrames = [];
    recGif = false;
    recGifBusy = false;
    if (!frames.length) {                   // запись удалили, пока GIF собирался
      recSetBtn('записать', false);
      return;
    }
    try {
      var blob = new Blob([gifEncode(frames, GIF_W, GIF_H, Math.round(100 / GIF_FPS))], { type: 'image/gif' });
      recPublish(blob, recName('gif'), 'image/gif');
    } catch (e) {
      toast('Не удалось собрать GIF');
      recSetBtn('записать', false);
    }
  }

  // ---------- где лежит готовый ролик ----------
  // пока не скачан, он живёт в памяти страницы; последний ролик копируется в IndexedDB,
  // поэтому после перезагрузки «скачать» и «удалить» остаются рабочими
  var REC_DB = 'wheel-rec-v1';

  function recDbOpen(cb) {
    if (!window.indexedDB) { cb(null); return; }
    try {
      var rq = indexedDB.open(REC_DB, 1);
      rq.onupgradeneeded = function () { try { rq.result.createObjectStore('clips'); } catch (e) {} };
      rq.onsuccess = function () { cb(rq.result); };
      rq.onerror = function () { cb(null); };
    } catch (e) { cb(null); }
  }
  function recDbPut(blob, name, mime) {
    recDbOpen(function (db) {
      if (!db) return;
      try {
        var tx = db.transaction('clips', 'readwrite');
        tx.objectStore('clips').put({ blob: blob, name: name, mime: mime }, 'last');
        tx.oncomplete = function () { try { db.close(); } catch (e) {} };
        tx.onerror = function () { try { db.close(); } catch (e) {} };
      } catch (e) {}
    });
  }
  function recDbDel() {
    recDbOpen(function (db) {
      if (!db) return;
      try {
        var tx = db.transaction('clips', 'readwrite');
        tx.objectStore('clips').delete('last');
        tx.oncomplete = function () { try { db.close(); } catch (e) {} };
        tx.onerror = function () { try { db.close(); } catch (e) {} };
      } catch (e) {}
    });
  }
  function recDbRestore() {
    recDbOpen(function (db) {
      if (!db) return;
      try {
        var rq = db.transaction('clips', 'readonly').objectStore('clips').get('last');
        rq.onsuccess = function () {
          var o = rq.result;
          if (o && o.blob && !recActive && !recResult.blob) {
            recResult = { blob: o.blob, url: URL.createObjectURL(o.blob), name: o.name || 'baraban', mime: o.mime || o.blob.type || '' };
            recBarEl.hidden = false;
            recDlP.hidden = false;
            recDelP.hidden = false;
          }
          try { db.close(); } catch (e) {}
        };
      } catch (e) {}
    });
  }

  function recHideResult() {
    recBarEl.hidden = true;
    recDlP.hidden = true;
    recDelP.hidden = true;
  }

  function recPublish(blob, name, mime) {
    recActive = false;
    recArmed = false;
    if (recCardTimer) { clearTimeout(recCardTimer); recCardTimer = 0; }
    recSetBtn('записать', false);
    if (recResult.url) { try { URL.revokeObjectURL(recResult.url); } catch (e) {} }
    recResult = { blob: blob, url: URL.createObjectURL(blob), name: name, mime: mime };
    recBarEl.hidden = false;
    recDlP.hidden = false;
    recDelP.hidden = false;
    recDbPut(blob, name, mime);
    toast('Готово: «скачать» или «удалить»');
    if (recPendingSpin) {          // прошлый ролик дописан — теперь крутим и записываем новый
      var ps = recPendingSpin;
      recPendingSpin = null;
      beginSpin(ps.dir, ps.power);
    }
  }

  function recClearResult() {
    if (recResult.url) { try { URL.revokeObjectURL(recResult.url); } catch (e) {} }
    recResult = { blob: null, url: '', name: '', mime: '' };
    recHideResult();
    recDbDel();
  }

  function startRec() {
    if (settings.deck === 'dice') return;   // у кубиков видеозаписи нет
    if (recActive || recGifBusy) return;
    var fmt = settings.recFormat || 'mp4';
    recGif = fmt === 'gif';
    recMime = '';
    if (!recGif) {
      recMime = pickRecMime(fmt);
      if (!recMime || !recCanvas.captureStream) { toast('Браузер не умеет записывать видео'); return; }
    }
    recCanvas.width = REC_W;
    recCanvas.height = REC_H;
    recChunks = [];
    recFrames = [];
    recFrameAt = 0;
    recActive = true;
    recStartedAt = performance.now();
    recCardAt = 0;
    recWasCard = false;
    audioCtx();                          // звук пойдёт и в дорожку записи
    recPaint();
    recRaf = requestAnimationFrame(recLoop);

    if (!recGif) {
      try {
        var vStream = recCanvas.captureStream(REC_FPS);
        var at = (recAudioDest && recAudioDest.stream && recAudioDest.stream.getAudioTracks)
          ? recAudioDest.stream.getAudioTracks() : [];
        if (at && at.length) { try { vStream.addTrack(at[0]); } catch (e1) {} }
        recStream = vStream;
        recRecorder = new MediaRecorder(recStream, {
          mimeType: recMime,
          videoBitsPerSecond: 6000000,
          audioBitsPerSecond: 128000
        });
      } catch (e) {
        recActive = false;
        cancelAnimationFrame(recRaf);
        toast('Не удалось начать запись');
        return;
      }
      recRecorder.ondataavailable = function (ev) { if (ev.data && ev.data.size) recChunks.push(ev.data); };
      recRecorder.onstop = function () {
        var mime = recMime, blob = new Blob(recChunks, { type: mime });
        recChunks = [];
        recRecorder = null;
        recStream = null;
        recPublish(blob, recName(recExt(mime)), mime);
      };
      recRecorder.start();
    }

    recHideResult();
    recSetBtn('стоп', true);
    toast(recGif ? 'Идёт запись GIF — крутите барабан' : 'Идёт запись — крутите барабан');
  }

  // последний кадр рисуется до остановки: в ролике остаётся именно то, что на экране
  function stopRec() {
    if (recCardTimer) { clearTimeout(recCardTimer); recCardTimer = 0; }
    if (!recActive) return;
    recActive = false;
    cancelAnimationFrame(recRaf);
    if (recCardAt) recCardAt = performance.now() - 400;   // последний кадр — плашка уже целиком
    recPaint();
    if (recGif) {
      recGifCapture(true);
      recGifBusy = true;
      recSetBtn('записать', false);
      toast('Собираю GIF…');
      setTimeout(recGifBuild, 40);
      return;
    }
    try {
      var vt = recStream && recStream.getVideoTracks ? recStream.getVideoTracks()[0] : null;
      if (vt && vt.requestFrame) vt.requestFrame();
    } catch (e) {}
    var r = recRecorder;
    setTimeout(function () { if (r) { try { r.stop(); } catch (e) {} } }, 80);
  }

  // плашка показалась: пишем ещё пять секунд и останавливаемся (последний кадр — плашка)
  function recOnCard() {
    if (!recActive) return;
    if (recCardTimer) clearTimeout(recCardTimer);
    recCardTimer = setTimeout(function () {
      recCardTimer = 0;
      stopRec();
    }, REC_AFTER);
  }

  // вращение стартует только когда записан хотя бы секундный запас до него
  function spinWhenRecReady(dir, power) {
    var wait = recActive ? Math.max(0, REC_PREROLL - (performance.now() - recStartedAt)) : 0;
    if (wait > 15) {
      recHold = setTimeout(function () { recHold = 0; beginSpin(dir, power); }, wait);
    } else {
      beginSpin(dir, power);
    }
  }

  // ---------- запись видео: кнопка на главном экране и в настройках ----------
  function recSetBtn(label, on) {
    if (!recMainBtn) return;
    recMainBtn.classList.toggle('on', !!on);                 // идёт запись: круг красный + REC
    recMainBtn.classList.toggle('armed', !on && !!recArmed); // включено, ждём первого касания
    recMainBtn.setAttribute('aria-label', on ? 'Остановить запись' : 'Записать видео');
    recMainBtn.setAttribute('title', on ? 'Остановить запись' : 'Записать видео');
  }

  // у кубиков видеозаписи нет: кнопки записи прячутся, начатая запись снимается
  function syncRecUI() {
    var dice = settings.deck === 'dice';
    if (dice) {
      if (recActive) stopRec();
      if (recGifBusy) { recGifBusy = false; recFrames = []; }
      if (recArmed) { recArmed = false; recSetBtn('записать', false); }
      recHideResult();
    }
    if (recBtn) {                                    // в меню — обычная кнопка-переключатель автозаписи
      recBtn.textContent = settings.recAuto ? 'автозапись: вкл' : 'автозапись: выкл';
      recBtn.classList.toggle('on', !!settings.recAuto);
      recBtn.setAttribute('aria-pressed', settings.recAuto ? 'true' : 'false');
    }
    // круглая кнопка на главном экране нужна, только когда автозапись выключена
    if (recMainBtn) recMainBtn.hidden = dice || isScreen || !!settings.recAuto;
    if (recRowEl) recRowEl.hidden = dice;
    if (recFmtRowEl) recFmtRowEl.hidden = dice;
  }

  function recToggle() {
    if (settings.deck === 'dice') { toast('Видеозапись есть только у барабана'); return; }
    if (recGifBusy) { toast('GIF ещё собирается'); return; }
    if (recActive) { stopRec(); return; }
    recArmed = !recArmed;
    recSetBtn(recArmed ? 'armed' : 'idle', false);
    toast(recArmed ? 'Запись включена: начнётся с первого касания' : 'Запись отключена');
  }

  // кнопка в меню: включить / отключить автоматическую запись
  function recAutoToggle() {
    if (settings.deck === 'dice') { toast('Видеозапись есть только у барабана'); return; }
    settings.recAuto = !settings.recAuto;
    if (settings.recAuto) { recArmed = false; recSetBtn('записать', false); }
    saveSettings();
    syncRecUI();
    toast(settings.recAuto
      ? 'Автозапись включена: запись начнётся сама при вращении барабана'
      : 'Автозапись отключена: записывайте круглой кнопкой на главном экране');
  }

  function downloadRec() {
    if (!recResult.url) return;
    var a = document.createElement('a');
    a.href = recResult.url;
    a.download = recResult.name || ('baraban.' + recExt(recResult.mime));
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function recDelete() {
    if (recActive) stopRec();
    recGifBusy = false;
    recFrames = [];
    recClearResult();
    toast('Запись удалена');
  }

  if (recBtn) recBtn.addEventListener('click', recAutoToggle);
  if (recMainBtn) recMainBtn.addEventListener('click', recToggle);
  if (recDlP) recDlP.addEventListener('click', downloadRec);
  if (recFab) recFab.addEventListener('click', downloadRec);
  if (recDel) recDel.addEventListener('click', recDelete);
  if (recDelP) recDelP.addEventListener('click', recDelete);
  if (recFmtEl) recFmtEl.addEventListener('change', function () {
    settings.recFormat = recFmtEl.value;
    saveSettings();
    syncRecFmt();
  });
  syncRecFmt();
  recDbRestore();

  if (isScreen) {
    document.body.classList.add('screen');
    resultBig.textContent = '';
    if (channel) channel.postMessage({ type: 'request-state' });
  }

  loadSettings();
  syncRecFmt();
  loadTheme();
  loadWins();
  loadImages();
  loadDrawn();
  applyTheme();
  syncThemeUI();
  syncSettingsUI();
  syncExtraUI();

  try {
    input.value = localStorage.getItem(deckTextKey()) || '';
    hiddenInput.value = localStorage.getItem(HIDDEN_KEY) || '';
  } catch (e) {}

  pruneDrawn();   // только теперь список вопросов известен

  if (settings.deck === 'dice') {
    roster = [];
    slots = [];
    totalSlots = 0;
  } else if (settings.deck === 'players') {
    roster = dedupeNames(parseNames(input.value).map(function (p) { return p.text; }));
    slots = playersSlots();
    totalSlots = roster.length;
  } else {
    roster = [];
    slots = buildSlots(visibleQuestions(), parseQuestions(hiddenInput.value));
    totalSlots = slots.length + drawn.length;
  }

  // одно и то же имя в разном порядке слов сводится в одну запись
  canonicalizeNames(roster);
  if (settings.deck === 'players') saveWins();   // склеенная история сохраняется
  if (settings.deck === 'players' && roster.length) {
    var canonRoster = dedupeNames(roster.map(canonName));
    roster = canonRoster;
    if (canonRoster.join('\n') !== plainRoster(input.value)) {
      input.value = canonRoster.join('\n');
      try { localStorage.setItem(PLAYERS_KEY, input.value); } catch (e) {}
      slots = playersSlots();
      totalSlots = roster.length;
    }
  }
  syncPlayerList();
  renderRosterPreview();     // список подставлен уже после первого syncSettingsUI
  applyDeckClass();
  if (settings.deck === 'dice') resetDiceState(); else renderDice();
  fitCanvas();
  render();
  placePointer();
  setTimeout(placePointer, 250);

  if (totalSlots === 0 && settings.deck !== 'dice' && !isScreen) openPanel(); else closePanel();

  needFrame();
})();
