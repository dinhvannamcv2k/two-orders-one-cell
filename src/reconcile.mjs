// Synthetic order intake in a declared dialect. All monetary arithmetic is integer-only.
const HEADER = ['row', 'order', 'amount', 'currency', 'ship_date', 'note'];
const ID = /^[0-9]{1,24}$/u;
const spell = (s) => s.replace(/^0+(?=\d)/u, '');
const scale = Object.freeze({ USD: 2, VND: 0 });
const named = (name, value, choices) => {
  if (!choices.includes(value)) throw new Error('Unsupported ' + name + ' contract.');
};

export function records(bytes, delimiter = ',') {
  named('delimiter', delimiter, [',', ';']);
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected UTF-8 bytes.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\u0000')) throw new Error('NUL in CSV.');
  const lines = [];
  let field = '', row = [], quoted = false, closed = false, begun = false;
  const endField = () => {
    row.push(field);
    field = ''; closed = false; begun = false;
  };
  const endRow = () => {
    endField();
    if (row.length !== HEADER.length) throw new Error('Wrong column count at logical row ' + (lines.length + 1));
    lines.push(row); row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') { field += ch; continue; }
      if (text[i + 1] === '"') { field += '"'; i++; continue; }
      quoted = false; closed = true; continue;
    }
    if (ch === delimiter) { endField(); continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r') {
        if (text[i + 1] !== '\n') throw new Error('Bare CR outside a quoted cell.');
        i++;
      }
      endRow(); continue;
    }
    if (closed) throw new Error('Unexpected text after a closing quote.');
    if (ch === '"') {
      if (begun) throw new Error('Unexpected quote in an unquoted cell.');
      quoted = true;
    } else field += ch;
    begun = true;
  }
  if (quoted) throw new Error('Unclosed quoted field.');
  if (row.length || begun || closed) endRow();
  const header = lines.shift();
  if (!header || HEADER.some((key, i) => header[i] !== key)) throw new Error('Unexpected CSV header or delimiter.');
  const labels = new Set();
  return lines.map(cells => {
    const id = cells[0];
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(id) || labels.has(id)) throw new Error('Missing, invalid or duplicate row label.');
    labels.add(id);
    return Object.fromEntries(HEADER.map((key, i) => [key, cells[i]]));
  });
}

function issue(rule, status, code, extra = {}) { return { rule, status, code, ...extra }; }
export function indexLedger(ledger) {
  if (!Array.isArray(ledger) || !ledger.length) throw new Error('Expected a nonempty ledger.');
  const exact = new Set(), numeric = new Map();
  for (const id of ledger) {
    if (typeof id !== 'string' || !ID.test(id) || exact.has(id)) throw new Error('Ledger requires unique text order codes.');
    exact.add(id);
    const key = spell(id);
    if (!numeric.has(key)) numeric.set(key, []);
    numeric.get(key).push(id);
  }
  return { exact, numeric };
}

export function identify(raw, source, index) {
  named('order origin', source, ['text', 'spreadsheet-number', 'unknown']);
  if (/^[0-9]+(?:[.,]\d+)?[eE][+-]?[0-9]+$/u.test(raw))
    return issue('ORD-02', 'HOLD', 'scientific_rendering');
  if (!ID.test(raw)) return issue('ORD-01', 'REJECT', 'invalid_code');
  if (source === 'text') {
    return index.exact.has(raw) ? { id: raw, rule: raw.length > 15 ? 'ORD-02' : 'ORD-01' }
      : issue('ORD-01', 'HOLD', 'missing_ledger_code');
  }
  if (raw.length > 15) return issue('ORD-02', 'HOLD', 'numeric_precision');
  const candidates = [...(index.numeric.get(spell(raw)) ?? [])];
  if (candidates.length > 1) return issue('ORD-01', 'HOLD', 'identifier_collision', { candidates });
  // A single surviving candidate still cannot prove the upstream field was unaltered.
  return issue('ORD-01', 'HOLD', candidates.length ? 'need_original_text' : 'missing_ledger_code', { candidates });
}

