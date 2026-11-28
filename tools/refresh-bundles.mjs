#!/usr/bin/env node
// Copies the built bundles of the DogeJS product repositories into site/.
//
//   node tools/refresh-bundles.mjs --repos <folder> [--dry-run]
//
// <folder> holds a checkout of each product repository next to the others (core, backends, pay-button, ...),
// each already built (npm install && npm run build). The files below are plain copies of a build output.
// Three bundles are built into the website by the product repository itself, because they are more than one
// file (run these inside the product repository, with SITE_DIR pointing at this repository):
//   browser-utilities   SITE_DIR=../website npm run build:site     -> site/tools/
//   wallet              SITE_DIR=../website npm run build:site     -> site/wallet/app/
//   light-node          SITE_DIR=../website npm run build:site     -> site/lib/node-verify.js
// Afterwards run `npm run stamp` so browsers and the CDN never mix old and new files.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, '..', 'site');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const i = args.indexOf('--repos');
if (i < 0 || !args[i + 1]) { console.error('usage: node tools/refresh-bundles.mjs --repos <folder with the built product repositories> [--dry-run]'); process.exit(2); }
const repos = resolve(args[i + 1]);

// [file in site/, repository, file in the repository's dist/]
const COPIES = [
  ['pay.js', 'pay-button', 'dist/pay.js'],
  ['signin.js', 'sign-in', 'dist/signin.js'],
  ['shop/shop.js', 'shop-mode', 'dist/shop.js'],
  ['link/link.js', 'payment-links', 'dist/link.js'],
  ['p/p.js', 'payment-links', 'dist/p.js'],
  ['t/t.js', 'payment-links', 'dist/t.js'],
  ['tip/tip.js', 'payment-links', 'dist/tip.js'],
  ['watch/watch.js', 'watch', 'dist/watch.js'],
  ['lib/core.js', 'core', 'dist/index.mjs'],
  ['lib/backends.js', 'backends', 'dist/index.mjs'],
];

let missing = 0;
for (const [to, repo, from] of COPIES) {
  const src = join(repos, repo, from);
  const dest = join(site, to);
  if (!existsSync(src)) { console.log(`MISSING  ${repo}/${from} (build it first)`); missing++; continue; }
  console.log(`${dryRun ? 'would copy' : 'copy'}  ${repo}/${from} (${statSync(src).size} bytes) -> site/${to}`);
  if (!dryRun) { mkdirSync(dirname(dest), { recursive: true }); copyFileSync(src, dest); }
}
console.log('\nNot handled here: tools/, wallet/app/ and lib/node-verify.js (see the header of this file).');
console.log('Next: npm run stamp, npm run preview, npm run check, then npm run deploy:dry-run.');
process.exit(missing ? 1 : 0);
