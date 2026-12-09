import type { Issue, Row } from './engine';

type ReportDataset = { name: string; rows: Row[]; columns: string[]; issues: Issue[]; history: string[] };
type Quality = { score: number; valid: number; invalid: number };

export function validationReportLines(dataset: ReportDataset, quality: Quality): string[] {
  const categories = dataset.issues.reduce((counts, issue) => {
    counts[issue.category] = (counts[issue.category] ?? 0) + 1;
    return counts;
  }, {} as Record<string, number>);
  const categoryNames = ['Missing values', 'Duplicate rows', 'Invalid email', 'Out-of-range age', 'Invalid phone number'];
  const categoryLines = [...new Set([...categoryNames, ...Object.keys(categories)])].map(name => `${name}: ${categories[name] ?? 0}`);
  return [
    `Dataset: ${dataset.name}`,
    `Records: ${dataset.rows.length}`,
    `Columns: ${dataset.columns.length}`,
    `Quality score: ${quality.score}%`,
    `Valid cells: ${quality.valid}`,
    `Invalid cells: ${quality.invalid}`,
    `Total issues: ${dataset.issues.length}`,
    '', 'Issues by category:', ...categoryLines,
    '', 'Detailed issues:',
    ...(dataset.issues.length ? dataset.issues.map(issue => `CSV row ${issue.row} | ${issue.category} | ${issue.severity} | ${issue.column}: ${issue.value || '(empty)'} - ${issue.description} Suggested correction: ${issue.fix}`) : ['No issues detected.']),
    '', 'Cleaning operations:', ...(dataset.history.length ? dataset.history : ['None']),
  ];
}
