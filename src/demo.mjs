import { join } from 'node:path';
import assert from 'node:assert/strict';
import { root, json, recordedReport } from './report.mjs';

const report = recordedReport(join(root,'proof'));
assert.deepEqual(report,json(join(root,'proof','decisions.json')));
const args = process.argv.slice(2);
const select = args.filter(x => !x.startsWith('--'));
const asJson = args.includes('--json');
if (select.length > 2 || args.some(x => x.startsWith('--') && x !== '--json')) {
  throw new Error('Usage: node src/demo.mjs [scenario [row]] [--json]');
}
const samples = report.scenarios.filter(s => !select.length || s.name === select[0]);
assert.ok(samples.length, 'Choose one of ' + report.scenarios.map(s => s.name).join(', '));
if (select.length === 2) {
  const row = samples[0].rows.find(r => r.raw.row === select[1]);
  assert.ok(row,'Unknown row label');
  const refs = Object.fromEntries(row.rules.map(key => [key,report.evidence[key]]));
  const view = { case: samples[0].name, contract:samples[0].contract, row, evidence:refs };
  if (asJson) console.log(JSON.stringify(view,null,2));
  else {
    console.log([row.raw.row, row.status, row.raw.note].join('  /  '));
    console.log('Source   ',JSON.stringify(row.raw));
    console.log('Contract ',JSON.stringify(view.contract));
    console.log('Resolved ',JSON.stringify(row.resolved));
    for (const problem of row.issues) console.log(problem.rule, problem.code, problem.candidates ?? problem.rows ?? '');
    for (const [code,e] of Object.entries(refs)) console.log(code,'→',e.source,'→ proof/' + e.citation);
    console.log('Use npm run verify to check all six receipts against the local Knowledge Image.');
  }
} else if (asJson) console.log(JSON.stringify({...report,scenarios:samples},null,2));
else {
  console.log('Two orders, one cell    |    Synthetic data    |    Recorded evidence');
  console.log('Scenario                 In   Accept   Hold   Reject   Integer totals');
  for (const s of samples) {
    const counts = [s.inputCount,s.counts.ACCEPT,s.counts.HOLD,s.counts.REJECT];
    const totals = Object.entries(s.totalsMinor).map(([k,v]) => v + (k === 'USD' ? ' USD cents' : ' VND')).join(' + ') || '—';
    console.log(s.name.padEnd(23),counts.map((n,i) => String(n).padStart([3,8,6,8][i])).join(''), '  ', totals);
  }
  console.log();
  for (const s of samples) {
    if (samples.length > 1 && s.file !== 'calendar.csv') continue;
    for (const r of s.rows) {
      console.log(s.name.padEnd(20), r.raw.row, r.status.padEnd(6), r.resolved.date ?? 'unresolved', r.issues.map(x => x.code).join(', '));
    }
  }
  console.log('\nRead one decision with node src/demo.mjs numeric-save XL01');
  console.log('The demo checks the recorded report. Run npm run verify for a fresh offline receipt check.');
}
