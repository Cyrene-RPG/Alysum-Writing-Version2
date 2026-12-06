begin;
create or replace function public.resources_is_admin() returns boolean language sql stable security definer set search_path=pg_catalog,public as $$ select auth.uid() is not null and coalesce(public.mc_role(auth.uid()),'')='admin' $$;
revoke all on function public.resources_is_admin() from public;
grant execute on function public.resources_is_admin() to anon,authenticated;
create table if not exists public.resource_posts (
id uuid primary key default gen_random_uuid(), title text not null check(char_length(title) between 1 and 160), summary text not null default '' check(char_length(summary)<=500), category text not null check(char_length(category) between 1 and 80), tags text not null default '' check(char_length(tags)<=300), cover text not null default '' check(cover='' or cover like 'https://%'), body text not null check(char_length(body) between 1 and 200000), status text not null check(status in ('draft','published','scheduled')), featured boolean not null default false, publish_at timestamptz, updated_at timestamptz not null default now(), check(status='draft' or publish_at is not null));
alter table public.resource_posts enable row level security;
revoke all on public.resource_posts from anon,authenticated;
grant select on public.resource_posts to anon,authenticated;
grant insert,update,delete on public.resource_posts to authenticated;
drop policy if exists resource_read on public.resource_posts;
create policy resource_read on public.resource_posts for select using ((status in ('published','scheduled') and publish_at<=now()) or public.resources_is_admin());
drop policy if exists resource_insert on public.resource_posts;
create policy resource_insert on public.resource_posts for insert to authenticated with check(public.resources_is_admin());
drop policy if exists resource_update on public.resource_posts;
create policy resource_update on public.resource_posts for update to authenticated using(public.resources_is_admin()) with check(public.resources_is_admin());
drop policy if exists resource_delete on public.resource_posts;
create policy resource_delete on public.resource_posts for delete to authenticated using(public.resources_is_admin());
commit;