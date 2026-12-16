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

  it('translates the hero headline, caption and every app-mock string in all 14 languages', () => {
    const sceneKeys = Object.keys(get(T.tr, 'scene') as Dict);
    expect(sceneKeys.sort()).toEqual(['alt', 'l1', 'l2', 'l3', 'rec', 'sample', 'speaker', 't1', 't2', 't3', 'todo']);
    for (const l of LANGS) expect(Object.keys(get(T[l.code], 'scene') as Dict).sort(), l.code).toEqual(sceneKeys);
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
    // keys read by scripts rather than markup: modal.checkEmail (download dialog)
    const used = (k: string) => keys.has(k) || k === 'modal.checkEmail';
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

  it('labels the app mock as sample content in every language', () => {
    for (const l of LANGS) {
      expect(get(T[l.code], 'scene.sample'), l.code).toBeTruthy();
      expect(get(T[l.code], 'stage.note'), l.code).toBeTruthy();
    }
    // both panels of the mock carry the sample tag, and the caption under it says so too
    expect(html.match(/class="tag" data-i18n="scene\.sample"/g)).toHaveLength(2);
    expect(html).toContain('class="hero-cap" data-i18n="stage.note"');
    expect(html).toContain('data-i18n-aria="scene.alt"');
  });
});

describe('landing stays minimal', () => {
  const count = (re: RegExp) => (html.match(re) || []).length;
  it('keeps the section set small: 3 features, 3 steps, at most 5 FAQ items', () => {
    expect(count(/data-i18n="feat\.\d\.title"/g)).toBe(3);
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
      'assets/brand/apple-touch-icon.png', 'assets/brand/icon-192.png', 'assets/brand/icon-512.png', 'assets/brand/logo-header.svg', 'assets/brand/logo-header-dark.svg', 'assets/brand/mark.svg', 'assets/brand/mark-dark.svg']) {
      expect(exists(f), f).toBe(true);
    }
    for (const p of PAGES) {
      const s = read(p);
      expect(s, p).not.toMatch(/rel="icon"[^>]*href="data:/); // the old inline coral-dot favicons are gone
      expect(s, p).not.toContain('logo-dot');
      expect(s, p).not.toContain('logo-header-light.svg'); // v1 lamp emblem header
      for (const needle of ['href="/favicon.ico"', 'href="/assets/brand/favicon.svg"', 'href="/assets/brand/favicon-32.png"',
        'rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png"', 'rel="manifest" href="/site.webmanifest"',
        'class="logo-img" src="/assets/brand/logo-header.svg" alt="Velnot" width="115" height="40"', 'class="foot-brand"><img src="/assets/brand/mark.svg"']) {
        expect(s, `${p}: ${needle}`).toContain(needle);
      }
    }
    const manifest = JSON.parse(read('site.webmanifest')) as { name: string; icons: { src: string; sizes: string }[] };
    expect(manifest.name).toBe('Velnot');
    expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const i of manifest.icons) expect(exists(i.src), i.src).toBe(true);
    expect(exists('assets/brand/logo-header-light.svg')).toBe(false);
  });

  it('uses the v2 "Dalga V" emblem: five bars, coral record head, no v1 lamp/wave', () => {
    for (const f of ['assets/brand/mark.svg', 'assets/brand/logo-header.svg', 'assets/brand/favicon.svg']) {
      const s = read(f);
      expect(s.match(/<rect class="b b\d"/g), f).toHaveLength(5);
      expect(s, f).toContain('#FF6B5B');
      expect(s, f).not.toMatch(/class="lamp"|class="wave"/);
    }
    expect(read('assets/brand/logo-header.svg')).toContain('#0B1024'); // navy bars on the light header
    expect(read('assets/brand/logo-header-dark.svg')).toContain('#F4F5F8');
    const touch = fs.readFileSync(path.join(SITE, 'assets/brand/apple-touch-icon.png'));
    expect([touch.readUInt32BE(16), touch.readUInt32BE(20)]).toEqual([180, 180]);
  });

  it('points og:image and twitter:image at the 1200x630 emblem card', () => {
    const png = fs.readFileSync(path.join(SITE, 'og-image.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    for (const p of ['index.html', 'otter-ai-alternative.html']) {
      expect(read(p), p).toContain('<meta property="og:image" content="https://velnot.com/og-image.png?v=3" />');
      expect(read(p), p).toContain('<meta name="twitter:image" content="https://velnot.com/og-image.png?v=3" />');
    }
  });

  it('self-hosts fonts (no font CDN) and ships their licences', () => {
    for (const p of [...PAGES, 'assets/velnot.css']) expect(read(p)).not.toMatch(/fonts\.(googleapis|gstatic)\.com|use\.typekit|fonts\.bunny/);
    expect(fs.existsSync(path.join(SITE, 'assets/fonts/OFL-Jost.txt'))).toBe(true);
    expect(fs.existsSync(path.join(SITE, 'assets/fonts/jost-cyrillic-wght-normal.woff2'))).toBe(true);
  });

  it('has no 3D scene, WebGL bundle or hero photo left', () => {
    for (const f of ['assets/studio-hero.min.js', 'assets/three-LICENSE.txt', 'assets/img/reel-recorder.jpg', 'assets/spring.js']) {
      expect(fs.existsSync(path.join(SITE, f)), f).toBe(false);
    }
    expect(fs.existsSync(path.resolve(SITE, '../scripts/landing-hero'))).toBe(false);
    for (const p of PAGES) expect(read(p), p).not.toMatch(/studio-hero|reel-recorder|three\.js|webgl|creativecommons/i);
    expect(read('assets/landing.js')).not.toMatch(/webgl|getContext/i);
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

describe('landing hero app mock (light theme)', () => {
  const css = read('assets/velnot.css');
  const js = read('assets/landing.js');

  it('renders the product mock in HTML: record dot, timer, waveform, 3 speaker-labelled lines, 3 action items', () => {
    expect(html).toContain('id="heroApp"');
    expect(html).toMatch(/class="app-rec"><i class="rec-dot"><\/i><span data-i18n="scene\.rec">/);
    expect(html).toContain('id="recTime"');
    expect(html).toContain('id="recWave"');
    expect(html.match(/class="tx-line"/g)).toHaveLength(3);
    for (const k of ['l1', 'l2', 'l3', 't1', 't2', 't3']) expect(html).toContain(`data-i18n="scene.${k}"`);
    expect(html.match(/data-i18n="scene\.speaker"/g)).toHaveLength(3);
    expect(html.match(/<svg class="cb"/g)).toHaveLength(3);
    expect(html).not.toMatch(/<canvas|class="hero-stage"|sheets-stage|ON AIR/);
  });

  it('shows the final state with reduced motion (CSS and JS)', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none !important/);
    expect(css).toMatch(/\.rm \*/);
    // the hidden-until-animated state only applies once JS marks the window live
    expect(css).toMatch(/\.app\.is-live \.tx-line \{ opacity: 0/);
    expect(js).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
    expect(js).toMatch(/if \(RM\) \{ app\.classList\.add\('is-done'\);[^}]*classList\.add\('in'\)/);
    expect(js.indexOf("classList.add('is-live')")).toBeGreaterThan(js.indexOf('if (RM)'));
  });

  it('uses the pastel lavender palette (no white page) and keeps the emblem colours in the logo', () => {
    expect(css).toContain('color-scheme: light');
    expect(css).toMatch(/--bg: #EDE7FB/);
    expect(css).toMatch(/--bg-3: #D9CCF5/);
    expect(css).toMatch(/--peri: #7C6BD6/);
    expect(css).toMatch(/--pink: #F6B8C1/);
    expect(css).toMatch(/--ink: #23203A/);
    expect(css).not.toMatch(/--bg: #FFFFFF|--foam|--navy|ON AIR/i);
    for (const p of PAGES) expect(read(p), p).toContain('<meta name="theme-color" content="#EDE7FB" />');
    const logo = read('assets/brand/logo-header.svg');
    expect(logo).toContain('#0B1024');
    expect(logo).toContain('#FF6B5B');
  });

  it('meets WCAG AA (4.5:1) for every text colour on the ground it sits on', () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const tok = (name: string) => (css.match(new RegExp(`--${name}: (#[0-9A-Fa-f]{6})`)) || [])[1];
    const pairs: [string, string][] = [
      ['ink', 'bg'], ['ink-2', 'bg'], ['ink-3', 'bg'], ['ink-2', 'bg-3'], ['peri-ink', 'bg-3'], ['peri-ink', 'bg'],
      ['ink-2', 'blush'], ['ink-3', 'paper'], ['peri-ink', 'paper'], ['ink', 'pink'], ['ink', 'night'],
    ];
    for (const [fg, bg] of pairs) {
      const a = fg === 'ink' && bg === 'night' ? '#F4EFFF' : tok(fg), b = tok(bg);
      expect(a && b, `${fg}/${bg}`).toBeTruthy();
      expect(ratio(a as string, b as string), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('landing editorial layout (no text-left / visual-right split)', () => {
  const css = read('assets/velnot.css');
  const hero = html.slice(html.indexOf('<section class="hero"'), html.indexOf('</section>', html.indexOf('<section class="hero"')));

  it('stacks the hero: masthead with the dateline of facts, headline, lede, then the full-width transcript document', () => {
    const order = ['class="masthead', 'class="hero-facts"', '<h1', 'class="lede"', 'class="hero-visual"'].map((n) => hero.indexOf(n));
    expect(order.every((i) => i >= 0), String(order)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // the facts sit inside the masthead line, not in a band of their own
    const mast = hero.slice(hero.indexOf('class="masthead'), hero.indexOf('<h1'));
    expect(mast).toContain('class="hero-facts"');
    expect(hero).not.toMatch(/hero-in|hero-copy/);
    expect(css).not.toMatch(/\.hero-in\s*\{/);
  });

  it('keeps the whole recording card in the first screen on laptops (1280x720 and up)', () => {
    // Measured in Chrome at 1440x900, 1512x800 and 1280x720: the card ends above the fold. These rules hold that budget.
    // Headline scales with the smaller of width and height and tops out near 100px (it was 196px and pushed the card off screen).
    const h1 = css.match(/\.hero h1 \{[^}]*font-size: clamp\((\d+)px, min\(\d+(?:\.\d+)?vw, \d+(?:\.\d+)?vh\), (\d+)px\)/);
    expect(h1, 'hero h1 clamp with min(vw, vh)').not.toBeNull();
    expect(Number(h1![2])).toBeGreaterThanOrEqual(80);
    expect(Number(h1![2])).toBeLessThanOrEqual(110);
    // a tighter rule for short laptop screens
    expect(css).toMatch(/@media \(min-width: 760px\) and \(max-height: 760px\) \{[^@]*\.hero h1 \{[^}]*vh/);
    // gaps between headline, lede, buttons and card stay small
    const px = (sel: string, prop: string) => {
      const m = css.match(new RegExp(`${sel.replace(/[.]/g, '\\.')} \\{[^}]*${prop}: (?:clamp\\(\\d+px, [\\d.]+vh, )?(\\d+)px`));
      return m ? Number(m[1]) : NaN;
    };
    expect(px('.hero h1', 'margin-top')).toBeLessThanOrEqual(32);
    expect(px('.lede', 'margin-top')).toBeLessThanOrEqual(24);
    expect(px('.hero-visual', 'margin')).toBeLessThanOrEqual(32);
    // the hero starts close under the rail
    expect(css).toMatch(/\.hero \{[^}]*padding: (\d|1\d|2\d)px 0/);
    // summary is one compact strip on desktop: heading, label and the three tasks on one line
    expect(css).toMatch(/@media \(min-width: 1000px\) \{\s*\.app-sum \{ flex-wrap: nowrap;/);
  });

  it('puts the summary under the transcript, never beside it', () => {
    expect(hero.indexOf('class="app-sum"')).toBeGreaterThan(hero.indexOf('class="app-tx"'));
    expect(css).toMatch(/\.app-body \{ display: block; \}/);
    expect(css).not.toMatch(/\.app-body \{[^}]*grid-template-columns/);
  });

  it('has no two-column split anywhere and shows the steps as a vertical timeline', () => {
    expect(html).not.toMatch(/class="split"/);
    expect(css).not.toMatch(/\.split \{/);
    expect(html).toMatch(/<ol class="timeline">/);
    expect(html.match(/class="tl-n"/g)).toHaveLength(3);
    for (const band of ['band-lilac', 'band-blush', 'band-lav']) expect(html).toContain(`class="band ${band}"`);
  });

  it('self-hosts the Fraunces heading font with its licence and uses mono in the transcript', () => {
    for (const f of ['fraunces-latin-opsz-normal.woff2', 'fraunces-latin-ext-opsz-normal.woff2', 'OFL-Fraunces.txt']) {
      expect(fs.existsSync(path.join(SITE, 'assets/fonts', f)), f).toBe(true);
    }
    expect(css).toMatch(/--serif: "Fraunces"/);
    expect(css).toMatch(/\.tx-line p \{[^}]*var\(--mono\)/);
  });
});
