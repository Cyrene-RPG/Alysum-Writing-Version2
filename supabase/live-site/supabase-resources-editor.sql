begin;
alter table public.resource_posts add column if not exists body_format text not null default 'plain' check(body_format in ('plain','html'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('resource-images','resource-images',true,10485760,array['image/png','image/jpeg','image/webp','image/gif']) on conflict(id) do update set file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists resource_image_upload on storage.objects;
create policy resource_image_upload on storage.objects for insert to authenticated with check(bucket_id='resource-images' and public.resources_is_admin() and (storage.foldername(name))[1]=auth.uid()::text);
create table if not exists public.resource_read_events(post_id uuid not null references public.resource_posts(id) on delete cascade, reader uuid not null, day date not null default current_date, primary key(post_id,reader,day));
alter table public.resource_read_events enable row level security;
revoke all on public.resource_read_events from anon,authenticated;
create or replace function public.resource_record_read(p_post uuid,p_reader uuid) returns void language plpgsql security definer set search_path=pg_catalog,public as $fn$ begin
if public.resources_is_admin() or p_reader is null then return; end if;
if exists(select 1 from public.resource_posts where id=p_post and status in ('published','scheduled') and publish_at<=now()) then insert into public.resource_read_events(post_id,reader) values(p_post,coalesce(auth.uid(),p_reader)) on conflict do nothing; end if;
end $fn$;
revoke all on function public.resource_record_read(uuid,uuid) from public;
grant execute on function public.resource_record_read(uuid,uuid) to anon,authenticated;
create or replace function public.resource_readership() returns table(post_id uuid,views bigint,readers bigint) language plpgsql security definer set search_path=pg_catalog,public as $fn$ begin
if not public.resources_is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
return query select e.post_id,count(*),count(distinct e.reader) from public.resource_read_events e group by e.post_id;
end $fn$;
revoke all on function public.resource_readership() from public;
grant execute on function public.resource_readership() to authenticated;
commit;