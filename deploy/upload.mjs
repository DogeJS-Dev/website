#!/usr/bin/env node
// DogeJS site uploader for Bunny Storage. No dependencies; needs Node 18 or newer.
//
//   node deploy/upload.mjs            upload files in site/ that changed since the last upload
//   node deploy/upload.mjs --dry-run  show what would be uploaded, send nothing
//   node deploy/upload.mjs --all      upload every file, changed or not
//   node deploy/upload.mjs --purge    only purge the CDN cache (no upload)
//   node deploy/upload.mjs --no-purge upload without purging
//
// After a successful upload the script purges the Bunny pull zone cache, so visitors get the new files
// straight away. That needs the ACCOUNT API key ("accountApiKey" in bunny.config.json). Without it the
// script uploads as before and reminds you to purge by hand.
//
// Settings (storage zone name, password, endpoint) live in deploy/bunny.config.json.
// That file holds a secret: it is listed in .gitignore and must never be committed or shared.
// This script never prints the password and never deletes anything on the server.

import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const siteDir = join(here, '..', 'site');
const configPath = join(here, 'bunny.config.json');
const statePath = join(here, '.upload-state.json');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const all = args.has('--all');
const purgeOnly = args.has('--purge');
const noPurge = args.has('--no-purge');
const CONCURRENCY = 4;

function fail(message) {
  console.error(`\nUpload stopped: ${message}`);
  process.exit(1);
}

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (fallback !== undefined && error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function loadConfig() {
  let config;
  try {
    config = await readJson(configPath);
  } catch (error) {
    fail(`could not read ${configPath} (${error.code ?? error.message}). Copy bunny.config.example.json to bunny.config.json and fill it in.`);
  }
  const { storageZone, accessKey, endpoint = 'https://storage.bunnycdn.com', remotePath = '', accountApiKey = '', siteHost = 'dogejs.com', apiEndpoint = 'https://api.bunny.net' } = config;
  if (typeof storageZone !== 'string' || !/^[A-Za-z0-9-]+$/.test(storageZone)) fail('"storageZone" in bunny.config.json must be the storage zone name (letters, digits, dashes).');
  if (typeof accessKey !== 'string' || accessKey.length < 16 || accessKey.includes('YOUR')) fail('"accessKey" in bunny.config.json must be the storage zone password.');
  let url;
  try { url = new URL(endpoint); } catch { fail('"endpoint" in bunny.config.json is not a valid URL.'); }
  const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !local) fail('"endpoint" must use https.');
  if (!local && !/(^|\.)storage\.bunnycdn\.com$/.test(url.hostname)) fail(`"endpoint" host ${url.hostname} is not a Bunny Storage host; refusing to send the password there.`);
  if (accountApiKey && (typeof accountApiKey !== 'string' || accountApiKey.trim().length < 20)) fail('"accountApiKey" in bunny.config.json does not look like a Bunny account API key.');
  let api;
  try { api = new URL(apiEndpoint); } catch { fail('"apiEndpoint" in bunny.config.json is not a valid URL.'); }
  const apiLocal = api.hostname === '127.0.0.1' || api.hostname === 'localhost';
  if (!apiLocal && (api.protocol !== 'https:' || api.hostname !== 'api.bunny.net')) fail(`"apiEndpoint" host ${api.hostname} is not api.bunny.net; refusing to send the account key there.`);
  return {
    storageZone, accessKey, origin: url.origin, remotePath: String(remotePath).replace(/^\/+|\/+$/g, ''),
    accountApiKey: String(accountApiKey).trim(), siteHost: String(siteHost).trim().toLowerCase(), apiOrigin: api.origin,
  };
}

// Everything in site/ is uploaded except dotfiles (.DS_Store) and files or folders whose name starts with "_".
// The one dot-folder that IS uploaded is .well-known (it holds security.txt).
async function listFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if ((entry.name.startsWith('.') && entry.name !== '.well-known') || entry.name.startsWith('_')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort();
}

