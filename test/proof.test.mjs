import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { rules } from '../src/rules.mjs';
import { root, json, recordedReport, digestFile } from '../src/report.mjs';

const folder = join(root, 'proof');
const path = name => join(folder, name);
test('Every row maps to a checked query and a local evidence object', () => {
  const report = recordedReport(folder);
  assert.deepEqual(report,json(path('decisions.json')));
  assert.equal(Object.keys(report.evidence).length, 6);
  assert.equal(new Set(Object.values(report.evidence).map(r => r.objectId)).size,6);
  assert.equal(report.scenarios.length, 10);
  assert.equal(report.scenarios.reduce((n,s) => n+s.inputCount,0),26);
  for (const s of report.scenarios) for (const row of s.rows) {
    for (const rule of row.rules) {
      const item = report.evidence[rule];
      assert.ok(item);
      assert.equal(item.bundleSha256,'sha256-' + digestFile(path(item.receipt)));
      assert.equal(readFileSync(join(root, item.source),'utf8').includes('Rule ID ' + rule + '.'),true);
    }
  }
});
test('Six readings of one file keep the raw order, amount and date unchanged', () => {
  const cases = recordedReport(folder).scenarios.filter(s => s.file === 'calendar.csv');
  assert.equal(cases.length, 6);
  assert.equal(new Set(cases.map(s => s.sha256)).size, 1);
  assert.equal(new Set(cases.map(s => JSON.stringify(s.rows[0].raw))).size,1);
  assert.equal(cases.filter(s => s.rows[0].status === 'ACCEPT').length,2);
  for (const c of cases) {
    const row = c.rows[0];
    assert.equal(row.issues.some(x => x.code === 'identifier_collision'), c.contract.origin !== 'text');
    assert.equal(row.issues.some(x => x.code === 'date_order_missing'), c.contract.dates === 'unknown');
    if (row.status !== 'ACCEPT') assert.deepEqual(c.totalsMinor, {});
  }
});
test('Recorded bundles use only the synthetic questions, with no caller identity', () => {
  const policy = json(path('policy.json'));
  assert.equal(policy.default, 'deny');
  assert.deepEqual(policy.rules.map(r => r.action).sort(), ['query','read']);
  for (const r of rules) {
    const f = path('receipts/' + r.code + '.json');
    const bundle = json(f);
    assert.equal(bundle.receipt.query, '"' + r.title + '"');
    assert.deepEqual(bundle.redacted, {caller:true});
    assert.equal(bundle.principal, 'box:reader');
    assert.equal(bundle.receipt.returned.length,1);
    assert.ok(!Object.hasOwn(bundle.receipt,'caller'));
    assert.deepEqual(bundle.policy,policy);
  }
});
