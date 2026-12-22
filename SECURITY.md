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
- **The AI counselor is offline by construction**: it is a bundled rule engine and local verse library, not a network service.

## Known Limits (read before trusting the Guard with a child's safety)

The Guard is hostname- and pattern-based. It does not read page content, cannot catch new or renamed domains, does not filter image or video content by understanding, and cannot see inside encrypted traffic beyond the URL. SafeSearch parameters are requests to search providers, not guarantees. The PIN lock is friction for an honest person, not a jail for a determined one. No browser replaces involved adults.

## Reporting

This preview has no public security-response email or verified publisher identity configured. Do not send private vulnerability details to an unverified address. For local development, use the project issue tracker configured by the maintainer before public distribution.

## Release Signing

The included signing certificates are self-signed. They prove that an executable matches a signature made by that local key; they do not prove who published the program. A public release should be signed with a CA-issued code-signing certificate, timestamped, reproducibly built, and accompanied by SHA-256 hashes and release notes.
