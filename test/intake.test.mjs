import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { day, money, records, indexLedger, identify, reconcile } from '../src/reconcile.mjs';

const fixture = name => readFileSync(new URL('../fixtures/' + name, import.meta.url));
const { cases, ledger } = JSON.parse(fixture('contracts.json'));
const input = name => cases.find(c => c.name === name);
const run = name => {
  const { file, contract } = input(name);
  return reconcile(fixture(file), ledger, contract);
};
const asCSV = (...lines) => Buffer.from(['row,order,amount,currency,ship_date,note', ...lines].join('\r\n'));
const vi = { origin: 'text', numbers: 'vi-VN', dates: 'DMY' };

for (const scenario of cases) {
  test('Control totals and record conservation / ' + scenario.name, () => {
    const result = run(scenario.name);
    assert.deepEqual(result.counts, scenario.expected.counts);
    assert.deepEqual(result.totalsMinor, scenario.expected.totalsMinor);
    assert.equal(result.inputCount, result.rows.length);
    assert.equal(result.inputCount, Object.values(result.counts).reduce((a,b) => a+b, 0));
    assert.ok(result.rows.every(r => r.issues.every(i => r.rules.includes(i.rule))));
  });
}

test('The original file contains two distinct codes and exact minor amounts', () => {
  const rows = run('original').rows;
  assert.deepEqual(rows.slice(0, 3).map(r => [r.resolved.order, r.resolved.amountMinor]),
    [['00123','1250'],['123','8750'],['12345678901234567','123450']]);
  assert.deepEqual(rows.map(r => r.status),
    ['ACCEPT','ACCEPT','ACCEPT','ACCEPT','ACCEPT','REJECT','REJECT','REJECT','HOLD','HOLD','HOLD','REJECT']);
  assert.equal(rows[1].raw.note, 'Giao bộ "Trà sen"\ntrước 9 giờ');
  assert.equal(rows[0].raw.note, 'Đà Nẵng, nhận tại quầy');
});

test('The exact same bytes change meaning solely through the declared contract', () => {
  const rs = ['dmy','mdy','unknown','number'].map(s => run('same-bytes-' + s).rows[0]);
  for (const r of rs) assert.deepEqual(r.raw, rs[0].raw);
  assert.deepEqual(rs.map(r => r.status), ['ACCEPT','ACCEPT','HOLD','HOLD']);
  assert.deepEqual(rs.map(r => r.resolved.date), ['2026-05-04','2026-04-05',null,'2026-04-05']);
  assert.equal(rs[2].issues[0].code, 'date_order_missing');
  assert.deepEqual(rs[3].issues[0].candidates, ['00123','123']);
  assert.equal(rs[3].resolved.order, null);
});

test('A rounded value is still held when it happens to exist in the ledger', () => {
  const rows = run('numeric-save').rows;
  assert.deepEqual(rows.map(r => r.issues[0].code),
    ['identifier_collision','numeric_precision','scientific_rendering','need_original_text']);
  assert.equal(rows[1].resolved.order, null);
  assert.equal(identify('12345678901234500','text',indexLedger(ledger)).id, '12345678901234500');
});

test('Leading-zero collisions stay ambiguous, including all-zero codes', () => {
  const idx = indexLedger(ledger);
  assert.deepEqual(identify('0','unknown',idx).candidates, ['00000','0']);
  assert.equal(identify('00000','text',idx).id, '00000');
  assert.equal(identify(' 123','text',idx).code, 'invalid_code');
  assert.equal(identify('1e8','text',idx).code, 'scientific_rendering');
  assert.throws(() => indexLedger(['12','12']), /unique/);
  assert.throws(() => indexLedger([123]), /unique/);
  assert.throws(() => identify('123','guess',idx), /origin/);
});

test('The numeric display of any short zero-padded pair is never evidence of identity', () => {
  for (let n = 0; n < 250; n++) {
    const a = String(n), b = a.padStart(7, '0');
    const idx = indexLedger([a,b]);
    const r = identify(a,'spreadsheet-number',idx);
    assert.deepEqual(r.candidates,[a,b]);
    assert.equal(r.status,'HOLD');
    assert.equal(identify(b,'text',idx).id,b);
  }
});

test('Integer arithmetic handles cents beyond Number.MAX_SAFE_INTEGER', () => {
  assert.equal(money('9007199254740993.57','USD','en-US').minor, '900719925474099357');
  assert.equal(money('1.234,50','USD','vi-VN').minor, '123450');
  assert.equal(money('1,234.50','USD','en-US').minor, '123450');
  assert.equal(money('7,5','USD','vi-VN').minor, '750');
  assert.equal(money('25000','VND','unknown').minor, '25000');
  assert.equal(money('1.234','VND','unknown').status, 'HOLD');
});

