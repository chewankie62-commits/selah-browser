# Privacy Notes

Selah is a local desktop browser project. It does not include a cloud account, profile-sync service, analytics endpoint, or remote telemetry collection. Browser state such as bookmarks, history, workspace names, Guard lists, and local notes is written to the local Selah profile.

## Every Network Request Selah Can Make

Selah's code contains exactly one network-call site (`https.get` in `electron/main.js`, wrapped by `fetchUrlText`). Everything below goes through it or through normal Chromium browsing. Verified 2026-12-21 by code audit plus a traffic capture (Chromium net-log and a local request sink; see "How this was verified").

**1. On launch — update check (default on, can be turned off).**
At most one request every 20 hours: `GET https://api.github.com/repos/chewankie62-commits/selah-browser/releases/latest` with `User-Agent: Mozilla/5.0 SelahBrowser/2.0`. It sends no account, no machine identifier, no install ID, and no usage data — GitHub sees your IP and that header, nothing else. The result and a last-checked timestamp are stored locally. The request goes through the app's own browsing session (`net.fetch`), so it is visible in a net-log capture and subject to any future proxy settings. Turn it off in **Settings → Search & Privacy → "Look for updates"**; with it off, launching Selah makes **zero** automatic network requests (verified — see below).

**2. News feed — opt-in (default off).**
Only when you enable the feed (first run, or Start Page settings) and the feed is on screen: the app requests the publisher RSS feeds listed in `SOURCES.md` — christianitytoday.com, thegospelcoalition.org, relevantmagazine.com, focusonthefamily.com, feeds.bbci.co.uk, feeds.npr.org, pbs.org, feeds.arstechnica.com, nasa.gov — with the same User-Agent header. Results are cached locally for 10 minutes; the Refresh button fetches once more on demand.

**3. Optional cloud AI in Counsel — bring your own key, off by default.**
The offline counselor needs no network and is the default. If *you* turn on **Settings → Counsel AI**, store an API key, and pick an OpenAI-compatible endpoint, then when you use Counsel your words go **directly from this device to that endpoint** — Selah runs no server, no proxy, and nothing is stored after the reply. The last few messages of the current conversation are sent with each request (the thread is in-memory only and disappears when you close the page). The key is stored in the local profile file on this device. Crisis wording still gets the urgent-help screen instead of the AI. Turn it off and the cloud is never contacted.

**4. Browsing, search, downloads.**
Whatever you visit: sites receive normal page requests, the chosen search provider receives queries, and sites you download from serve the files. This is the same traffic any browser makes and is governed by each site.

Nothing else. No crash reporting, no font or icon CDNs, no analytics ping, no "anonymous statistics", no update pings other than (1).

**Found and fixed by traffic capture (2026-12-22):** the 2.1.0 installers built before this audit made a request Selah's code never asked for — Chromium's spellchecker downloaded its dictionary from Google's CDN (`redirector.gvt1.com/edgedl/chrome/dict/…`) on first launch, regardless of the spellcheck preference (a Chromium behavior also documented in other Electron projects; neither `spellcheck: false` in web preferences nor `setSpellCheckerEnabled(false)` stops it). The current source clears the spellchecker language list on `session-created`, before any session can start the download, and adds the `disable-component-update` and `disable-background-networking` switches. The `dist/` artifacts built before this fix still have the leak — **rebuild before publishing**. Captures: 66 gvt1 requests on the old build; 0 after the fix, with everything else unchanged. Spellcheck itself is disabled by default; there is no settings toggle for it — re-enabling would reintroduce the CDN download and is documented here rather than offered silently.

## Update Notice

The update check compares the latest published GitHub release tag with the running version. If a newer one exists, a one-line notice appears (and About shows it with a link to the release page). The notice is never an auto-installer: nothing is downloaded or replaced without you clicking through to GitHub yourself.

## Network Requests (preview note)

The live preview at the repository root uses the local preview server for search results and readable page snapshots. Do not expose `scripts/preview-server.js` as a public service without a security review. Its browsing proxy is intended for local development only.

## Local Storage

- Persistent Chromium cookies and site storage are kept in Electron's persistent `selah` session.
- Private tabs use an in-memory session partition. Private-tab visits are not written to Selah history or session restore. Closing the last private tab clears that in-memory partition. Downloads themselves remain on disk.
- Browser settings and lists are stored in `selah-state.json` under Electron's user-data directory.
- The optional Guard PIN is a local friction feature, not OS account security, parental-control assurance, or protection against someone with access to the profile files or process.

## Guard and Search

Guard decisions are made from local host/domain and selected URL-pattern lists. The lists are incomplete and may miss content or produce false positives. Search engines receive query parameters requesting their safe-search modes; the browser cannot enforce how a provider ranks or filters every result.

## Publisher Status

The current build is a project preview signed with a self-signed certificate. The signature is not a verified publisher identity. The project has no verified public domain, support desk, cloud service, or signed auto-update channel configured — the update notice links to GitHub releases instead of downloading anything itself.

## How the Network Claims Were Verified

2026-12-21/22, in the build sandbox:

1. **Code audit (automated).** `scripts/check.js` asserts that `https.get` appears in exactly one function (`fetchUrlText`, used only by the news fetcher), that the update check rides the session's network stack, is throttled and switch-gated, and that the news feed is off in the shipped defaults.
2. **Real desktop capture (Chromium net-log).** The Linux AppImage binary was run headless with `--log-net-log` on a fresh profile. With the update check on: the only external host in the log is `api.github.com` (the update check) — plus, before the fix, the gvt1 spellcheck leak documented above; with the update check seeded off: **zero external requests in the entire net-log**.
3. **Renderer traffic capture (real Chromium).** Playwright loaded the actual interface and recorded every request at launch with default settings: all requests went to the local preview server or `file:`/`data:` resources; none left the machine. With the news feed enabled, exactly one local `/api/news` call appears.
4. **News pipeline capture (local request sink).** The preview server was started with its feed list pointed at a local capture server (`SELAH_TEST_FEEDS` hook). Feeds enabled: exactly one request per configured feed reached the sink, none other. Feeds disabled: the sink received nothing.
5. **Update endpoint check.** The GitHub releases endpoint was queried directly with the same headers the app sends to confirm the response shape the notice parses (and that an unpublished release degrades to a silent "up to date").

Windows and macOS builds cannot run in this sandbox (no such OS); their verification is what the CI workflow (`.github/workflows/`) does on GitHub's runners — same net-log smoke test, run per platform.
