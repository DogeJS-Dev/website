// Generated from real runs of packages/cli/dist/cli.mjs (0.2.0) in a pseudo-terminal, 78 columns, against a local stand-in indexer, with throwaway testnet keys.
// Colour is kept as class names (t-b bold, t-d dim, t-g green, t-y yellow, t-r red). The html fields are first-party text, escaped when generated.
export const TABS = [
 {
  "id": "keys",
  "title": "Keys and addresses",
  "blurb": "Make a testnet key, read its address, check it and sign a message. Nothing here needs a network.",
  "steps": [
   {
    "cmd": "dogejs key new --out sender.key",
    "html": "Wrote a new private key to sender.key (mode 0600). It is not shown here.\nNetwork:  testnet\nAddress:  nfSdgWzYCxRb4DLXoam3iqX5iJh2cv2SoE\nKeep a backup of the file. Anyone who reads it can spend the funds.",
    "explain": "Makes a testnet key and saves it to a file with mode 0600. The secret is never printed.",
    "replay": true
   },
   {
    "cmd": "dogejs key address --key-file sender.key",
    "html": "Network: testnet\nnfSdgWzYCxRb4DLXoam3iqX5iJh2cv2SoE  0386d02ed419c348f134eec450d160a7ad6860dbf3f5300def4d801e358ad380f2",
    "explain": "Shows the address and public key for that key file. It never shows the secret.",
    "replay": true
   },
   {
    "cmd": "dogejs address check nfSdgWzYCxRb4DLXoam3iqX5iJh2cv2SoE",
    "html": "Valid P2PKH address.\nNetwork:  testnet\nHash160:  7b6618327011d05a332b0a30d9acfd2af1e1a4a6",
    "explain": "Checks the checksum, the type and the network of any address.",
    "replay": true
   },
   {
    "cmd": "dogejs message sign --key-file sender.key --message wow",
    "html": "Address:    nfSdgWzYCxRb4DLXoam3iqX5iJh2cv2SoE\nSignature:  H4QoJIuuj7TjmiNTsZOAVdKL5rxHmBGp4FMnxadrv2QcMjbjvkZGmsn2d4PdgQf2g8xb1EJUbWoZHD+Zk9u8TI0=",
    "explain": "Signs a message with the key, the way Dogecoin Core does. This proves you own the address.",
    "replay": true
   },
   {
    "cmd": "dogejs message verify --address nfSdgWzYCxRb4DLXoam3iqX5iJh2cv2SoE \\\n  --signature H4QoJIuuj7TjmiNTsZOAVdKL5rxHmBGp4FMnxadrv2QcMjbjvkZGmsn2d4PdgQf2g8xb1EJUbWoZHD+Zk9u8TI0= \\\n  --message wow",
    "html": "Signature is valid.",
    "explain": "Anyone can check the signature. They need only the address, the message and the signature.",
    "replay": true
   },
   {
    "cmd": "dogejs key address --wif KxThisIsNotARealKeyButLooksLikeOne",
    "html": "<span class=\"t-r\">error:</span> The option --wif is not accepted. Secrets on the command line leak into shell history and process lists. Use --key-file PATH, --key-env NAME or --key-prompt instead.",
    "explain": "A key on the command line is refused, with a made-up key here. Use --key-file instead.",
    "replay": true
   }
  ],
  "setup": null
 },
 {
  "id": "send",
  "title": "Send",
  "blurb": "Check the balance, then run a sweep as a dry run. You see the boxed summary and nothing is sent until you add --broadcast.",
  "steps": [
   {
    "cmd": "dogejs key new --out sender.key",
    "html": "Wrote a new private key to sender.key (mode 0600). It is not shown here.\nNetwork:  testnet\nAddress:  nWyMc1xMqJQYwh2QC45tFmnXKBz1HbVwZQ\nKeep a backup of the file. Anyone who reads it can spend the funds.",
    "explain": "Make the key that holds the coins. Skip this if you already have a testnet key file.",
    "replay": true
   },
   {
    "cmd": "dogejs balance nWyMc1xMqJQYwh2QC45tFmnXKBz1HbVwZQ --esplora http://127.0.0.1:8821",
    "html": "Network: testnet\n<span class=\"t-b\">Address</span>                             <span class=\"t-b\">Confirmed DOGE</span>  <span class=\"t-b\">Unconfirmed DOGE</span>  <span class=\"t-b\">Outputs</span>\n──────────────────────────────────  ──────────────  ────────────────  ───────\nnWyMc1xMqJQYwh2QC45tFmnXKBz1HbVwZQ           50.00              0.00        1",
    "explain": "Reads the balance from your own indexer. There is no default server.",
    "replay": true
   },
   {
    "cmd": "dogejs sweep --to neWozi1bK6hVoJ8vg4F5Cegj7JwoAZ2kwU \\\n  --key-file sender.key \\\n  --esplora http://127.0.0.1:8821 \\\n  --out sweep.json",
    "html": "Reading unspent outputs and previous transactions from your backend...\n<span class=\"t-b\">── Sweep ─────────────────────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (50.00 DOGE)\n<span class=\"t-d\">Total sent:    </span>49.99808 DOGE in 1 output\n  <span class=\"t-b\">#</span>      <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ────────  ──────────────────────────────────\n  1  49.99808  neWozi1bK6hVoJ8vg4F5Cegj7JwoAZ2kwU\n<span class=\"t-d\">Fee:           </span>0.00192 DOGE\n<span class=\"t-d\">Paid by:       </span>The destination pays it. It receives the total of the\n               inputs minus the fee.\n<span class=\"t-d\">Fee rate:      </span>0.01005235 DOGE/kB effective on 191 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>none (all inputs are spent into the outputs and the fee)\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00191 DOGE, limit 0.02944 DOGE)\n────────────────────\nWrote sweep.json.\nDry run: nothing was sent. Add --broadcast to send, or later: dogejs broadcast FILE --broadcast.",
    "explain": "Dry run. It builds and signs in memory, shows the boxed summary and writes the signed file. Nothing is sent.",
    "replay": true
   },
   {
    "cmd": "dogejs sweep --to neWozi1bK6hVoJ8vg4F5Cegj7JwoAZ2kwU \\\n  --key-file sender.key \\\n  --esplora http://127.0.0.1:8821 \\\n  --out sweep-sent.json \\\n  --broadcast",
    "html": "",
    "explain": "The same command with --broadcast sends it. Only this flag sends. Use it on testnet first.",
    "replay": false
   }
  ]
 },
 {
  "id": "offline",
  "title": "Offline signing",
  "blurb": "Build on the online machine, sign on the offline one, check the result, then do a dry run of the broadcast.",
  "steps": [
   {
    "cmd": "dogejs key new --out sender.key",
    "html": "Wrote a new private key to sender.key (mode 0600). It is not shown here.\nNetwork:  testnet\nAddress:  nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447\nKeep a backup of the file. Anyone who reads it can spend the funds.",
    "explain": "On the offline machine, make the key. It never leaves that machine.",
    "replay": true
   },
   {
    "cmd": "dogejs build --from nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447 \\\n  --to neYHun7VAsPf7rroTNiTcWXLTq8ScV5zGk:25 \\\n  --esplora http://127.0.0.1:8821 \\\n  --out unsigned.json",
    "html": "Reading unspent outputs and previous transactions from your backend...\n<span class=\"t-b\">── Unsigned transaction ───────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (50.00 DOGE)\n<span class=\"t-d\">Total sent:    </span>25.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  25.00  neYHun7VAsPf7rroTNiTcWXLTq8ScV5zGk\n<span class=\"t-d\">Fee:           </span>0.00226 DOGE\n<span class=\"t-d\">Paid by:       </span>You pay it. It comes on top of the amounts, so every\n               recipient gets the full amount.\n<span class=\"t-d\">Fee rate:      </span>0.01 DOGE/kB effective on 226 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>24.99774 DOGE to nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00226 DOGE, limit 0.0226 DOGE)\n──────────────────────────\nWrote unsigned.json (transaction file version 2). Next: copy it to the signing machine and run \"dogejs sign unsigned.json\".",
    "explain": "Online machine. Reads your coins and their previous transactions, and writes an unsigned file. It holds no key.",
    "replay": true
   },
   {
    "cmd": "dogejs sign unsigned.json --key-file sender.key --out signed.json",
    "html": "Transaction in unsigned.json (every figure below is computed from the transaction itself, not copied from the file text):\n<span class=\"t-b\">── Transaction to sign ────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (50.00 DOGE)\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">From</span>                                <span class=\"t-b\">Status</span>\n  ─  ─────  ──────────────────────────────────  ────────\n  1  50.00  nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447  <span class=\"t-y\">unsigned</span>\n<span class=\"t-d\">Total sent:    </span>25.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  25.00  neYHun7VAsPf7rroTNiTcWXLTq8ScV5zGk\n<span class=\"t-d\">Fee:           </span>0.00226 DOGE\n<span class=\"t-d\">Paid by:       </span>Inputs minus outputs: the fee is what the inputs hold\n               beyond the outputs. Recipients get exactly the amounts\n               listed above.\n<span class=\"t-d\">Fee rate:      </span>0.01 DOGE/kB effective on 226 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>24.99774 DOGE to nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00226 DOGE, limit 0.03294 DOGE)\n<span class=\"t-d\">Note in file:  </span>\"Built by dogejs build 0.2.0. Fee mode: standard.\"\n               (unverified text)\n─────────────────────────\n<span class=\"t-g\">✓</span> <span class=\"t-g\">signed</span>. Wrote signed.json (txid 067783acbd4ba229b0e765b7e6674f038393640599a6c466721ed0ac060484c0). Next: \"dogejs broadcast signed.json\" on the online machine.",
    "explain": "Offline machine. It checks the file, checks the fee again, shows the boxed summary, then signs.",
    "replay": true
   },
   {
    "cmd": "dogejs decode signed.json",
    "html": "<span class=\"t-d\">txid:      </span>067783acbd4ba229b0e765b7e6674f038393640599a6c466721ed0ac060484c0\n<span class=\"t-d\">network:   </span>testnet\n<span class=\"t-d\">version:   </span>1   locktime: 0   size: 226 bytes\n<span class=\"t-d\">state:     </span><span class=\"t-g\">signed</span>\n<span class=\"t-d\">file:      </span>transaction file version 2\n\n<span class=\"t-b\">Inputs (1)</span>\n  <span class=\"t-b\">vin</span>  <span class=\"t-b\">Outpoint</span>               <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">From</span>                                <span class=\"t-b\">Status</span>\n  ───  ────────────────────  ─────  ──────────────────────────────────  ──────\n    0  1da2702954…cf8723f:0  50.00  nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447  <span class=\"t-g\">signed</span>\n\n<span class=\"t-b\">Outputs (2)</span>\n  <span class=\"t-b\">vout</span>      <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ────  ────────  ──────────────────────────────────\n     0     25.00  neYHun7VAsPf7rroTNiTcWXLTq8ScV5zGk\n     1  24.99774  nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447\n\n<span class=\"t-d\">fee:       </span>0.00226 DOGE  (inputs 50.00 DOGE minus outputs 49.99774 DOGE)\n<span class=\"t-d\">fee check: </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (about 0.00226 DOGE expected at 0.01 DOGE/kB; ceiling 100.00 DOGE)\n<span class=\"t-d\">standard:  </span><span class=\"t-g\">✓</span> yes\n<span class=\"t-d\">checks:    </span><span class=\"t-g\">✓</span> ok (CheckTransaction)",
    "explain": "Read the signed file in plain words before you send it.",
    "replay": true
   },
   {
    "cmd": "dogejs broadcast signed.json --esplora http://127.0.0.1:8821",
    "html": "Transaction 067783acbd4ba229b0e765b7e6674f038393640599a6c466721ed0ac060484c0\n<span class=\"t-b\">── Transaction to send ────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (50.00 DOGE)\n<span class=\"t-d\">Total sent:    </span>25.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  25.00  neYHun7VAsPf7rroTNiTcWXLTq8ScV5zGk\n<span class=\"t-d\">Fee:           </span>0.00226 DOGE\n<span class=\"t-d\">Paid by:       </span>Inputs minus outputs: the fee is what the inputs hold\n               beyond the outputs. Recipients get exactly the amounts\n               listed above.\n<span class=\"t-d\">Fee rate:      </span>0.01 DOGE/kB effective on 226 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>24.99774 DOGE to nnqwawbcitWYMRQJRFS51uHxqg1nz1Z447\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00226 DOGE, limit 0.03294 DOGE)\n<span class=\"t-d\">Note in file:  </span>\"Built by dogejs build 0.2.0. Fee mode: standard.\"\n               (unverified text)\n─────────────────────────\nDry run: nothing was sent. Add --broadcast to send it.",
    "explain": "Back online. It checks the file again, then stops. Without --broadcast it is a dry run.",
    "replay": true
   }
  ]
 },
 {
  "id": "payout",
  "title": "Payout from CSV",
  "blurb": "Pay several people from one file. The first run is a dry run. Resuming is safe to repeat.",
  "steps": [
   {
    "cmd": "dogejs key new --out sender.key",
    "html": "Wrote a new private key to sender.key (mode 0600). It is not shown here.\nNetwork:  testnet\nAddress:  naAnq5hcPNmg6dvY2NvkVJr5P9XQ9nRz7L\nKeep a backup of the file. Anyone who reads it can spend the funds.",
    "explain": "Make the paying key (testnet).",
    "replay": true
   },
   {
    "cmd": "cat > pay.csv <<'EOF'\naddress,amount,label\nnd1hcQZbhGMmdErWSLz132NSeLNmLKesK8,3.00,alice\nnqyc4xSZSvUQ8Y6p7qd2haRgtsz1Cs7TL3,4.50,bob\nEOF",
    "html": "",
    "explain": "A payout file: one row per payment. Amounts are plain decimal DOGE.",
    "replay": true
   },
   {
    "cmd": "dogejs payout --csv pay.csv \\\n  --key-file sender.key \\\n  --esplora http://127.0.0.1:8821 \\\n  --report r.csv",
    "html": "Payout CSV: 2 payments to 2 addresses, total 7.50 DOGE on testnet.\nReading unspent outputs and previous transactions from your backend...\n<span class=\"t-b\">── Payout plan ───────────────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Payments:      </span>2 in 1 transaction (each under 100000 bytes)\n<span class=\"t-d\">Total sent:    </span>7.50 DOGE\n<span class=\"t-d\">Fee:           </span>0.0026 DOGE in total\n<span class=\"t-d\">Paid by:       </span>you. It comes on top of the amounts, so every recipient\n               gets exactly the amount in the CSV.\n<span class=\"t-d\">Outputs:       </span>2 payments + 1 change\n<span class=\"t-d\">Change:        </span>42.4974 DOGE to naAnq5hcPNmg6dvY2NvkVJr5P9XQ9nRz7L (after the last transaction)\n────────────────────\n  <span class=\"t-b\">Row</span>  <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>                                  <span class=\"t-b\">Label</span>  <span class=\"t-b\">Tx</span>  <span class=\"t-b\">Status</span>\n  ───  ────  ──────────────────────────────────  ─────  ──  ───────\n    1  3.00  nd1hcQZbhGMmdErWSLz132NSeLNmLKesK8  alice   1  <span class=\"t-y\">planned</span>\n    2  4.50  nqyc4xSZSvUQ8Y6p7qd2haRgtsz1Cs7TL3  bob     1  <span class=\"t-y\">planned</span>\nWrote r.csv.plan.json (signed transactions) and r.csv.\nDry run: nothing was sent. To send: dogejs payout --resume r.csv --broadcast --esplora URL\n\n<span class=\"t-b\">Transactions</span>\n  <span class=\"t-b\">Tx</span>  <span class=\"t-b\">Payments</span>  <span class=\"t-b\">Fee DOGE</span>  <span class=\"t-b\">Txid</span>                                         <span class=\"t-b\">Status</span>\n  ──  ────────  ────────  ───────────────────────────────────────────  ───────\n   1         2    0.0026  88fde87f610acb7e9d528…7a318346f5186a88fe6b0  <span class=\"t-y\">planned</span>\n\nReport: r.csv\n<span class=\"t-y\">!</span> Transactions: 0 of 1 sent.",
    "explain": "Dry run. The CSV is checked first, then the payments are built and signed in memory. You get a plan and a report. Nothing is sent.",
    "replay": true
   },
   {
    "cmd": "dogejs payout --resume r.csv --broadcast \\\n  --esplora http://127.0.0.1:8821",
    "html": "Resuming payout of 2 payments (7.50 DOGE).\n<span class=\"t-b\">── Payout plan ───────────────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Payments:      </span>2 in 1 transaction (each under 100000 bytes)\n<span class=\"t-d\">Total sent:    </span>7.50 DOGE\n<span class=\"t-d\">Fee:           </span>0.0026 DOGE in total\n<span class=\"t-d\">Paid by:       </span>you. It comes on top of the amounts, so every recipient\n               gets exactly the amount in the CSV.\n<span class=\"t-d\">Outputs:       </span>2 payments + 1 change\n<span class=\"t-d\">Change:        </span>42.4974 DOGE to naAnq5hcPNmg6dvY2NvkVJr5P9XQ9nRz7L (after the last transaction)\n────────────────────\n  <span class=\"t-b\">Row</span>  <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>                                  <span class=\"t-b\">Label</span>  <span class=\"t-b\">Tx</span>  <span class=\"t-b\">Status</span>\n  ───  ────  ──────────────────────────────────  ─────  ──  ───────\n    1  3.00  nd1hcQZbhGMmdErWSLz132NSeLNmLKesK8  alice   1  <span class=\"t-y\">planned</span>\n    2  4.50  nqyc4xSZSvUQ8Y6p7qd2haRgtsz1Cs7TL3  bob     1  <span class=\"t-y\">planned</span>\n<span class=\"t-g\">✓</span> batch 1/1: 88fde87f610acb7e9d5288793e1e7f06e8fc1e8ce567a318346f5186a88fe6b0 accepted by the node (2 payments)\n\n<span class=\"t-b\">Transactions</span>\n  <span class=\"t-b\">Tx</span>  <span class=\"t-b\">Payments</span>  <span class=\"t-b\">Fee DOGE</span>  <span class=\"t-b\">Txid</span>                                          <span class=\"t-b\">Status</span>\n  ──  ────────  ────────  ────────────────────────────────────────────  ──────\n   1         2    0.0026  88fde87f610acb7e9d5288…7a318346f5186a88fe6b0  <span class=\"t-g\">sent</span>\n\nReport: r.csv\n<span class=\"t-g\">✓</span> Transactions: 1 of 1 sent.",
    "explain": "Sends the planned transactions. It checks the chain first and never builds a new one.",
    "replay": true
   },
   {
    "cmd": "dogejs payout --resume r.csv --broadcast \\\n  --esplora http://127.0.0.1:8821",
    "html": "Resuming payout of 2 payments (7.50 DOGE).\n<span class=\"t-b\">── Payout plan ───────────────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Payments:      </span>2 in 1 transaction (each under 100000 bytes)\n<span class=\"t-d\">Total sent:    </span>7.50 DOGE\n<span class=\"t-d\">Fee:           </span>0.0026 DOGE in total\n<span class=\"t-d\">Paid by:       </span>you. It comes on top of the amounts, so every recipient\n               gets exactly the amount in the CSV.\n<span class=\"t-d\">Outputs:       </span>2 payments + 1 change\n<span class=\"t-d\">Change:        </span>42.4974 DOGE to naAnq5hcPNmg6dvY2NvkVJr5P9XQ9nRz7L (after the last transaction)\n────────────────────\n  <span class=\"t-b\">Row</span>  <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>                                  <span class=\"t-b\">Label</span>  <span class=\"t-b\">Tx</span>  <span class=\"t-b\">Status</span>\n  ───  ────  ──────────────────────────────────  ─────  ──  ──────\n    1  3.00  nd1hcQZbhGMmdErWSLz132NSeLNmLKesK8  alice   1  <span class=\"t-g\">sent</span>\n    2  4.50  nqyc4xSZSvUQ8Y6p7qd2haRgtsz1Cs7TL3  bob     1  <span class=\"t-g\">sent</span>\n<span class=\"t-b\">Transactions</span>\n  <span class=\"t-b\">Tx</span>  <span class=\"t-b\">Payments</span>  <span class=\"t-b\">Fee DOGE</span>  <span class=\"t-b\">Txid</span>                                          <span class=\"t-b\">Status</span>\n  ──  ────────  ────────  ────────────────────────────────────────────  ──────\n   1         2    0.0026  88fde87f610acb7e9d5288…7a318346f5186a88fe6b0  <span class=\"t-g\">sent</span>\n\nReport: r.csv\n<span class=\"t-g\">✓</span> Transactions: 1 of 1 sent.",
    "explain": "Run it again after a crash or a doubt. Nothing is paid twice.",
    "replay": true
   }
  ]
 },
 {
  "id": "multisig",
  "title": "Multisig",
  "blurb": "A 2-of-3 wallet. Two co-signers sign separate copies, you combine them, then check before sending.",
  "steps": [
   {
    "cmd": "dogejs multisig create --m 2 \\\n  --pubkey 032680d5a028c15f273c39b2cb83d28479440746b4792a5f1fca75f120e34f12eb \\\n  --pubkey 023f8d6f18553f233317ab1d07567333372da0d28985edcc720d01f75c2ad64e0e \\\n  --pubkey 0209c3c1939ccdd528c0780a82977f70b176f84da65c838001df4341be4c9b20d1 \\\n  --out team.json",
    "html": "2-of-3 multisig on testnet\nAddress:       2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC\nRedeem script: 5221032680d5a028c15f273c39b2cb83d28479440746b4792a5f1fca75f120e34f12eb21023f8d6f18553f233317ab1d07567333372da0d28985edcc720d01f75c2ad64e0e210209c3c1939ccdd528c0780a82977f70b176f84da65c838001df4341be4c9b20d153ae\nWrote team.json. Every cosigner should check that the address matches.",
    "explain": "Makes a 2-of-3 address from three public keys. Each co-signer sends you only a public key.",
    "replay": true
   },
   {
    "cmd": "dogejs build --from 2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC \\\n  --descriptor team.json \\\n  --to nUvR2PiJnsrBHakh2oyu83TVX89RwzXrxY:10 \\\n  --esplora http://127.0.0.1:8821 \\\n  --out ms-unsigned.json",
    "html": "Reading unspent outputs and previous transactions from your backend...\n<span class=\"t-b\">── Unsigned transaction ───────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (30.00 DOGE)\n<span class=\"t-d\">Total sent:    </span>10.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  10.00  nUvR2PiJnsrBHakh2oyu83TVX89RwzXrxY\n<span class=\"t-d\">Fee:           </span>0.00373 DOGE\n<span class=\"t-d\">Paid by:       </span>You pay it. It comes on top of the amounts, so every\n               recipient gets the full amount.\n<span class=\"t-d\">Fee rate:      </span>0.01 DOGE/kB effective on 373 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>19.99627 DOGE to 2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00373 DOGE, limit 0.0373 DOGE)\n──────────────────────────\nWrote ms-unsigned.json (transaction file version 2). Next: copy it to the signing machine and run \"dogejs sign ms-unsigned.json\".",
    "explain": "Builds the unsigned file for coins held at the multisig address.",
    "replay": true
   },
   {
    "cmd": "dogejs multisig sign ms-unsigned.json \\\n  --key-file carol.key --out ms-1.json",
    "html": "Transaction in ms-unsigned.json (every figure below is computed from the transaction itself, not copied from the file text):\n<span class=\"t-b\">── Signature to add ──────────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (30.00 DOGE)\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">From</span>                                 <span class=\"t-b\">Status</span>\n  ─  ─────  ───────────────────────────────────  ───────────────────────────────────────────────\n  1  30.00  2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC  <span class=\"t-y\">unsigned</span>: no key has signed yet (2 of 3 needed)\n<span class=\"t-d\">Total sent:    </span>10.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  10.00  nUvR2PiJnsrBHakh2oyu83TVX89RwzXrxY\n<span class=\"t-d\">Fee:           </span>0.00373 DOGE\n<span class=\"t-d\">Paid by:       </span>Inputs minus outputs: the fee is what the inputs hold\n               beyond the outputs. Recipients get exactly the amounts\n               listed above.\n<span class=\"t-d\">Fee rate:      </span>0.01 DOGE/kB effective on 373 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>19.99627 DOGE to 2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00373 DOGE, limit 0.04764 DOGE)\n<span class=\"t-d\">Note in file:  </span>\"Built by dogejs build 0.2.0. Fee mode: standard.\"\n               (unverified text)\n──────────────────────\n<span class=\"t-y\">!</span> <span class=\"t-y\">partial</span>. Wrote ms-1.json.\n  input 1: signed by key 3 of 3; 1 more needed\nPass the file to the next cosigner (\"dogejs multisig sign\"), or merge copies with \"dogejs multisig combine\".",
    "explain": "The first co-signer signs their own copy. The file records who has signed.",
    "replay": true
   },
   {
    "cmd": "dogejs multisig sign ms-unsigned.json \\\n  --key-file alice.key --out ms-2.json",
    "html": "Transaction in ms-unsigned.json (every figure below is computed from the transaction itself, not copied from the file text):\n<span class=\"t-b\">── Signature to add ──────────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (30.00 DOGE)\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">From</span>                                 <span class=\"t-b\">Status</span>\n  ─  ─────  ───────────────────────────────────  ───────────────────────────────────────────────\n  1  30.00  2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC  <span class=\"t-y\">unsigned</span>: no key has signed yet (2 of 3 needed)\n<span class=\"t-d\">Total sent:    </span>10.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  10.00  nUvR2PiJnsrBHakh2oyu83TVX89RwzXrxY\n<span class=\"t-d\">Fee:           </span>0.00373 DOGE\n<span class=\"t-d\">Paid by:       </span>Inputs minus outputs: the fee is what the inputs hold\n               beyond the outputs. Recipients get exactly the amounts\n               listed above.\n<span class=\"t-d\">Fee rate:      </span>0.01 DOGE/kB effective on 373 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>19.99627 DOGE to 2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00373 DOGE, limit 0.04764 DOGE)\n<span class=\"t-d\">Note in file:  </span>\"Built by dogejs build 0.2.0. Fee mode: standard.\"\n               (unverified text)\n──────────────────────\n<span class=\"t-y\">!</span> <span class=\"t-y\">partial</span>. Wrote ms-2.json.\n  input 1: signed by key 1 of 3; 1 more needed\nPass the file to the next cosigner (\"dogejs multisig sign\"), or merge copies with \"dogejs multisig combine\".",
    "explain": "A second co-signer signs another copy. The order does not matter.",
    "replay": true
   },
   {
    "cmd": "dogejs multisig combine ms-1.json ms-2.json \\\n  --out ms-done.json",
    "html": "<span class=\"t-g\">✓</span> <span class=\"t-g\">signed</span>. Wrote ms-done.json (txid e29e9e8aedd4a6560f55e7a6dc5f37d8e133e3263df8a1a2e04db623706452b7).\n  input 1: signed by keys 1 and 3 of 3; complete",
    "explain": "Merges the signatures. Two of three is enough, so the file is now fully signed.",
    "replay": true
   },
   {
    "cmd": "dogejs broadcast ms-done.json --esplora http://127.0.0.1:8821",
    "html": "Transaction e29e9e8aedd4a6560f55e7a6dc5f37d8e133e3263df8a1a2e04db623706452b7\n<span class=\"t-b\">── Transaction to send ───────────────────────────────────────────────────────</span>\n<span class=\"t-d\">Network:       </span>testnet\n<span class=\"t-d\">Inputs:        </span>1 (30.00 DOGE)\n<span class=\"t-d\">Total sent:    </span>10.00 DOGE in 1 output\n  <span class=\"t-b\">#</span>   <span class=\"t-b\">DOGE</span>  <span class=\"t-b\">To</span>\n  ─  ─────  ──────────────────────────────────\n  1  10.00  nUvR2PiJnsrBHakh2oyu83TVX89RwzXrxY\n<span class=\"t-d\">Fee:           </span>0.00373 DOGE\n<span class=\"t-d\">Paid by:       </span>Inputs minus outputs: the fee is what the inputs hold\n               beyond the outputs. Recipients get exactly the amounts\n               listed above.\n<span class=\"t-d\">Fee rate:      </span>0.01002688 DOGE/kB effective on 372 bytes (asked for 0.01 DOGE/kB)\n<span class=\"t-d\">Change:        </span>19.99627 DOGE to 2Myjn6st1Ft6sn8qBZSq86NHExuqYFCkjEC\n<span class=\"t-d\">Standard:      </span><span class=\"t-g\">✓</span> <span class=\"t-g\">yes</span>\n<span class=\"t-d\">Fee check:     </span><span class=\"t-g\">✓</span> <span class=\"t-g\">ok</span> (expected about 0.00372 DOGE, limit 0.04754 DOGE)\n<span class=\"t-d\">Note in file:  </span>\"Built by dogejs build 0.2.0. Fee mode: standard.\"\n               (unverified text)\n─────────────────────────\nDry run: nothing was sent. Add --broadcast to send it.",
    "explain": "Checks the file once more. Without --broadcast it is a dry run.",
    "replay": true
   }
  ]
 },
 {
  "id": "psbt",
  "title": "PSBT",
  "blurb": "Share a transaction with other wallets and hardware-wallet tools as a PSBT (BIP174), sign it and take it back. Nothing here needs a network.",
  "steps": [
   {
    "cmd": "dogejs psbt create unsigned.json --out unsigned.psbt.txt",
    "html": "Wrote unsigned.psbt.txt: PSBT of unsigned transaction 003664582707b1e192f7a33b0f2f8976c3281a70495300003b0c33939b7c9885 on testnet.",
    "explain": "Turns a DogeJS transaction file into a PSBT, the format other wallets and hardware-wallet tools read. The file came from dogejs build.",
    "replay": true
   },
   {
    "cmd": "dogejs psbt inspect unsigned.psbt.txt",
    "html": "PSBT version 0, 300 bytes, transaction 003664582707b1e192f7a33b0f2f8976c3281a70495300003b0c33939b7c9885\nNetwork: testnet\nInputs:\n  1. e52223390ce2469f16b86d3c14bb0eb4b57bb53af5793a692ac1faeaf205e5ad:0  50.00 DOGE  njyxJKZkz2HuUHhMrKz6kyqE9bU5LSZGBD  0 of 1 signature(s)\nOutputs:\n  1. nqPnv1iqbmdq69QEqrc1PgSWLEZKa21PHd  12.50 DOGE\n  2. njyxJKZkz2HuUHhMrKz6kyqE9bU5LSZGBD  37.49774 DOGE  (marked as change)\nFee: 0.00226 DOGE\nFinalized: no",
    "explain": "Shows the values, addresses, fee and signatures. No key is needed.",
    "replay": true
   },
   {
    "cmd": "dogejs psbt sign unsigned.psbt.txt --key-file sender.key --out signed.psbt.txt",
    "html": "PSBT in unsigned.psbt.txt (every figure below is computed from the transaction and the previous transactions inside the PSBT):\n── PSBT to sign ───────────────────────────────────────────────────────────\nNetwork:       testnet\nInputs:        1 (50.00 DOGE)\n  #   DOGE  From                                Status\n  ─  ─────  ──────────────────────────────────  ────────\n  1  50.00  njyxJKZkz2HuUHhMrKz6kyqE9bU5LSZGBD  unsigned\nTotal sent:    12.50 DOGE in 1 output\n  #   DOGE  To\n  ─  ─────  ──────────────────────────────────\n  1  12.50  nqPnv1iqbmdq69QEqrc1PgSWLEZKa21PHd\nFee:           0.00226 DOGE\nPaid by:       Inputs minus outputs: the fee is what the inputs hold\n               beyond the outputs. Recipients get exactly the amounts\n               listed above.\nFee rate:      0.01 DOGE/kB effective on 226 bytes (asked for 0.01 DOGE/kB)\nChange:        37.49774 DOGE to njyxJKZkz2HuUHhMrKz6kyqE9bU5LSZGBD\nStandard:      ✓ yes\nFee check:     ✓ ok (expected about 0.00226 DOGE, limit 0.03294 DOGE)\n────────────────────\n✓ Added 1 signature. Wrote signed.psbt.txt.\nEvery input has enough signatures. Next: \"dogejs psbt finalize signed.psbt.txt\".",
    "explain": "Signs on the offline machine. The summary and fee check come first, and the key file is read only after that.",
    "replay": true
   },
   {
    "cmd": "dogejs psbt finalize signed.psbt.txt --out final.psbt.txt",
    "html": "✓ Every input is final. Wrote final.psbt.txt. Next: \"dogejs psbt extract final.psbt.txt\".",
    "explain": "Builds the final scripts once enough signatures are in.",
    "replay": true
   },
   {
    "cmd": "dogejs psbt extract final.psbt.txt",
    "html": "0100000001ade505f2eafac12a693a79f53ab57bb5b40ebb143c6db8169f46e20c392322e5000000006a473044022070f82b1651611fde38be40f664ad77f4dd84c9c761319b0a07957f3bf72114a802201c3f689a1260d0b26f7a2198ea1b986409e018e753f99a1a101d21c30c43b639012103df7991124e8bbe99963b69c08c6131d554281eb87564b0e513a3e56e5ed73284ffffffff02807c814a000000001976a914e88dcfc00328f16d222f131d923790ad837a53b088acb00281df000000001976a914ad33088d225bcc0965d8d72fbbab902ce7f80b6488ac00000000",
    "explain": "Checks the PSBT and its fee, then prints the signed transaction as hex. Send it with your own node or dogejs broadcast.",
    "replay": true
   },
   {
    "cmd": "dogejs psbt convert final.psbt.txt --out final.json",
    "html": "Wrote final.json: signed transaction file version 2 on testnet (txid 3b207a018660d783d1f39acbf2d6ebe4166ab544694b2c8548a746b10d519e20).",
    "explain": "Turns the finished PSBT back into a DogeJS transaction file, with nothing lost.",
    "replay": true
   }
  ]
 }
];
