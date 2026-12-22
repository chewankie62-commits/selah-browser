# Privacy Notes

Selah is a local desktop browser project. It does not currently include a cloud account, profile-sync service, analytics endpoint, or remote telemetry collection. Browser state such as bookmarks, history, workspace names, Guard lists, and local notes is written to the local Selah profile.

## Network Requests

Using a browser necessarily sends requests. Websites receive the requests needed to render pages. The selected search provider receives search queries. When live news is refreshed, the application requests the publisher feeds in `SOURCES.md`. Downloaded files are written to the chosen local Downloads folder. Third-party unpacked extensions may make their own requests according to their code and declared permissions.

The live preview at the repository root uses the local preview server for search results and readable page snapshots. Do not expose `scripts/preview-server.js` as a public service without a security review. Its browsing proxy is intended for local development only.

## Local Storage

- Persistent Chromium cookies and site storage are kept in Electron's persistent `selah` session.
- Private tabs use an in-memory session partition. Private-tab visits are not written to Selah history or session restore. Closing the last private tab clears that in-memory partition. Downloads themselves remain on disk.
- Browser settings and lists are stored in `selah-state.json` under Electron's user-data directory.
- The optional Guard PIN is a local friction feature, not OS account security, parental-control assurance, or protection against someone with access to the profile files or process.

## Guard and Search

Guard decisions are made from local host/domain and selected URL-pattern lists. The lists are incomplete and may miss content or produce false positives. Search engines receive query parameters requesting their safe-search modes; the browser cannot enforce how a provider ranks or filters every result.

## Publisher Status

The current build is a project preview signed with a self-signed certificate. The signature is not a verified publisher identity. The project has no verified public domain, support desk, cloud service, or signed auto-update channel configured.
