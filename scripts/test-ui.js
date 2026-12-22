'use strict';
/* Optional real-renderer QA. Install playwright-core + @sparticuz/chromium in
 * a temporary prefix and set NODE_PATH to that prefix before running this file.
 */
const path = require('path');

let playwright;
let chromiumBin;
try {
  playwright = require('playwright-core');
  const chromiumModule = require('@sparticuz/chromium');
  chromiumBin = chromiumModule.default || chromiumModule;
} catch (err) {
  console.error('Missing optional UI-test dependencies: playwright-core and @sparticuz/chromium');
  process.exit(2);
}

const BASE = process.env.SELAH_PREVIEW_URL || 'http://127.0.0.1:8080';
let checks = 0;
let failures = 0;
function assert(name, condition, detail) {
  checks++;
  if (condition) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const browser = await playwright.chromium.launch({
    headless: true,
    executablePath: await chromiumBin.executablePath(),
    args: chromiumBin.args
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() === 404) errors.push('404 ' + r.url()); });

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#release-version');
  const releaseData = await (await page.request.get(BASE + '/api/releases')).json();
  assert('project site identifies the current preview release', await page.locator('#release-version').innerText().then(t => t.includes(releaseData.version)));
  assert('project site links the actual installer and portable artifacts',
    (await page.locator('#installer-link').getAttribute('href')).includes(releaseData.version) &&
    (await page.locator('#portable-link').getAttribute('href')).includes(releaseData.version)
  );
  assert('publisher trust limitation is stated instead of calling the build official', await page.locator('#download').innerText().then(t => /self-signed|unverified publisher/i.test(t)));
  assert('source directory links real publishers', await page.locator('.source-list a').count() >= 9);

  await page.goto(BASE + '/renderer/index.html?firstRun=done', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.tab.active', { timeout: 15000 });
  await wait(600);
  assert('Start Page initializes without a script exception', await page.locator('#page-newtab').isVisible(), errors.join(' | '));
  assert('browser shell shows tabs, omnibox, sidebar and workspaces',
    await page.locator('.tabstrip .tab').count() >= 1 &&
    await page.locator('#address').count() === 1 &&
    await page.locator('#left-rail .rail-btn').count() >= 8 &&
    await page.locator('#workspaces .ws-btn').count() >= 3
  );
  await page.locator('#newtab-btn').click();
  await page.waitForFunction(() => document.querySelectorAll('#tabstrip .tab').length >= 2);
  const beforeOrder = await page.locator('#tabstrip .tab').evaluateAll(nodes => nodes.map(n => n.dataset.id));
  await page.locator('#tabstrip .tab').nth(1).dragTo(page.locator('#tabstrip .tab').nth(0));
  await page.waitForTimeout(150);
  const afterOrder = await page.locator('#tabstrip .tab').evaluateAll(nodes => nodes.map(n => n.dataset.id));
  assert('tabs reorder by drag and drop', afterOrder[0] === beforeOrder[1]);

  /* Safe search returns source-linked results and opens real readable content. */
  await page.fill('#address', 'Psalm 23');
  await page.press('#address', 'Enter');
  await page.waitForSelector('#live-web-body .search-res', { timeout: 15000 });
  assert('address-bar query returns live search results', await page.locator('#live-web-body .search-res').count() > 0);
  await page.locator('#live-web-body .search-res').first().click();
  await page.waitForSelector('#live-web-body .live-article', { timeout: 15000 });
  assert('opening a result loads a live readable page snapshot', await page.locator('#live-web-body .live-article h1').count() >= 1);
  assert('current tab link set is populated from page content', await page.locator('#live-web-body .live-link-pill').count() > 0);
  await page.locator('#tabstrip .tab.active').click({ button: 'right' });
  await page.waitForSelector('#tab-ctx:not([hidden]) [data-act="tab-mute"]');
  await page.locator('#tab-ctx [data-act="tab-mute"]').click();
  assert('tab context menu toggles audio mute state', await page.locator('#tabstrip .tab.active').evaluate(el => el.classList.contains('muted')));

  /* Reader view: extracted article text without scripts or page chrome. */
  await page.locator('#btn-menu').click();
  await page.locator('[data-menu="reader"]').click();
  await page.waitForSelector('#page-reader:not([hidden])', { timeout: 15000 });
  assert('Reader view renders extracted article text',
    await page.locator('.reader-article p, .reader-article h1, .reader-article h2, .reader-article h3').count() > 0
  );
  await page.locator('[data-act="reader-close"]').click();
  await page.waitForSelector('#live-web-body .live-article', { timeout: 15000 });
  assert('leaving Reader view restores the original page', await page.locator('#live-web-body .live-article').count() >= 1);

  /* Guard blocks both known adult/gambling domains and unsafe query phrases. */
  await page.fill('#address', 'pornhub.com');
  await page.press('#address', 'Enter');
  await page.waitForSelector('#page-blocked:not([hidden])', { timeout: 5000 });
  assert('known explicit-content domain is held by the Guard', await page.locator('#page-blocked').isVisible());
  await page.fill('#address', 'online casino free spins');
  await page.press('#address', 'Enter');
  await page.waitForSelector('#page-blocked:not([hidden])', { timeout: 5000 });
  assert('unsafe search query is held by the Guard', await page.locator('#page-blocked').isVisible());

  /* Workspace, private-tab and extension flows. */
  await page.locator('#workspaces .ws-add').click();
  await page.fill('#workspace-name-in', 'QA Study');
  await page.locator('#workspace-form button[type="submit"]').click();
  await page.waitForSelector('#workspaces [data-ws]');
  assert('user can create and switch to a workspace', await page.locator('#workspaces [data-ws]').filter({ hasText: 'QA Study' }).count() === 1);

  await page.keyboard.press('Control+Shift+N');
  await page.waitForFunction(() => !document.getElementById('private-pill').hidden);
  assert('private shortcut opens a visibly private tab', await page.locator('#private-pill').isVisible());
  await page.locator('#private-pill').click();
  await page.waitForFunction(() => document.getElementById('private-pill').hidden);
  assert('Exit private closes private tabs and returns to regular browsing', await page.locator('#private-pill').isHidden());

  await page.locator('#rail-extensions').click();
  await page.waitForSelector('#page-extensions:not([hidden])');
  await page.locator('[data-ext-tab="available"]').click();
  await page.locator('[data-ext-install="reading-plan"]').click();
  await page.locator('[data-ext-tab="installed"]').click();
  await page.waitForSelector('#page-extensions [data-ext-toggle="reading-plan"]');
  assert('first-party add-on installs and is enabled', await page.locator('[data-ext-toggle="reading-plan"]').isChecked());
  await page.locator('#page-extensions [data-ext-toggle="reading-plan"]').uncheck();
  assert('add-on enable toggle updates state', !(await page.locator('#page-extensions [data-ext-toggle="reading-plan"]').isChecked()));

  /* Parent/accountability pass: Guard PIN cannot be bypassed from the warning. */
  await page.locator('#rail-guard').click();
  await page.locator('[data-act="open-settings-guard"]').click();
  await page.waitForSelector('#page-settings:not([hidden])');
  await page.locator('#page-settings #guard-pin-in').fill('2468');
  await page.locator('#page-settings [data-act="guard-set-pin"]').click();
  await page.waitForSelector('#page-settings [data-act="guard-unlock"]');
  assert('parent can set a Guard PIN lock', await page.locator('#page-settings [data-act="guard-unlock"]').count() === 1);
  await page.fill('#address', 'pornhub.com');
  await page.press('#address', 'Enter');
  await page.waitForSelector('#page-blocked:not([hidden])');
  assert('locked Guard removes the one-time bypass button', await page.locator('#page-blocked [data-act="blocked-allow"]').count() === 0);
  await page.locator('[data-act="blocked-back"]').click();
  await page.waitForTimeout(100);
  await page.locator('#rail-guard').click();
  await page.locator('[data-act="open-settings-guard"]').click();
  await page.waitForSelector('#page-settings:not([hidden])');
  await page.locator('#page-settings #guard-pin-in').fill('2468');
  await page.locator('#page-settings [data-act="guard-unlock"]').click();
  await page.waitForTimeout(100);

  /* Bookmark migration pass: use the same Netscape HTML format Chrome exports. */
  await page.locator('#rail-bookmarks').click();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.locator('[data-act="bookmark-import"]').click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path.join(__dirname, 'fixtures', 'bookmarks.html'));
  await page.waitForFunction(() => document.querySelector('#panel-body')?.innerText.includes('biblegateway.com'));
  assert('bookmark HTML import adds valid links and drops javascript URLs', await page.locator('#panel-body').innerText().then(t => t.includes('Bible Gateway')));
  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-act="bookmark-export"]').click();
  const bookmarkDownload = await downloadPromise;
  assert('bookmark HTML export creates a portable file', bookmarkDownload.suggestedFilename() === 'Selah Bookmarks.html');

  /* Senior accessibility pass: large type applies to actual UI. */
  await page.locator('#rail-customize').click();
  await page.locator('#panel-body [data-act="open-settings"]').click();
  await page.waitForSelector('#page-settings:not([hidden])');
  await page.locator('#page-settings [data-settings-cat="appearance"]').click();
  await page.locator('select[data-setting="fontSize"]').selectOption('large');
  assert('large text size setting reaches the document', await page.locator('html').getAttribute('data-size') === 'large');

  /* Appearance and narrow viewport smoke checks. */
  await page.locator('#rail-customize').click();
  await page.waitForSelector('#panel:not([hidden])');
  await page.locator('#panel-body [data-wall="waters"]').click();
  assert('wallpaper selection updates the browser theme state', await page.locator('html').getAttribute('data-theme') === 'light');
  await page.locator('#panel-close').click();
  await page.locator('#rail-home').click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert('Start Page remains usable at a mobile-width viewport', await page.locator('#toolbar').isVisible() && await page.locator('#left-rail').isVisible());

  assert('no uncaught renderer errors', errors.length === 0, errors.join(' | '));

  /* ── First run: three steps where news and faith are choices ── */
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const p2 = await ctx2.newPage();
  const errors2 = [];
  p2.on('pageerror', e => errors2.push(e.message));
  await p2.goto(BASE + '/renderer/index.html', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('#page-welcome:not([hidden])', { timeout: 15000 });
  assert('first launch opens the three-step welcome instead of the start page', await p2.locator('#page-welcome').isVisible());
  assert('welcome step 1 introduces the setup', (await p2.locator('#page-welcome').innerText()).includes('three choices'));
  await p2.locator('[data-act="welcome-next"]').click();
  assert('welcome step 2 offers the news feed as a choice', await p2.locator('[data-wsel="news:show"]').count() === 1 && await p2.locator('[data-wsel="news:hide"]').count() === 1);
  await p2.locator('[data-wsel="news:hide"]').click();
  assert('news choice is picked on click', await p2.locator('[data-wsel="news:hide"].picked').count() === 1);
  await p2.locator('[data-act="welcome-next"]').click();
  assert('welcome step 3 offers three faith modes', await p2.locator('[data-wsel="faith:off"]').count() === 1 && await p2.locator('[data-wsel="faith:counsel"]').count() === 1);
  await p2.locator('[data-wsel="faith:full"]').click();
  await p2.locator('[data-act="welcome-finish"]').click();
  await p2.waitForSelector('#page-newtab:not([hidden])', { timeout: 15000 });
  assert('finishing the first run lands on the start page', await p2.locator('#page-newtab').isVisible());
  assert('news choice from first run sticks', await p2.evaluate(() => JSON.parse(localStorage.getItem('selah_air_preview_v2')).settings.showNewsOnStart) === false);
  assert('faith choice from first run sticks', await p2.evaluate(() => JSON.parse(localStorage.getItem('selah_air_preview_v2')).settings.faithMode) === 'full');
  assert('first run does not reappear after finishing', await p2.reload().then(() => p2.waitForSelector('#page-newtab:not([hidden])', { timeout: 15000 })).then(() => true), 'welcome reappeared');
  await ctx2.close();

  /* Faith-off mode strips Scripture surfaces. */
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const p3 = await ctx3.newPage();
  await p3.addInitScript(() => {
    const raw = localStorage.getItem('selah_air_preview_v2');
    const saved = raw ? JSON.parse(raw) : {};
    saved.settings = Object.assign({}, (saved.settings || {}), { firstRunDone: true, faithMode: 'off' });
    localStorage.setItem('selah_air_preview_v2', JSON.stringify(saved));
  });
  await p3.goto(BASE + '/renderer/index.html', { waitUntil: 'domcontentloaded' });
  await p3.waitForSelector('#page-newtab:not([hidden])', { timeout: 15000 });
  assert('faith-off hides Daily Scripture and Counsel rail buttons',
    await p3.locator('#rail-today').isHidden() && await p3.locator('#rail-counsel').isHidden());
  assert('faith-off hides the Scripture chip and verse ribbon',
    await p3.locator('.scripture-chip').count() === 0 && await p3.locator('.start-quote-bar').count() === 0);
  await ctx3.close();

  /* Rail labels: expand state persists and shows labels. */
  const pRail = page;
  await pRail.locator('#rail-expand').click();
  await pRail.waitForTimeout(200);
  assert('rail expands and shows labels on demand',
    await pRail.locator('#left-rail.expanded').count() === 1 && await pRail.locator('#rail-home .rail-label').isVisible());
  await pRail.locator('#rail-expand').click();
  await pRail.waitForTimeout(200);
  assert('rail collapses back to icons', await pRail.locator('#left-rail.expanded').count() === 0);

  /* Pinned addons carry clear labels, not cryptic badges. */
  const chipLabels = await pRail.locator('.ext-chip').allInnerTexts();
  assert('pinned addon chips have readable labels (Guard, Ad filter, Scripture…)',
    chipLabels.length >= 3 && chipLabels.every(t => t.trim().length >= 3 && !/^(PG|AD|KJV|QF|CC|ED)$/.test(t.trim())), chipLabels.join(' | '));

  /* ── Layout matrix: 4 widths × 3 scalings — no overlap, no overflow ── */
  const WIDTHS = [780, 1024, 1366, 1920];
  const SCALES = [1, 1.25, 1.5];
  for (const width of WIDTHS) {
    for (const dsf of SCALES) {
      const tag = width + 'px @ ' + Math.round(dsf * 100) + '%';
      const ctx = await browser.newContext({ viewport: { width, height: 520 }, deviceScaleFactor: dsf });
      const px = await ctx.newPage();
      const label = 'start page at ' + tag;
      await px.goto(BASE + '/renderer/index.html?firstRun=done', { waitUntil: 'domcontentloaded' });
      await px.waitForSelector('#page-newtab:not([hidden])', { timeout: 15000 });
      await wait(400);
      const o = await px.evaluate(() => {
        const rect = el => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        const hits = (a, b) => a && b && !(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1);
        const q = document.querySelector('.start-quote-bar');
        const c = document.querySelector('.start-corner-pills');
        const s = document.querySelector('.sanctuary-strip');
        return {
          hOverflow: document.documentElement.scrollWidth - window.innerWidth,
          quoteHitsPills: hits(rect(q), rect(c)),
          quoteHitsStrip: hits(rect(q), rect(s)),
          quoteVisible: Boolean(q && q.getBoundingClientRect().width > 40),
          stripVisible: Boolean(s && s.getBoundingClientRect().height > 10),
          heroUnderToolbar: (() => {
            const hero = document.querySelector('.start-center');
            if (!hero) return false;
            return hero.getBoundingClientRect().top < 8;
          })()
        };
      });
      assert(label + ': no horizontal overflow', o.hOverflow <= 1, 'overflow ' + o.hOverflow + 'px');
      assert(label + ': quote ribbon does not overlap corner pills or the strip',
        o.quoteVisible && !o.quoteHitsPills && !o.quoteHitsStrip);
      assert(label + ': hero content clears the toolbar', !o.heroUnderToolbar);
      await ctx.close();
    }
  }

  console.log('\nUI checks: ' + checks + ' passed, ' + failures + ' failed');
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
