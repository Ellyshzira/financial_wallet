-- Run this once in Supabase: SQL Editor > New query > Run
create table if not exists public.docs (
  user_id    uuid not null references auth.users(id) on delete cascade,
  coll       text not null,
  id         text not null,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, coll, id)
);

alter table public.docs enable row level security;

drop policy if exists "docs_select_own" on public.docs;
drop policy if exists "docs_insert_own" on public.docs;
drop policy if exists "docs_update_own" on public.docs;
drop policy if exists "docs_delete_own" on public.docs;

create policy "docs_select_own" on public.docs for select using (user_id = auth.uid());
create policy "docs_insert_own" on public.docs for insert with check (user_id = auth.uid());
create policy "docs_update_own" on public.docs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "docs_delete_own" on public.docs for delete using (user_id = auth.uid());

-- live updates across open tabs and devices
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null;
end $$;
