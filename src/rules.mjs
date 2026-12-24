export const rules = [
  { code: 'ORD-01', folder: 'identity', title: 'Identifier collision', watch: '00123' },
  { code: 'ORD-02', folder: 'precision', title: 'Precision loss', watch: '12345678901234567' },
  { code: 'AMT-01', folder: 'amount', title: 'Decimal contract', watch: '123450' },
  { code: 'CAL-01', folder: 'calendar', title: 'Calendar ambiguity', watch: '2026-05-04' },
  { code: 'CSV-01', folder: 'records', title: 'Record boundary', watch: 'logical records' },
  { code: 'BAT-01', folder: 'balance', title: 'Batch conservation', watch: 'HOLD every otherwise acceptable copy' },
];
export const queryFor = r => '"' + r.title + '"';
export const sourceFor = r => 'skills/' + r.folder + '/SKILL.md';
