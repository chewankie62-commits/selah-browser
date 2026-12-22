# Publish Selah for $0

Every fee people talk about is optional. Here is the no-cost path, end to end.

## The two free things you need

1. **`selah-website.zip`** (workspace root) — your complete download website, self-contained (screenshots embedded, release metadata included, serverless functions for live search/news included). 
2. **`dist/`** — the five platform binaries.

## The fastest path (10 minutes, $0)

### 1. Host the website — Netlify Drop (no account needed to start)
1. Go to **app.netlify.com/drop**.
2. Drag the **`web/`** folder (or unzip `selah-website.zip` and drag that folder) onto the page.
3. You get a live `https://something.netlify.app` URL immediately. Sign up free to keep it and pick a custom subdomain (e.g. `selah.netlify.app`).

(Alternative: Vercel — push `web/` to a GitHub repo and import it at vercel.com/new. The included `vercel.json` + `api/` folder make the live search/news work there too. GitHub Pages also works but has no serverless functions.)

### 2. Host the binaries — GitHub Releases (free, ~10 minutes)
1. Create a free account at github.com, then a new **public** repository named `selah-browser`.
2. On the repo page: **Releases → Draft a new release**.
3. Tag `v2.1.0`, title "Selah 2.1.0 — first public preview".
4. Drag these files from `dist/` into the attachment box:
   - `Selah-Setup-2.1.0.exe`
   - `Selah-Portable-2.1.0.exe`
   - `Selah-2.1.0.apk`
   - `Selah-2.1.0-Linux-x86_64.AppImage`
   - `Selah-2.1.0-macOS-arm64.zip`
   - `Selah-2.1.0-macOS-x64.zip`
5. Paste the SHA-256 hashes (from the site footer or `sha256sum dist/*`) into the release notes.
6. Publish. Every file gets a permanent URL:
   `https://github.com/<your-username>/selah-browser/releases/latest/download/<filename>`

### 3. Point the site at your release (2 minutes)
Edit `web/releases.json` — replace `YOUR-USERNAME` with your GitHub username — and re-drag the folder onto Netlify (or push to GitHub). Done: every download button on the site now works.

### 4. What each fee would have been (and why you can skip it)

| The fee | Amount | Skip it by |
| --- | --- | --- |
| Google Play | $25 once | Ship the APK directly — Android sideloading is free and standard for open projects (NewPipe, Signal nightly…) |
| Apple Developer | $99/yr | Skip Apple entirely: iOS legally cannot run this browser (Apple forces WebKit + Xcode) |
| Microsoft Store | $19 once | Ship the signed .exe files directly |
| EV/OV signing cert | $100–500/yr | Self-signed certs + GitHub Releases. Users see an "unknown publisher" note the first time; file reputation builds with downloads |
| Hosting | $0 | Netlify/Vercel/GitHub Pages free tiers |

### 5. Be honest about the warnings
- Windows SmartScreen says "unknown publisher" until the file accrues download
  reputation or you buy a certificate. That is a Windows limitation, not a
  defect in your signing. Say so in your README — candor builds trust.
- macOS: right-click → Open bypasses Gatekeeper for unsigned zips.
- The Android APK: users enable "install unknown apps" for their browser once.

## What NOT to do

- Don't buy a trademark or form an LLC before people use the product (the name
  isn't cleared anyway — see README).
- Don't submit to the App Store: it will be rejected (not WebKit).
- Don't promise "100% safe" — the Guard is a fence, not a promise. The site
  already says this.

