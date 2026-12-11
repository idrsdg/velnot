/* Velnot landing runtime: the hero app mock (a sample meeting being recorded) and copy polish.
   The mock plays once: transcript lines appear, then the three action items tick in; the timer and the
   waveform keep running while the window is on screen. With reduced motion (or ?rm=1) the final state is
   shown as it is: every line, every tick, a still waveform and no timer. */
(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  var RM = (mq && mq.matches) || params.get('rm') === '1';
  if (RM) document.documentElement.classList.add('rm');

  /* ---------- hero app mock ---------- */
  function Hero() {
    var app = document.getElementById('heroApp'); if (!app) return;
    var lines = [].slice.call(app.querySelectorAll('.tx-line'));
    var todos = [].slice.call(app.querySelectorAll('.todo li'));
    var timeEl = document.getElementById('recTime');
    var svg = document.getElementById('recWave');
    var NS = 'http://www.w3.org/2000/svg', BARS = 60, bars = [], levels = [];

    // Deterministic pseudo-speech envelope: syllable bursts with short pauses between phrases.
    var seed = 11, t = 0;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function level() {
      t += 1;
      var phrase = Math.sin(t / 9) * 0.5 + 0.5, syl = Math.abs(Math.sin(t / 1.7));
      var v = 0.22 + 0.78 * (0.35 + 0.65 * phrase) * (0.4 + 0.6 * syl) * (0.65 + 0.35 * rnd());
      return t % 47 < 3 ? 0.2 + 0.06 * rnd() : v; // a short breath now and then
    }
    for (var i = 0; i < BARS; i++) {
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', (i * 4 + 0.75).toFixed(2)); r.setAttribute('width', '2.5'); r.setAttribute('rx', '1.25');
      svg.appendChild(r); bars.push(r); levels.push(level());
    }
    function drawWave() {
      for (var i = 0; i < BARS; i++) {
        var h = Math.max(2.5, levels[i] * 28);
        bars[i].setAttribute('y', (16 - h / 2).toFixed(2)); bars[i].setAttribute('height', h.toFixed(2));
        bars[i].setAttribute('class', i > BARS - 9 ? 'now' : '');
      }
    }
    drawWave();

    var sec = 8 * 60 + 14;
    function drawTime() {
      var h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
      timeEl.textContent = [h, m, s].map(function (n) { return (n < 10 ? '0' : '') + n; }).join(':');
    }
    drawTime();

    if (RM) { app.classList.add('is-done'); lines.concat(todos).forEach(function (el) { el.classList.add('in'); }); return; }

    // Entrance timeline (ms after the window is first seen).
    app.classList.add('is-live');
    var started = false;
    function start() {
      if (started) return; started = true;
      lines.forEach(function (el, i) { setTimeout(function () { el.classList.add('in'); }, 500 + i * 1100); });
      todos.forEach(function (el, i) { setTimeout(function () { el.classList.add('in'); }, 3900 + i * 650); });
      setTimeout(function () { app.classList.add('is-done'); }, 5600);
    }

    // Live parts run only while the window is visible on screen.
    var visible = true, waveTimer = 0, clockTimer = 0;
    function run() {
      var on = visible && document.visibilityState !== 'hidden';
      if (on && !waveTimer) {
        waveTimer = setInterval(function () { levels.shift(); levels.push(level()); drawWave(); }, 110);
        clockTimer = setInterval(function () { sec++; drawTime(); }, 1000);
      } else if (!on && waveTimer) {
        clearInterval(waveTimer); clearInterval(clockTimer); waveTimer = clockTimer = 0;
      }
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) start(); run(); }, { rootMargin: '40px' }).observe(app);
    } else { start(); }
    document.addEventListener('visibilitychange', run);
    run();
  }

  /* ---------- copy polish: "AI" kept as one token, no leading emoji on buttons/badges ---------- */
  var EMO = /^(?:[←-⇿⌀-➿⬀-⯿️‍]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])+\s*/;
  function polish() {
    document.querySelectorAll('.noemo').forEach(function (el) {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n = w.nextNode();
      while (n && !n.nodeValue.trim()) n = w.nextNode();
      if (n) { var c = n.nodeValue.replace(/^\s+/, '').replace(EMO, ''); if (c !== n.nodeValue) n.nodeValue = c; }
    });
    // Translations of cta.title may carry an old inline gradient span: the theme styles the span itself.
    document.querySelectorAll('.cta h2 span[style]').forEach(function (s) { s.removeAttribute('style'); });
  }
  if (typeof window.setLang === 'function') {
    var orig = window.setLang;
    window.setLang = function () { orig.apply(this, arguments); polish(); };
  }

  /* ---------- wiring ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    // QA hook: ?lang=xx switches language (and saves it, like the menu does).
    if (params.get('lang') && typeof window.setLang === 'function') window.setLang(params.get('lang'));
    polish(); Hero();
  });
})();
