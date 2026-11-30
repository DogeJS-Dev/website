# DogeJS site graphics kit

All artwork is the project owner's own. Use only these files; add no other images, logos or emoji.
Paths are relative to the site root; from a page one folder deep use `../images/...`.

| File | What it is | Good for |
|---|---|---|
| `images/sticker-cheer.jpg` | square crop: dog with paws up | success, "it works", celebrations |
| `images/sticker-shout.jpg` | square crop: dog with megaphone | announcements, warnings, "listen up" |
| `images/sticker-point.jpg` | square crop: dog pointing left | pointing at a demo or a step |
| `images/panel-cheer.jpg`, `panel-shout.jpg`, `panel-point.jpg` | larger rectangular crops | hero side art, section art (`.artpanel`) |
| `images/doge-bust.png` | transparent dog head-and-shoulders | corners, beside headings (`.bust`) |
| `images/coin.svg` | the simple Dogecoin coin mark (SVG) | money moments: amounts, fees, payments, balances (`.coin`) |
| `images/band.jpg` | wide strip of the artwork | full-width divider (`<div class="artband"></div>`) |
| `images/background.jpg` | the full artwork | `.artband.top`, large heroes |

Classes (all in styles.css; no inline styles needed):
- `<img class="sticker" src="..." alt="">` round sticker with ink border. Sizes `s-sm`, default, `s-lg`, `s-xl`. Shape `sq`. Tilt `tilt` / `tilt-r`. Gentle float: `bob`.
- `.headrow`: wrap an `<h2>` and a sticker to sit side by side.
- `.mascot` (+ `.right`): a sticker with a speech `.bubble` (pixel font, short doge-speak line, 2 to 5 words).
- `.phero .peek`: add `<img class="sticker s-lg peek" ...>` as a direct child of `.phero` for a dog peeking from the bottom-right corner (hidden on small screens).
- `<img class="coin" src="...coin.svg" alt="">` coin. Sizes `s-sm`, default, `s-lg`, `s-xl`. `float` for a gentle bob, `spin` flips on hover. `.coinrow` lines up a coin with a number or heading. `<img class="coin corner" ...>` as a direct child of `.phero` tucks a coin into the top-left corner (hidden on small screens).
- `.artband`: full-width art divider between sections. Use at most two per page.
- `.artpanel`: framed art panel. `.bust`: transparent dog.
- `.shots`: horizontally scrolling screenshot gallery (`<figure><img><figcaption>` items).
- `.figure` + `figcaption` for captioned visuals.
- `.demo-box` (+ `.demo-title`, `label`, inputs, `.out`, `.btn-row`, `.demo-btn`, `.demo-btn.alt`, `.ok`, `.bad`): the frame for an interactive demo.

Rules:
- Decorative images get `alt=""`. Images that carry meaning (screenshots) get real alt text.
- Give every `<img>` `width` and `height` attributes (use the file's pixel size) and `loading="lazy"` unless it is in the hero.
- Aim for a graphic or demo roughly every screen of scrolling, never two stickers side by side, never a sticker inside a warning box (warnings stay serious).
- Speech bubbles are for fun lines only. Instructions and safety text stay in normal prose.
- Use the coin where money is the subject (payments, amounts, fees, balances), at least once per page that deals with money, and not as a generic bullet.
- Never stretch, recolour or draw over the artwork.

## "Doge says" helper (product pages)
`images/doge-helper.webp` (160px crop of the megaphone sticker) is the avatar of the `.pr-says` speech bubble. Markup, variants (`.top`, `.in`, `.r`, `.sect`) and the tone rules are written in the comment block in `product.css`. Alt is always empty; one top bubble under the hero, 3 to 5 more, a screen apart, never in tables, code or FAQs.
