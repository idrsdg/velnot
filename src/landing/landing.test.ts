// Static checks for the velnot.com landing (silent-note-landing/): i18n completeness for every language,
// referenced assets exist, and the content rules hold (no CDN fonts, no GitHub links, no prices, download path).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SITE = path.resolve(__dirname, '../../silent-note-landing');
const read = (f: string) => fs.readFileSync(path.join(SITE, f), 'utf8');
const html = read('index.html');
const PAGES = ['index.html', 'privacy.html', 'terms.html', 'otter-ai-alternative.html'];

type Dict = Record<string, unknown>;
function loadI18n(): { T: Record<string, Dict>; LANGS: { code: string }[] } {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const main = scripts.find((s) => s.includes('const T = {'));
  if (!main) throw new Error('i18n script not found');
  const noop = () => undefined;
  const el = { style: {}, classList: { add: noop, remove: noop }, addEventListener: noop, setAttribute: noop };
  const ctx = vm.createContext({
    window: {}, location: { href: 'http://localhost/' }, navigator: { userAgent: 'test', language: 'en' },
    document: { addEventListener: noop, getElementById: () => el, querySelectorAll: () => [], querySelector: () => null, referrer: '', documentElement: el },
    localStorage: { getItem: () => null, setItem: noop }, fetch: () => Promise.resolve(), IntersectionObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: false }), setTimeout, console,
  });
  vm.runInContext(main, ctx);
  return vm.runInContext('({ T, LANGS })', ctx);
}
const get = (o: unknown, key: string) => key.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Dict)[k] : undefined), o);

describe('landing i18n', () => {
  const { T, LANGS } = loadI18n();
  const keys = new Set([...html.matchAll(/data-i18n(?:-html|-aria)?="([^"]+)"/g)].map((m) => m[1]));

  it('has 14 languages, each with a dictionary', () => {
    expect(LANGS).toHaveLength(14);
    for (const l of LANGS) expect(T[l.code], l.code).toBeTypeOf('object');
  });

  it('resolves every key used in the markup in every language (own value or English fallback)', () => {
    const missing: string[] = [];
    for (const l of LANGS) for (const k of keys) {
      const v = get(T[l.code], k) ?? get(T.en, k);
      if (typeof v !== 'string' || !v.trim()) missing.push(`${l.code}:${k}`);
    }
    expect(missing).toEqual([]);
  });

  it('translates the hero headline, caption and every scene string in all 14 languages', () => {
    const sceneKeys = Object.keys(get(T.tr, 'scene') as Dict);
    expect(sceneKeys.length).toBeGreaterThanOrEqual(14);
    const own = ['hero.h1', 'stage.note', ...sceneKeys.map((k) => `scene.${k}`)];
    for (const l of LANGS) for (const k of own) {
      const v = get(T[l.code], k);
      expect(typeof v === 'string' && v.trim().length > 0, `${l.code}:${k}`).toBe(true);
    }
    // only English (and the languages it is borrowed into) may share the English sample sentences
    for (const l of LANGS.filter((x) => x.code !== 'en')) expect(get(T[l.code], 'scene.l1'), l.code).not.toBe(get(T.en, 'scene.l1'));
  });

  it('gives every language its own copy for every key (no English fallback left)', () => {
    const missing: string[] = [];
    for (const l of LANGS) for (const k of keys) {
      const v = get(T[l.code], k);
      if (typeof v !== 'string' || !v.trim()) missing.push(`${l.code}:${k}`);
    }
    expect(missing).toEqual([]);
  });

  it('ships no unused translation keys', () => {
    // keys read by scripts rather than markup: modal.checkEmail (download dialog), scene.* (3D hero canvas)
    const used = (k: string) => keys.has(k) || k === 'modal.checkEmail' || k.startsWith('scene.');
    const leaves = (o: unknown, p = ''): string[] =>
      Object.entries(o as Dict).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, `${p}${k}.`) : [`${p}${k}`]));
    for (const l of LANGS) expect(leaves(T[l.code]).filter((k) => !used(k)), l.code).toEqual([]);
  });

  it('makes one language-count claim everywhere (50+)', () => {
    const all = JSON.stringify(T) + html;
    expect(all).not.toMatch(/\b99\b|100\+/);
    for (const l of LANGS) {
      for (const k of ['trust.langs', 'faq.a3', 'cta.sub']) expect(get(T[l.code], k), `${l.code}:${k}`).toMatch(/50|৫০/);
    }
  });

  it('labels the scene content as sample content in every language', () => {
    for (const l of LANGS) {
      expect(get(T[l.code], 'scene.sample'), l.code).toBeTruthy();
      expect(get(T[l.code], 'stage.note'), l.code).toBeTruthy();
    }
  });
});

