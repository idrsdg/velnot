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

    // Entrance timeline (ms after the window is first seen). Each spoken line appears; its action item then
    // lifts out of the transcript as a dark bubble, flies into the to-do list and ticks the box there.
    app.classList.add('is-live');
    var started = false;
    function start() {
      if (started) return; started = true;
      lines.forEach(function (el, i) {
        var at = 500 + i * 1100;
        setTimeout(function () { el.classList.add('in'); }, at);
        if (todos[i]) setTimeout(function () { fly(el, todos[i]); }, at + 450);
      });
      todos.slice(lines.length).forEach(function (el, i) { setTimeout(function () { el.classList.add('in'); }, 4200 + i * 650); });
      setTimeout(function () { app.classList.add('is-done'); toast(); }, 5000);
    }

    // Spring easing (170/18, same as the motion kit) sampled for WAAPI.
    var SPRING = 'linear(0, 0.034, 0.1, 0.187, 0.285, 0.387, 0.488, 0.583, 0.67, 0.747, 0.813, 0.87, 0.916, 0.953, 0.982, 1.004, 1.019, 1.03, 1.036, 1.039, 1.039, 1.037, 1.033, 1.028, 1.022, 1.017, 1.012, 1.008, 1.004, 1.002, 1, 0.999, 0.998, 0.998, 0.998, 0.999, 1)';
    function fly(line, todo) {
      var label = todo.querySelector('span');
      if (!app.animate || !label) { todo.classList.add('in'); return; }
      var a = app.getBoundingClientRect(), src = line.querySelector('p').getBoundingClientRect(), dst = label.getBoundingClientRect();
      var b = document.createElement('span');
      b.className = 'fly'; b.setAttribute('aria-hidden', 'true'); b.textContent = label.textContent;
      app.appendChild(b);
      var w = b.offsetWidth, h = b.offsetHeight;
      var x0 = src.left - a.left + Math.min(40, src.width / 4), y0 = src.top - a.top - h - 4;
      var x1 = dst.left - a.left - 6, y1 = dst.top - a.top + dst.height / 2 - h / 2;
      var s1 = Math.min(1, (dst.height + 6) / h);
      var pop = b.animate([
        { transform: 'translate(' + x0 + 'px,' + (y0 + 10) + 'px) scale(.6)', opacity: 0 },
        { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1)', opacity: 1 }
      ], { duration: 630, easing: SPRING, fill: 'forwards' });
      pop.onfinish = function () {
        var go = b.animate([
          { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1)', opacity: 1 },
          { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(' + s1 + ')', opacity: 1, offset: .85 },
          { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(' + s1 + ')', opacity: 0 }
        ], { duration: 700, delay: 260, easing: 'cubic-bezier(.5, 0, .15, 1)', fill: 'forwards' });
        setTimeout(function () { todo.classList.add('in'); }, 260 + 600);
        go.onfinish = function () { b.remove(); };
      };
      void w;
    }

    // "Summary ready" card: rises at the top right with a stopwatch counting up to the sample time.
    function toast() {
      var name = app.querySelector('[data-i18n="mock.summary"]');
      var t = document.createElement('span');
      t.className = 'ready'; t.setAttribute('aria-hidden', 'true');
      t.innerHTML = '<svg viewBox="0 0 18 18"><path d="M5 9.2l2.6 2.6L13 6.3"/></svg><b></b><time dir="ltr">0:00</time>';
      t.querySelector('b').textContent = name ? name.textContent : '';
      app.appendChild(t);
      var clock = t.querySelector('time'), t0 = performance.now(), END = 58, DUR = 900;
      (function step(now) {
        var k = Math.min(1, (now - t0) / DUR), v = Math.round(END * (1 - Math.pow(1 - k, 3)));
        clock.textContent = '0:' + (v < 10 ? '0' : '') + v;
        if (k < 1) requestAnimationFrame(step);
      })(t0);
      if (t.animate) t.animate([{ transform: 'translateY(12px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 630, easing: SPRING, fill: 'both' });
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

  /* ---------- headline: words rise in one by one on a spring (first load only) ---------- */
  function Headline() {
    var h = document.querySelector('.hero h1'); if (!h || RM) return;
    var i = 0;
    (function wrap(node) {
      [].slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.nodeValue.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var w = document.createElement('span'); w.className = 'w'; w.style.setProperty('--i', i++); w.textContent = p; frag.appendChild(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') wrap(n);
      });
    })(h);
    h.classList.add('words');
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
    polish(); Headline(); Hero();
  });
})();
