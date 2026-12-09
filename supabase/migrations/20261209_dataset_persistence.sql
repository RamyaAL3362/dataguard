-- Persist the complete client-side dataset snapshot, including original rows,
-- current rows, validation rules, issue results, undo snapshots and history.
alter table public.datasets
  add column if not exists dataset_payload jsonb not null default '{}'::jsonb;

alter table public.datasets enable row level security;
alter table public.validation_results enable row level security;
alter table public.validation_issues enable row level security;
alter table public.cleaning_history enable row level security;

drop policy if exists "Own datasets" on public.datasets;
create policy "Own datasets" on public.datasets
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Own results" on public.validation_results;
create policy "Own results" on public.validation_results
  for all using (
    user_id = auth.uid()
    and exists (select 1 from public.datasets d where d.id = dataset_id and d.user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.datasets d where d.id = dataset_id and d.user_id = auth.uid())
  );

drop policy if exists "Own issues" on public.validation_issues;
create policy "Own issues" on public.validation_issues
  for all using (
    user_id = auth.uid()
    and exists (select 1 from public.datasets d where d.id = dataset_id and d.user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.datasets d where d.id = dataset_id and d.user_id = auth.uid())
  );

drop policy if exists "Own history" on public.cleaning_history;
create policy "Own history" on public.cleaning_history
  for all using (
    user_id = auth.uid()
    and exists (select 1 from public.datasets d where d.id = dataset_id and d.user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.datasets d where d.id = dataset_id and d.user_id = auth.uid())
  );
