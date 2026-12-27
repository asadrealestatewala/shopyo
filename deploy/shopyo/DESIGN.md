# shopyo.co: how its pages are designed

- **Idea:** open a shop right on the page. The phone in the hero becomes the visitor's shop as they type its name.
- **For:** small sellers in Pakistan, mostly on phones. English with a little Roman Urdu in headlines (`lang="ur-Latn"`).
- **Colour:** Emerald `#0b7f4f` leads; Night `#06281a` for text; Leaf `#eefaf3` and Mint `#a8e6c5` support. Marigold
  `#ffb81c` only for the hero button, focus rings and small touches. Growth is green `#15803d`, loss is red `#b3261e`.
- **Type:** Baloo 2 ExtraBold for headings, Figtree for the rest. Sizes, corners and easing are the variables in
  `site/site.css`; use those, not new values.
- **Signature:** the scalloped awning (`{{awning …}}`), at the top of the hero and above the closing section.
- **Motion:** the awning drops once, products and the order alert slide in, and "Follow one order" moves on every 5
  seconds until someone touches it (it has a pause button). Only transform and opacity. Nothing waits for an animation
  to be readable, and all of it is off with "reduce motion".
- **Pictures:** real screens of the running app with a made-up shop. Say so wherever they appear.
- **Words:** short and plain. No made-up reviews, seller counts or savings. If something isn't ready, list it under
  "Not yet"; move it when it ships.

Pages are in `pages/`; `front-page.mjs` builds them into `site/out/` when the container starts. A new page also needs
its address in `Caddyfile`.
