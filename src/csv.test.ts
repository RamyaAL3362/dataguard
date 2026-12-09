import {describe,expect,it} from 'vitest';
import {parseCsvText} from './csv';
import {validationReportLines} from './report';
import {readFileSync} from 'node:fs';
import {clean,defaultRules,findDuplicateRowIndexes,score,undoSnapshot,validate,type Rules} from './engine';

describe('CSV parsing',()=>{
 it('parses quoted commas and UTF-8 byte-order marks',()=>{
  const result=parseCsvText('\uFEFFname,email\r\n"River, Sky",river@example.com\r\n');
  expect(result.errors).toEqual([]);expect(result.columns).toEqual(['name','email']);expect(result.rows).toEqual([{name:'River, Sky',email:'river@example.com'}]);
 });
 it('parses embedded line breaks and escaped quotation marks',()=>{
  const result=parseCsvText('id,note\n1,"first line\nsecond ""quoted"" line"');
  expect(result.errors).toEqual([]);expect(result.rows[0].note).toBe('first line\nsecond "quoted" line');
 });
 it('accepts short comma CSVs even when PapaParse cannot infer the delimiter confidently',()=>{
  const result=parseCsvText('name,email\nAri,ari@example.com');
  expect(result.errors).toEqual([]);expect(result.delimiter).toBe(',');expect(result.rows).toEqual([{name:'Ari',email:'ari@example.com'}]);
 });
 it('auto-detects semicolon and tab-separated files',()=>{
  const semicolon=parseCsvText('name;email\nAri;ari@example.com\nBea;bea@example.com');
  const tab=parseCsvText('id\tname\n1\tAri\n2\tBea');
  expect(semicolon.errors).toEqual([]);expect(semicolon.delimiter).toBe(';');expect(semicolon.columns).toEqual(['name','email']);
  expect(tab.errors).toEqual([]);expect(tab.delimiter).toBe('\t');expect(tab.rows[1]).toEqual({id:'2',name:'Bea'});
 });
 it('reports malformed rows with too few or too many fields instead of dropping them silently',()=>{
  const result=parseCsvText('id,name\n1,Ari\n2\n3,Bea,extra');
  expect(result.rows).toHaveLength(3);expect(result.warnings.map(warning=>warning.row)).toEqual([3]);expect(result.errors.map(error=>error.row)).toEqual([4]);expect(result.rows[1]).toEqual({id:'2',name:''});
 });
 it('rejects empty files, blank headers, and duplicate headers',()=>{
  expect(parseCsvText('').errors[0].message).toMatch(/empty/i);
  expect(parseCsvText('id,\n1,A').errors.some(error=>/non-empty header/i.test(error.message))).toBe(true);
  expect(parseCsvText('id,ID\n1,2').errors.some(error=>/duplicate column/i.test(error.message))).toBe(true);
 });
 it('rejects a header-only CSV because it has no data rows',()=>{
  const result=parseCsvText('name,email');expect(result.columns).toEqual(['name','email']);expect(result.rows).toEqual([]);expect(result.errors[0].message).toMatch(/no data rows/i);
 });
 it('preserves empty records so missing-value checks can report them',()=>{
  const result=parseCsvText('name,email\nAri,a@example.com\n,');
  expect(result.rows).toHaveLength(2);expect(result.rows[1]).toEqual({name:'',email:''});
 });
 it('pads missing trailing fields with empty strings and reports a non-blocking warning',()=>{
  const result=parseCsvText('id,name,email\n1,Ari\n2,Bea,bea@example.com');
  expect(result.errors).toEqual([]);expect(result.warnings).toHaveLength(1);expect(result.rows[0]).toEqual({id:'1',name:'Ari',email:''});
 });
 it('loads the generated 50-record quality-issues dataset',()=>{
  const result=parseCsvText(readFileSync(new URL('../samples/customers_quality_issues.csv',import.meta.url),'utf8'));
  expect(result.errors).toEqual([]);expect(result.rows).toHaveLength(50);expect(result.columns).toHaveLength(7);
  const rules:Rules={emailColumns:['email'],phoneColumns:['phone'],dateColumns:['signup_date'],numericColumns:['age'],requiredColumns:['name'],duplicateColumns:['customer_id'],numericRanges:{age:{min:18,max:100}}};
  const issues=validate(result.rows,result.columns,rules);expect(issues.map(issue=>issue.category)).toEqual(expect.arrayContaining(['Missing values','Duplicate rows','Invalid email','Invalid phone number','Invalid date','Invalid number','Out of range']));expect(score(result.rows,result.columns,issues).score).toBeLessThan(100);
 });

 it('validates the supplied DataGuard regression dataset with configurable default rules',()=>{
  const result=parseCsvText(readFileSync(new URL('../samples/dataguard_test_dataset_2.csv',import.meta.url),'utf8'));
  expect(result.errors).toEqual([]);expect(result.rows).toHaveLength(8);expect(result.columns).toHaveLength(6);
  const rules=defaultRules(result.columns),issues=validate(result.rows,result.columns,rules),counts=issues.reduce((a,issue)=>(a[issue.category]=(a[issue.category]||0)+1,a),{} as Record<string,number>);
  expect(counts).toMatchObject({'Missing values':3,'Duplicate rows':1,'Invalid email':1,'Out-of-range age':1,'Invalid phone number':1});
  expect(issues.find(issue=>issue.category==='Duplicate rows')).toMatchObject({row:6,column:'—'});
  expect(issues.find(issue=>issue.category==='Duplicate rows')?.description).toContain('CSV row 2');
  expect(issues.find(issue=>issue.category==='Invalid email')?.row).toBe(7);
  expect(issues.find(issue=>issue.category==='Out-of-range age')).toMatchObject({row:9,column:'Age'});
  expect(issues.find(issue=>issue.category==='Invalid phone number')).toMatchObject({row:9,column:'Phone'});
  expect(score(result.rows,result.columns,issues)).toEqual({total:48,invalid:6,valid:42,score:88});
 });

 it('cleans the supplied dataset end-to-end while preserving original rows and allowing undo snapshots',()=>{
  const parsed=parseCsvText(readFileSync(new URL('../samples/dataguard_test_dataset_2.csv',import.meta.url),'utf8'));
  const original=parsed.rows.map(row=>({...row})),originalJson=JSON.stringify(original),rules=defaultRules(parsed.columns);
  const deduped=clean(original,parsed.columns,{type:'dedupe',columns:rules.duplicateColumns});
  expect(findDuplicateRowIndexes(original,parsed.columns,rules.duplicateColumns)).toEqual([4]);expect(deduped).toHaveLength(7);expect(findDuplicateRowIndexes(deduped,parsed.columns,rules.duplicateColumns)).toEqual([]);expect(clean(deduped,parsed.columns,{type:'dedupe',columns:rules.duplicateColumns})).toEqual(deduped);expect(original).toHaveLength(8);expect(JSON.stringify(original)).toBe(originalJson);
  let rows=clean(deduped,parsed.columns,{type:'fill',column:'Email',value:'charu@example.com'});
  rows=clean(rows,parsed.columns,{type:'median',column:'Age'});
  rows=clean(rows,parsed.columns,{type:'fill',column:'City',value:'Unknown'});
  rows=clean(rows,parsed.columns,{type:'set',rowIndex:4,column:'Email',value:'esha@mail.com'});
  rows=clean(rows,parsed.columns,{type:'set',rowIndex:6,column:'Age',value:'26'});
  rows=clean(rows,parsed.columns,{type:'set',rowIndex:6,column:'Phone',value:'9876543217'});
  const cleanedIssues=validate(rows,parsed.columns,rules),cleanedScore=score(rows,parsed.columns,cleanedIssues);expect(cleanedIssues).toEqual([]);
  expect(cleanedScore).toMatchObject({total:42,invalid:0,valid:42,score:100});
  const report=validationReportLines({name:'cleaned.csv',rows,columns:parsed.columns,issues:cleanedIssues,history:['Removed 1 duplicate row']},cleanedScore);expect(report).toEqual(expect.arrayContaining(['Records: 7','Duplicate rows: 0','Total issues: 0','Quality score: 100%','No issues detected.']));
  const undo=undoSnapshot([deduped,rows]);expect(undo.rows).toBe(rows);expect(undo.stack).toEqual([deduped]);expect(undoSnapshot([])).toMatchObject({rows:undefined,stack:[]});expect(JSON.stringify(original)).toBe(originalJson);
 });

 it('removes the duplicate found in the supplied cleaned export and reports current results',()=>{
  const parsed=parseCsvText(readFileSync(new URL('../samples/dataguard_test_dataset_2-cleaned-input.csv',import.meta.url),'utf8'));
  const rules=defaultRules(parsed.columns),duplicateIndexes=findDuplicateRowIndexes(parsed.rows,parsed.columns,rules.duplicateColumns);
  const cleaned=clean(parsed.rows,parsed.columns,{type:'dedupe',columns:rules.duplicateColumns}),issues=validate(cleaned,parsed.columns,rules),quality=score(cleaned,parsed.columns,issues);
  expect(duplicateIndexes).toHaveLength(1);expect(cleaned).toHaveLength(parsed.rows.length-duplicateIndexes.length);expect(issues).toEqual([]);
  expect(validationReportLines({name:'cleaned.csv',rows:cleaned,columns:parsed.columns,issues,history:['Removed duplicates']},quality)).toEqual(expect.arrayContaining(['Records: 7','Duplicate rows: 0','Total issues: 0','Quality score: 100%']));
 });
 it('loads the clean employee dataset without parse warnings',()=>{
  const result=parseCsvText(readFileSync(new URL('../samples/employees_clean.csv',import.meta.url),'utf8'));
  expect(result.errors).toEqual([]);expect(result.rows).toHaveLength(10);
 });
 it('preserves quoted commas, quotes, Unicode, and multiline fields in the edge-case file',()=>{
  const result=parseCsvText(readFileSync(new URL('../samples/quoted_text_edge_cases.csv',import.meta.url),'utf8'));
  expect(result.errors).toEqual([]);expect(result.rows[0].company).toBe('Acme, Inc.');expect(result.rows[0].notes).toContain('"approved"');expect(result.rows[1].notes).toContain('東京');expect(result.rows[1].notes).toContain('\n');
 });
 it('rejects the deliberately malformed sample with exact source line references',()=>{
  const result=parseCsvText(readFileSync(new URL('../samples/malformed_inconsistent_columns.csv',import.meta.url),'utf8'));
  expect(result.warnings.map(warning=>warning.row)).toEqual([3]);expect(result.errors.map(error=>error.row)).toEqual([4]);expect(result.rows).toHaveLength(3);
 });
 it('passes missing values, duplicate rows, and invalid emails into the DataGuard validation engine',()=>{
  const result=parseCsvText('name,email\nAri,bad-email\n,bea@example.com\nAri,bad-email');
  const issues=validate(result.rows,result.columns,{emailColumns:['email'],phoneColumns:[],dateColumns:[],numericColumns:[],requiredColumns:['name']});
  expect(result.errors).toEqual([]);expect(issues.map(issue=>issue.category)).toEqual(expect.arrayContaining(['Invalid email','Missing values','Duplicate rows']));
  expect(issues.find(issue=>issue.category==='Invalid email')?.row).toBe(2);expect(score(result.rows,result.columns,issues).invalid).toBeGreaterThan(0);
 });
});

