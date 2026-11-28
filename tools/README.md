# tools

Small scripts for checking and preparing the static website. They are not part of any npm package and need no npm install. They expect a built site folder (plain HTML, CSS and JavaScript). In this repository the site is the `site/` folder.

| Script | What it does |
| --- | --- |
| `strict_server.py` | A local web server for a site folder that behaves like a strict static CDN: unknown file types, including `.mjs`, are served as `application/octet-stream`. A page that only works because your dev server guesses MIME types will fail here, as it would in production. Python 3 only, no packages. |
| `check_pages.py` | Opens a fixed list of site pages in headless Chrome (Playwright) at a desktop and a phone width and reports console errors, failed or 4xx requests, horizontal overflow and empty code blocks or select boxes. Prints `ok` or `BAD` per page and width. |
| `refresh-bundles.mjs` | Copies the built bundles of the product repositories into `site/` (see the README, "Refreshing the bundles"). |
| `stamp.py` | Adds `?v=<build id>` to every local script, stylesheet, image and module import in a site folder, so browsers and the CDN never mix old and new files. Idempotent. Skips `wallet/app` (its files are already named by content hash and are integrity-pinned). **It edits files in place:** run it on the folder you are about to deploy, not on your only copy. |

## Usage

```sh
# serve a site folder on 127.0.0.1:8080 (stop with Ctrl-C)
python3 tools/strict_server.py site 8080

# in another terminal: check the pages (optionally save screenshots into an existing folder)
python3 tools/check_pages.py 8080 [screenshot-folder]

# before deploying: stamp the folder (the build id defaults to the current time, YYYYMMDDHHMM)
python3 tools/stamp.py /path/to/site [build-id]
```

Notes:

- `check_pages.py` needs `pip install playwright` and a local Google Chrome (it starts the browser with `channel="chrome"`). The page list at the top of the file is the list of pages of the DogeJS website; edit it if your site differs.
- All scripts listen on or talk to `127.0.0.1` only. They make no network requests of their own.
