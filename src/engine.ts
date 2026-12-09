export type Row = Record<string, string>;
export type Severity = 'error' | 'warning';
export type Issue = {
  row: number;
  column: string;
  value: string;
  category: string;
  severity: Severity;
  description: string;
  fix: string;
};
export type Rules = {
  emailColumns: string[];
  phoneColumns: string[];
  dateColumns: string[];
  numericColumns: string[];
  requiredColumns: string[];
  duplicateColumns?: string[];
  ageColumns?: string[];
  ageRanges?: Record<string, { min?: number; max?: number }>;
  phoneDigitRanges?: Record<string, { min?: number; max?: number }>;
  enabled?: Partial<Record<'missing' | 'duplicateRows' | 'email' | 'age' | 'phone' | 'date' | 'numeric' | 'custom', boolean>>;
  phonePatterns?: Record<string, string>;
  dateFormats?: Record<string, string>;
  numericRanges?: Record<string, { min?: number; max?: number }>;
  min?: number;
  max?: number;
  customRules?: Array<{ column: string; pattern: string; description?: string; severity?: Severity }>;
};

const EMPTY_RULES: Rules = { emailColumns: [], phoneColumns: [], dateColumns: [], numericColumns: [], requiredColumns: [] };
const blank = (value: unknown) => value == null || String(value).trim() === '' || /^(null|n\/a)$/i.test(String(value).trim());
const cellKey = (row: number, column: string) => `${row}:${column}`;

export function defaultRules(columns: string[]): Rules {
  const emailColumns = columns.filter(column => /e-?mail/i.test(column));
  const phoneColumns = columns.filter(column => /(phone|mobile|telephone|contact.?number)/i.test(column));
  const ageColumns = columns.filter(column => /^age(?:[\s_-]*(?:years?|yrs?))?$/i.test(column.trim()));
  const duplicateColumns = columns.filter(column => {
    const words = column.trim().replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^a-z0-9]+/i);
    return !['id', 'uuid', 'key'].includes((words[words.length - 1] ?? '').toLowerCase());
  });
  return {
    ...EMPTY_RULES,
    emailColumns,
    phoneColumns,
    ageColumns,
    duplicateColumns,
    phoneDigitRanges: Object.fromEntries(phoneColumns.map(column => [column, { min: 10, max: 15 }])),
    ageRanges: Object.fromEntries(ageColumns.map(column => [column, { min: 0, max: 120 }])),
    enabled: { missing: true, duplicateRows: true, email: true, age: true, phone: true, date: true, numeric: true, custom: true },
  };
}

