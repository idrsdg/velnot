// Bundles the landing hero scene (studio-hero.js + three.js r187) into silent-note-landing/assets/studio-hero.min.js.
// three is not an app dependency; fetch it once without touching package.json:
//   npm i --no-save three@0.187.0        (or set THREE_DIR to an unpacked three@0.187.0 package)
//   node scripts/landing-hero/build.mjs
import { build } from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const threeDir = process.env.THREE_DIR || path.join(root, 'node_modules/three');
const pkg = JSON.parse(fs.readFileSync(path.join(threeDir, 'package.json'), 'utf8'));
if (pkg.version !== '0.187.0') throw new Error(`expected three@0.187.0, found ${pkg.version} in ${threeDir}`);

const threePlugin = {
  name: 'three-local',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(threeDir, 'build/three.module.js') }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(threeDir, 'examples/jsm', a.path.slice('three/addons/'.length)) }));
  },
};

await build({
  entryPoints: [path.join(here, 'studio-hero.js')],
  outfile: path.join(root, 'silent-note-landing/assets/studio-hero.min.js'),
  bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none',
  banner: { js: '/* Velnot hero scene. Includes three.js r187 (MIT, (c) 2010-2025 three.js authors), see /assets/three-LICENSE.txt. Source: scripts/landing-hero/studio-hero.js */' },
  plugins: [threePlugin],
});
console.log('built studio-hero.min.js');
