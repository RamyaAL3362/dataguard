import {describe,expect,it} from 'vitest';
import {datasetCacheKey,datasetCloudRecord,datasetsFromCloudRecords,readDatasetCache} from './persistence';

const snapshot={id:'ds-a',name:'people.csv',rows:[{email:'one@example.com'}],original:[{email:'one@example.com'}],columns:['email'],issues:[],quality:100,created:'2026-01-01T00:00:00.000Z',history:['Filled email']};

describe('account-scoped dataset persistence',()=>{
 it('uses isolated local cache keys for separate users and local mode',()=>{
  expect(datasetCacheKey('user-a')).not.toBe(datasetCacheKey('user-b'));
  expect(datasetCacheKey(null)).toBe('dg.datasets:local');
  const store=new Map([[datasetCacheKey('user-a'),JSON.stringify([snapshot])]]);
  expect(readDatasetCache({getItem:key=>store.get(key)??null},'user-a')).toEqual([snapshot]);
  expect(readDatasetCache({getItem:key=>store.get(key)??null},'user-b')).toEqual([]);
 });
 it('persists the complete dataset snapshot and cleaning history with an explicit owner',()=>{
  const row=datasetCloudRecord(snapshot,'user-a');
  expect(row.user_id).toBe('user-a');expect(row.dataset_payload).toEqual(snapshot);
  expect(row.dataset_payload.history).toEqual(['Filled email']);expect(row.row_count).toBe(1);
 });
 it('accepts only server payloads owned by the currently signed-in user',()=>{
  const rows=[{user_id:'user-a',dataset_payload:snapshot},{user_id:'user-b',dataset_payload:{...snapshot,id:'other'}}];
  expect(datasetsFromCloudRecords(rows,'user-a').map(dataset=>dataset.id)).toEqual(['ds-a']);
 });
});
