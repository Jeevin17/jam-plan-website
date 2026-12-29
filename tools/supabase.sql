-- Run this once in Supabase: SQL Editor, New query, paste, Run.
-- One row per person. The rules below let each person reach only their own row.
create table if not exists public.progress (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  rev integer not null default 1,
  data jsonb not null,
  constraint progress_size check (octet_length(data::text) < 4000000)
);

alter table public.progress enable row level security;

revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

drop policy if exists "read own progress" on public.progress;
drop policy if exists "add own progress" on public.progress;
drop policy if exists "change own progress" on public.progress;

create policy "read own progress" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own progress" on public.progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own progress" on public.progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
