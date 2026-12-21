# Little Doors: Digital Advent Calendar maker

Slug `advent`. It is served from https://oferaltman11-spec.github.io/digital-advent-calendar/ (GitHub Pages project URL).

People make a personalized **digital advent calendar** (Dec 1 to 24/25, or 12 doors) or a **countdown calendar** to any date (2–50 doors). Each door can hold a message, an emoji, a link (song, playlist or video, shown as a button) and an optional coupon. There are 5 themes: classic, cozy, minimalist, kids and romantic. Making it and previewing it are free. The share link costs **$4.99 USD per calendar** (paywall model B in SPEC.md).

## Files
- `index.html`: the maker, plus SEO content, ideas lists and the FAQ. Config block is at the top of the main script.
- `view/index.html`: the recipient viewer (`view/#g=<data>&s=<stripe session>`). It is `noindex`.
- `assets/calendar.js` / `assets/calendar.css`: the shared calendar engine (data model, door grid, reveal card, particles, WebAudio sounds). Both pages use it.
- `pricing/`, `privacy/`, `terms/`, `404.html`, `robots.txt`, `sitemap.xml`, icons, `og.png`.
- `_qa/`: Playwright screenshots. This folder is git-ignored and not deployed.

## Config (index.html and view/index.html)
```js
const SITE = 'advent';
const API = 'https://wheel-access.riggewheel.workers.dev';
const LINKS = { gift: 'TODO_STRIPE_GIFT' }; // $4.99 one-time Stripe Payment Link
```
- Set `LINKS.gift` in **index.html**. The copy in the viewer is not used for checkout.
- Configure the Stripe Payment Link to redirect to:
  `https://oferaltman11-spec.github.io/digital-advent-calendar/?session_id={CHECKOUT_SESSION_ID}`
- The maker adds `?client_reference_id=<h>` to the link. `h` is the first 16 hex characters of SHA-256 of the `g` string.
- The canonical base `https://oferaltman11-spec.github.io/digital-advent-calendar` appears in this exact form throughout. Search-replace it when a custom domain is added.

## Data format (in the URL fragment)
JSON goes through deflate-raw and then base64url, in `#g=`. Keys: `v, m ('a'|'c'), t, r, f, i (cover note), ev (event), th, s (start YYYY-MM-DD), n, x (shuffle seed), d: [[msg, emoji, link, coupon]]`. The budget is 6,000 characters of `g`, and a live meter shows it. A typical full 24-door calendar is about 1.3–2.5 KB.

## localStorage keys
`advent_work` (autosave), `advent_draft` (saved before checkout), `advent_paid` (paid calendars and their links), `advent_lastpaid`, `advent_open_<h>`, `advent_redeem_<h>`, `advent_seen_<h>`, `advent_fx`, `advent_sound`.

## Testing
Serve the parent folder: `cd /home/claude/sites && python3 -m http.server 8765`, then open `http://localhost:8765/advent/`.
`?mockpay=1` simulates a successful payment for that browser only. In preview mode (`view/#...&p=1`, opened from the maker) the creator can open every door and set "Pretend today is".

## Deploy
Copy the folder contents, except `_qa/`, to the repo root and enable GitHub Pages. No build step is needed.
