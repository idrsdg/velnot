import React, { useEffect, useRef } from 'react';
import { FIXED_DT, MAX_FRAME, SPRING_PRESS, prefersReducedMotion, stepSpring, type Spring } from './spring';
import { useSpring, useSpringSystem } from './react';
import { stripLeadingSymbols } from './level';
import {
  BAR_SEGMENTS, SPRING_NEEDLE, angleOf, barStep, envelopeStep, fmtClock, litSegments, needleTarget, peakStep, posOf,
} from './vu';

export type InstrumentMode = 'idle' | 'recording' | 'busy';

/** Engraved device labels. Languages without an entry use English (engravings are hardware text). */
const ENGR: Record<string, { device: string; time: string; input: string; wave: string; source: string; sys: string; mic: string; rec: string; whenDone: string }> = {
  tr: { device: 'Toplantı kaydedici', time: 'Süre · Seviye', input: 'Giriş · VU', wave: 'Dalga · son 8 sn', source: 'Kaynak', sys: 'Sistem', mic: 'Mik', rec: 'Kayıt', whenDone: 'Bitince' },
  en: { device: 'Meeting recorder', time: 'Time · Level', input: 'Input · VU', wave: 'Wave · last 8 s', source: 'Source', sys: 'System', mic: 'Mic', rec: 'Record', whenDone: 'When done' },
};

const WAVE_COLS = 160;
/** Wave strip: one column per 50 ms → 8 s of history. */
const WAVE_STEP = 0.05;

/**
 * The recording view's 2D instrument: LCD (clock, status, L/R bars), VU meter, a scrolling wave strip,
 * the orange record key and the stop key. Every moving part is fed by `readLevel()`, the real analyser
 * level of the input; nothing is simulated. Idle and busy states hold the meter at rest.
 * Per-frame work writes to DOM nodes directly (no React state per frame).
 */
