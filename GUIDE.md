# Integrating the rules

Read [the six skill notes](skills/) as local evidence for an order intake agent. The English rules include a Vietnamese handoff request so an operator can ask for the missing evidence without exposing the full order.

## Minimal adapter

```js
import { readFileSync } from 'node:fs'
import { reconcile } from './src/reconcile.mjs'

const result = reconcile(
  readFileSync('fixtures/calendar.csv'),
  ['00123', '123'],
  { origin: 'spreadsheet-number', numbers: 'en-US', dates: 'MDY' }
)
console.log(result.rows[0].issues)
```

The result contains `identifier_collision` and both candidate codes. It allocates no money. Changing only `origin` to `text` resolves the same record to the literal code `123`. The calling system must establish provenance before making that change.

| Input | Accepted values | When omitted |
|---|---|---|
| Source | UTF-8 bytes, optional opening BOM | Required |
| Ledger | Unique strings containing 1–24 ASCII digits | Required |
| `origin` | `text`, `spreadsheet-number`, `unknown` | Unknown |
| `numbers` | `vi-VN`, `en-US`, `unknown` | Unknown |
| `dates` | `DMY`, `MDY`, `unknown` | Unknown |
| `delimiter` | Comma or semicolon | Comma |

The exact field order is `row,order,amount,currency,ship_date,note`. Row labels are unique ASCII identifiers of up to 32 characters beginning with a letter. A batch shares one contract. Split mixed-origin files upstream or hold them for review. The fixture treats every numeric save conservatively, including a code with just one candidate. It accepts only nonnegative USD and VND examples, up to 48 input characters per amount. Decimal precision is 2 and 0 respectively. Limitations include no FX conversion, refunds, timezone inference, prior-batch lookup or actual posting.

Malformed quoting, a wrong header, a duplicate row label or a bad ledger aborts the file before a total is returned. A well-formed file can still contain invalid fields. Rejected fields take priority over an uncertain field on the same row. Repeated resolved order IDs hold the entire group except copies already rejected. Only accepted rows enter the integer totals. The JSON result keeps the note unchanged. Treat any later export to a spreadsheet as a separate trust boundary.

## Evidence workflow

1. [Build](src/pack.mjs) checks a fixed list of six source folders, all with one regular file. Other box scopes use empty roots. Only the skills image is exported. Both publisher and reader use fresh profiles.
2. The receiver starts a local server behind [a small stdio client](src/mcp.mjs). `knolo_status` and `knolo_verify` check the mount. Each quoted rule title must retrieve exactly one matching object. `knolo_get` reads it at the returned state root.
3. The CLI exports one caller-redacted receipt per search. Queries are public rule titles. No raw order, buyer name or real store record is ever submitted to the search tool. The bundle retains its query even after redaction.
4. A second run matches source text, object IDs, plan roots, result roots, the image pin, and both CLI results. Fresh searches have their own receipt IDs and timing. The replay checks the recorded bundles rather than expecting new receipt files to have identical bytes.
5. [The report](src/report.mjs) links each row to its rules. The independent tests include 250 zero-padded collisions, a thousand paired monetary values, Gregorian leap dates, malformed and multiline CSV, duplicate precedence and six readings of one file.

## References and scope

Microsoft documents [numeric conversion and loss of leading zeroes](https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers) and [regional type conversion in Power Query](https://support.microsoft.com/en-gb/excel/set-a-locale-or-region-for-data-power-query). [CLDR's Vietnamese examples](https://www.unicode.org/cldr/charts/50/verify/numbers/vi.html) illustrate the digit separators. [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180.html) describes quoted comma-separated fields. LF and the explicit semicolon dialect are local extensions. The ledger constraints, hold policy and sample amounts are original exercise choices.

The implementation follows the Knolo guides on [sharing and mounting](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [receipt bundles](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) and [verified answers](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md).
