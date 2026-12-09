export type PersistedDataset = {
  id: string;
  name: string;
  rows: Record<string, string>[];
  original: Record<string, string>[];
  columns: string[];
  issues: unknown[];
  quality: number;
  created: string;
  history: string[];
  [key: string]: unknown;
};

export function datasetCacheKey(userId?: string | null): string {
  return userId ? `dg.datasets:${userId}` : 'dg.datasets:local';
}

export function readDatasetCache(storage: Pick<Storage, 'getItem'>, userId?: string | null): PersistedDataset[] {
  try {
    const value = storage.getItem(datasetCacheKey(userId)) ?? (!userId ? storage.getItem('dg.datasets') : null);
    const parsed: unknown = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed as PersistedDataset[] : [];
  } catch {
    return [];
  }
}

export function datasetCloudRecord(dataset: PersistedDataset, userId: string) {
  return {
    id: dataset.id,
    user_id: userId,
    name: dataset.name,
    original_path: '',
    row_count: dataset.rows.length,
    column_count: dataset.columns.length,
    quality_score: dataset.quality,
    issues_count: dataset.issues.length,
    status: 'analyzed',
    created_at: dataset.created,
    updated_at: new Date().toISOString(),
    dataset_payload: dataset,
  };
}

export function datasetsFromCloudRecords(records: Array<{ user_id: string; dataset_payload: unknown }>, userId: string): PersistedDataset[] {
  return records
    .filter(record => record.user_id === userId && record.dataset_payload && typeof record.dataset_payload === 'object')
    .map(record => record.dataset_payload as PersistedDataset)
    .filter(dataset => typeof dataset.id === 'string' && Array.isArray(dataset.rows) && Array.isArray(dataset.columns));
}
