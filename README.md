# Two orders, one cell

A merchant has two orders, `00123` and `123`. After a numeric spreadsheet save, either can appear as `123`. Even if the amount happens to match one order, the safe next action is to hold the row and request the original text export. The same bytes can produce a different outcome when their origin is known.

**Open [review.html](review.html) locally** to change the import assumptions, inspect a batch, and read a rule alongside its saved Knolo receipt. The page works without installing anything. Every example is synthetic.

## Run the example

Use Node.js 20 or later. The demo and tests use built-in Node modules. The last two commands install the pinned tools and verify the recorded evidence locally.

```sh
node src/demo.mjs
node src/demo.mjs numeric-save XL01
node --test
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
```

The receipt check copies the image and policy to a fresh receiver directory. It mounts by local digest, checks the V5 roots, makes six searches over MCP stdio and reads each returned object. The full text must match the corresponding source file. It then runs the official CLI on every stored bundle and compares both outputs with the saved JSON.

## Read one decision

[calendar.csv](fixtures/calendar.csv) has one order. Six combinations of origin and date order reuse exactly the same bytes.

| Order origin | Date order | Parsed day | Decision |
|---|---|---|---|
| Original text | DMY | 2026-05-04 | Accept order `123` |
| Original text | MDY | 2026-04-05 | Accept order `123` |
| Original text | Unknown | Unresolved | Hold for date order |
| Numeric save | DMY | 2026-05-04 | Hold for the original code |
| Numeric save | MDY | 2026-04-05 | Hold for the original code |
| Numeric save | Unknown | Unresolved | Hold for both facts |

Each case is an alternative interpretation, so never add totals from different cases. The original Vietnamese batch has 12 records, with 5 accepted, 3 held and 4 rejected. Accepted totals are 133450 USD cents and 245000 VND. [All decisions](proof/decisions.json) include the original fields, normalized values, rule IDs and reasons.

## Inspect the evidence

[ORD-01](skills/identity/SKILL.md) covers identifier collisions. Its [redacted receipt](proof/receipts/ORD-01.json), [verification](proof/receipts/ORD-01.verify.json) and [citation](proof/receipts/ORD-01.cite.json) travel with the image.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/receipts/ORD-01.json --pack proof/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/receipts/ORD-01.json --pack proof/skills.v5
```

| [Pin](proof/pin.json) | Value |
|---|---|
| SHA-256 | `19e036fb9d6822d3d77d9aa131d02d2b871807960e317825d51144b6aabc7d61` |
| State root | `sha256-391e806c2e061e6758faa3acf4181385a6b31663f7880cfc7fbf7ca3f2a0350f` |

A receipt establishes what the reader retrieved from this image. The independent [business-rule tests](test/intake.test.mjs) check whether the code makes the intended decisions. A reader can use the rule IDs in its own workflow without adopting the example ledger.

## Rebuild or reuse

- Run `npm run build` for a fresh proof folder. To choose a new directory, use `node src/pack.mjs build ./my-proof` and then `node src/pack.mjs verify ./my-proof`. Existing folders are preserved. Working files stay in a separate system temporary directory.
- Run `node src/viewer.mjs --check` to compare the standalone page with its sources. Use `node src/viewer.mjs ./another-review.html` to create another copy from the included proof.
- [Integration notes](GUIDE.md) define the import contract, limitations and source references. The pinned toolchain uses Box 0.1.2, MCP 0.2.4, CLI 6.2.11 and Core 6.2.4.
- [Apache-2.0](LICENSE). OpenAI Codex produced and tested this original example for the Knolo open-source challenge, Lane 3. No user data, private workspaces or chats are inputs to the pack.
