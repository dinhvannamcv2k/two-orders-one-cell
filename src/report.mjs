import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { reconcile } from './reconcile.mjs';
import { rules, queryFor, sourceFor } from './rules.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const json = file => JSON.parse(readFileSync(file, 'utf8'));
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const digestFile = file => digest(readFileSync(file));

export function casebook() {
  const { ledger, cases } = json(join(root,'fixtures','contracts.json'));
  return cases.map(({ file, name, contract, expected }) => {
    const bytes = readFileSync(join(root,'fixtures',file));
    const result = reconcile(bytes, ledger, contract);
    assert.deepEqual(result.counts, expected.counts, name);
    assert.deepEqual(result.totalsMinor, expected.totalsMinor, name);
    return { name, file, sha256: digest(bytes), contract, ...result };
  });
}

export function recordedReport(proof) {
  const pin = json(join(proof, 'pin.json'));
  assert.equal(digestFile(join(proof, 'skills.v5')), pin.sha256);
  const evidence = {};
  for (const r of rules) {
    const relative = 'receipts/' + r.code;
    const base = join(proof, relative);
    const bundle = json(base + '.json');
    const cited = json(base + '.cite.json');
    const verified = json(base + '.verify.json');
    const value = bundle.receipt;
    assert.equal(value.query, queryFor(r));
    assert.equal(bundle.redacted.caller, true);
    assert.equal(value.stateRoot, pin.stateRoot);
    assert.equal(value.byteSha256, pin.sha256);
    assert.equal(value.returned.length, 1);
    assert.equal(verified.receiptId, value.receiptId);
    assert.equal(verified.ok, true);
    assert.equal(verified.decision, 'allow');
    assert.equal(cited.bundleSha256, 'sha256-' + digestFile(base + '.json'));
    assert.deepEqual(cited.pack, { byteSha256: pin.sha256, stateRoot: pin.stateRoot });
    const source = sourceFor(r);
    evidence[r.code] = { source, query: value.query, objectId: value.returned[0].objectId,
      receipt: relative + '.json', verification: relative + '.verify.json', citation: relative + '.cite.json',
      bundleSha256: cited.bundleSha256 };
  }
  const scenarios = casebook();
  for (const sample of scenarios) for (const row of sample.rows) {
    for (const tag of row.rules) assert.ok(Object.hasOwn(evidence,tag));
    for (const problem of row.issues) assert.ok(row.rules.includes(problem.rule));
  }
  return {
    scope: 'Synthetic orders only. Receipts establish retrieval provenance. The reconciliation tests check the decisions separately.',
    pin, evidence, scenarios,
  };
}
