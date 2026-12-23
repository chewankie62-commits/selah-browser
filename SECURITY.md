# Security Policy

## Current Status

Selah is a preview project, not a security-certified browser. The Guard is a user-configurable URL filter. It is not a malware/phishing reputation database, a DNS-level filter, or a complete adult-content detector.

## Hardening in Place

- **Full Chromium sandbox**: `app.enableSandbox()` is called before any window or web view is created. The UI renderer and every web view run sandboxed, with `nodeIntegration: false`, `contextIsolation: true`, `webviewTag: false`, and `experimentalFeatures: false`. The only privileged code is the small preload bridge, which exposes two functions (`invoke`, `on`).
- **Strict CSP on the interface**: the UI declares `default-src 'none'` with explicit allowances for local scripts, styles and images; `object-src`, `frame-src` and `base-uri` are none, and referrers are stripped. All untrusted values (page titles, URLs, hostnames) are HTML-escaped before insertion.
- **Scheme hardening**: web views only load `http`/`https`. `file:`, `blob:`, `data:`, `javascript:`, `vbscript:`, `chrome:`, extension schemes, and Windows handler abuse (`ms-msdt:`, `search-ms:`) are refused with an explanation — from the address bar, from page links, from redirects, and from popups. `view-source:` is unwrapped so the Guard inspects the real target.
- **Certificate errors fail closed**: there is no `ignore-certificate-errors` switch, no "proceed anyway" button, and the app-level handler rejects every certificate failure.
- **Guard state is not spoofable through settings**: the PIN hash, lockout counters, lock state, and per-site permissions are stripped from settings patches; they change only through dedicated, PIN-guarded actions. Domain allow/block entries are validated and locked while the Guard is PIN-locked.
- **External links validated**: `shell.openExternal` only accepts `http(s)` URLs, so pages cannot use the browser to launch OS protocol handlers.
- **Downloads**: saved to the user's Downloads folder via Chromium's downloader with parallel connections; executable file types trigger an explicit "Selah scanned nothing" warning. Downloads are never auto-opened.
- **Permissions**: camera, microphone, location, notifications and screen sharing require a per-origin prompt; private tabs cannot receive "always allow".
- **Private tabs**: in-memory session partition, excluded from history/session restore, cleared when the last private tab closes. Extension code is not loaded into private sessions.
- **The offline counselor is offline by construction**: it is a bundled rule engine and local verse library, not a network service.
- **Optional cloud AI is direct and disclosed**: when the user enables Counsel AI (Settings → Counsel AI) with their own key, requests go from the app directly to the user-chosen HTTPS endpoint — HTTPS-only enforced (http and junk base URLs are rejected), redirects refused (`redirect: 'error'`, so a provider cannot bounce the key to another host), 30-second timeout, the key sent only in the Authorization header and never logged. Selah operates no server in this flow.
- **No background Chromium chatter**: component updates and background networking are disabled (`disable-component-update`, `disable-background-networking`), the spellchecker language list is cleared at session creation, and `gvt1.com` is on the tracker list — three layers against the dictionary-download leak found in the 2026-12-22 net-log audit.
- **Auto-updates are signature-matched**: on Windows and Linux, electron-updater verifies that an update package is signed by the same identity as the installed app before applying it; updates install on quit, never forcibly. macOS builds are unsigned, so auto-update is notice-only there.

## Audit Notes (2026-12-22)

Scope: IPC surface, network inventory, Guard state integrity, update path, AI path, dependency hygiene.

1. **One `https.get` call site** exists in the main process (`fetchUrlText`, used only by the news fetcher). The update check and cloud AI use `net.fetch` (Chromium stack, session-scoped). No other network-capable call sites exist (`fetch`, `http.request`, `net.request` audited).
2. **Protected settings keys** (`guardPinHash`, `guardFailedAttempts`, `guardLockoutUntil`, `guardLocked`, `sitePermissions`, `focusUntil`) are stripped from every `settings:set` patch in both the Electron main process and the demo/preview implementation.
3. **Stored secrets**: the only secret on disk is the user's own AI key (plaintext in the local profile — the same trust boundary as the browsing profile itself) and the local signing key pair in `build/certs` (dev machine only, never shipped in the app bundle — verified by the integration suite).
4. **Known gaps, stated**: the Guard cannot see inside TLS beyond the URL; the AI prompt-injection surface is the user-chosen provider's problem (Selah injects a fixed system prompt and no untrusted instructions); the update feed resolves through GitHub's `latest` release, so a compromised GitHub account could serve a malicious update — mitigated only by the self-signed certificate match (same-key requirement), which is exactly why a CA-issued certificate matters before public distribution.
5. **Dependency audit (2026-12-22)**: `npm audit --omit=dev` reports **0 vulnerabilities** after (a) upgrading electron-updater to 6.8.11 (fixes GHSA-p2f4-r6v6-j797, a credential leak on cross-origin redirects) and (b) pinning `semver@7.8.6` via package.json `overrides` (fixes the GHSA-rfgr-cjwv-66j6 ReDoS). Both were enforced with automated assertions in `scripts/check.js`.
6. **Automated audit assertions** live in `scripts/check.js` ("Security audit" section): 13 checks covering sandbox ordering, nodeIntegration absence, contextIsolation, webSecurity, window-open denial, external-link scheme checks, fail-closed certificates, download warnings and filename sanitising, scrypt PIN hashing, AI-key handling, and the net-log fixture proving zero component egress.

## Known Limits (read before trusting the Guard with a child's safety)

The Guard is hostname- and pattern-based. It does not read page content, cannot catch new or renamed domains, does not filter image or video content by understanding, and cannot see inside encrypted traffic beyond the URL. SafeSearch parameters are requests to search providers, not guarantees. The PIN lock is friction for an honest person, not a jail for a determined one. No browser replaces involved adults.

## Reporting

This preview has no public security-response email or verified publisher identity configured. Do not send private vulnerability details to an unverified address. For local development, use the project issue tracker configured by the maintainer before public distribution.

## Release Signing

The included signing certificates are self-signed. They prove that an executable matches a signature made by that local key; they do not prove who published the program. A public release should be signed with a CA-issued code-signing certificate, timestamped, reproducibly built, and accompanied by SHA-256 hashes and release notes.
