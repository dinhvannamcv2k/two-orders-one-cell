// Compiles a self-contained view of the recorded examples. No browser-side network or local storage.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { root, json, recordedReport } from './report.mjs';
import { rules, sourceFor } from './rules.mjs';

const proof = join(root, 'proof');
const report = recordedReport(proof);
assert.deepEqual(report, json(join(proof, 'decisions.json')));
const entries = rules.map(r => ({
  ...r, body: readFileSync(join(root, sourceFor(r)), 'utf8').trim().split('\n').slice(2).join('\n'),
  verified: json(join(proof, report.evidence[r.code].verification)),
  citation: json(join(proof, report.evidence[r.code].citation)),
}));
const safe = JSON.stringify({ report, entries }).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
const template = readFileSync(join(root,'src','review.template.html'),'utf8');
const html = template.replace('@@RECORDED_DATA@@', () => safe);
if (process.argv[2] === '--check') {
  assert.equal(readFileSync(join(root,'review.html'),'utf8'),html);
  console.log('OK   The offline review matches the recorded decisions and sources.');
} else {
  const out = process.argv[2] ? resolve(process.argv[2]) : join(root,'review.html');
  writeFileSync(out, html, {flag:'wx'});
  console.log('Wrote a local review for',entries.length,'rules and',report.scenarios.length,'scenarios.');
}
