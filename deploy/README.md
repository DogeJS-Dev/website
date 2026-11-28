# Uploading the site to Bunny CDN

    node deploy/upload.mjs --dry-run   # see what would be uploaded
    node deploy/upload.mjs             # upload what changed
    node deploy/upload.mjs --all       # upload everything again

Run the commands from the root of this repository. Needs Node 18 or newer.

## Settings

`bunny.config.json` holds the storage zone name, its password and the endpoint.

- **It contains a secret.** Anyone with the password can replace the website. It is listed in `.gitignore`, so git never picks it up.
  Never commit it, email it or paste it anywhere. If it leaks, reset the password in the Bunny dashboard
  (storage zone, FTP & API Access) and put the new one in this file.
- `storageZone` is the zone's name as shown in the Bunny dashboard.
- `endpoint` must match the zone's main region. Frankfurt is `https://storage.bunnycdn.com`;
  others have a prefix, for example `https://ny.storage.bunnycdn.com` (New York) or
  `https://la.storage.bunnycdn.com` (Los Angeles). The exact value is on the zone's FTP & API Access page.
  A wrong region or name shows up as "HTTP 401".

## What the script does

- Uploads everything in `site/` except dotfiles and anything whose name starts with `_` (such as `_template.html`).
- Remembers what it uploaded in `.upload-state.json`, so the next run only sends files that changed.
- Sends a checksum with each file so Bunny rejects a corrupted upload.
- Never deletes anything on the server, and never prints the password.

## Cache purge

After a successful upload the script purges the pull zone cache for `siteHost` (default `dogejs.com`), so the new files show straight away.
It needs `accountApiKey` in `bunny.config.json`: the account API key from the Bunny dashboard (Account settings, API).

- **This key is far more powerful than the storage password.** It can change or delete anything in the Bunny account, including billing settings. Keep `bunny.config.json` private, and reset the key in the dashboard if it ever leaks.
- `node deploy/upload.mjs --purge` purges without uploading. `--no-purge` uploads without purging.
- Without the key the script uploads as before and reminds you to purge by hand.
