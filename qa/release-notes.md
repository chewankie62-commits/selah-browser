Selah 2.1.0 — project preview. A free, no-account Chromium browser with an on-device Counsel advisor, a readable content Guard, and no telemetry.

## Verify your download
- Windows: `certutil -hashfile FILE SHA256`
- macOS / Linux: `shasum -a 256 FILE`

| File | SHA-256 |
|---|---|
| Selah-Setup-2.1.0.exe | 2a1120af97abb2151d3de4afdbccf63abc785387b25389df080a6bef5d61b940 |
| Selah-Portable-2.1.0.exe | 07ef4b24b0a63e1f9e5d052b17f5d88bac5e9756ccb04bfa4737358f68b475c9 |
| Selah-2.1.0.apk | a77d4f21016befb8bd9507135a91a55fea1dc2f0afbb975ddaea4e9e07a5d10e |
| Selah-2.1.0-Linux-x86_64.AppImage | 231a024c0038ed70687f4323a517679933abb7b976886cd072b38b0cdefb2212 |
| Selah-2.1.0-macOS-arm64.zip | 9e99f3ce9a711a128c764b48071ed17fc1424edbf4e502e548fea8fdcb50e05e |
| Selah-2.1.0-macOS-x64.zip | 2b213153ef919373cf5f0439f50f7a037bc84f25da3d7891d719d8ec6832e813 |

## Updates
Installs of this build check GitHub releases at most once a day (off-switchable in Settings) and apply updates on quit. Future releases tagged `v2.1.1`, `v2.1.2`, … arrive automatically.

## Honest notes
- Windows installers are Authenticode-signed with the project's self-signed certificate: SmartScreen will warn until download reputation builds. Update integrity is enforced by the SHA-512 block map over HTTPS.
- macOS zips are unsigned: right-click → Open the first time.
- The Android APK is a single-window Guard browser (verse-of-the-day home, 311-domain Guard, safe search on four engines); tabs, Counsel, and settings are desktop-only. The Android source is in the repository.
- Build dates: Linux AppImage and Android APK — December 22 (current); Windows and macOS — December 20–21 builds of the same version. Rebuilds carrying the newest fixes are pending.
EOF
echo notes-written