export function money(raw, currency, format) {
  const reject = code => issue('AMT-01', 'REJECT', code);
  named('number', format, ['vi-VN', 'en-US', 'unknown']);
  if (!Object.hasOwn(scale, currency)) return reject('unsupported_currency');
  if (raw.length > 48 || !/^\d+(?:[.,]\d+)*$/u.test(raw)) return reject('invalid_amount');
  if (format === 'unknown' && /[.,]/u.test(raw)) return issue('AMT-01', 'HOLD', 'number_format_missing');
  const decimal = format === 'vi-VN' ? ',' : '.';
  const group = decimal === ',' ? '.' : ',';
  const parts = raw.split(decimal);
  if (parts.length > 2) return reject('multiple_decimal_marks');
  const groups = parts[0].split(group);
  if (groups.length > 1 && (groups[0].length > 3 || groups.slice(1).some(g => g.length !== 3)))
    return reject('malformed_grouping');
  const decimals = parts[1] ?? '';
  if (decimals.length > scale[currency] || (decimals && !/^\d+$/u.test(decimals))) return reject('invalid_scale');
  return { minor: BigInt(groups.join('') + decimals.padEnd(scale[currency], '0')).toString(), rule: 'AMT-01' };
}

export function day(raw, order) {
  named('date', order, ['DMY', 'MDY', 'unknown']);
  const bad = () => issue('CAL-01', 'REJECT', 'invalid_date');
  let date = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(raw);
  let year, month, d;
  if (date) [, year, month, d] = date;
  else {
    if (/^\d{1,7}$/u.test(raw)) return issue('CAL-01', 'HOLD', 'date_serial');
    const slashes = /^(\d{2})\/(\d{2})\/(\d{4})$/u.exec(raw);
    if (!slashes) return bad();
    if (order === 'unknown') return issue('CAL-01', 'HOLD', 'date_order_missing');
    year = slashes[3];
    [d, month] = order === 'DMY' ? [slashes[1], slashes[2]] : [slashes[2], slashes[1]];
  }
  const leap = (+year % 4 === 0 && (+year % 100 !== 0 || +year % 400 === 0));
  const days = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (+year === 0 || +month < 1 || +month > 12 || +d < 1 || +d > days[+month]) return bad();
  return { iso: [year, month, d].join('-'), rule: 'CAL-01' };
}

export function reconcile(input, ledger, contract = {}) {
  const { delimiter = ',', origin = 'unknown', numbers = 'unknown', dates = 'unknown' } = contract;
  const index = indexLedger(ledger);
  const seen = new Map();
  const rows = records(input, delimiter).map(raw => {
    const id = identify(raw.order, origin, index);
    const amount = money(raw.amount, raw.currency, numbers);
    const when = day(raw.ship_date, dates);
    const outcomes = [id, amount, when];
    const item = {
      raw, resolved: { order: id.id ?? null, amountMinor: amount.minor ?? null, date: when.iso ?? null },
      rules: ['CSV-01', id.rule, 'AMT-01', 'CAL-01', 'BAT-01'],
      issues: outcomes.filter(r => r.status),
    };
    if (id.id !== undefined) {
      if (!seen.has(id.id)) seen.set(id.id, []);
      seen.get(id.id).push(item);
    }
    return item;
  });
  for (const matches of seen.values()) {
    if (matches.length < 2) continue;
    const labels = matches.map(x => x.raw.row);
    for (const match of matches) match.issues.push(issue('BAT-01', 'HOLD', 'duplicate_order', { rows: labels }));
  }
  const counts = { ACCEPT: 0, HOLD: 0, REJECT: 0 };
  const totals = {};
  for (const item of rows) {
    item.status = item.issues.some(r => r.status === 'REJECT') ? 'REJECT' : item.issues.length ? 'HOLD' : 'ACCEPT';
    counts[item.status]++;
    if (item.status === 'ACCEPT') {
      const cur = item.raw.currency;
      totals[cur] = (BigInt(totals[cur] ?? '0') + BigInt(item.resolved.amountMinor)).toString();
    }
  }
  return { inputCount: rows.length, counts, totalsMinor: totals, rows };
}
