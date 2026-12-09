import Papa from 'papaparse';
import type { Row } from './engine';

export type CsvParseError = { row?: number; message: string };
export type CsvParseWarning = { row?: number; message: string };
export type ParsedCsv = { columns: string[]; rows: Row[]; errors: CsvParseError[]; warnings: CsvParseWarning[]; delimiter: string };

const DELIMITERS = [',', ';', '\t'] as const;

function inferDelimiter(text: string): string {
  const candidates = DELIMITERS.map(delimiter => {
    const parsed = Papa.parse<string[]>(text, { header: false, delimiter, dynamicTyping: false, skipEmptyLines: false, preview: 40 });
    const headerWidth = parsed.data[0]?.length ?? 0;
    const data = parsed.data.slice(1).filter(row => row.some(cell => String(cell ?? '').trim() !== ''));
    const matching = data.filter(row => row.length === headerWidth).length;
    const consistency = data.length ? matching / data.length : 1;
    return { delimiter, headerWidth, score: (headerWidth > 1 ? 1000 : 0) + consistency * 100 + Math.min(headerWidth, 99) };
  }).sort((a, b) => b.score - a.score);
  return candidates[0]?.headerWidth > 1 ? candidates[0].delimiter : ',';
}

export function parseCsvText(text: string): ParsedCsv {
  const withoutBom = text.replace(/^\uFEFF/, '');
  const empty = (message: string): ParsedCsv => ({ columns: [], rows: [], errors: [{ message }], warnings: [], delimiter: ',' });
  if (!withoutBom.trim()) return empty('This CSV file is empty.');

  // A single final newline terminates the last record; it is not an additional blank row.
  const normalizedText = withoutBom.replace(/(?:\r\n|\n|\r)$/, '');
  const detection = Papa.parse<string[]>(normalizedText, { header: false, dynamicTyping: false, skipEmptyLines: false, preview: 40 });
  const undetected = detection.errors.some(error => error.code === 'UndetectableDelimiter');
  const delimiter = undetected || !DELIMITERS.includes(detection.meta.delimiter as typeof DELIMITERS[number])
    ? inferDelimiter(normalizedText)
    : detection.meta.delimiter;

  // Parse the header separately so blank and duplicate names are caught before PapaParse
  // normalizes duplicate fields for header:true parsing.
  const headerParse = Papa.parse<string[]>(normalizedText, { header: false, delimiter, dynamicTyping: false, skipEmptyLines: false, preview: 1 });
  const columns = (headerParse.data[0] ?? []).map(value => String(value ?? '').trim());
  if (!columns.length || columns.every(column => !column)) return { ...empty('No column headers were found.'), delimiter };
  if (columns.some(column => !column)) return { ...empty('Every column must have a non-empty header.'), delimiter };
  const normalizedHeaders = columns.map(column => column.toLocaleLowerCase());
  if (new Set(normalizedHeaders).size !== columns.length) return { ...empty('Duplicate column headers were found. Rename duplicate headers before uploading.'), delimiter };

  // Use header:true for the actual record parse. UndetectableDelimiter is only a sniffing
  // warning; the explicit delimiter above makes it irrelevant to the real parse.
  const parsed = Papa.parse<Row>(normalizedText, {
    header: true,
    delimiter,
    dynamicTyping: false,
    skipEmptyLines: false,
    transformHeader: header => header.trim(),
  });
  const errors: CsvParseError[] = [];
  const warnings: CsvParseWarning[] = [];
  for (const error of parsed.errors) {
    const row = typeof error.row === 'number' ? error.row + 2 : undefined;
    if (error.code === 'TooFewFields') warnings.push({ row, message: 'Some trailing fields are missing; they will be treated as empty cells.' });
    else errors.push({ row, message: error.message });
  }

  const rows = parsed.data.map(record => {
    const row: Row = {};
    for (const column of columns) row[column] = String(record[column] ?? '');
    return row;
  });
  if (!rows.length) errors.push({ row: 2, message: 'This CSV contains headers but no data rows.' });
  return { columns, rows, errors, warnings, delimiter };
}

export async function parseCsvFile(file: File): Promise<ParsedCsv> {
  return parseCsvText(await file.text());
}
