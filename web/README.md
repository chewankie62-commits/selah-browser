# Selah Browser

Selah is an independent Chromium-based desktop-browser project. The browser is intended to make normal browsing dependable first, with optional Christian Scripture, focus tools, and locally configurable content guardrails.

## Status

This workspace produces **preview builds**, not a verified commercial release. The Windows executables are technically Authenticode-signed with a self-signed certificate. Windows will not treat that as a verified publisher identity. Public distribution requires the publisher's legal identity, a domain the publisher controls, a CA-issued code-signing certificate, and a release process owned by that publisher.

The project is not affiliated with Google Chrome, Microsoft Edge, Vivaldi, the news publishers listed in `SOURCES.md`, or any church or denomination. Those products were reviewed as references for common browser workflows; this project uses its own name and interface.

**The working name has not been trademark-cleared.** A preliminary web search finds an unrelated public project named “Selah Browser” and other Selah-branded software. Treat Selah as a working title until the maintainer chooses a cleared name or completes professional clearance. This repository does not claim ownership of those other projects or marks.

## Browser Capabilities

- Chromium tabs, address/search, back/forward/reload, page find, zoom, print, save page, downloads, context menu, session restore, workspaces, private tabs, bookmarks, bookmark HTML import/export, and site information.
- Optional SafeSearch query parameters, HTTPS-first navigation, DNT/GPC request headers, tracker host list, configurable category/domain Guard, and local PIN friction lock.
- First-party add-ons that inject small CSS helpers, plus a permission review before loading a user-selected unpacked extension folder.
- Daily King James Version passages (public domain), practical notes, an optional reading plan, local reflection notes, and offline soundscapes.
- A live-source news reader using the publisher feeds listed in `SOURCES.md`.

## Important Limits

- Electron supports only a subset of Chrome extension APIs. Selah loads unpacked extensions only; it does not install `.crx` files or promise Chrome Web Store compatibility. See the [official Electron extension support documentation](https://www.electronjs.org/docs/latest/api/extensions).
- This preview does not yet ship profile switching, cross-device sync, a password manager, automatic page translation, or an auto-updater. Do not migrate sensitive browser data expecting those features.
- The Guard is a local hostname and URL-pattern filter, not a complete adult-content classifier, malware reputation service, DNS filter, or guarantee. New domains and evasive content can pass through. SafeSearch parameters are requests to providers, not a guarantee about their results.
- Private tabs use an in-memory cookie/storage partition and are excluded from local browsing history and session restore. A visited site, network operator, employer, school, ISP, search provider, or downloaded file may still reveal activity. Downloaded files are not erased when a private tab closes.
- Browser requests go to websites and selected search/news providers. Selah does not operate an account sync service or usage analytics endpoint, but it cannot prevent remote sites from seeing normal network requests.
- There is no auto-update or verified public release channel configured yet.

## Develop

Requirements: Node.js 22 or newer and npm.

```bash
npm install
npm run check
npm start
```

The UI preview runs from the repository root at `http://localhost:8080/`:

```bash
node scripts/preview-server.js
```

The preview server provides `/api/search`, `/api/browse`, `/api/news`, `/api/releases`, and `/api/checksums`. It is a local preview service, not a public production API.

## Build All Platforms

```bash
bash scripts/build-desktop-all.sh   # Windows (signed), macOS zip, Linux AppImage
bash scripts/build-android.sh       # Android APK (signed)
```

Artifacts land in `dist/`:

| Platform | Artifact | Signing status |
| --- | --- | --- |
| Windows 10/11 x64 | `Selah-Setup-<v>.exe` (installer) | Authenticode, self-signed project cert |
| Windows 10/11 x64 | `Selah-Portable-<v>.exe` (no install) | Authenticode, self-signed project cert |
| Linux x64 | `Selah-<v>-Linux-x64.AppImage` | Unsigned |
| macOS 11+ | `Selah-<v>-macOS-arm64.zip` / `-x64.zip` | Unsigned; notarization needs an Apple Developer ID |
| Android 7+ | `Selah-<v>.apk` | Self-signed release keystore (`android/selah-release.keystore`) |
| iOS / iPadOS | not available | Apple requires iOS browsers to use WebKit and build with Xcode on macOS; Chromium code cannot ship on iOS |

Publishing to stores needs accounts only you can create: Google Play ($25, one-time), Microsoft Store (individual, free to start), Apple App Store ($99/yr, requires macOS + Xcode). The Chrome Web Store is for extensions, not browsers; this project's extension support is documented above and remains unpacked-only.

The Android app (`android/`) is a native Chromium-WebView browser sharing Selah's design and Guard list (`android/assets/guard-blocklist.json`, generated from `shared/guard.js`): safe-search enforcement, download manager integration, and the same verse-of-the-day start page. It builds without Gradle via `aapt2`/`d8`/`apksigner`.

## Test

```bash
npm run check
node scripts/test-all.js
```

The test suite exercises URL filtering, live search/page/news APIs, session/browser state flows, workspaces, bookmark conversion, and the simulated extension manager. It cannot replace installation and manual testing on a supported Windows machine.

The age- and task-based walkthroughs are in [`QA-PERSONAS.md`](QA-PERSONAS.md). They are simulated checks, not a real user study or product certification.
