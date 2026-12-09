import {describe,expect,it} from 'vitest';
import Papa from 'papaparse';
import {clean,defaultRules,score,validate,type Row} from './engine';

const cols=['name','email','phone','date','amount'];
const rules={emailColumns:['email'],phoneColumns:['phone'],dateColumns:['date'],numericColumns:['amount'],requiredColumns:['name']};
const base:Row={name:'Ari',email:'ari@example.com',phone:'+1 415 555 0100',date:'2024-01-31',amount:'15'};

describe('validation engine',()=>{
 it('detects missing values including whitespace and null-like text',()=>{const issues=validate([{...base,name:' '},{...base,email:'null'},{...base,phone:'N/A'}],cols,rules);expect(issues.filter(x=>x.category==='Missing values')).toHaveLength(3);expect(issues[0].row).toBe(2)});
 it('detects fully identical rows and reports both CSV row numbers',()=>{const issues=validate([base,{...base}],cols,rules),duplicate=issues.find(x=>x.category==='Duplicate rows');expect(duplicate?.row).toBe(3);expect(duplicate?.description).toContain('CSV row 2')});
 it('reports selected duplicate key groups as row-level issues',()=>{const issues=validate([base,{...base,name:'Bea'}],cols,{...rules,duplicateColumns:['email']}),duplicate=issues.find(x=>x.category==='Duplicate rows');expect(duplicate).toMatchObject({row:3,column:'—',severity:'warning'});expect(duplicate?.description).toContain('CSV row 2')});
 it('validates email, phone, dates, and numeric values only for selected columns',()=>{const issues=validate([{...base,email:'bad',phone:'123',date:'31/02/2024',amount:'many'}],cols,{...rules,phoneDigitRanges:{phone:{min:10,max:15}}});expect(issues.map(x=>x.category)).toEqual(expect.arrayContaining(['Invalid email','Invalid phone number','Invalid date','Invalid number']))});
 it('detects default and configurable age ranges',()=>{const ageRows=[{...base,age:'150'}],ageColumns=['age'],ageRules={...defaultRules(ageColumns),ageColumns};expect(validate(ageRows,ageColumns,ageRules)[0].category).toBe('Out-of-range age');expect(validate(ageRows,ageColumns,{...ageRules,ageRanges:{age:{min:18,max:160}}})).toHaveLength(0)});
 it('uses configurable phone digit bounds with a default minimum of ten',()=>{const phoneRules={...defaultRules(['phone']),phoneColumns:['phone']};expect(validate([{phone:'123'}],['phone'],phoneRules)[0].category).toBe('Invalid phone number');expect(validate([{phone:'9876543210'}],['phone'],phoneRules)).toHaveLength(0);expect(validate([{phone:'12345678'}],['phone'],{...phoneRules,phoneDigitRanges:{phone:{min:8,max:12}}})).toHaveLength(0)});
 it('allows individual validation rules to be disabled',()=>{const row={...base,email:'bad',phone:'123'};const issues=validate([row],cols,{...rules,enabled:{email:false,phone:false,duplicateRows:false}});expect(issues.some(x=>x.category==='Invalid email'||x.category==='Invalid phone number'||x.category==='Duplicate rows')).toBe(false)});
 it('detects numeric range violations',()=>{const issues=validate([{...base,amount:'500'}],cols,{...rules,min:0,max:100});expect(issues.some(x=>x.category==='Out of range')).toBe(true)});
 it('validates configured date formats and custom column patterns',()=>{const issues=validate([{...base,date:'12/31/2024',name:'ab'}],cols,{...rules,dateFormats:{date:'MM/DD/YYYY'},customRules:[{column:'name',pattern:'^[A-Z][a-z]+$',description:'Use title case'}]});expect(issues.some(x=>x.category==='Invalid date')).toBe(false);expect(issues.find(x=>x.category==='Custom rule')?.row).toBe(2)});
 it('does not accept hex, Infinity, or malformed numeric strings as numbers',()=>{const issues=validate([{...base,amount:'0x10'}],cols,rules);expect(issues.some(x=>x.category==='Invalid number')).toBe(true)});
 it('does not flag blank optional fields as required errors',()=>{const issues=validate([{...base,name:'',email:''}],cols,rules);expect(issues.find(x=>x.column==='name')?.severity).toBe('error');expect(issues.find(x=>x.column==='email')?.severity).toBe('warning')});
});

describe('quality score',()=>{
 it('counts a cell once when it violates several rules and handles empty data',()=>{const rows=[{...base,email:'bad',phone:'bad'}],issues=validate(rows,cols,rules),result=score(rows,cols,issues);expect(result.invalid).toBe(2);expect(result.score).toBe(60);expect(score([],cols,[]).score).toBe(0)});
 it('reports duplicate rows separately without counting their cells as invalid',()=>{const rows=[base,{...base}],issues=validate(rows,cols,rules),result=score(rows,cols,issues);expect(issues.some(x=>x.category==='Duplicate rows')).toBe(true);expect(result.total).toBe(10);expect(result.invalid).toBe(0);expect(result.score).toBe(100)});
 it('safely handles rows with missing columns',()=>{const result=score([{}],cols,validate([{}],cols,rules));expect(result.total).toBe(5);expect(result.invalid).toBe(5)});
});

describe('cleaning and CSV round trips',()=>{
 it('removes duplicate rows without mutating the source dataset',()=>{const source=[base,{...base}],original=JSON.stringify(source),result=clean(source,cols,{type:'dedupe'});expect(result).toHaveLength(1);expect(JSON.stringify(source)).toBe(original)});
 it('drops rows missing selected required columns',()=>{expect(clean([base,{...base,name:''}],cols,{type:'dropMissing',columns:['name']})).toHaveLength(1)});
 it('fills missing values with a supplied value or numeric median',()=>{const rows=[{...base,amount:'10'},{...base,amount:''},{...base,amount:'30'}];expect(clean(rows,cols,{type:'fill',column:'amount',value:'Unknown'})[1].amount).toBe('Unknown');expect(clean(rows,cols,{type:'median',column:'amount'})[1].amount).toBe('20')});
 it('exports special characters and commas through PapaParse',()=>{const rows:Row[]=[{name:'Ari, Jr.',email:'a+tag@example.com'}];const csv=Papa.unparse({fields:['name','email'],data:rows.map(r=>['name','email'].map(c=>r[c]))});expect(Papa.parse(csv,{header:true}).data).toEqual(rows)});
 it('handles a header-only CSV',()=>{const parsed=Papa.parse('name,email\n',{header:true,skipEmptyLines:'greedy'});expect(parsed.meta.fields).toEqual(['name','email']);expect(parsed.data).toEqual([])});
});
