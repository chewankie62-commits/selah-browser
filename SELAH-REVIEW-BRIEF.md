# Selah Browser — Review Brief

**Prepared for:** external AI review (Claude.ai), Sun Dec 20, 2026
**What this is:** a single self-contained brief on the "Selah" project — an Electron/Chromium desktop+Android browser with optional Christian faith features — so you can review the app and the website without access to the build machine. Everything below is stated as factually as possible, including the unflattering parts.

---

## 1. The one-paragraph pitch

Selah is a free, no-account, no-telemetry browser built on Chromium (via Electron 45.8.2 / Chromium 156), version 2.1.0, for Windows, macOS, Linux, and Android. It works as a normal Chromium-family browser (tabs, history, bookmarks, downloads, workspaces, private tabs, reader view), and adds three *optional* faith features: a **start page with a daily KJV verse**, an **offline, on-device "Counsel" advisor** that answers what you type with a King James verse, plain advice, and concrete steps (rules-based, not an LLM; crisis vocabulary gets a 988-lifeline response), and a **content "Guard"** — an on-device hostname/URL-pattern filter (311 domains, 7 categories, 3 strictness levels + forced safe-search + tracker blocking) with a PIN lock so it can't be silently disabled. The project's stated ethos is radical honesty about limits: the site calls the Guard "a fence, not a promise," and the Counsel page says it is "not a person, not a pastor, not a therapist."

**Live website:** https://selah-browser.vercel.app (production alias on Vercel; project `selah-browser`, team `build-your-website1`, project id `prj_BCEFjem43Ir53POghRfgamx2Vjkm`). The site is a single self-contained `index.html` (142,743 bytes; screenshots embedded as base64 webp) deployed from the `web-vercel/` folder of the repo via the Vercel CLI.

**Status of download links:** the site links to `https://github.com/chewankie62-commits/selah-browser/releases/latest/download/<artifact>` for 6 files. The GitHub release **has not been created yet** (links 404 until the owner uploads the `dist/` artifacts to a release named `selah-browser`). That is the single remaining shipping step.

---

## 2. Repository map (what to picture)

```
selah/                          (workspace root, not yet a git repo)
├── package.json                name selah-browser, v2.1.0, electron 45.8.2
├── electron/
│   ├── main.js                 1,923 lines — the whole browser main process
│   ├── preload.js              19 lines — contextBridge IPC surface only
│   └── store.js                373 lines — settings persistence + PIN-protected keys
├── shared/
│   ├── guard.js                384 lines — domain lists, schemes, safe search, trackers
│   ├── counsel.js              155 lines — offline counselor engine
│   ├── content.js              398 lines — 176 KJV verses, 69 advice entries, themes
│   ├── browser-data.js         494 lines — search engines, bangs, trackers
│   └── bookmarks.js            69 lines  — HTML bookmark import/export
├── renderer/                   chrome UI (titlebar, tabs, settings) + CSP meta
├── selah:// pages              start (verse + tiles), counsel chat, reader, guard-block
├── android/                    APK project; signing keystore android/selah-release.keystore
├── build/certs/                selah-project-selfsigned.pfx/.cer (Windows signing)
├── scripts/
│   ├── preview-server.js       487 lines — static allowlist server + JSON APIs
│   ├── auto-loop.sh            unattended 5-min loop: check → rebuild → verify → restart
│   ├── check.js                static test suite (101 checks)
│   ├── test-all.js             integration suite (101 checks incl. live API + net)
│   ├── test-ui.js              28 real-Chromium UI checks (playwright-core + @sparticuz/chromium)
│   └── build-*.sh, sign-windows.ps1, after-pack.js (resedit icon/version, jsign)
├── web-vercel/                 the deployed site (index.html, index.template.html, robots.txt, vercel.json, verify screenshots)
├── web/                        older deploy bundle (docs, api/, releases.json)
└── dist/                       signed release artifacts (below)
```

Roughly 4,300 lines of first-party JS. No framework; vanilla HTML/CSS/JS throughout.

---

## 3. Security model (the surface to attack)

