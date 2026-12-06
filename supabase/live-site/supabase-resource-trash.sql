begin;
alter table public.resource_posts add column if not exists deleted_at timestamptz;
alter table public.resource_posts drop constraint if exists resource_trash_draft;
alter table public.resource_posts add constraint resource_trash_draft check (deleted_at is null or (status='draft' and publish_at is null and not featured));
drop policy if exists resource_read on public.resource_posts;
create policy resource_read on public.resource_posts for select using ((deleted_at is null and status in ('published','scheduled') and publish_at<=now()) or public.resources_is_admin());
revoke delete on public.resource_posts from authenticated,anon;
commit;