test('Exact minor units agree over both formats and a range of group boundaries', () => {
  for (let whole = 0; whole < 2000000; whole += 1999) {
    const cents = String(whole % 100).padStart(2, '0');
    const digits = String(whole).replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
    const en = money(digits + '.' + cents, 'USD', 'en-US');
    const vn = money(digits.replaceAll(',', '.') + ',' + cents, 'USD', 'vi-VN');
    const expected = (100n * BigInt(whole) + BigInt(cents)).toString();
    assert.equal(en.minor, expected); assert.equal(vn.minor, expected);
  }
});

test('No silent punctuation stripping, rounding or unsupported currency', () => {
  for (const raw of ['1.23.4,50','1.2','23,123','2,3,4','2,3.4',' 2','2 ','-4','+1','3,','1e2','..','1,2.34','12.34.567,50']) {
    assert.equal(money(raw,'USD','vi-VN').status,'REJECT',raw);
  }
  assert.equal(money('1,0','VND','vi-VN').code,'invalid_scale');
  assert.equal(money('10','EUR','en-US').code,'unsupported_currency');
  assert.equal(money('3','constructor','en-US').code,'unsupported_currency');
  assert.throws(() => money('1','USD','fr-FR'),/number/);
});

test('Gregorian leap years, overflow and date serials are explicit', () => {
  for (const raw of ['31/04/2026','29/02/1900','29/02/2025','2026-00-01','2026-04-31','0000-01-01','2026-14-01']) {
    assert.equal(day(raw,'DMY').status,'REJECT');
  }
  assert.equal(day('29/02/2000','DMY').iso,'2000-02-29');
  assert.equal(day('2024-02-29','unknown').iso,'2024-02-29');
  assert.equal(day('03/09/2026','MDY').iso,'2026-03-09');
  assert.equal(day('45895','DMY').code,'date_serial');
  assert.throws(() => day('2026-01-01','YMD'),/date/);
});

test('Header, quoting, byte order mark and UTF-8 are checked before any totals', () => {
  const good = asCSV('X,00123,5,USD,2026-01-01,"a,\r\nb ""c"""', 'Y,123,5,USD,2026-01-01,');
  const parsed = records(Buffer.concat([Buffer.from([239,187,191]), good]));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].note, 'a,\r\nb "c"');
  assert.equal(parsed[1].note, '');
  const bad = ['X,123,5,USD,2026-01-01,"a', 'X,123,5,USD,2026-01-01,"a"b', 'X,123,5,USD,2026-01-01,a"b', 'A,123', 'X,123,5,USD,2026-01-01,a\rb'];
  for (const raw of bad) assert.throws(() => records(asCSV(raw)));
  assert.throws(() => records(Buffer.from([192,128])));
  assert.throws(() => records(Buffer.from('row,order,amount,currency,ship_date,text')), /header/);
  assert.throws(() => records(fixture('regional.csv')), /column/);
  assert.throws(() => records(asCSV('X,1,2,USD,2026-01-01,','X,2,3,USD,2026-01-02,')), /duplicate/);
  assert.equal(records(fixture('regional.csv'),';')[0].note, 'Ẩn dấu ; trong ghi chú');
});

test('A rejected duplicate still prevents posting the earlier copy', () => {
  const first = 'A,123,11,USD,2026-02-03,First';
  const last = 'B,123,5,USD,2026-04-31,Second';
  for (const rows of [[first,last],[last,first]]) {
    const r = reconcile(asCSV(...rows),ledger,vi);
    assert.deepEqual(r.totalsMinor, {});
    assert.equal(r.rows.find(x => x.raw.row === 'A').status, 'HOLD');
    const b = r.rows.find(x => x.raw.row === 'B');
    assert.equal(b.status, 'REJECT');
    assert.deepEqual(b.issues.map(i => i.code), ['invalid_date','duplicate_order']);
  }
});

test('Formula-like input remains inert text, with no re-export as spreadsheet formulas', () => {
  const r = reconcile(asCSV('A,00123,1,USD,2026-04-01,=1+1'),ledger,vi);
  assert.equal(JSON.parse(JSON.stringify(r)).rows[0].raw.note, '=1+1');
  assert.equal(r.totalsMinor.USD, '100');
});

test('Unknown source and locale may produce several holds on a single record', () => {
  const r = reconcile(fixture('calendar.csv'),ledger);
  assert.deepEqual(r.rows[0].issues.map(x => x.code), ['identifier_collision','number_format_missing','date_order_missing']);
  assert.equal(r.counts.HOLD, 1);
  assert.deepEqual(r.totalsMinor, {});
});
