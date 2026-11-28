// The commands and flags of the dogejs CLI, copied from its own --help output (packages/cli, version 0.2.0).
// kind: 'text' takes a value, 'bool' is a switch, 'choice' picks from a list.
// "network", "--broadcast" and "--yes-mainnet" are shown as the safety switches, not as ordinary fields.

const KEY = [
  { name: 'passphrase-env', kind: 'text', arg: 'NAME', desc: 'Environment variable holding a BIP39 passphrase (seed phrases only).' },
  { name: 'account', kind: 'text', arg: 'N', desc: 'HD account number (default 0).' },
  { name: 'coin-type', kind: 'text', arg: 'N', desc: 'Override the BIP44 coin type (default 3 on mainnet, 1 on testnet and regtest).' },
];
const GAP = { name: 'gap', kind: 'text', arg: 'N', desc: 'HD wallets: addresses to scan per chain (external and change), default 20.' };
const BACKEND = [
  { name: 'esplora', kind: 'text', arg: 'URL', desc: 'Base URL of your own Esplora-style indexer (for example electrs-doge). There is no default.' },
  { name: 'rpc', kind: 'text', arg: 'URL', desc: 'URL of your own Dogecoin Core node. There is no default. Core has no address index.' },
  { name: 'rpc-auth-env', kind: 'text', arg: 'NAME', desc: 'Name of an environment variable holding "user:password" for --rpc.' },
  { name: 'rpc-auth-file', kind: 'text', arg: 'PATH', desc: 'File holding "user:password" for --rpc (permissions are checked).' },
];
const OUT = [
  { name: 'out', kind: 'text', arg: 'PATH', desc: 'Output file (default: a timestamped name in the current directory).' },
  { name: 'force', kind: 'bool', desc: 'Overwrite an existing output file. Without it, existing files are never touched.' },
];
const FEE_GUARD = [
  { name: 'fee-rate', kind: 'text', arg: 'DOGE/kB', desc: 'The fee rate you expect (default 0.01). The fee check compares the file against it. What the file says about its own rate is not trusted.' },
  { name: 'override-fee-guard', kind: 'bool', danger: true, desc: 'DANGEROUS. Carry on although the fee check failed (fee far above what this size needs, or below the relay minimum). Only after you checked the fee yourself.' },
];
const NET_ASSERT = { name: 'network', kind: 'choice', choices: ['testnet', 'mainnet', 'regtest'], desc: 'Refuse unless the file is for this network. Normally the network comes from the file.', assert: true };
const SUBTRACT = { name: 'subtract-fee', kind: 'bool', subtract: true, desc: 'Take the fee out of the amounts you typed (split equally) instead of adding it on top. Recipients then receive LESS than you typed.' };
const FEE = [
  { name: 'fee-rate', kind: 'text', arg: 'DOGE/kB', desc: "Fee rate as a decimal string (default 0.01). Core's fee guards always apply and cannot be turned off here." },
  { name: 'allow-unconfirmed', kind: 'bool', desc: 'Also spend unconfirmed outputs (default: confirmed only).' },
];

