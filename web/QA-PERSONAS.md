# Selah QA Walkthroughs

These are simulated task-based checks, not a claim that the app has been clinically, spiritually, or usability-certified by real participants. They model common needs at different ages and experience levels.

## Teen Reader (14)

- Enter an explicit-content domain and an unsafe search phrase; confirm Guard pause screens appear.
- Use the Scripture lookup and Daily Counsel without enabling telemetry or an account.
- Confirm blocked content does not show an “Allow once” action after Guard PIN Lock is enabled.

## Student (24)

- Search the web, open a result, use Back/Forward, create a Study workspace, and move a tab into it.
- Import a Chrome/Edge-exported bookmark HTML file, then export the resulting bookmark list.
- Confirm the News feed shows publisher name, live timestamp, and source link.

## Parent (42)

- Set a local Guard PIN, try to disable Guard, enter an unsafe URL, then unlock with the PIN.
- Check that site permission requests are denied by default and require a deliberate user prompt when prompts are enabled.
- Use Clear Browsing Data and confirm downloaded files are not deleted.

## Older Reader (68)

- Set Large text, navigate with Back/Home/Reload, and open a bookmark using keyboard and pointer controls.
- Confirm tab labels, address bar, workspace names, and news cards remain readable.
- Use `Ctrl+L`, `Alt+Left`, and `Ctrl+Shift+T` without needing icon-only controls.

## Power User (31)

- Create/rename/delete workspaces, duplicate and move tabs, close others in the current workspace, and restore a closed tab.
- Load a trusted unpacked Manifest V3 extension and review its declared permissions.
- Check that private tabs do not enter history/session restore and that closing private tabs clears their in-memory site data.

## Automated Coverage

- `npm run check` covers syntax, assets, content, bookmarks, runtime version, and Guard rules.
- `node scripts/test-all.js` covers filtering, live safe search/page/news endpoints, extension catalog and browser-state flows.
- `node scripts/test-ui.js` runs optional Chromium-rendered UI checks. It needs `playwright-core` and a compatible Chromium executable; the local headless run used `@sparticuz/chromium`.

This QA does not substitute for testing the Windows installer on Windows, verifying the publisher certificate with Windows, or a formal accessibility/security audit.
