'use strict';
/* Generates Android app assets from shared data:
 *  - guard-blocklist.json (all Guard domain lists, flat categories)
 *  - verses.js (shared/content.js copied verbatim; it is dependency-free)
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'android', 'assets');
fs.mkdirSync(out, { recursive: true });

const guard = require('../shared/guard');
const blocklist = {};
for (const [category, domains] of Object.entries(guard.DOMAINS)) {
  blocklist[category] = domains.map(d => String(d).toLowerCase());
}
fs.writeFileSync(path.join(out, 'guard-blocklist.json'), JSON.stringify(blocklist), 'utf8');

const contentSrc = fs.readFileSync(path.join(root, 'shared', 'content.js'), 'utf8');
fs.writeFileSync(path.join(out, 'verses.js'), contentSrc, 'utf8');

const total = Object.values(blocklist).reduce((n, a) => n + a.length, 0);
console.log('Android assets written: guard-blocklist.json (' + total + ' domains), verses.js');
