# Third-Party Notices

Selah bundles and depends on the work of many others. Their licenses require attribution; this file provides it. No bundled library is fetched from the network at runtime — everything ships inside the app.

## Core

| Component | License | Source |
|---|---|---|
| Electron 45.8.2 | MIT | electronjs.org — bundles Chromium 156 (see `LICENSES.chromium.html` inside every installed copy for Chromium's many BSD/Apache/other component licenses) |
| Node.js | MIT | nodejs.org |

## Bundled JavaScript libraries (runtime)

| Component | Version | License | Source | Why |
|---|---|---|---|---|
| pdf.js (Mozilla) | 6.5.438 | Apache 2.0 | github.com/mozilla/pdf.js | renders PDFs in the PDF editor |
| pdf-lib | 1.17.1 | MIT (c) 2019 Andrew Dillon | github.com/Hopding/pdf-lib | writes PDF annotations and form values |

## Build-time / development dependencies (not shipped to users)

| Component | License | Source |
|---|---|---|
| electron-builder | MIT | github.com/electron-userland/electron-builder |
| electron-updater | MIT | github.com/electron-userland/electron-updater |
| playwright-core + @sparticuz/chromium (testing only) | Apache 2.0 / MIT | playwright.dev |
| jsign (Windows signing via JS/Wine-free tooling) | LGPL | github.com/ebourg/jsign |

## Texts

| Text | Rights | Note |
|---|---|---|
| King James Version (KJV) | Public domain in the US; UK Crown rights administered by Cambridge University Press | 182 verses bundled — within Cambridge's published 500-verse non-commercial allowance with "KJV" attribution (cambridge.org, Rights and Permissions) |

## Fonts / artwork

All interface icons and the Selah pause-mark are original SVG drawn for this project (MIT, same as LICENSE).

## Verify

Every license above was checked against the upstream repository's LICENSE file on 2026-12-23. If you redistribute Selah, this file and `LICENSE` must accompany it.