- **Electron hardening:** `app.enableSandbox()`, `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webviewTag: false`. Renderer talks to main only via a 19-line preload that exposes a narrow IPC surface.
- **Scheme hardening** (`shared/guard.js → schemeOf / isUnsafeScheme`): navigation to these is blocked or unwrapped: `file:`, `blob:`, `data:`, `javascript:`, `vbscript:`, `about:`, `chrome:`, `chrome-extension:`, `devtools:`, `filesystem:`, `moz-extension:`, `ms-msdt:`, `res:`, `search-ms:`, `wyciwyg:`, and `view-source:` (unwrapped to the inner URL, then re-checked). http/https are allowed and `upgradeHttps` upgrades where sensible.
- **Guard filter:** `DOMAINS` = 7 category lists — adult 70, gambling 107, substances 18, occult 37, hatred 22, piracy 41, scams 16 = **311 total**. Levels: Light (adult+hatred), Balanced (default, adds gambling/occult/substances + tracker blocking), Strict (adds piracy/scams). `enforceSafeSearch` rewrites search-engine URLs; `isTracker` drops tracking requests.
- **PIN protection:** `store.js` `settings:set` IPC strips protected keys (`guardPinHash`, `guardFailedAttempts`, `guardLockoutUntil`, `guardLocked`, `sitePermissions`, `focusUntil`) so a compromised renderer can't flip Guard off. PIN is scrypt-hashed; 5 wrong attempts → lockout. Dedicated IPC: `guard:setPin / unlock / lock / clearPin`.
- **TLS:** any certificate error destroys the view and shows an error page (fail closed, no bypass button).
- **External opens:** `shell.openExternal` restricted to http(s) with domain validation (no `file://`, no scheme smuggling).
- **Downloads:** parallel downloading enabled; dangerous extensions (`.exe/.msi/.bat/…`) get a warning toast before saving.
- **CSP:** meta CSP on renderer pages; selah:// pages served from built-in handlers only.
- **Private tabs:** separate in-memory partition (`selah-private`), excluded from history/session restore, `private:exit` clears the session. The UI states that sites and the network still see the connection.
- **Preview server:** file allowlist, SSRF/DNS-rebinding guard, never exposes `build/certs` or `node_modules` (tested).

**Known deliberate gaps (disclosed in the product itself):** the Guard checks hostnames/URL patterns only — it cannot read page content, cannot catch a domain it has never seen, and is not a malware scanner. The PIN is "friction for an honest person — not a jail."

---

## 4. The Counsel engine (review this hard)

`shared/counsel.js` — fully offline, no network calls. Input → `normalizeInput` → keyword match against topic list (21 topics: purity has first-match priority, then anger, anxiety, drinking, gambling, lying, laziness, pride, forgiveness, etc.) → theme → `pickForTheme` chooses from 176 verses + 69 advice entries (deterministic per `dayNumber/dateKey`, so verse-of-the-day is stable per day). Output shape: `{ crisis, topic, theme, opener, verse, advice, steps[], crisisNote }`.

Crisis detection (`isCrisis`) on words like suicide/self-harm vocabulary replaces normal advice with: *"Please do not carry this alone tonight. In the US you can call or text 988 (Suicide & Crisis Lifeline)… Your life is worth a phone call."* plus the step "Tell a person you trust tonight."

The UI copy is explicit: rules-based advisor, not an LLM, not a pastor/therapist; works with the network unplugged — that's the point.

**Interesting review questions:** Can contrived inputs elicit a mismatched verse (proof-texting risk)? Does the keyword matcher false-positive on innocuous text ("I killed it at work" → anger?)? Does crisis coverage miss common phrasings? Does it ever give advice that delays real help?

---

## 5. Verified test status (run today, Dec 20 2026)

| Suite | Command | Result |
|---|---|---|
| Static checks | `npm run check` | **101 / 101 passed** |
| Integration (live APIs, network, Guard decisions) | `npm run test:integration` | **101 / 101 passed** against the current preview server |
| Real-Chromium UI | `scripts/test-ui.js` (playwright-core + @sparticuz/chromium, headless) | **28 / 28 passed** (last full run) |

⚠️ **Test-environment gotcha (honest):** the integration suite defaults to `http://127.0.0.1:8080`, where a **stale, older preview server (v2.0.0 data) is still listening** and cannot be killed from the shell namespace (orphaned from a previous session — visible on the port, invisible to `kill`). Against that stale server 2/101 fail (`/api/checksums` empty, `/api/releases` has old format). Run `SELAH_PREVIEW_URL=http://127.0.0.1:8084 npm run test:integration` → 101/101. The live preview used by the loop is on **8084** (`/api/version` returns `selah-preview-8084-<hash16>`).

---

## 6. Release artifacts (in `dist/`, all built & signed today)

| Artifact | Size | SHA-256 (first 16 shown; full hashes printed on the site) |
|---|---|---|
| `Selah-Setup-2.1.0.exe` | ~115.5 MB | `014ffe4ca64c0590…` |
| `Selah-Portable-2.1.0.exe` | ~105.0 MB | `c081ec3242508fc1…` |
| `Selah-2.1.0.apk` | ~57 KB | `a77d4f21016befb8…` |
| `Selah-2.1.0-Linux-x86_64.AppImage` | ~96.7 MB | `197ec235529782ef…` |
| `Selah-2.1.0-macOS-arm64.zip` | ~112.2 MB | `29b69a432ff703b6…` |
| `Selah-2.1.0-macOS-x64.zip` | ~116.2 MB | `139b62a2b0365713…` |

- Windows binaries: **Authenticode-signed with the project's own self-signed certificate** (jsign + `build/certs/selah-project-selfsigned.pfx`; icon/version metadata via resedit). No CA-verified identity → SmartScreen will warn until reputation accumulates. The site says this openly.
- macOS zips: **unsigned** (no Apple developer account) → right-click → Open. Site says so.
- APK: signed with `android/selah-release.keystore` (sideload; no Play Store).
- Build scripts: `scripts/build-desktop-all.sh`, `scripts/build-android.sh`. Known flake: **7za can OOM-crash** the portable target at `-mx=9` compression (`compression: "maximum"` in package.json); re-running the standalone portable build usually succeeds.