export default function Instrument({
  mode, elapsed, status, lang, readLevel, onRecord, onStop, recLabel, stopLabel, sysOn, micOn,
}: {
  mode: InstrumentMode;
  elapsed: number;
  status: string;
  lang: string;
  readLevel: () => number;
  onRecord: () => void;
  onStop: () => void;
  recLabel: string;
  stopLabel: string;
  sysOn: boolean;
  micOn: boolean;
}) {
  const L = ENGR[lang] ?? ENGR.en;
  const needle = useRef<SVGLineElement | null>(null);
  const barL = useRef<HTMLDivElement | null>(null);
  const barR = useRef<HTMLDivElement | null>(null);
  const wave = useRef<HTMLCanvasElement | null>(null);
  const tally = useRef<HTMLElement | null>(null);
  const cap = useRef<HTMLSpanElement | null>(null);
  const readRef = useRef(readLevel);
  readRef.current = readLevel;

  // Record key press: its own spring (170/12).
  const sys = useSpringSystem((s) => {
    if (cap.current) {
      const p = s.value(press);
      cap.current.style.transform = `translateY(${((1 - p) * 0.4).toFixed(3)}em) scale(${(0.94 + 0.06 * p).toFixed(4)})`;
    }
  });
  const press = useSpring(sys, 1, SPRING_PRESS, 0.0005);

  // Meter loop: runs only while recording; at rest everything returns to zero once.
  useEffect(() => {
    const segs = (el: HTMLDivElement | null) => (el ? Array.from(el.children) as HTMLElement[] : []);
    const segL = segs(barL.current);
    const segR = segs(barR.current);
    const cv = wave.current;
    const ctx = cv?.getContext('2d') ?? null;
    const hist = new Float32Array(WAVE_COLS);
    const reduced = prefersReducedMotion();
    const n: Spring = { x: 0, v: 0, target: 0, prev: 0, config: SPRING_NEEDLE, precision: 0.0004 };
    let env = 0, bar = 0, pk = 0, hold = 0, acc = 0, waveAcc = 0, last = 0, frame = 0, head = 0;

    const drawBars = (lit: number, peak: number) => {
      for (const list of [segL, segR]) {
        for (let i = 0; i < list.length; i++) {
          const c = i < lit ? 'on' : i === peak - 1 && peak > lit ? 'pk' : '';
          if (list[i].className !== c) list[i].className = c;
        }
      }
    };
    const drawNeedle = (pos: number) => needle.current?.setAttribute('transform', `rotate(${angleOf(pos).toFixed(2)} 120 128)`);
    const drawWave = () => {
      if (!cv || !ctx) return;
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(1.5, window.devicePixelRatio || 1);
      if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const css = getComputedStyle(cv);
      ctx.fillStyle = css.getPropertyValue('--scr-2').trim() || '#999';
      const cw = w / WAVE_COLS;
      for (let i = 0; i < WAVE_COLS; i++) {
        const v = hist[(head + i) % WAVE_COLS];
        if (v <= 0.002) continue;
        const bh = Math.max(1, v * h * 0.8);
        ctx.fillRect(i * cw, (h - bh) / 2, Math.max(1, cw - 1), bh);
      }
      ctx.fillStyle = css.getPropertyValue('--rec').trim() || '#FF5A1F';
      ctx.fillRect(w - 2, 4, 2, h - 8);
    };

    if (mode !== 'recording') {
      drawBars(0, 0);
      drawNeedle(0);
      drawWave();
      if (tally.current) tally.current.style.opacity = '0';
      return;
    }
    if (tally.current) tally.current.style.opacity = '1';

    const tick = (now: number) => {
      const dt = last ? Math.min(MAX_FRAME, (now - last) / 1000) : FIXED_DT;
      last = now;
      const level = readRef.current();
      acc += dt;
      while (acc >= FIXED_DT) {
        acc -= FIXED_DT;
        env = envelopeStep(env, level, FIXED_DT);
        n.target = needleTarget(env);
        stepSpring(n, FIXED_DT);
        bar = barStep(bar, level, FIXED_DT);
        ({ peak: pk, hold } = peakStep(pk, hold, bar, FIXED_DT));
      }
      waveAcc += dt;
      while (waveAcc >= WAVE_STEP) { waveAcc -= WAVE_STEP; hist[head] = env; head = (head + 1) % WAVE_COLS; }
      drawNeedle(reduced ? n.target : n.x);
      drawBars(litSegments(bar), litSegments(pk));
      drawWave();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mode]);

  const down = () => { if (mode === 'idle') sys.set(press, 0); };
  const up = () => sys.set(press, 1);
  const segs = Array.from({ length: BAR_SEGMENTS }, (_, i) => <i key={i} />);
  const clock = fmtClock(elapsed).split(':');
  const marks: [number, string][] = [[-20, '20'], [-10, '10'], [-7, '7'], [-5, '5'], [-3, '3'], [-2, '2'], [-1, '1'], [0, '0'], [1, '+1'], [2, '+2'], [3, '+3']];
  const pt = (pos: number, r: number) => {
    const a = (angleOf(pos) * Math.PI) / 180;
    return [120 + r * Math.sin(a), 128 - r * Math.cos(a)];
  };

  return (
    <div className="deck-host">
      <div className="deck" data-mode={mode}>
        <div className="deck-tag"><span className="engr"><b>Velnot</b></span><span className="engr">{L.device}</span></div>

        <div className="bay d-lcd">
          <span className="engr bay-lbl">{L.time}</span>
          <div className="lcd">
            <div className="annun" aria-hidden="true">
              <span className={`a-rec${mode === 'recording' ? ' on' : ''}`}>● REC</span>
              <span className={sysOn ? 'on' : ''}>SYS</span>
              <span className={micOn ? 'on' : ''}>MIC</span>
              <span className="a-right on">{lang.toUpperCase()}</span>
            </div>
            <div className="lcd-time" role="timer" aria-label={fmtClock(elapsed)}>
              {clock[0]}<span className="colon">:</span>{clock[1]}<span className="colon">:</span>{clock[2]}
            </div>
            <div className="lcd-msg" role="status">{stripLeadingSymbols(status)}</div>
            <div className="bars" aria-hidden="true">
              <span>L</span><div className="bar" ref={barL}>{segs}</div>
              <span>R</span><div className="bar" ref={barR}>{segs}</div>
              <div className="bar-scale"><span>-40</span><span>-20</span><span>-10</span><span>-6</span><span>-3</span><span>0</span></div>
            </div>
          </div>
        </div>

        <div className="bay d-vu">
          <span className="engr bay-lbl">{L.input}</span>
          <svg className="vu" viewBox="0 0 240 150" aria-hidden="true">
            <path className="scale" strokeWidth="1" d={`M${pt(0, 92).join(' ')} A92 92 0 0 1 ${pt(posOf(0), 92).join(' ')}`} />
            <path className="red" strokeWidth="3.2" d={`M${pt(posOf(0), 92).join(' ')} A92 92 0 0 1 ${pt(1, 92).join(' ')}`} />
            {marks.map(([db, txt]) => {
              const p = posOf(db);
              const [x1, y1] = pt(p, 92), [x2, y2] = pt(p, db % 1 === 0 && Math.abs(db) <= 3 || db === -10 || db === -20 ? 101 : 97), [tx, ty] = pt(p, 112);
              return (
                <g key={db}>
                  <line className={db > 0 ? 'red' : 'scale'} strokeWidth="1" x1={x1} y1={y1} x2={x2} y2={y2} />
                  <text className={db > 0 ? 'redt' : ''} x={tx} y={ty + 3} fontSize="8.5" textAnchor="middle">{txt}</text>
                </g>
              );
            })}
            <text x="120" y="92" fontSize="13" textAnchor="middle" letterSpacing="2">VU</text>
            <line ref={needle} className="needle" x1="120" y1="128" x2="120" y2="30" transform={`rotate(${angleOf(0)} 120 128)`} />
            <path className="hood" d="M0 128 Q120 112 240 128 L240 150 L0 150 Z" />
            <text className="sub" x="120" y="143" fontSize="6.5" textAnchor="middle" letterSpacing="1">0 VU = -18 dBFS</text>
          </svg>
        </div>

        <div className="bay d-wave">
          <span className="engr bay-lbl">{L.wave}</span>
          <canvas className="wave" ref={wave} aria-hidden="true" />
        </div>

        <div className="d-ctrl">
          <div className="src">
            <span className="engr">{L.source}</span>
            <div className="src-row">
              <span className={`src-chip${sysOn ? ' on' : ''}`}><i className={`led${sysOn ? ' on' : ''}`} />{L.sys}</span>
              <span className={`src-chip${micOn ? ' on' : ''}`}><i className={`led${micOn ? ' on' : ''}`} />{L.mic}</span>
            </div>
          </div>
          <div className="recw">
            <span className="tally"><span className="tally-led"><i ref={tally} /></span><span className="engr">{L.rec}</span></span>
            <button
              type="button"
              className="rec"
              data-press="off"
              aria-label={stripLeadingSymbols(recLabel)}
              aria-pressed={mode === 'recording'}
              disabled={mode !== 'idle'}
              onClick={onRecord}
              onPointerDown={(e) => { if (e.button === 0) down(); }}
              onPointerUp={up}
              onPointerLeave={up}
              onPointerCancel={up}
              onKeyDown={(e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) down(); }}
              onKeyUp={up}
              onBlur={up}
            >
              <span className="rec-knurl" /><span className="rec-well" />
              <span className="rec-cap" ref={cap}><span>REC</span></span>
            </button>
          </div>
          <div className="stopw">
            <span className="engr">{L.whenDone}</span>
            <button type="button" className="stop" disabled={mode !== 'recording'} onClick={onStop}>
              <i aria-hidden="true" />{stripLeadingSymbols(stopLabel)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
