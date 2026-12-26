# Legal Review — Selah Browser

Prepared 2026-12-23. Every external fact below carries its source. This document is information, not legal advice; a lawyer should review before any commercial launch.

## 1. Lawsuits studied — and what each one changed here

### Brown et al. v. Google LLC (N.D. Cal. 4:20-cv-03664) — the Incognito case
- **What happened:** a class action alleged Chrome's Incognito mode was misleading because Google kept collecting browsing data in it. Settled April 2024: Google agreed to delete billions of records, change the Incognito splash screen and privacy policy wording, and block third-party cookies in Incognito for five years. Plaintiffs valued it at $5B+. (Sources: reuters.com 2024-04-01; theregister.com 2024-04-01; bleepingcomputer.com 2024-04-02; the settlement agreement PDF at classaction.org.)
- **Lesson applied:** never let a label promise more than the behavior. Audited Selah's privacy labels word by word:
  - "Private tabs" say plainly that sites and networks still see the connection ✓
  - "Never leaves this device" appears ONLY on surfaces that are offline by construction (Counsel on-device mode) ✓
  - The cloud-AI mode is labeled at the point of typing ("Goes to your provider only · not stored") and in Settings ✓
  - The update check and news opt-in are each disclosed in PRIVACY.md with what they send ✓
  - No label anywhere claims "incognito-style anonymity" that the code can't back.

### Muslim Pro / X-Mode (2020) — the faith-data case
- **What happened:** the Muslim prayer app (≈98M installs) shared user location data with a broker (X-Mode) whose clients included defense contractors serving the US military (Vice/Motherboard investigation, 2020-11-16). Fallout: deletion campaigns by community councils, CAIR calls for a congressional inquiry, a French criminal complaint by former users (data-protection offences, abuse of trust — Reuters/Business Times 2020-11-23), regulator contacts in Singapore/Malaysia/Indonesia, terminated partnerships. (Sources: vice.com/en/article/muslim-pro-location-data-military-xmode; religionnews.com 2020-11-18; latimes.com 2020-11-23; businesstimes.com.sg 2020-11-23.)
- **Lesson applied:** religious engagement data is the most sensitive data a faith product can hold. Selah's architecture is the counter-example the LA Times noted ("apps that do on-device calculations tend to be more trustworthy"): verse-of-day, journal, plan progress, Guard settings, and Counsel threads are computed and stored on-device; there is no server to sell from. GDPR Article 9 treats data revealing religious beliefs as "special category" — prohibited to process without explicit consent (gdpr-info.eu/art-9-gdpr/). Selah-the-project processes nothing: it ships code to a user's device, and the user's household processing is outside GDPR's scope. Where the user opts into cloud AI, their own words go to their own chosen provider — disclosed at the point of typing and in PRIVACY.md. **Rule adopted: no Selah-operated endpoint ever receives user content. There is no such endpoint.**

### Other cases noted
- **FTC v. YouTube (2019, $170M COPPA fine)** — children's data and "directed to children" design. Selah's Guard/PIN is a family *aid*, not a child-directed service; TERMS.md states it is not a parental-control product; nothing collects data from anyone, child or adult. (Source: ftc.gov, 2019.)
- **United States v. Google (search antitrust, 2024–)** — default-placement money. Not applicable: Selah takes no placement payments and has no defaults to sell.
- **Mozilla PPA criticism (2024)** — trust damage when a privacy-branded product ships a measurement feature users didn't expect. Lesson: every network behavior stays opt-in or off-switchable, and is listed in PRIVACY.md.

## 2. Trademark — "Selah" (unresolved; decision needed)
- A **live federal word mark SELAH** exists (US reg. 6,249,819, Int. classes 9/41, Selah, LLC — musical recordings; first use 1997). A live SELAH beverage mark (reg. 7,128,697) also exists. (Sources: justia.com trademark records; tmsearch records.)
- Multiple faith apps use the name; one open-source church-software project **renamed away from "Selah"** citing crowding (EmetPro, formerly Selah — github.com/joseMChavez/emetpro).
- Current posture: "working title, not trademark-cleared" disclaimers on the site, in-app About, and TERMS; MIT license text carries a name notice. **Before any commercial launch: full clearance search + counsel, or rename (candidates: Fermata, Stanza, Interlude).**

## 3. Scripture licensing — verified
- **KJV**: public domain in the US. In the UK, Crown rights are administered by Cambridge University Press, whose published policy allows non-commercial reproduction of up to **500 verses** with attribution and the "KJV" marker. Selah bundles **182 verses** (under 500) and marks every quotation "KJV". Added the Cambridge-style acknowledgement to the in-app About page and the site footer. (Source: cambridge.org, Rights and Permissions, Bibles; en.wikipedia.org/wiki/King_James_Version for the 171(b) CDPA 1988 background.)
- **No other translation is bundled.** Any added translation (e.g. ASV, WEB) gets its own licence verification first.

## 4. Data minimization audit (done, not promised)
- **Nothing Selah operates receives user data** — there is no Selah server.
- On-device only: bookmarks, history, journal, plan, Guard lists/settings, Counsel threads, AI key (local profile file).
- Network inventory (verified by net-log capture + code audit; see PRIVACY.md): update check (GitHub, 1/20h, off-switchable, IP+UA only), opt-in news RSS (publisher feeds, only while visible), optional AI (direct to user-chosen provider), ordinary browsing.
- The AI key is the only secret stored locally; never logged, never in URLs (automated tests assert both).

## 5. Policies published
- `LICENSE` (MIT) — **a choice to confirm**: the user should ratify MIT (or pick another) before public launch.
- `TERMS.md` — plain-language terms: as-is, honest limits, liability framing, acceptable use, KJV attribution.
- `THIRD-PARTY-NOTICES.md` — attribution for every bundled work.
- `PRIVACY.md` — complete network inventory with verification methods.
- `SECURITY.md` — hardening list, audit notes, honest gaps.
- `LEGAL-REVIEW.md` — this document.

## 6. Remaining legal risks (ranked)
1. **Trademark** — live marks + crowding; rename or clear before public launch (highest).
2. **Counsel liability exposure** — crisis handling is careful (urgent help only, real hotlines, "not a therapist" language); a lawyer should still review the crisis flow before wide distribution.
3. **AI provider terms** — users bring their own key; providers' terms govern their processing. Disclose, and consider a curated list of providers with acceptable terms.
4. **Windows SmartScreen / macOS Gatekeeper warnings** — not legal risk but user-trust friction; fix = CA certificate + eventually Apple notarization.
5. **UK KJV nuance** — compliant under Cambridge's published policy today; if the app ever becomes commercial, obtain written Cambridge permission.