function validDate(value: string, format: string): boolean {
  const tokens = format.split(/[^YMD]+/);
  const parts = value.trim().split(/[^0-9]+/);
  if (parts.length !== tokens.length || tokens.some(t => !t)) return false;
  const numbers = new Map(tokens.map((token, i) => [token, Number(parts[i])]));
  if ([...numbers.values()].some(n => !Number.isInteger(n))) return false;
  const year = numbers.get('YYYY') ?? numbers.get('YY');
  const month = numbers.get('MM');
  const day = numbers.get('DD');
  if (!year || !month || !day || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const fullYear = year < 100 ? (year >= 50 ? 1900 + year : 2000 + year) : year;
  const date = new Date(Date.UTC(fullYear, month - 1, day));
  return date.getUTCFullYear() === fullYear && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function regexMatches(pattern: string, value: string): boolean {
  try { return new RegExp(pattern).test(value); } catch { return false; }
}

export function validate(rows: Row[], columns: string[], rules: Rules = EMPTY_RULES): Issue[] {
  const issues: Issue[] = [];
  const fullRows = new Map<string, number>();
  const duplicateKeys = new Map<string, number>();

  const add = (row: number, column: string, value: string, category: string, severity: Severity, description: string, fix: string) => {
    issues.push({ row, column, value, category, severity, description, fix });
  };

  rows.forEach((record, index) => {
    const rowNumber = index + 2; // CSV row one is the header.
    if (rules.enabled?.duplicateRows !== false) {
      const fullKey = JSON.stringify(columns.map(column => record[column] ?? ''));
      const selectedKeyColumns = rules.duplicateColumns ?? [];
      const keyValues = selectedKeyColumns.map(column => (record[column] ?? '').trim().toLocaleLowerCase());
      const selectedKey = keyValues.length && keyValues.some(value => value !== '') ? JSON.stringify(keyValues) : undefined;
      const earlierFull = fullRows.get(fullKey);
      const earlier = earlierFull ?? (selectedKey ? duplicateKeys.get(selectedKey) : undefined);
      if (earlier != null) {
        const basis = earlierFull != null ? 'as a completely identical row' : `based on selected columns (${selectedKeyColumns.join(', ')})`;
        add(rowNumber, '—', '', 'Duplicate rows', 'warning', `Record duplicates CSV row ${earlier} ${basis}.`, 'Review the record and remove it if it represents the same entity.');
      } else {
        fullRows.set(fullKey, rowNumber);
        if (selectedKey) duplicateKeys.set(selectedKey, rowNumber);
      }
    }

    for (const column of columns) {
      const value = record[column] ?? '';
      const trimmed = value.trim();
      if (blank(value)) {
        if (rules.enabled?.missing !== false) add(rowNumber, column, value, 'Missing values', rules.requiredColumns.includes(column) ? 'error' : 'warning', rules.requiredColumns.includes(column) ? 'Required field is empty.' : 'Cell is empty or contains a missing value.', 'Enter a value or choose a fill strategy.');
        continue;
      }
      if (rules.enabled?.email !== false && rules.emailColumns.includes(column) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
        add(rowNumber, column, value, 'Invalid email', 'error', 'Value is not a valid email address.', 'Enter an address such as name@example.com.');
      }
        if (rules.enabled?.age !== false && (rules.ageColumns ?? []).includes(column)) {
        const validNumber = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed) && Number.isFinite(Number(trimmed));
        const age = validNumber ? Number(trimmed) : Number.NaN;
        const range = rules.ageRanges?.[column] ?? { min: 0, max: 120 };
        if (!Number.isFinite(age) || (range.min != null && age < range.min) || (range.max != null && age > range.max)) add(rowNumber, column, value, 'Out-of-range age', 'error', Number.isFinite(age) ? `Age must be between ${range.min ?? '−∞'} and ${range.max ?? '∞'}.` : 'Age must be a valid number.', 'Enter a numeric age within the configured range.');
      }
      if (rules.enabled?.phone !== false && rules.phoneColumns.includes(column)) {
        const pattern = rules.phonePatterns?.[column] || '^\\+?[\\d ().-]+$';
        const digits = trimmed.replace(/\D/g, '').length;
        const range = rules.phoneDigitRanges?.[column] ?? { min: 10, max: 15 };
        if (!regexMatches(pattern, trimmed) || (range.min != null && digits < range.min) || (range.max != null && digits > range.max)) add(rowNumber, column, value, 'Invalid phone number', 'error', `Phone number has ${digits} digits; expected ${range.min ?? 'any minimum'} to ${range.max ?? 'any maximum'}.`, 'Enter a phone number with the configured number of digits.');
      }
      if (rules.enabled?.date !== false && rules.dateColumns.includes(column)) {
        const format = rules.dateFormats?.[column] || 'YYYY-MM-DD';
        if (!validDate(trimmed, format)) add(rowNumber, column, value, 'Invalid date', 'error', `Value is not a real date in ${format} format.`, `Convert to ${format}.`);
      }
      if (rules.enabled?.numeric !== false && rules.numericColumns.includes(column) && !(rules.ageColumns ?? []).includes(column)) {
        const numericFormat = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed);
        const numeric = numericFormat ? Number(trimmed) : Number.NaN;
        if (!Number.isFinite(numeric)) add(rowNumber, column, value, 'Invalid number', 'error', 'Value is not a valid decimal number.', 'Enter a numeric value.');
        else {
          const range = rules.numericRanges?.[column] ?? { min: rules.min, max: rules.max };
          if ((range.min != null && numeric < range.min) || (range.max != null && numeric > range.max)) add(rowNumber, column, value, 'Out of range', 'warning', `Value is outside the configured ${range.min ?? '−∞'} to ${range.max ?? '∞'} range.`, 'Review the expected range and correct the value if needed.');
        }
      }
      for (const rule of rules.enabled?.custom === false ? [] : rules.customRules ?? []) {
        if (rule.column === column && !regexMatches(rule.pattern, trimmed)) add(rowNumber, column, value, 'Custom rule', rule.severity ?? 'error', rule.description || `Value does not match the custom rule for ${column}.`, 'Review the configured pattern and update this value.');
      }
    }
  });
  return issues;
}