const COMMANDS_BASE = [
  { id: 'key new', summary: 'Create a random key (WIF) or a seed phrase and save it to a file with mode 0600.', net: true, options: [
    { name: 'seed-phrase', kind: 'bool', desc: 'Create a BIP39 seed phrase (24 words by default) instead of a single key.' },
    { name: 'words', kind: 'choice', choices: ['12', '24'], desc: 'Seed phrase length with --seed-phrase (default 24).' },
    ...OUT] },
  { id: 'key address', summary: 'Show addresses for a key, seed phrase, extended key or public key. Never prints secrets.', net: true, keys: 'optional', options: [
    ...KEY,
    { name: 'xpub', kind: 'text', arg: 'XPUB', desc: 'An extended PUBLIC key (not secret, so it may be on the command line).' },
    { name: 'pubkey', kind: 'text', arg: 'HEX', desc: 'A public key in hex.' },
    { name: 'path', kind: 'text', arg: 'PATH', desc: "Seed/extended key: one absolute path such as m/44'/1'/0'/0/0 (replaces account, change, from and count)." },
    { name: 'change', kind: 'choice', choices: ['0', '1'], desc: 'External (0, default) or change (1) chain.' },
    { name: 'from', kind: 'text', arg: 'N', desc: 'First address index (default 0).' },
    { name: 'count', kind: 'text', arg: 'N', desc: 'How many addresses (default 5).' }] },
  { id: 'address check', summary: 'Check an address: checksum, type and network. Exit 0 if valid, 1 if not.', net: true, positional: { label: 'ADDRESS', required: true }, options: [] },
  { id: 'message sign', summary: 'Sign a message like Dogecoin Core signmessagewithprivkey. Prints the base64 signature.', net: true, keys: 'required', options: [
    ...KEY,
    { name: 'index', kind: 'text', arg: 'N', desc: "Seed phrase or extended key: sign with the key at m/44'/coin'/account'/0/N (default 0)." },
    { name: 'message', kind: 'text', arg: 'TEXT', desc: 'The message (UTF-8). Not a secret, so it may be on the command line.' },
    { name: 'message-file', kind: 'text', arg: 'PATH', desc: 'Read the message from a file (read exactly, trailing newline included).' }], required: ['message'] },
  { id: 'message verify', summary: 'Verify a signed message like Dogecoin Core verifymessage. Exit 0 if valid, 1 if not.', net: true, options: [
    { name: 'address', kind: 'text', arg: 'ADDRESS', desc: 'The P2PKH address that should have signed.' },
    { name: 'signature', kind: 'text', arg: 'BASE64', desc: 'The signature (65 bytes, base64).' },
    { name: 'message', kind: 'text', arg: 'TEXT', desc: 'The message (UTF-8). Not a secret, so it may be on the command line.' },
    { name: 'message-file', kind: 'text', arg: 'PATH', desc: 'Read the message from a file (read exactly, trailing newline included).' }], required: ['address', 'signature', 'message'] },
  { id: 'balance', summary: 'Show confirmed and unconfirmed balance of addresses, from your own indexer.', net: true, positional: { label: 'ADDRESS...', required: true }, options: BACKEND },
  { id: 'utxos', summary: 'List the unspent outputs of addresses, from your own indexer.', net: true, positional: { label: 'ADDRESS...', required: true }, options: BACKEND },
  { id: 'build', summary: 'Build an UNSIGNED transaction file from your indexer data (run this on the online machine).', net: true, yes: true, options: [
    ...BACKEND,
    { name: 'from', kind: 'text', arg: 'ADDRESS', desc: 'Address to spend from (P2PKH, or the P2SH address of a --descriptor). Commas allowed. May be repeated.' },
    { name: 'to', kind: 'text', arg: 'ADDRESS:AMOUNT', desc: 'A payment. The amount is a decimal DOGE string such as 12.5. May be repeated.' },
    { name: 'change', kind: 'text', arg: 'ADDRESS', desc: 'Change address (default: the only --from address).' },
    { name: 'descriptor', kind: 'text', arg: 'PATH', desc: 'Multisig descriptor file for a P2SH --from address. May be repeated.' },
    ...FEE, SUBTRACT,
    { name: 'uncompressed-keys', kind: 'bool', desc: 'The keys behind the P2PKH --from addresses are uncompressed (affects the size estimate only).' },
    ...OUT], required: ['from', 'to'] },
  { id: 'sign', summary: 'Sign a transaction file (run this on the offline machine). Reads keys from a file, the environment or a hidden prompt.', yes: true, positional: { label: 'FILE', required: true }, keys: 'required', options: [NET_ASSERT, ...FEE_GUARD, ...KEY, GAP, ...OUT] },
  { id: 'broadcast', summary: 'Check a fully signed transaction file and, with --broadcast, send it through your own backend.', yes: true, send: true, positional: { label: 'FILE', required: true }, options: [NET_ASSERT, ...FEE_GUARD, ...BACKEND] },
  { id: 'decode', summary: 'Pretty-print a transaction: raw hex, a file containing hex, "-" for stdin, or a DogeJS transaction file.', net: true, positional: { label: 'HEX | FILE | -', required: true }, options: [{ name: 'fee-rate', kind: 'text', arg: 'DOGE/kB', desc: 'The fee rate you expect (default 0.01). The fee check compares the file against it. decode only reports, it never refuses.' }] },
  { id: 'sweep', summary: 'Send everything from one or more keys to one destination. The destination pays the fee. Dry run by default.', net: true, yes: true, send: true, keys: 'required', options: [
    ...BACKEND, ...KEY, GAP, ...FEE,
    { name: 'to', kind: 'text', arg: 'ADDRESS', desc: 'Destination address.' },
    { name: 'max-inputs', kind: 'text', arg: 'N', desc: 'Spend at most N outputs per transaction (default: as many as fit in a standard transaction).' },
    ...OUT], required: ['to'] },
  { id: 'payout', summary: 'Pay many addresses from a CSV. Dry run by default; resumable without ever paying twice.', net: true, yes: true, send: true, keys: 'required', options: [
    ...BACKEND, ...KEY, GAP, ...FEE,
    { name: 'csv', kind: 'text', arg: 'FILE', desc: 'Payments: header "address,amount" or "address,amount,label". Amounts are decimal DOGE strings.' },
    { name: 'report', kind: 'text', arg: 'FILE', desc: 'Result report CSV to create (default: timestamped). The plan goes to FILE.plan.json. Existing files are never overwritten.' },
    { name: 'resume', kind: 'text', arg: 'REPORT', desc: 'Continue a payout from its report. Re-sends only the transactions already signed in the plan.' },
    { name: 'allow-duplicates', kind: 'bool', desc: 'Allow the same address on several rows (default: refuse).' },
    { name: 'max-outputs', kind: 'text', arg: 'N', desc: 'Pay at most N addresses per transaction (default: as many as a standard transaction allows).' },
    { name: 'change', kind: 'text', arg: 'ADDRESS', desc: 'Where change goes (default: the first address of your key).' },
    { name: 'subtract-fee', kind: 'bool', subtract: true, desc: 'Take the fee out of the CSV amounts (split equally inside each transaction) instead of adding it on top. Recipients then receive LESS than the CSV says.' },
    FEE_GUARD[1]], required: ['csv'] },
  { id: 'multisig create', summary: 'Make an m-of-n multisig: redeem script and P2SH address from public keys, saved to a descriptor file.', net: true, options: [
    { name: 'm', kind: 'text', arg: 'N', desc: 'Signatures required.' },
    { name: 'pubkey', kind: 'text', arg: 'HEX', desc: 'Public key in hex (not secret). Commas allowed. Order matters unless --sort is given. May be repeated.' },
    { name: 'sort', kind: 'bool', desc: 'Sort the keys (BIP67 order) so every cosigner gets the same address whatever order they list them in.' },
    ...OUT], required: ['m', 'pubkey'] },
  { id: 'multisig sign', summary: "Add one cosigner's signature to a transaction file. The file records which keys have signed.", yes: true, positional: { label: 'FILE', required: true }, keys: 'required', options: [NET_ASSERT, ...FEE_GUARD, ...KEY, GAP, ...OUT] },
  { id: 'multisig combine', summary: 'Merge the signatures from several copies of the same transaction file.', positional: { label: 'FILE FILE...', required: true }, options: [NET_ASSERT, ...FEE_GUARD, ...OUT] },
  { id: 'watch', summary: 'Wait for a payment to an address, or follow a payment you sent with --txid. Exits 0 when confirmed, 5 on timeout.', net: true, positional: { label: 'ADDRESS (leave empty when you use --txid)', required: false }, options: [
    ...BACKEND,
    { name: 'txid', kind: 'text', arg: 'TXID', desc: 'Follow one transaction you sent (for example after "dogejs broadcast") instead of waiting for a payment to an address.' },
    { name: 'amount', kind: 'text', arg: 'DOGE', desc: 'Address mode: total to wait for, summed over payments (default: any amount, at least 1 koinu).' },
    { name: 'confirmations', kind: 'text', arg: 'N', desc: 'Confirmations needed (default 1).' },
    { name: 'timeout', kind: 'text', arg: 'SECONDS', desc: 'Give up after this long (exit 5). Default: wait until you stop it.' },
    { name: 'poll', kind: 'text', arg: 'SECONDS', desc: 'Seconds between checks (default 15).' },
    { name: 'since', kind: 'text', arg: 'UNIX|all', desc: 'Address mode: ignore confirmed payments in blocks older than this unix time. Default: the moment you start. "all" counts older ones too.' }] },
];

