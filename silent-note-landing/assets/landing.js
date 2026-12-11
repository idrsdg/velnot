/* Velnot landing — "Gece radyo stüdyosu" runtime.
   Transcript sheet stack, scroll depth and copy polish. All motion runs on Spring.createSpringSystem
   (fixed 1/120 s step). The hero scene lives in studio-hero.min.js; without WebGL the photo fallback in the
   markup stays as it is, so nothing here has to mount a replacement. */
(function () {
  'use strict';
  var Spring = window.Spring;
  var createSpringSystem = Spring.createSpringSystem, SPRING_SOFT = Spring.SPRING_SOFT;
  var params = new URLSearchParams(location.search);
  var RM = Spring.prefersReducedMotion() || params.get('rm') === '1';
  if (RM) document.documentElement.classList.add('rm');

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

  /* ---------- wiring ---------- */
  Depth();
  var sheets = Sheets();
  document.addEventListener('DOMContentLoaded', function () {
    // QA hook: ?lang=xx switches language (and saves it, like the menu does).
    if (params.get('lang') && typeof window.setLang === 'function') window.setLang(params.get('lang'));
    polish(); if (sheets) sheets.sync();
  });
})();
