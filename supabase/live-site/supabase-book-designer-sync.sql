begin;
create table if not exists public.book_designer_designs (
 user_id uuid not null references auth.users(id) on delete cascade,
 book_key text not null,
 design jsonb not null,
 revision bigint not null default 1,
 updated_at timestamptz not null default now(),
 primary key(user_id,book_key)
);
alter table public.book_designer_designs enable row level security;
revoke all on public.book_designer_designs from anon;
grant select,insert,update on public.book_designer_designs to authenticated;
drop policy if exists own_designs on public.book_designer_designs;
create policy own_designs on public.book_designer_designs for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
commit;