// Every command accepts these two display flags (packages/cli/src/args.ts).
const DISPLAY = [
  { name: 'no-color', kind: 'bool', desc: 'No colour. Colour is also off when NO_COLOR is set, when output is piped, or when TERM is "dumb".' },
  { name: 'ascii', kind: 'bool', desc: 'Plain ASCII symbols and box lines (the default whenever output is piped).' },
];
export const COMMANDS = COMMANDS_BASE.map((c) => ({ ...c, options: [...c.options, ...DISPLAY] }));

export const KEY_SOURCES = [
  { flag: 'key-file', arg: 'PATH', plain: 'A file that holds the key. The tool makes new key files with mode 0600 (only you can read them). Best for scripts and offline machines.' },
  { flag: 'key-env', arg: 'NAME', plain: 'The name of an environment variable that holds the key. You give only the name here, never the value.' },
  { flag: 'key-prompt', arg: null, plain: 'The tool asks you at a hidden prompt, so nothing appears on screen or in shell history.' },
];

// Flags the real tool refuses outright (packages/cli/src/args.ts, FORBIDDEN_FLAGS).
export const FORBIDDEN_FLAGS = ['wif', 'privkey', 'private-key', 'priv', 'key', 'secret', 'seed', 'mnemonic', 'passphrase', 'password', 'xprv', 'prv', 'rpc-password', 'rpc-pass', 'rpc-auth', 'rpc-user', 'rpcpassword', 'rpcuser'];

// Texts the real tool prints (spend.ts, commands/*.ts, args.ts).
export const MAINNET_ACTION = { build: 'transaction file', sign: 'signing', 'multisig sign': 'signature', broadcast: 'broadcast', sweep: 'sweep', payout: 'payout' };
export const MAINNET_PHRASE = 'send on mainnet';
export const DRY_RUN_LINE = {
  broadcast: 'Dry run: nothing was sent. Add --broadcast to send it.',
  sweep: 'Dry run: nothing was sent. Add --broadcast to send, or later: dogejs broadcast FILE --broadcast.',
  payout: 'Dry run: nothing was sent. To send: dogejs payout --resume REPORT --broadcast --esplora URL',
};
