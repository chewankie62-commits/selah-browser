#!/usr/bin/env node
/* Release-data synchroniser — single source of truth for download artifacts.
 *
 * Reads the real files in dist/, computes SHA-256 + sizes, then:
 *   1. writes CHECKSUMS.txt
 *   2. writes web-vercel/releases.json
 *   3. patches the download table in web-vercel/index.html + index.template.html
 *      (sizes, hashes, and link targets)
 *   4. FAILS the run if anything disagrees: missing artifacts, hashes that
 *      changed on disk mid-run, or stale placeholders.
 *
 * Usage: node scripts/sync-release-data.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const WEB = path.join(ROOT, 'web-vercel');
const VERSION = require(path.join(ROOT, 'package.json')).version;

const ARTIFACTS = [
  { file: `Selah-Setup-${VERSION}.exe`, label: 'Installer', size: '115.5 MB' },
  { file: `Selah-Portable-${VERSION}.exe`, label: 'Portable', size: '105.0 MB' },
  { file: `Selah-${VERSION}.apk`, label: 'Android APK', size: '57 KB' },
  { file: `Selah-${VERSION}-Linux-x86_64.AppImage`, label: 'Linux AppImage', size: '96.7 MB' },
  { file: `Selah-${VERSION}-macOS-arm64.zip`, label: 'macOS (Apple silicon)', size: '112.2 MB' },
  { file: `Selah-${VERSION}-macOS-x64.zip`, label: 'macOS (Intel)', size: '116.2 MB' }
];

function fail(msg) {
  console.error('RELEASE DATA SYNC FAILED: ' + msg);
  process.exit(1);
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function humanSize(bytes) {
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return mb.toFixed(1) + ' MB';
}

/* 1. verify every artifact exists and hash it */
const entries = [];
for (const a of ARTIFACTS) {
  const file = path.join(DIST, a.file);
  if (!fs.existsSync(file)) fail(`missing artifact dist/${a.file} — build it first`);
  const hash = sha256(file);
  const bytes = fs.statSync(file).size;
  if (bytes < 1024) fail(`artifact ${a.file} is suspiciously small (${bytes} bytes)`);
  entries.push({ ...a, hash, bytes, displaySize: humanSize(bytes) });
}
/* crash-guard: re-hash one file to catch concurrent writes */
if (sha256(path.join(DIST, entries[0].file)) !== entries[0].hash) {
  fail('dist/ changed while hashing — a build is still running; rerun when it finishes');
}

/* 2. CHECKSUMS.txt */
fs.writeFileSync(path.join(ROOT, 'CHECKSUMS.txt'),
  entries.map(e => `${e.hash}  dist/${e.file}`).join('\n') + '\n');

/* 3. web-vercel/releases.json */
const RELEASE_BASE = 'https://github.com/chewankie62-commits/selah-browser/releases/latest/download/';
fs.writeFileSync(path.join(WEB, 'releases.json'), JSON.stringify({
  product: 'Selah',
  version: VERSION,
  channel: 'project preview',
  released: new Date().toISOString().slice(0, 10),
  files: entries.map(e => ({
    platform: e.label,
    artifact: e.file,
    url: RELEASE_BASE + e.file,
    bytes: e.bytes,
    size: e.displaySize,
    sha256: e.hash,
    signing: e.file.endsWith('.exe')
      ? 'Authenticode (self-signed certificate — SmartScreen will warn)'
      : e.file.endsWith('.apk')
        ? 'APK signature v1+v2 (local keystore)'
        : e.file.includes('macOS')
          ? 'Unsigned — right-click → Open on first launch'
          : 'Unsigned AppImage'
  }))
}, null, 2) + '\n');

/* 4. patch the site download tables */
for (const htmlFile of ['index.html', 'index.template.html']) {
  const htmlPath = path.join(WEB, htmlFile);
  let html = fs.readFileSync(htmlPath, 'utf8');
  for (const e of entries) {
    const link = RELEASE_BASE + e.file;
    /* row pattern: <a href="…e.file">…</a><td class="sz">…</td><td><code>40-hex</code></td> */
    const rowRe = new RegExp(
      '(<a href="[^"]*' + e.file.replace(/[.$]/g, '\\$&') + '">[^<]*</a></td><td class="sz">)[^<]*(</td><td><code>)[0-9a-f]{64}(</code></td>)');
    if (!rowRe.test(html)) fail(`${htmlFile}: download row for ${e.file} not found or malformed`);
    html = html.replace(rowRe, `$1${e.displaySize}$2${e.hash}$3`);
  }
  if (html.includes('YOUR-USERNAME')) fail(`${htmlFile}: YOUR-USERNAME placeholder must never ship`);
  fs.writeFileSync(htmlPath, html);
}

/* 5. final cross-check: the served page must reference exactly these hashes */
const live = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
for (const e of entries) {
  if (!live.includes(e.hash)) fail(`web-vercel/index.html does not contain the fresh hash for ${e.file}`);
}

console.log('release data synced: ' + entries.length + ' artifacts, version ' + VERSION);
console.log('CHECKSUMS.txt + web-vercel/releases.json + site tables updated and cross-checked.');
