/**
 * DEV ONLY — lets the renderer run in a plain browser (vite dev server) for visual checks and screenshots.
 * Loaded only by src/dev/browser.html; the Electron build uses index.html and never includes this file.
 *
 *  - window.api: in-memory stub of the preload bridge (settings, sample sessions, canned AI results).
 *  - Microphone: never touched. getUserMedia returns a synthetic stream (oscillator with a speech-like
 *    envelope); getDisplayMedia is refused (no system audio). `__vn.level(x)` pins the synthetic level.
 *
 * Query string: ?lang=tr|en|… &tour=1 (show onboarding) &consent=1 (consent already given)
 *               &license=trial|licensed|expired &view=recording|history|settings|license &account=1
 */
import type { SessionData } from '../types/api';

const q = new URLSearchParams(location.search);
// ?qa=1: a headless screenshot tab is hidden, so requestAnimationFrame never fires; drive frames with a timer.
if (q.get('qa') && document.visibilityState === 'hidden') {
  window.requestAnimationFrame = (cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 90);
  window.cancelAnimationFrame = (id: number) => window.clearTimeout(id);
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = Date.now();

const settings: Record<string, string> = {
  ui_language: q.get('lang') ?? 'en',
  language: 'auto',
  auto_delete: 'true',
};
if (!q.get('tour')) settings.onboarding_done = '1';
if (q.get('consent')) settings.recording_consent_given = 'true';

const utterances = [
  { speaker: 'A', text: 'Let’s lock the release scope for Friday.', start: 0, end: 4200 },
  { speaker: 'B', text: 'Export to DOCX is done; PDF needs one more pass.', start: 4200, end: 9100 },
  { speaker: 'A', text: 'Then PDF moves to next week, everything else ships.', start: 9100, end: 13600 },
];
let sessions: SessionData[] = [
  {
    id: 's1', title: 'Weekly product sync', started_at: now - 864e5, ended_at: now - 864e5 + 1830e3, duration_sec: 1830,
    transcript: utterances.map((u) => `Speaker ${u.speaker}: ${u.text}`).join('\n'),
    summary: JSON.stringify(['Release scope locked for Friday.', 'PDF export moves to next week.', 'DOCX export is done.']),
    action_items: JSON.stringify([{ task: 'Finish PDF export pass', owner: 'Deniz', deadline: 'Next Wed' }, { task: 'Write release notes', owner: 'Ayşe', deadline: 'Thu' }]),
    tags: '["summary"]', created_at: now - 864e5, utterances: JSON.stringify(utterances),
  },
  {
    id: 's2', title: 'Customer call — onboarding feedback', started_at: now - 2 * 864e5, ended_at: now - 2 * 864e5 + 2460e3, duration_sec: 2460,
    transcript: 'They like that it works with any meeting app. Setup took two minutes. They want speaker names in exports.',
    summary: JSON.stringify(['Works with any meeting app; setup was quick.', 'Asked for speaker names in exports.']),
    action_items: JSON.stringify([{ task: 'Add speaker names to exports', owner: 'Idris', deadline: 'Dec 20' }]),
    tags: '["action_plan"]', created_at: now - 2 * 864e5,
  },
  {
    id: 's3', title: 'Design review', started_at: now - 5 * 864e5, ended_at: now - 5 * 864e5 + 940e3, duration_sec: 940,
    transcript: 'Quiet UI, one accent colour, the record button is the hero.', summary: '[]', action_items: '[]', tags: '["transcript"]', created_at: now - 5 * 864e5,
  },
];

const license = (q.get('license') ?? 'free') as 'free' | 'limit' | 'licensed';
// Free plan stand-in: ?used=N transcriptions already used today (limit 2).
const FREE_LIMIT = 2;
let freeUsed = Math.min(FREE_LIMIT, Number(q.get('used') ?? (license === 'limit' ? FREE_LIMIT : 1)));
const freeStatus = () => (license === 'licensed'
  ? { type: 'licensed' }
  : { type: freeUsed >= FREE_LIMIT ? 'limit' : 'free', usedToday: freeUsed, dailyLimit: FREE_LIMIT, remainingToday: Math.max(0, FREE_LIMIT - freeUsed) });
let menuNav: ((v: string) => void) | null = null;

(window as any).api = {
  getSessions: async () => sessions,
  getSession: async (id: string) => sessions.find((s) => s.id === id),
  searchSessions: async (query: string) => sessions.filter((s) => (s.title + s.transcript).toLowerCase().includes(query.toLowerCase())),
  deleteSession: async (id: string) => { sessions = sessions.filter((s) => s.id !== id); },
  saveSession: async (s: Omit<SessionData, 'id' | 'created_at'>) => { const n = { ...s, id: 'n' + Date.now(), created_at: Date.now() } as SessionData; sessions = [n, ...sessions]; return n; },
  updateSession: async (s: SessionData) => { sessions = sessions.map((x) => (x.id === s.id ? s : x)); return s; },
  getSetting: async (k: string) => settings[k] ?? null,
  setSetting: async (k: string, v: string) => { settings[k] = v; },
  generateSummary: async () => { await wait(1600); return { title: 'Weekly product sync', summary: ['Release scope locked for Friday.', 'PDF export moves to next week.', 'DOCX export is done and tested.'], action_items: [{ task: 'Finish PDF export pass', owner: 'Deniz', deadline: 'Next Wed' }, { task: 'Write release notes', owner: 'Ayşe', deadline: 'Thu' }] }; },
  transcribeAudio: async () => { await wait(1200); return { transcript: sessions[0].transcript, utterances }; },
  transcribeChunk: async () => { await wait(300); return 'Let’s lock the release scope for Friday. Export to DOCX is done; PDF needs one more pass.'; },
  transcribeFast: async () => { await wait(900); return 'Let’s lock the release scope for Friday. Export to DOCX is done; PDF needs one more pass. Then PDF moves to next week, everything else ships.'; },
  saveAudio: async () => '/dev/null',
  saveNote: async () => '/tmp/velnot-note.md',
  exportSession: async (_d: unknown, f: string) => { await wait(400); return `~/Documents/Velnot/weekly-product-sync.${f}`; },
  getLicenseStatus: async () => freeStatus(),
  startMeetingTranscription: async () => {
    if (license === 'licensed') return { ok: true, status: freeStatus() };
    if (freeUsed >= FREE_LIMIT) return { ok: false, status: freeStatus() };
    freeUsed += 1; return { ok: true, status: freeStatus() };
  },
  activateLicense: async () => { await wait(500); return { success: false, error: 'Invalid license key' }; },
  getLicenseUsage: async () => ({ used: 7, limit: 10, remaining: 3 }),
  openExternal: async () => {},
  onTranscriptChunk: () => () => {},
  setMenuLanguage: () => {},
  onMenuNavigate: (cb: (v: string) => void) => { menuNav = cb; const v = q.get('view'); if (v) setTimeout(() => cb(v), 0); return () => { menuNav = null; }; },
  requestMagicLink: async () => { await wait(500); return { sent: true }; },
  authLogout: async () => {},
  getAccountEmail: async () => (q.get('account') ? 'idris@example.com' : ''),
  getAccountPlan: async () => (q.get('account') ? 'Pro' : ''),
  getAccountExpires: async () => '',
  onAuthLogin: () => () => {},
  getStartup: async () => false,
  setStartup: async () => {},
  exportBackup: async () => '~/Documents/velnot-backup.json',
  importBackup: async () => 3,
};

// ── Synthetic "microphone" (no real device access) ──────────────────────────
let pinned: number | null = null;
let gainNode: GainNode | null = null;
const md = navigator.mediaDevices ?? ((navigator as any).mediaDevices = {} as MediaDevices);
(md as any).getUserMedia = async () => {
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = 180;
  gainNode = ctx.createGain();
  gainNode.gain.value = 0;
  osc.connect(gainNode);
  const dest = ctx.createMediaStreamDestination();
  gainNode.connect(dest);
  osc.start();
  // Speech-like envelope: syllables (~4 Hz) inside phrases, with pauses.
  const t0 = performance.now();
  setInterval(() => {
    if (!gainNode) return;
    const t = (performance.now() - t0) / 1000;
    const phrase = Math.sin(t * 0.9) > -0.35 ? 1 : 0;
    const syll = 0.5 + 0.5 * Math.sin(t * 2 * Math.PI * 3.7) * Math.sin(t * 2 * Math.PI * 1.3);
    const g = pinned ?? phrase * (0.04 + 0.5 * syll * syll);
    gainNode.gain.setTargetAtTime(g, ctx.currentTime, 0.02);
  }, 30);
  return dest.stream;
};
(md as any).getDisplayMedia = async () => { throw new DOMException('No system audio in browser preview', 'NotAllowedError'); };

(window as any).__vn = {
  /** Pin the synthetic level (gain 0..1), or null to return to the speech envelope. */
  level: (g: number | null) => { pinned = g; },
  nav: (v: string) => menuNav?.(v),
};