---

## 7. Website state (what you can check live)

- **URL:** https://selah-browser.vercel.app — deployed today via Vercel CLI (device-flow auth), production alias assigned, "Ready in 6s".
- **Content:** hero with platform auto-detection (JS picks the right download for the visitor's OS), feature grid, Counsel section with a real screenshot, Guard section with the honest-limits note, download table **with each file's real size and SHA-256** (they match `dist/` — verified), 7 FAQ entries (free-how/why, Chrome-differs, AI-offline, teen-vs-PIN, no-iPhone-legal-reality, extension-subset honesty, SmartScreen warning), footer disclaimers (not affiliated, trademark not cleared, KJV public domain).
- **Verified in headless Chromium:** correct h1, 7 links to `github.com/chewankie62-commits/...`, both embedded images load, **zero console errors**.
- Also in the repo: `web-vercel/vercel.json` (security headers — not in the deployed payload because the API path can't inline JSON-in-JSON; headers are nice-to-have, not applied yet) and `web/` (older bundle with docs + serverless API functions, superseded).

---

## 8. Known open items / bugs (current and real)

1. **GitHub release not yet created** — the site's 6 download links 404 until `chewankie62-commits/selah-browser` release `selah-browser` exists with the `dist/` files attached. (The owner answered "chewankie62-commits" as the GitHub username; release upload is the pending manual step.)
2. **Stale preview servers** on ports 8080–8082 (and possibly 8086/9567) from earlier sessions can't be killed from the current shell namespace; workaround is walking to new ports (currently 8084). Integration tests must be pointed at 8084 explicitly.
3. **7za OOM** on the Windows-portable build at max compression (retry succeeds; `compression: "maximum"` still set).
4. **No updater story yet** — manual download & replace; nothing checks for updates (consistent with no-telemetry, but worth calling out in review).
5. **No git repo yet** — the workspace is not under version control; no tags/releases process beyond the manual GitHub release.
6. **iOS is legally impossible** (Apple WebKit-only requirement) — documented, not fixable; don't flag it as a gap as if unnoticed.
7. **Chrome extension support is a subset** — unpacked-only loading, some store extensions won't work; disclosed in FAQ.
8. **Trademark not cleared** — "Selah" is a working title; disclosed in the footer.

---

## 9. Where an external review would help most

1. **Claims audit** — the brand is honesty. Check every claim on the live site against the code: "0 trackers in the app — no telemetry," "the AI never leaves your device," "SHA-256 printed so you can verify," "a fence, not a promise." Find a claim the code doesn't back up → that's the top finding.
2. **Electron attack surface** — review `electron/main.js` (1,923 lines) as a reviewer would: IPC handler by handler. Can a malicious page (webview content is untrusted web content) reach `settings:set` with protected keys? (Design says stripped — verify.) Any handler that takes a path/URL and does something with it? Download flow? `openExternal` bypasses (e.g., `https://evil\n`? IDN? non-http scheme wrapped in view-source?)?
3. **Scheme blocklist completeness** — anything missing that Chromium honors (e.g., `chrome-untrusted:`, `isolated:`, `edge:`-style schemes, UNC paths via file: variants)? Is `view-source:` unwrapping recursive-safe (`view-source:view-source:…`)?
4. **Counsel robustness** — adversarial inputs, false-positive crisis triggers, mismatched-verse (proof-text) risk, and whether the "not a therapist" caveat is prominent enough in-product (not just on the site).
5. **Guard realism** — DPIY bypass (proxies, alternate DNS, new domains), category edges (e.g., `substances` only 18 domains — thin?), tracker list size/maintenance.
6. **Privacy verification** — the app claims zero telemetry: confirm no analytics endpoints, no crash reporting, no update pings anywhere in main.js/preload/renderer.

---

## 10. Reproduce/verify commands (on the build machine)

```bash
npm run check                                  # 101 static checks
SELAH_PREVIEW_URL=http://127.0.0.1:8084 npm run test:integration   # 101 integration checks
NODE_PATH=/tmp/selahqa/node_modules SELAH_PREVIEW_URL=http://127.0.0.1:8084 node scripts/test-ui.js  # 28 UI checks
curl -s http://127.0.0.1:8084/api/checksums    # real hashes; must match dist/
sha256sum dist/*                               # compare with the table on the live site
cd web-vercel && npx vercel deploy --prod --yes # redeploy the site (device-flow auth already granted)
```

## 11. Provenance & honesty note

Selah was built largely in AI agent sessions (Arena.ai agent, December 2026), including this brief. Everything above reflects the workspace state as of Dec 20, 2026: test results were re-run and quoted exactly; the two integration failures against the stale port-8080 server are reported rather than hidden; the missing GitHub release and unsigned/self-signed code-signing situation are stated as-is. The project's own bar is "honest where it counts" — hold this brief to the same standard.
