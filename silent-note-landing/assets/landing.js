/* Velnot landing — "Graphite instrument" runtime.
   2D instrument deck (hero fallback when WebGL is unavailable), transcript sheet stack, scroll depth,
   language-aware device labels, AI-in-mono headline marks. All motion runs on Spring.createSpringSystem
   (fixed 1/120 s step). The hero preview never touches a microphone: its meters are driven by a seeded
   synthetic speech signal (said so in the caption under the device). hero3d.min.js reuses VN.* from here. */
(function () {
  'use strict';
  var Spring = window.Spring;
  var createSpringSystem = Spring.createSpringSystem, SPRING_UI = Spring.SPRING_UI, SPRING_SOFT = Spring.SPRING_SOFT;
  var params = new URLSearchParams(location.search);
  var RM = Spring.prefersReducedMotion();
  if (RM) document.documentElement.classList.add('rm');

  /* Motion values: VU 90/14 + envelope (12 ms attack, 550 ms release), record key 170/12, UI 170/18. */
  var M = { NEEDLE: { stiffness: 90, damping: 14 }, PRESS: { stiffness: 170, damping: 12 }, ATTACK: 0.012, RELEASE: 0.55, BAR_RELEASE: 0.16, PEAK_HOLD: 0.9 };

  /* ---------- device labels (engraved): Turkish for tr, English everywhere else ---------- */
  var LABELS = {
    tr: { input: 'GİRİŞ', rec: 'KAYIT', stop: 'DURDUR · ÖZETLE', ident: 'Toplantı kaydedici', sys: 'SİS', mic: 'MİK', sum: 'ÖZET',
      ready: 'HAZIR  ·  SİSTEM + MİK', recording: 'KAYIT  ·  ', proc: 'İŞLENİYOR ', done: 'ÖZET HAZIR  ·  3 KONUŞMACI',
      src: ['SİSTEM', 'MİK', 'İKİSİ'], srcFull: ['SİSTEM', 'MİK', 'SİSTEM + MİK'], bayLcd: 'Süre · seviye', bayVu: 'Giriş · VU', bayWave: 'Dalga · son 8 sn',
      source: 'Kaynak', recLbl: 'Kayıt', after: 'Bitince', stopBtn: 'DURDUR & ÖZETLE', recAria: 'Önizlemede kaydı başlat', recOn: 'Önizleme kaydı sürüyor', sr: 'Önizlemede kaydı başlat veya durdur' },
    en: { input: 'INPUT', rec: 'RECORD', stop: 'STOP · SUMMARIZE', ident: 'Meeting recorder', sys: 'SYS', mic: 'MIC', sum: 'SUM',
      ready: 'READY  ·  SYSTEM + MIC', recording: 'REC  ·  ', proc: 'PROCESSING ', done: 'SUMMARY READY  ·  3 SPEAKERS',
      src: ['SYSTEM', 'MIC', 'BOTH'], srcFull: ['SYSTEM', 'MIC', 'SYSTEM + MIC'], bayLcd: 'Time · level', bayVu: 'Input · VU', bayWave: 'Wave · last 8 s',
      source: 'Source', recLbl: 'Record', after: 'When done', stopBtn: 'STOP & SUMMARIZE', recAria: 'Start the preview recording', recOn: 'Preview is recording', sr: 'Start or stop the preview recording' }
  };
  function lang() { return (document.documentElement.getAttribute('lang') || 'en').slice(0, 2); }
  function L() { return LABELS[lang()] || LABELS.en; }

  /* ---------- seeded synthetic speech (preview only) ---------- */
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function Speech(seed) {
    var r = rng(seed), R = function (a, b) { return a + (b - a) * r(); };
    var ph = 0, dur = 0.4, kind = 'pause', amp = 0, floor = 0.02, syl = 0, words = 0, wordAmp = 0.8, phraseAmp = 0.8;
    function nextSegment() {
      ph = 0;
      if (kind === 'syl' && syl > 0) { syl--; dur = R(0.085, 0.21); amp = wordAmp * R(0.62, 1); return; }
      if (kind === 'syl' && words > 0) { words--; kind = 'gap'; dur = R(0.04, 0.15); floor = 0.07 * phraseAmp; return; }
      if (kind === 'gap') { kind = 'syl'; syl = Math.floor(R(1, 4.9)); wordAmp = phraseAmp * R(0.72, 1.06); dur = R(0.085, 0.21); amp = wordAmp; return; }
      if (kind === 'syl') { kind = 'pause'; dur = R(0.3, 0.95); floor = 0.018; return; }
      kind = 'syl'; words = Math.floor(R(4, 12)); phraseAmp = R(0.5, 0.98); syl = Math.floor(R(1, 4.9));
      wordAmp = phraseAmp * R(0.75, 1.05); dur = R(0.085, 0.21); amp = wordAmp;
    }
    return { next: function (dt) {
      ph += dt; if (ph >= dur) nextSegment();
      var n = (r() - 0.5) * 0.05;
      if (kind === 'syl') return Math.max(0, amp * (0.22 + 0.78 * Math.pow(Math.sin(Math.PI * Math.min(1, ph / dur)), 0.6)) + n);
      return Math.max(0, floor + n * 0.4);
    } };
  }
  /* VU ballistics: envelope follower (fast attack, slow release); the needle spring adds the needle's mass. */
  function Ballistics() {
    var env = 0;
    return { step: function (lvl, dt) { env += (lvl - env) * (1 - Math.exp(-dt / (lvl > env ? M.ATTACK : M.RELEASE))); return env; }, reset: function () { env = 0; } };
  }
  var VU_SPAN = 47;
  var posOf = function (db) { return Math.pow(10, db / 20) / 1.4125; };
  var angOf = function (pos) { return -VU_SPAN + 2 * VU_SPAN * pos; };
  var fmtTime = function (T) { return [Math.floor(T / 3600), Math.floor(T / 60) % 60, T % 60].map(function (n) { return String(n).padStart(2, '0'); }).join(':'); };

  /* ---------- VU face (SVG) ---------- */
  var PIV = [150, 214];
  function polar(r, a) { var t = a * Math.PI / 180; return [PIV[0] + r * Math.sin(t), PIV[1] - r * Math.cos(t)]; }
  function arc(r, a1, a2) { var p = polar(r, a1), q = polar(r, a2); return 'M' + p[0].toFixed(2) + ',' + p[1].toFixed(2) + ' A' + r + ',' + r + ' 0 0 1 ' + q[0].toFixed(2) + ',' + q[1].toFixed(2); }
  function vuSVG() {
    var marks = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
    var s = '<svg class="vu" viewBox="0 0 300 170" aria-hidden="true">';
    s += '<path class="scale" d="' + arc(150, -VU_SPAN, VU_SPAN) + '" stroke-width=".8" opacity=".7"/>';
    s += '<path class="red" d="' + arc(155, angOf(posOf(0)), VU_SPAN) + '" stroke-width="4" fill="none"/>';
    for (var db = -10; db <= 3.001; db += (db < -7 ? 1 : 0.5)) {
      if (marks.indexOf(db) >= 0) continue;
      var a = angOf(posOf(db)), p1 = polar(150, a), p2 = polar(155, a);
      s += '<line class="scale' + (db > 0 ? ' red' : '') + '" x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '" stroke-width=".7" opacity=".7"/>';
    }
    marks.forEach(function (db) {
      var a = angOf(posOf(db)), p1 = polar(146, a), p2 = polar(160, a), t = polar(171, a);
      s += '<line class="scale' + (db > 0 ? ' red' : '') + '" x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '" stroke-width="' + (db === 0 ? 1.6 : 1.1) + '"/>';
      s += '<text class="' + (db > 0 ? 'redt' : '') + '" x="' + t[0] + '" y="' + (t[1] + 3.5) + '" font-size="' + (db === 0 ? 11 : 9.5) + '" text-anchor="middle">' + (db > 0 ? '+' + db : Math.abs(db)) + '</text>';
    });
    s += '<text x="150" y="120" font-size="17" text-anchor="middle" letter-spacing="4" font-weight="500">VU</text>';
    s += '<line class="needle" x1="' + PIV[0] + '" y1="' + PIV[1] + '" x2="' + PIV[0] + '" y2="' + (PIV[1] - 168) + '"/>';
    s += '<path class="hood" d="M0,170 L0,152 Q150,132 300,152 L300,170 Z"/>';
    s += '<text class="sub" x="150" y="163" font-size="7" text-anchor="middle" letter-spacing="1.5">0 VU = −18 dBFS</text></svg>';
    return s;
  }

  /* ---------- 2D deck (hero fallback: no WebGL / no module) ---------- */
  function Deck(host, opts) {
    opts = opts || {};
    host.innerHTML = '<div class="deck" dir="ltr">' +
      '<div class="deck-tag"><span class="engr"><b>VELNOT</b></span><span class="engr" data-l="ident"></span></div>' +
      '<div class="bay d-lcd"><span class="engr bay-lbl" data-l="bayLcd"></span>' +
        '<div class="lcd"><div class="annun"><span class="a-rec">● REC</span><span class="a-sys on" data-l="sys"></span><span class="a-mic on" data-l="mic"></span><span class="a-right on a-lang"></span></div>' +
        '<div class="lcd-time">00:00:00</div><div class="lcd-msg"></div>' +
        '<div class="bars"><span>L</span><div class="bar"></div><span>R</span><div class="bar"></div>' +
        '<div class="bar-scale"><span>-40</span><span>-20</span><span>-10</span><span>-6</span><span>-3</span><span>0</span></div></div></div></div>' +
      '<div class="bay d-vu"><span class="engr bay-lbl" data-l="bayVu"></span>' + vuSVG() + '</div>' +
      '<div class="bay d-wave"><span class="engr bay-lbl" data-l="bayWave"></span><canvas class="wave"></canvas></div>' +
      '<div class="d-ctrl">' +
        '<div class="src"><span class="engr" data-l="source"></span><div class="src-sw" role="group"><span class="src-thumb"></span>' +
          '<button type="button" aria-pressed="false" data-i="0"></button><button type="button" aria-pressed="false" data-i="1"></button><button type="button" aria-pressed="true" data-i="2"></button></div></div>' +
        '<div class="recw"><span class="tally"><span class="tally-led"><i></i></span><span class="engr" data-l="recLbl"></span></span>' +
          '<button class="rec" type="button" data-press="off"><span class="rec-knurl"></span><span class="rec-well"></span><span class="rec-cap"><span>REC</span></span></button></div>' +
        '<div class="stopw"><span class="engr" data-l="after"></span><button class="stop" type="button" disabled><i></i><span data-l="stopBtn"></span></button></div>' +
      '</div></div>';
    var $ = function (s) { return host.querySelector(s); };
    var needleEl = $('.needle'), capEl = $('.rec-cap'), tallyEl = $('.tally-led i'), recBtn = $('.rec'), stopBtn = $('.stop');
    var msgEl = $('.lcd-msg'), timeEl = $('.lcd-time'), annRec = $('.a-rec'), annSys = $('.a-sys'), annMic = $('.a-mic'), thumb = $('.src-thumb');
    var bars = [].slice.call(host.querySelectorAll('.bar')).map(function (b) { b.innerHTML = new Array(41).join('<i></i>'); return [].slice.call(b.children); });
    var cv = $('.wave'), ctx = cv.getContext('2d');
    var WAVE_N = 200, wave = new Float32Array(WAVE_N), wHead = 0, wAcc = 0, wPeak = 0;
    var t0 = +(opts.t0 || 0), srcI = 2;
    var st = { recording: false, processing: 0, elapsed: 0, fast: [0, 0], peak: [0, 0], hold: [0, 0], lastSec: -1, msg: 'ready' };
    var speech = Speech(opts.seed || 7), bal = Ballistics();
    var visible = true;
    var sys = createSpringSystem({ onFrame: draw, onStep: step, isBusy: function () { return (st.recording || st.processing > 0) && visible; } });
    var needle = sys.add(-0.02, M.NEEDLE, 0.0004), press = sys.add(0, M.PRESS), tally = sys.add(0, SPRING_UI), thumbX = sys.add(2, SPRING_UI);
    var PROC = opts.procTime || 1.6;

    function relabel() {
      var l = L();
      host.querySelectorAll('[data-l]').forEach(function (el) { el.textContent = l[el.dataset.l]; });
      host.querySelectorAll('.src-sw button').forEach(function (b, i) { b.textContent = l.src[i]; });
      $('.a-lang').textContent = lang().toUpperCase();
      recBtn.setAttribute('aria-label', st.recording ? l.recOn : l.recAria);
      setMsg();
    }
    function setMsg() {
      var l = L();
      if (st.processing > 0) { var k = Math.round((1 - st.processing / PROC) * 12); msgEl.textContent = l.proc + '▮'.repeat(k) + '▯'.repeat(12 - k); return; }
      msgEl.textContent = st.msg === 'rec' ? l.recording + l.srcFull[srcI] : st.msg === 'done' ? l.done : l.ready;
    }
    function step(dt) {
      if (st.recording) {
        st.elapsed += dt;
        var lvl = speech.next(dt), env = bal.step(lvl, dt);
        needle.target = RM ? 0.62 : Math.min(1.06, env * 0.8);
        for (var c = 0; c < 2; c++) {
          var v = c ? lvl * (0.86 + 0.1 * Math.sin(st.elapsed * 1.7)) : lvl;
          st.fast[c] = v > st.fast[c] ? v : st.fast[c] + (v - st.fast[c]) * (1 - Math.exp(-dt / M.BAR_RELEASE));
          if (st.fast[c] >= st.peak[c]) { st.peak[c] = st.fast[c]; st.hold[c] = M.PEAK_HOLD; }
          else if ((st.hold[c] -= dt) < 0) st.peak[c] = Math.max(st.fast[c], st.peak[c] - dt * 0.5);
        }
        wPeak = Math.max(wPeak, lvl); wAcc += dt;
        if (wAcc >= 0.04) { wAcc -= 0.04; wave[wHead] = wPeak; wHead = (wHead + 1) % WAVE_N; wPeak = 0; }
      } else {
        needle.target = -0.02;
        for (var d = 0; d < 2; d++) { st.fast[d] *= Math.exp(-dt / 0.12); st.peak[d] *= Math.exp(-dt / 0.3); }
      }
      if (st.processing > 0) { st.processing -= dt; if (st.processing <= 0) { st.processing = 0; st.msg = 'done'; setMsg(); if (opts.onDone) opts.onDone(); } }
      return false;
    }
    var colors = null, colorsTheme = null;
    function drawWave() {
      var th = document.documentElement.getAttribute('data-theme') || 'dark';
      if (th !== colorsTheme) { var cs = getComputedStyle(host); colors = { ink: cs.getPropertyValue('--scr-ink').trim(), rec: cs.getPropertyValue('--rec').trim() }; colorsTheme = th; }
      var dpr = Math.min(1.5, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
      if (!w) return;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      var pad = 14, mid = h / 2, colW = (w - pad * 2) / WAVE_N;
      ctx.fillStyle = colors.ink; ctx.globalAlpha = 0.08;
      for (var x = pad; x < w - pad; x += (w - pad * 2) / 8) ctx.fillRect(Math.round(x), 8, 1, h - 16);
      ctx.fillRect(pad, Math.round(mid), w - pad * 2, 1);
      for (var i = 0; i < WAVE_N; i++) {
        var v = wave[(wHead + i) % WAVE_N]; if (v <= 0.005) continue;
        var a = i / WAVE_N; ctx.globalAlpha = 0.18 + 0.82 * a * a;
        var bh = Math.max(1, Math.min(1, v * 0.9) * (h / 2 - 12));
        ctx.fillRect(pad + i * colW, mid - bh, Math.max(1, colW - 1.2), bh * 2);
      }
      ctx.globalAlpha = 1;
      if (st.recording) { ctx.fillStyle = colors.rec; ctx.fillRect(w - pad, 8, 1.5, h - 16); }
    }
    function draw() {
      var n = sys.value(needle);
      needleEl.setAttribute('transform', 'rotate(' + angOf(Math.max(-0.03, Math.min(1.07, n))).toFixed(3) + ' ' + PIV[0] + ' ' + PIV[1] + ')');
      var p = sys.value(press);
      capEl.style.transform = 'translateY(' + (p * 0.24).toFixed(3) + 'em) scale(' + (1 - 0.045 * p).toFixed(4) + ')';
      capEl.style.boxShadow = 'inset 0 .12em 0 rgba(255,255,255,' + (0.28 - 0.18 * p).toFixed(3) + '), inset 0 ' + (-0.3 + 0.5 * p).toFixed(3) + 'em .4em rgba(0,0,0,' + (0.18 + 0.1 * p).toFixed(3) + '), 0 ' + (0.35 - 0.3 * p).toFixed(3) + 'em ' + (0.35 - 0.2 * p).toFixed(3) + 'em -.05em rgba(0,0,0,.5)';
      tallyEl.style.opacity = Math.max(0, Math.min(1, sys.value(tally))).toFixed(3);
      var T = Math.floor(st.elapsed + t0);
      if (T !== st.lastSec) { st.lastSec = T; timeEl.innerHTML = fmtTime(T).replace(/:/g, '<span class="colon">:</span>'); }
      for (var c = 0; c < 2; c++) {
        var db = 20 * Math.log10(Math.max(1e-4, st.fast[c] * 0.42));
        var lit = RM && st.recording ? 30 : Math.round(Math.max(0, Math.min(1, (db + 40) / 40)) * 40);
        var pdb = 20 * Math.log10(Math.max(1e-4, st.peak[c] * 0.42));
        var pk = RM ? -1 : Math.round(Math.max(0, Math.min(1, (pdb + 40) / 40)) * 40) - 1;
        for (var i = 0; i < 40; i++) { var cl = i < lit ? 'on' : (i === pk && pk > 1 ? 'pk' : ''); if (bars[c][i].className !== cl) bars[c][i].className = cl; }
      }
      thumb.style.transform = 'translateX(' + (sys.value(thumbX) * 100).toFixed(2) + '%)';
      if (st.processing > 0) setMsg();
      drawWave();
    }
    function start() {
      if (st.recording || st.processing) return;
      st.recording = true; st.msg = 'rec'; sys.set(tally, 1);
      stopBtn.disabled = false; recBtn.setAttribute('aria-pressed', 'true');
      annRec.classList.add('on'); relabel(); sys.wake();
    }
    function stop() {
      if (!st.recording) return;
      st.recording = false; st.processing = PROC;
      sys.set(tally, 0); sys.set(needle, -0.02);
      stopBtn.disabled = true; recBtn.setAttribute('aria-pressed', 'false');
      annRec.classList.remove('on'); relabel(); sys.wake();
    }
    function reset() {
      st.recording = false; st.processing = 0; st.elapsed = 0; st.lastSec = -1; st.msg = 'ready'; bal.reset(); wave.fill(0);
      sys.jump(tally, 0); sys.jump(needle, -0.02);
      stopBtn.disabled = true; annRec.classList.remove('on'); relabel();
    }
    var down = function () { sys.set(press, 1); }, up = function () { sys.set(press, 0); };
    recBtn.addEventListener('pointerdown', down);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { recBtn.addEventListener(e, up); });
    recBtn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(); });
    recBtn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') up(); });
    recBtn.addEventListener('click', function () { st.recording ? stop() : start(); });
    stopBtn.addEventListener('click', stop);
    host.querySelectorAll('.src-sw button').forEach(function (b) { b.addEventListener('click', function () {
      srcI = +b.dataset.i; sys.set(thumbX, srcI);
      host.querySelectorAll('.src-sw button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      annSys.classList.toggle('on', srcI !== 1); annMic.classList.toggle('on', srcI !== 0); setMsg();
    }); });
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) sys.wake(); else sys.stop(); }).observe(host);
    new ResizeObserver(function () { drawWave(); }).observe(cv);
    new MutationObserver(function () { draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    addEventListener('vn:lang', relabel);
    relabel(); draw(); sys.wake();
    if (RM) { start(); st.fast = [0.6, 0.55]; for (var i = 0; i < WAVE_N; i++) wave[i] = 0.25 + 0.5 * Math.abs(Math.sin(i * 0.7) * Math.sin(i * 0.13)); sys.jump(needle, 0.62); sys.jump(tally, 1); draw(); }
    return {
      start: start, stop: stop, reset: reset,
      autoPress: function (delay) { if (RM) return; setTimeout(function () { sys.set(press, 1); setTimeout(function () { sys.set(press, 0); start(); }, 140); }, delay); },
      get state() { return { recording: st.recording, elapsed: st.elapsed, needle: needle.x, press: press.x, tally: tally.x }; }
    };
  }

  /* ---------- transcript sheet stack (CSS 3D; layers separate as you scroll in) ---------- */
  function Sheets() {
    var stage = document.getElementById('sheetsStage'); if (!stage) return null;
    var sheets = [].slice.call(stage.querySelectorAll('.sheet'));
    var sys = createSpringSystem({ onFrame: function () {
      var k = sys.value(sp), tilt = sys.value(tl);
      sheets.forEach(function (el, i) {
        var d = sheets.length - 1 - i;
        el.style.transform = 'translate3d(' + (d * 26 * k).toFixed(1) + 'px,' + (-d * 34 * k).toFixed(1) + 'px,' + (d * (6 + 84 * k)).toFixed(1) + 'px) rotateZ(' + (d * 1.6 * k).toFixed(2) + 'deg)';
      });
      stage.firstElementChild.style.transform = 'rotateX(' + (54 - tilt * 6).toFixed(2) + 'deg) rotateZ(' + (-30 + tilt * 4).toFixed(2) + 'deg)' + (innerWidth < 600 ? ' scale(.56)' : '');
    } });
    var sp = sys.add(0, SPRING_SOFT), tl = sys.add(0, SPRING_SOFT);
    function onScroll() {
      var r = stage.getBoundingClientRect(), vh = innerHeight;
      if (r.bottom < -200 || r.top > vh + 200) return;
      sys.set(sp, RM ? 1 : Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9))));
      sys.set(tl, RM ? 0.5 : Math.max(0, Math.min(1, (vh * 0.5 - r.top) / vh + 0.5)));
    }
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll);
    if (RM) { sys.jump(sp, 1); sys.jump(tl, 0.5); } else onScroll();
    return { sync: onScroll };
  }

  /* ---------- depth: [data-depth] panels drift against scroll on one soft spring ---------- */
  function Depth() {
    var els = [].slice.call(document.querySelectorAll('[data-depth]')); if (!els.length || RM) return;
    var sys = createSpringSystem({ onFrame: function () {
      var y = sys.value(sy), vh = innerHeight;
      els.forEach(function (el) { var top = el._top - y + el.offsetHeight / 2 - vh / 2; el.style.setProperty('--py', (top * +el.dataset.depth).toFixed(2) + 'px'); });
    } });
    var sy = sys.add(scrollY, SPRING_SOFT, 0.05);
    var measure = function () { els.forEach(function (el) { el.style.setProperty('--py', '0px'); el._top = el.getBoundingClientRect().top + scrollY; }); };
    measure(); addEventListener('resize', measure); addEventListener('load', measure);
    addEventListener('scroll', function () { sys.set(sy, scrollY); }, { passive: true });
    sys.jump(sy, scrollY);
  }

  /* ---------- copy polish: "AI" in mono inside headlines, no leading emoji on keys/badges ---------- */
  var EMO = /^(?:[←-⇿⌀-➿⬀-⯿️‍]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])+\s*/;
  function polish() {
    document.querySelectorAll('.noemo').forEach(function (el) {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n = w.nextNode();
      while (n && !n.nodeValue.trim()) n = w.nextNode();
      if (n) { var c = n.nodeValue.replace(/^\s+/, '').replace(EMO, ''); if (c !== n.nodeValue) n.nodeValue = c; }
    });
    document.querySelectorAll('.js-ai').forEach(function (el) {
      if (el.querySelector('abbr.ai')) return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), list = [], n;
      while ((n = w.nextNode())) if (/\bAI\b/.test(n.nodeValue)) list.push(n);
      list.forEach(function (t) {
        var parts = t.nodeValue.split(/\bAI\b/), frag = document.createDocumentFragment();
        parts.forEach(function (p, i) {
          if (i) { var a = document.createElement('abbr'); a.className = 'ai'; a.textContent = 'AI'; frag.appendChild(a); }
          if (p) frag.appendChild(document.createTextNode(p));
        });
        t.parentNode.replaceChild(frag, t);
      });
    });
    // Translations of cta.title may carry an old inline gradient span: the theme styles the span itself.
    document.querySelectorAll('.cta h2 span[style]').forEach(function (s) { s.removeAttribute('style'); });
  }
  if (typeof window.setLang === 'function') {
    var orig = window.setLang;
    window.setLang = function () { orig.apply(this, arguments); polish(); dispatchEvent(new CustomEvent('vn:lang')); };
  }

  /* ---------- theme toggle (re-uses the page's toggleTheme / sna-theme storage) ---------- */
  document.querySelectorAll('.js-theme').forEach(function (b) {
    var sync = function () { b.setAttribute('aria-pressed', String(document.documentElement.getAttribute('data-theme') === 'light')); };
    sync(); new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  });
  // Screenshot / QA hooks: ?theme=light|dark, ?lang=xx (does not touch saved preferences unless used).
  if (params.get('theme')) document.documentElement.setAttribute('data-theme', params.get('theme') === 'light' ? 'light' : 'dark');

  /* ---------- wiring ---------- */
  Depth();
  var sheets = Sheets();
  var heroDeck = null;
  function mountHeroFallback() {
    if (heroDeck) return heroDeck;
    document.documentElement.classList.add('no3d');
    var h = document.getElementById('heroDeck'); if (!h) return null;
    heroDeck = Deck(h, { t0: +(h.dataset.t0 || 0), seed: 11, onDone: function () { setTimeout(function () { heroDeck.reset(); }, 1800); } });
    if (params.get('auto') !== '0') heroDeck.autoPress(900);
    return heroDeck;
  }
  // If the 3D module never comes up (blocked, old browser), the 2D instrument takes its place.
  setTimeout(function () { if (!window.__hero3dOk) mountHeroFallback(); }, 4000);
  document.addEventListener('DOMContentLoaded', function () {
    if (params.get('lang') && typeof window.setLang === 'function') window.setLang(params.get('lang'));
    polish(); if (sheets) sheets.sync();
  });

  window.VN = { M: M, Speech: Speech, Ballistics: Ballistics, posOf: posOf, angOf: angOf, fmtTime: fmtTime, RM: RM, params: params, mountHeroFallback: mountHeroFallback, labels: L, lang: lang };
  window.demo = { get hero() { return heroDeck; } };
})();