export function score(rows: Row[], columns: string[], issues: Issue[]) {
  const invalidCells = new Set<string>();
  for (const issue of issues) {
    if (columns.includes(issue.column) && issue.row >= 2 && issue.row < rows.length + 2) invalidCells.add(cellKey(issue.row, issue.column));
  }
  const total = rows.length * columns.length;
  const invalid = Math.min(total, invalidCells.size);
  return { total, invalid, valid: total - invalid, score: total ? Math.round((total - invalid) / total * 100) : 0 };
}

/** Return zero-based row indexes that duplicate an earlier full row or selected-key row. */
export function findDuplicateRowIndexes(rows: Row[], columns: string[], keyColumns: string[] = []): number[] {
  const fullSeen = new Set<string>();
  const keySeen = new Set<string>();
  const duplicates: number[] = [];
  rows.forEach((row, index) => {
    const fullKey = JSON.stringify(columns.map(column => row[column] ?? ''));
    const values = keyColumns.map(column => (row[column] ?? '').trim().toLocaleLowerCase());
    const selectedKey = values.length && values.some(Boolean) ? JSON.stringify(values) : undefined;
    if (fullSeen.has(fullKey) || (selectedKey !== undefined && keySeen.has(selectedKey))) duplicates.push(index);
    else {
      fullSeen.add(fullKey);
      if (selectedKey !== undefined) keySeen.add(selectedKey);
    }
  });
  return duplicates;
}

export type CleaningOperation =
  | { type: 'dedupe'; columns?: string[] }
  | { type: 'dropMissing'; columns: string[] }
  | { type: 'fill'; column: string; value: string }
  | { type: 'set'; rowIndex: number; column: string; value: string }
  | { type: 'median'; column: string };

export function clean(rows: Row[], columns: string[], operation: CleaningOperation): Row[] {
  if (operation.type === 'dedupe') {
    const duplicateIndexes = new Set(findDuplicateRowIndexes(rows, columns, operation.columns ?? []));
    return rows.filter((_, index) => !duplicateIndexes.has(index));
  }
  if (operation.type === 'dropMissing') return rows.filter(row => operation.columns.every(column => !blank(row[column])));
  if (operation.type === 'fill') return rows.map(row => blank(row[operation.column]) ? { ...row, [operation.column]: operation.value } : { ...row });
  if (operation.type === 'set') return rows.map((row, index) => index === operation.rowIndex ? { ...row, [operation.column]: operation.value } : { ...row });
  const numeric = rows.map(row => Number(row[operation.column])).filter((value, i) => !blank(rows[i][operation.column]) && Number.isFinite(value)).sort((a, b) => a - b);
  const middle = Math.floor(numeric.length / 2);
  const median = numeric.length ? numeric.length % 2 ? numeric[middle] : (numeric[middle - 1] + numeric[middle]) / 2 : '';
  return rows.map(row => blank(row[operation.column]) ? { ...row, [operation.column]: String(median) } : { ...row });
}

export function undoSnapshot(stack: Row[][]): { rows: Row[] | undefined; stack: Row[][] } {
  if (!stack.length) return { rows: undefined, stack };
  return { rows: stack[stack.length - 1], stack: stack.slice(0, -1) };
}
