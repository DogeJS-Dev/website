<p align="center"><img src="docs/logo.png" alt="DogeJS" width="220"></p>

# DogeJS Website

The source of dogejs.com: plain static HTML, CSS and JavaScript, plus the scripts that preview, check and upload it.

[Live demo](https://dogejs.com/) · [Documentation](deploy/README.md) · [All DogeJS projects](https://github.com/DogeJS-Dev)

<p align="center"><img src="docs/hero.jpg" alt="The dogejs.com home page" width="900"></p>

## What it does

- Holds the whole website as plain static HTML, CSS and JavaScript in `site/`: the home page, a page for every product, the live demos and the images.
- Has a strict preview server that behaves like a static CDN, so a page that only works because your dev server guesses MIME types fails here, as it would in production.
- Has a page checker that opens every page in headless Chrome at desktop and phone widths and reports console errors, failed requests and overflow.
- Has a stamp script that adds a build id to every local asset URL, so browsers and the CDN never mix old and new files.
- Has the upload script that sends the changed files to the CDN and purges its cache.

## Try it

The result is <https://dogejs.com/>. To preview this repository on your own computer:

```sh
git clone https://github.com/DogeJS-Dev/website.git
cd website
python3 tools/strict_server.py site 8080     # or: npm run preview
# then open http://127.0.0.1:8080/
```

## Screenshots

<p align="center"><img src="docs/website-core.png" alt="A product page: Core, with its live demo." width="720"></p>
<p align="center"><em>A product page: Core, with its live demo.</em></p>

<p align="center"><img src="docs/website-start.png" alt="The two-minute start page for shop owners." width="720"></p>
<p align="center"><em>The two-minute start page for shop owners.</em></p>

## Install

There is nothing to install for the site itself. The preview and the checks need Python 3; the page checker also needs Playwright (`pip install playwright`) and Google Chrome; the upload script needs Node 18 or newer and no packages.

```sh
npm run preview                  # strict static preview on http://127.0.0.1:8080/
npm run check                    # in a second terminal: open every page in headless Chrome
npm test                         # syntax checks of the scripts
```

<!-- run-sh -->
```sh
npm test
```

## How it works

**The static-only principle.** Everything on dogejs.com is a file that a CDN can serve: there is no server code and no backend operated by the project. Anything that needs chain data takes a URL that the site owner or the visitor supplies. The ready-made apps include a short list of community servers, and some pages fetch a fiat rate from CoinGecko; each page says when.

**Folder layout.**

| Path | What it is |
| --- | --- |
| `site/` | Everything that is published: `index.html`, one folder per page (`core/`, `backends/`, `node/`, `cli/`, `pay/`, `signin/`, `wallet/`, `tools/`, `shop/`, `link/`, `tip/`, `p/`, `t/`, `watch/`, `start/`), plus `demos/`, `buttons/`, `lib/`, `images/` and the shared stylesheets and script. |
| `site/wallet/app/` | The built DogeJS Wallet (from the [wallet](https://github.com/DogeJS-Dev/wallet) repository). |
| `site/tools/` | The built browser utilities (from [browser-utilities](https://github.com/DogeJS-Dev/browser-utilities)). |
| `deploy/` | The upload script, its README and `bunny.config.example.json`. The real `bunny.config.json` holds secrets, is listed in `.gitignore` and is never committed. |
| `tools/` | `strict_server.py`, `check_pages.py`, `stamp.py` and `refresh-bundles.mjs`. |

Files and folders in `site/` whose name starts with `_` or `.` are not uploaded (except `.well-known`).

**Refreshing the bundles.** The product bundles on the site are copies of build output from the product repositories. With the product repositories checked out next to each other and built (`npm install && npm run build`), run:

```sh
node tools/refresh-bundles.mjs --repos ..          # pay.js, signin.js, shop/watch/link/p/t/tip scripts, lib/core.js, lib/backends.js
```

Three bundles are written into this repository by the product repository itself, with `SITE_DIR` pointing at a checkout of this one:

```sh
cd ../wallet            && SITE_DIR=../website npm run build:site   # site/wallet/app
cd ../browser-utilities && SITE_DIR=../website npm run build:site   # site/tools
cd ../light-node        && SITE_DIR=../website npm run build:site   # site/lib/node-verify.js
```

Then run `npm run stamp`, preview, and check.

**Deploying.** Copy `deploy/bunny.config.example.json` to `deploy/bunny.config.json` and fill it in (storage zone, password, and optionally the account key for the cache purge; see [deploy/README.md](deploy/README.md)). Then:

```sh
npm run stamp            # stamp asset URLs with a build id (it edits site/ in place)
npm run deploy:dry-run   # see what would be uploaded
npm run deploy           # upload what changed, then purge the cache
```

## Works with

- Publishes the output of [wallet](https://github.com/DogeJS-Dev/wallet), [browser-utilities](https://github.com/DogeJS-Dev/browser-utilities), [light-node](https://github.com/DogeJS-Dev/light-node), [pay-button](https://github.com/DogeJS-Dev/pay-button), [sign-in](https://github.com/DogeJS-Dev/sign-in), [shop-mode](https://github.com/DogeJS-Dev/shop-mode), [payment-links](https://github.com/DogeJS-Dev/payment-links), [watch](https://github.com/DogeJS-Dev/watch), [core](https://github.com/DogeJS-Dev/core) and [backends](https://github.com/DogeJS-Dev/backends).

## Status

This is the live source of the website. The pages describe projects that are not yet published to npm and have had no external security review; each product repository states its own status. The page checker needs Chrome and Playwright, so it is not part of `npm test`. The coin mark's licence and the Dogecoin trademark guidelines still need to be confirmed before wide distribution (see `THIRD_PARTY_LICENSES` in the pay-button repository).

## Contributing

Bug reports, ideas and pull requests are welcome. Read the [contributing guide](https://github.com/DogeJS-Dev/.github/blob/main/CONTRIBUTING.md) first: small, tested, explained.

Report a security problem privately to hello@dogejs.com, never in a public issue. See [SECURITY.md](SECURITY.md).

The maintainers keep one combined development workspace for all DogeJS projects and publish each project from it as a repository of its own. An accepted pull request is applied there and appears here with the next release.

## Licence

MIT, see [LICENSE](LICENSE).
