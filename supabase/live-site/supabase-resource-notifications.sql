begin;
create extension if not exists pg_cron;
alter table public.notification_preferences add column if not exists new_resources boolean not null default true;
alter table public.inbox_notifications add column if not exists resource_post_id uuid references public.resource_posts(id) on delete set null;
-- Preserve every existing kind constraint expression, adding the new kind.
do $fn$ declare c record; begin
for c in select conname,pg_get_expr(conbin,conrelid) expr from pg_constraint where conrelid='public.inbox_notifications'::regclass and contype='c' and pg_get_expr(conbin,conrelid) like '%kind%' loop
execute format('alter table public.inbox_notifications drop constraint %I',c.conname);
execute format('alter table public.inbox_notifications add constraint %I check ((%s) or kind = %L)',c.conname,c.expr,'resource_post');
end loop; end $fn$;
create or replace function public.set_resource_notification_preferences(p_new_followers boolean,p_author_announcements boolean,p_site_updates boolean,p_new_books boolean,p_new_chapters boolean,p_new_comments boolean,p_author_replies boolean,p_new_resources boolean) returns setof public.notification_preferences language plpgsql security definer set search_path=pg_catalog,public as $fn$
begin
if auth.uid() is null or p_new_resources is null then raise exception 'Sign in and choose a preference'; end if;
perform public.set_all_notification_preferences(p_new_followers,p_author_announcements,p_site_updates,p_new_books,p_new_chapters,p_new_comments,p_author_replies);
return query update public.notification_preferences set new_resources=p_new_resources,updated_at=clock_timestamp() where user_id=auth.uid() returning *;
end $fn$;
revoke all on function public.set_resource_notification_preferences(boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean) from public,anon;
grant execute on function public.set_resource_notification_preferences(boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean) to authenticated;
create table if not exists public.resource_notification_publications(post_id uuid primary key references public.resource_posts(id) on delete cascade);
alter table public.resource_notification_publications enable row level security;
revoke all on public.resource_notification_publications from public,anon,authenticated;
lock table public.resource_posts in share row exclusive mode;
create table if not exists public.resource_notification_rollout(id integer primary key);
alter table public.resource_notification_rollout enable row level security;
revoke all on public.resource_notification_rollout from public,anon,authenticated;
do $fn$ begin if not exists(select 1 from public.resource_notification_rollout where id=1) then
insert into public.resource_notification_publications select id from public.resource_posts where status in ('published','scheduled') and publish_at<=now() on conflict do nothing;
insert into public.resource_notification_rollout values(1); end if; end $fn$;
create or replace function public.deliver_due_resource_notifications() returns void language plpgsql security definer set search_path=pg_catalog,public as $fn$ declare p record; begin
for p in select id,title from public.resource_posts where status in ('published','scheduled') and publish_at<=now() and not exists(select 1 from public.resource_notification_publications l where l.post_id=resource_posts.id) loop
insert into public.resource_notification_publications values(p.id) on conflict do nothing;
if found then
insert into public.inbox_notifications(recipient_id,kind,resource_post_id,title,message,source_key)
select u.id,'resource_post',p.id,'New resource post',p.title,'resource:'||p.id::text from auth.users u left join public.notification_preferences pref on pref.user_id=u.id where coalesce(pref.new_resources,true) and u.email_confirmed_at is not null and u.id is distinct from auth.uid()
on conflict(recipient_id,source_key) do nothing;
end if; end loop; end $fn$;
revoke all on function public.deliver_due_resource_notifications() from public,anon,authenticated;
create or replace function public.resource_notification_trigger() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $fn$ begin perform public.deliver_due_resource_notifications(); return new; end $fn$;
revoke all on function public.resource_notification_trigger() from public,anon,authenticated;
drop trigger if exists resource_notification_publish on public.resource_posts;
create trigger resource_notification_publish after insert or update of status,publish_at on public.resource_posts for each row execute function public.resource_notification_trigger();
select cron.schedule('alysum-resource-notifications','* * * * *','select public.deliver_due_resource_notifications()');
commit;