async function uploadOne(config, file) {
  const body = await readFile(file.path);
  const response = await fetch(file.url, {
    method: 'PUT',
    headers: { AccessKey: config.accessKey, 'Content-Type': 'application/octet-stream', Checksum: file.hash.toUpperCase() },
    body,
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const text = (await response.text().catch(() => '')).slice(0, 200);
    const hint = response.status === 401
      ? ' Check the storage zone name, the password, and that "endpoint" matches the zone\'s region (see the zone\'s FTP & API Access page).'
      : '';
    throw new Error(`HTTP ${response.status} ${text}`.trim() + hint);
  }
}

// Purge the pull zone that serves siteHost. Finds the zone by its hostname, so no zone id is needed.
async function purgeCache(config) {
  const headers = { AccessKey: config.accountApiKey, Accept: 'application/json' };
  const zones = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${config.apiOrigin}/pullzone?page=${page}&perPage=100`, { headers, signal: AbortSignal.timeout(30_000) });
    if (res.status === 401) throw new Error('Bunny refused the account API key (HTTP 401). Check "accountApiKey" in bunny.config.json.');
    if (!res.ok) throw new Error(`could not list pull zones (HTTP ${res.status}).`);
    const body = await res.json();
    const items = Array.isArray(body) ? body : Array.isArray(body?.Items) ? body.Items : [];
    zones.push(...items);
    if (Array.isArray(body) || !body?.HasMoreItems) break;
  }
  const zone = zones.find((z) => Array.isArray(z?.Hostnames) && z.Hostnames.some((h) => String(h?.Value ?? '').toLowerCase() === config.siteHost));
  if (!zone || !Number.isInteger(zone.Id)) throw new Error(`no pull zone with the hostname ${config.siteHost} was found in this Bunny account (${zones.length} zones checked).`);
  const res = await fetch(`${config.apiOrigin}/pullzone/${zone.Id}/purgeCache`, { method: 'POST', headers, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`purge failed (HTTP ${res.status}).`);
  console.log(`Cache purged for ${config.siteHost} (pull zone "${zone.Name ?? zone.Id}"). New files are live; a hard refresh may still be needed in your own browser.`);
}

async function purgeIfConfigured(config) {
  if (noPurge) return console.log('Skipped the cache purge (--no-purge).');
  if (!config.accountApiKey) {
    console.log('If the live site still shows old files, purge the pull zone cache in the Bunny dashboard,');
    return console.log('or add "accountApiKey" to deploy/bunny.config.json and the script will purge for you.');
  }
  try { await purgeCache(config); } catch (error) { console.error(`Cache NOT purged: ${error.message} Purge it in the Bunny dashboard instead.`); process.exitCode = 1; }
}

async function main() {
  const config = await loadConfig();
  if (purgeOnly) {
    if (!config.accountApiKey) fail('"accountApiKey" is not set in bunny.config.json, so the script cannot purge.');
    return purgeIfConfigured(config);
  }
  try { await stat(join(siteDir, 'index.html')); } catch { fail(`no index.html found in ${siteDir}.`); }
  const state = all ? {} : await readJson(statePath, {});
  const files = [];
  for (const path of await listFiles(siteDir)) {
    const rel = relative(siteDir, path).split(sep).join('/');
    const hash = createHash('sha256').update(await readFile(path)).digest('hex');
    const remote = [config.storageZone, config.remotePath, rel].filter(Boolean).join('/');
    const url = `${config.origin}/${remote.split('/').map(encodeURIComponent).join('/')}`;
    files.push({ path, rel, hash, url, size: (await stat(path)).size });
  }
  const todo = files.filter((f) => state[f.rel] !== f.hash);
  console.log(`${files.length} files in site/, ${todo.length} to upload${dryRun ? ' (dry run, nothing is sent)' : ''}.`);
  console.log(`Target: ${config.origin}/${config.storageZone}/${config.remotePath}`);
  if (todo.length === 0) return console.log('Nothing has changed since the last upload. (Run with --purge to purge the cache anyway.)');
  if (dryRun) return todo.forEach((f) => console.log(`  would upload  ${f.rel}  (${f.size} bytes)`));

  const failed = [];
  let next = 0;
  async function worker() {
    while (next < todo.length) {
      const file = todo[next++];
      try {
        await uploadOne(config, file);
        state[file.rel] = file.hash;
        console.log(`  uploaded  ${file.rel}  (${file.size} bytes)`);
      } catch (error) {
        failed.push(file.rel);
        console.error(`  FAILED    ${file.rel}: ${error.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, worker));
  for (const key of Object.keys(state)) if (!files.some((f) => f.rel === key)) delete state[key];
  await writeFile(statePath, JSON.stringify(state, null, 2) + '\n');

  console.log(`\nDone: ${todo.length - failed.length} uploaded, ${failed.length} failed.`);
  if (failed.length) process.exit(1);
  await purgeIfConfigured(config);
  console.log('Files removed from site/ are not deleted on the server; remove them in the dashboard if needed.');
}

main().catch((error) => fail(error.message));