describe('landing stays minimal', () => {
  const count = (re: RegExp) => (html.match(re) || []).length;
  it('keeps the section set small: 4 features, 3 steps, at most 5 FAQ items', () => {
    expect(count(/data-i18n="feat\.\d\.title"/g) - 1).toBe(4); // the sheet stack reuses feat.3.title
    expect(count(/data-i18n="how\.step\d\.title"/g)).toBe(3);
    expect(count(/class="faq-item"/g)).toBeLessThanOrEqual(5);
    expect(count(/data-i18n="privacy\.item\d"/g)).toBeLessThanOrEqual(3);
  });

  it('has no stats band, roles, compare table, account or waitlist forms, or testimonials', () => {
    for (const re of [/class="stats/, /roles\./, /compare\./, /id="account"/, /waitlistEmail/, /users\./, /class="sec-idx/]) expect(html).not.toMatch(re);
  });

  it('keeps the free-plan line and says audio goes to the Velnot server', () => {
    const { T } = loadI18n();
    for (const code of Object.keys(T)) {
      expect(get(T[code], 'faq.a2'), code).toMatch(/<strong>[^<]*[2২]/);
      expect(get(T[code], 'privacy.item1'), code).toMatch(/Velnot/);
      expect(get(T[code], 'privacy.item1'), code).toMatch(/AssemblyAI/);
    }
  });
});

describe('landing assets and content rules', () => {
  it('references only files that exist', () => {
    const missing: string[] = [];
    for (const p of PAGES) {
      for (const m of read(p).matchAll(/(?:src|href)="(\/(?:assets|motion)[^"?#]*)"/g)) if (!fs.existsSync(path.join(SITE, m[1]))) missing.push(`${p}: ${m[1]}`);
    }
    for (const m of read('assets/velnot.css').matchAll(/url\((fonts\/[^)]+)\)/g)) if (!fs.existsSync(path.join(SITE, 'assets', m[1]))) missing.push(`css: ${m[1]}`);
    expect(missing).toEqual([]);
  });

  it('ships the Velnot emblem: favicons, touch icon, manifest, header logo and footer mark on every page', () => {
    const exists = (f: string) => fs.existsSync(path.join(SITE, f));
    for (const f of ['favicon.ico', 'og-image.png', 'site.webmanifest', 'assets/brand/favicon.svg', 'assets/brand/favicon-32.png',
      'assets/brand/apple-touch-icon.png', 'assets/brand/icon-192.png', 'assets/brand/icon-512.png', 'assets/brand/logo-header.svg', 'assets/brand/mark.svg']) {
      expect(exists(f), f).toBe(true);
    }
    for (const p of PAGES) {
      const s = read(p);
      expect(s, p).not.toMatch(/rel="icon"[^>]*href="data:/); // the old inline coral-dot favicons are gone
      expect(s, p).not.toContain('logo-dot');
      for (const needle of ['href="/favicon.ico"', 'href="/assets/brand/favicon.svg"', 'href="/assets/brand/favicon-32.png"',
        'rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png"', 'rel="manifest" href="/site.webmanifest"',
        'class="logo-img" src="/assets/brand/logo-header.svg" alt="Velnot"', 'class="foot-brand"><img src="/assets/brand/mark.svg"']) {
        expect(s, `${p}: ${needle}`).toContain(needle);
      }
    }
    const manifest = JSON.parse(read('site.webmanifest')) as { name: string; icons: { src: string; sizes: string }[] };
    expect(manifest.name).toBe('Velnot');
    expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const i of manifest.icons) expect(exists(i.src), i.src).toBe(true);
  });

  it('points og:image and twitter:image at the 1200x630 emblem card', () => {
    const png = fs.readFileSync(path.join(SITE, 'og-image.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    for (const p of ['index.html', 'otter-ai-alternative.html']) {
      expect(read(p), p).toContain('<meta property="og:image" content="https://velnot.com/og-image.png?v=2" />');
      expect(read(p), p).toContain('<meta name="twitter:image" content="https://velnot.com/og-image.png?v=2" />');
    }
  });

  it('self-hosts fonts (no font CDN) and ships their licences', () => {
    for (const p of [...PAGES, 'assets/velnot.css']) expect(read(p)).not.toMatch(/fonts\.(googleapis|gstatic)\.com|use\.typekit|fonts\.bunny/);
    expect(fs.existsSync(path.join(SITE, 'assets/fonts/OFL-Jost.txt'))).toBe(true);
    expect(fs.existsSync(path.join(SITE, 'assets/fonts/jost-cyrillic-wght-normal.woff2'))).toBe(true);
  });

  it('keeps the hero photo web-sized and credits it (CC BY-SA 4.0)', () => {
    expect(fs.statSync(path.join(SITE, 'assets/img/reel-recorder.jpg')).size).toBeLessThanOrEqual(256 * 1024);
    expect(html).toContain('creativecommons.org/licenses/by-sa/4.0/');
    expect(html).toContain('File:Beocord_1100_open_reel_tape_recorder.jpg');
  });

  it('keeps the download path, the support address and no GitHub links or prices', () => {
    expect(html).toContain("'/download/Velnot-Setup.exe'");
    expect(read('vercel.json')).toContain('/download/Velnot-Setup.exe');
    for (const p of PAGES) {
      const s = read(p);
      if (p !== 'otter-ai-alternative.html') expect(s, p).toContain('support@velnot.com');
      expect(s, p).not.toMatch(/github\.com/i);
      expect(s, p).not.toMatch(/[$€£₺]\s?\d|\d\s?(?:USD|EUR|TL)\b|\/mo\b|per month/i);
    }
  });
});
