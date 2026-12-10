/* Velnot landing — motion kit (vanilla port of the app's src/motion/spring.ts).
 *
 * One spring for everything: fixed timestep (1/120 s) + interpolation, interruptible (a new target keeps
 * position and velocity), settles instantly with prefers-reduced-motion, and the frame loop stops when
 * everything is at rest (hidden tabs get no frames; the first frame back is capped).
 * UI 170/18, large objects 90/14, press 170/12.
 *
 * Applied here, with restraint (Velnot is a quiet tool):
 *  - press squash on real buttons/CTA links (writes only the CSS `scale` property);
 *  - download dialog and language menu open in place and spring closed (Esc closes both);
 *  - FAQ answers open to their real height on a spring (no 200px cap), the + turns with it;
 *  - hero mock: tilt/parallax on a soft spring; the signature — the record disc with its live level ring —
 *    follows a synthetic speech level (never a microphone) only while the mock is on screen.
 */
(function () {
  'use strict';
  var FIXED_DT = 1 / 120, MAX_FRAME = 0.1, NOMINAL = 1 / 60;
  var UI = { k: 170, c: 18 }, SOFT = { k: 90, c: 14 }, PRESS = { k: 170, c: 12 };
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = function () { return !!(mq && mq.matches); };

  function system(onFrame) {
    var springs = [], frame = 0, last = null, acc = 0, dirty = false;
    function settle(s) { s.x = s.t; s.p = s.t; s.v = 0; }
    function advance(sec) {
      acc += Math.min(Math.max(sec, 0), MAX_FRAME);
      while (acc >= FIXED_DT) {
        for (var i = 0; i < springs.length; i++) {
          var s = springs[i], a = -s.cfg.k * (s.x - s.t) - s.cfg.c * s.v;
          s.p = s.x; s.v += a * FIXED_DT; s.x += s.v * FIXED_DT;
        }
        acc -= FIXED_DT;
      }
      var active = false;
      for (var j = 0; j < springs.length; j++) {
        var q = springs[j];
        if (Math.abs(q.x - q.t) < q.eps && Math.abs(q.v) < q.eps * 10) settle(q); else active = true;
      }
      if (!active) acc = 0;
      return active;
    }
    function tick(t) {
      frame = 0;
      var dt = last == null ? NOMINAL : (t - last) / 1000;
      last = t; dirty = false;
      var active = advance(dt);
      onFrame(!active);
      if (dirty) active = true;
      if (active) wake(); else last = null;
    }
    function wake() { if (!frame) frame = requestAnimationFrame(tick); }
    return {
      add: function (x, cfg, eps) { var s = { x: x, v: 0, t: x, p: x, cfg: cfg || UI, eps: eps || 0.001 }; springs.push(s); return s; },
      set: function (s, t) { s.t = t; if (reduced()) settle(s); dirty = true; wake(); },
      jump: function (s, t) { s.t = t; settle(s); dirty = true; wake(); },
      value: function (s) { return s.p + (s.x - s.p) * Math.min(1, acc / FIXED_DT); }
    };
  }
  var clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  document.documentElement.classList.add('vn-motion');

  /* ── Press squash ──────────────────────────────────────────────────────── */
  var PRESSABLE = 'button, .btn-primary, .btn-secondary, .price-btn, a.nav-cta';
  var pressMap = new WeakMap(), pressed = [];
  function pressEntry(el) {
    var e = pressMap.get(el);
    if (!e) {
      var sys = system(function (settled) {
        var v = sys.value(s);
        if (settled && v === 1) el.style.removeProperty('scale'); else el.style.setProperty('scale', v.toFixed(4));
      });
      var s = sys.add(1, PRESS, 0.0005);
      e = { sys: sys, s: s };
      pressMap.set(el, e);
    }
    return e;
  }
  function pressTarget(node) {
    var el = node && node.closest ? node.closest(PRESSABLE) : null;
    if (!el || el.disabled || el.closest('[data-press="off"]')) return null;
    return el;
  }
  function press(el) {
    var r = el.getBoundingClientRect(), long = Math.max(r.width, r.height, 1);
    var e = pressEntry(el);
    e.sys.set(e.s, 1 - Math.min(0.06, Math.max(0.015, 5 / long)));
    pressed.push(e);
  }
  function release() { pressed.forEach(function (e) { e.sys.set(e.s, 1); }); pressed = []; }
  document.addEventListener('pointerdown', function (ev) { if (ev.button === 0) { var el = pressTarget(ev.target); if (el) press(el); } }, true);
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  document.addEventListener('keydown', function (ev) {
    if (ev.repeat || (ev.key !== ' ' && ev.key !== 'Enter')) return;
    var el = pressTarget(document.activeElement); if (el) press(el);
  }, true);
  document.addEventListener('keyup', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') release(); }, true);
  window.addEventListener('blur', release);

  /* ── Download dialog: opens in place, springs closed ───────────────────── */
  var overlay = document.getElementById('dlOverlay');
  var sheet = overlay && overlay.querySelector('.dl-modal');
  if (overlay && sheet && typeof window.openDlModal === 'function') {
    var dlOpen = false;
    var dsys = system(function (settled) {
      var v = dsys.value(dp);
      overlay.style.opacity = clamp01(v).toFixed(3);
      sheet.style.transform = v >= 1 ? '' : 'translate3d(0,' + lerp(14, 0, v).toFixed(2) + 'px,0) scale(' + lerp(0.94, 1, v).toFixed(4) + ')';
      if (settled && !dlOpen && v <= 0) overlay.classList.remove('vn-closing');
    });
    var dp = dsys.add(0, UI);
    overlay.style.opacity = '0';
    var origOpen = window.openDlModal, origClose = window.closeDlModal;
    window.openDlModal = function () {
      origOpen.apply(this, arguments);
      dlOpen = true;
      overlay.classList.remove('vn-closing');
      dsys.set(dp, 1);
      var input = document.getElementById('dlEmail');
      // Keyboard/mouse users land in the field; on touch screens don't pop the keyboard uninvited.
      var finePtr = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (input && finePtr) setTimeout(function () { input.focus({ preventScroll: true }); }, 0);
    };
    window.closeDlModal = function (e) {
      if (e && e.target !== overlay) return; // same rule as the original: only backdrop clicks close
      if (!overlay.classList.contains('open')) return;
      overlay.classList.add('vn-closing'); // stays displayed while it springs out
      dlOpen = false;
      origClose.apply(this, arguments);
      dsys.set(dp, 0);
    };
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && overlay.classList.contains('open')) window.closeDlModal({ target: overlay });
    });
  }

  /* ── Language menu: opens in place from its button ─────────────────────── */
  var menu = document.getElementById('langMenu');
  if (menu) {
    var mOpen = false;
    var msys = system(function (settled) {
      var v = msys.value(mp);
      menu.style.opacity = clamp01(v).toFixed(3);
      menu.style.transform = v >= 1 ? '' : 'translate3d(0,' + lerp(-6, 0, v).toFixed(2) + 'px,0) scale(' + lerp(0.94, 1, v).toFixed(4) + ')';
      if (settled && !mOpen && v <= 0) menu.style.display = 'none';
    });
    var mp = msys.add(0, UI);
    menu.style.transformOrigin = '100% 0%';
    window.vnLangMenu = {
      open: function () { mOpen = true; menu.style.display = 'block'; msys.set(mp, 1); },
      close: function () { if (!mOpen) return; mOpen = false; msys.set(mp, 0); },
      toggle: function () { if (mOpen) this.close(); else this.open(); }
    };
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') window.vnLangMenu.close(); });
  }

  /* ── FAQ: spring to the answer's real height ───────────────────────────── */
  var faqs = [];
  document.querySelectorAll('.faq-answer').forEach(function (ans) {
    var btn = ans.previousElementSibling, icon = btn && btn.querySelector('.faq-icon');
    var f = { ans: ans, btn: btn };
    f.sys = system(function () {
      var hv = f.sys.value(f.h), rv = f.sys.value(f.r);
      ans.style.height = Math.max(0, hv).toFixed(2) + 'px';
      if (icon) icon.style.transform = 'rotate(' + (45 * rv).toFixed(2) + 'deg)';
    });
    f.h = f.sys.add(0, UI, 0.25);
    f.r = f.sys.add(0, UI);
    if (btn) btn.setAttribute('aria-expanded', 'false');
    faqs.push(f);
  });
  function syncFaq() {
    faqs.forEach(function (f) {
      var open = f.ans.classList.contains('open');
      if (f.btn) f.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      f.sys.set(f.h, open ? f.ans.scrollHeight : 0);
      f.sys.set(f.r, open ? 1 : 0);
    });
  }
  if (faqs.length && typeof window.toggleFaq === 'function') {
    var origFaq = window.toggleFaq;
    window.toggleFaq = function () { origFaq.apply(this, arguments); syncFaq(); };
    if (typeof window.setLang === 'function') {
      var origSetLang = window.setLang;
      window.setLang = function () { origSetLang.apply(this, arguments); syncFaq(); };
    }
    // Answers re-measure after a language switch or resize (text length changes).
    window.addEventListener('resize', function () {
      faqs.forEach(function (f) { if (f.ans.classList.contains('open')) f.sys.jump(f.h, f.ans.scrollHeight); });
    });
  }

  /* ── Hero mock ─────────────────────────────────────────────────────────── */
  var stage = document.getElementById('vnStage');
  if (!stage) return;

  // Signature: record disc + level ring, driven by a synthetic speech level (no microphone).
  var ring = stage.querySelector('.vn-mrec-ring');
  var label = stage.querySelector('.vn-mrec-label');
  if (label) {
    // The disc already shows the stop glyph: drop the leading symbol from the translated label.
    var strip = function () { var t = label.textContent, c = t.replace(/^[^\p{L}\p{N}]+/u, ''); if (c !== t) label.textContent = c; };
    strip(); new MutationObserver(strip).observe(label, { childList: true, characterData: true, subtree: true });
  }
  if (ring) {
    var visible = false, t0 = performance.now();
    var speech = function (t) { // 0..1: phrases with pauses, ~4 syllables per second inside a phrase
      var phrase = Math.sin(t * 0.9) + 0.35 * Math.sin(t * 2.3) > -0.3 ? 1 : 0;
      var syl = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 3.7) * Math.sin(t * 2 * Math.PI * 1.3 + 0.6);
      return phrase * (0.25 + 0.75 * syl * syl);
    };
    var rsys = system(function () {
      if (visible && !reduced()) rsys.set(lv, speech((performance.now() - t0) / 1000));
      var l = clamp01(rsys.value(lv));
      ring.style.transform = 'scale(' + (1 + 0.34 * l).toFixed(4) + ')';
      ring.style.opacity = (0.18 + 0.62 * l).toFixed(3);
    });
    var lv = rsys.add(0, UI);
    if (reduced()) rsys.jump(lv, 0.45); // a still, readable ring
    else if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        rsys.set(lv, visible ? speech((performance.now() - t0) / 1000) : 0);
      }, { threshold: 0.05 }).observe(stage);
    }
  }

  // Tilt + chip parallax follow the pointer on a soft spring (large object).
  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var hero = stage.closest('.hero');
  if (fine && hero && !reduced()) {
    var chips = stage.querySelectorAll('.vn-chip');
    var tsys = system(function () {
      var tx = tsys.value(sx), ty = tsys.value(sy);
      stage.style.setProperty('--ry', (tx * 7).toFixed(2) + 'deg');
      stage.style.setProperty('--rx', (6 - ty * 5).toFixed(2) + 'deg');
      chips.forEach(function (c, i) { var k = 14 + i * 7; c.style.setProperty('--px', (tx * k).toFixed(1)); c.style.setProperty('--py', (ty * k).toFixed(1)); });
    });
    var sx = tsys.add(0, SOFT), sy = tsys.add(0, SOFT);
    hero.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect();
      tsys.set(sx, Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2))));
      tsys.set(sy, Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2))));
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { tsys.set(sx, 0); tsys.set(sy, 0); });
  }
})();
