begin;
create or replace function public.deliver_due_resource_notifications() returns void language plpgsql security definer set search_path=pg_catalog,public as $fn$ declare p record; begin
for p in select id,title from public.resource_posts where status in ('published','scheduled') and publish_at<=now() and not exists(select 1 from public.resource_notification_publications l where l.post_id=resource_posts.id) loop
insert into public.resource_notification_publications values(p.id) on conflict do nothing;
if found then
insert into public.inbox_notifications(recipient_id,kind,resource_post_id,title,message,source_key)
select u.id,'resource_post',p.id,'New resource post',p.title,'resource:'||p.id::text from auth.users u left join public.notification_preferences pref on pref.user_id=u.id where coalesce(pref.new_resources,true) and u.email_confirmed_at is not null
on conflict(recipient_id,source_key) do nothing;
end if; end loop; end $fn$;
revoke all on function public.deliver_due_resource_notifications() from public,anon,authenticated;

-- Recover missing notifications for the most recent already-delivered article, including its publisher.
-- Existing recipient/source keys prevent duplicates.
insert into public.inbox_notifications(recipient_id,kind,resource_post_id,title,message,source_key)
select u.id,'resource_post',p.id,'New resource post',p.title,'resource:'||p.id::text
from (select r.id,r.title from public.resource_posts r join public.resource_notification_publications l on l.post_id=r.id where r.status in ('published','scheduled') and r.publish_at<=now() order by r.publish_at desc limit 1) p
cross join auth.users u left join public.notification_preferences pref on pref.user_id=u.id
where coalesce(pref.new_resources,true) and u.email_confirmed_at is not null
on conflict(recipient_id,source_key) do nothing;
select public.deliver_due_resource_notifications();
commit;
