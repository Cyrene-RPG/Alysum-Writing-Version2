-- Current Snippet Share Reading Link only. Run after the new reader is deployed.
-- Existing links retain their access settings; no manuscript data is changed.
begin;
alter table public.wip_excerpts add column if not exists expires_at timestamptz, add column if not exists invited_email text;
create table if not exists public.wip_excerpt_access_events(
 id bigint generated always as identity primary key,
 excerpt_id uuid not null references public.wip_excerpts(id) on delete cascade,
 reader_id uuid references auth.users(id) on delete set null,
 accessed_at timestamptz not null default now()
);
alter table public.wip_excerpt_access_events enable row level security;
revoke all on public.wip_excerpt_access_events from public,anon,authenticated;
create index if not exists wip_excerpt_events_recent on public.wip_excerpt_access_events(excerpt_id,id desc);
create or replace function public.manage_wip_excerpt_access(p_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.wip_excerpts;
begin
 select * into r from public.wip_excerpts where id=p_id and owner_id=auth.uid();
 if not found then raise exception 'Reading link unavailable'; end if;
 return jsonb_build_object('expiresAt',r.expires_at,'invitedEmail',r.invited_email,'events',
 (select coalesce(jsonb_agg(to_jsonb(e) order by e.accessed_at desc),'[]'::jsonb) from
 (select accessed_at,reader_id is not null as signed_in from public.wip_excerpt_access_events where excerpt_id=p_id order by id desc limit 200)e));
end $$;
create or replace function public.set_wip_excerpt_access(p_id uuid,p_expires_at timestamptz,p_invited_email text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare email text:=lower(btrim(coalesce(p_invited_email,'')));
begin
 if p_expires_at is not null and (not isfinite(p_expires_at) or p_expires_at<=now()) then raise exception 'Choose a future expiration date'; end if;
 if length(email)>254 or (email<>'' and email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Enter a valid invited email'; end if;
 update public.wip_excerpts set expires_at=p_expires_at,invited_email=nullif(email,'') where id=p_id and owner_id=auth.uid();
 return found;
end $$;
create or replace function public.rotate_wip_excerpt_link(p_id uuid)
returns text language plpgsql security definer set search_path=pg_catalog,public,extensions as $$
declare new_token text;
begin
 update public.wip_excerpts set token=encode(gen_random_bytes(24),'hex') where id=p_id and owner_id=auth.uid() returning token into new_token;
 return new_token;
end $$;
-- Service-only read checks expiration, recipient and revocation under the same row lock as changes.
create or replace function public.secure_wip_excerpt(p_token text,p_reader uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.wip_excerpts;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{48}$' then return null; end if;
 select * into r from public.wip_excerpts where token=p_token for update;
 if not found or r.revoked_at is not null or (r.expires_at is not null and r.expires_at<=now()) then return null; end if;
 if r.invited_email is not null and not exists(select 1 from auth.users u where u.id=p_reader and u.email_confirmed_at is not null and lower(u.email)=r.invited_email) then
 return jsonb_build_object('requiresAccount',true);
 end if;
 insert into public.wip_excerpt_access_events(excerpt_id,reader_id) values(r.id,p_reader);
 delete from public.wip_excerpt_access_events where excerpt_id=r.id and id in(select id from public.wip_excerpt_access_events where excerpt_id=r.id order by id desc offset 200);
 return jsonb_build_object('title',r.title,'author',r.author,'excerpt',r.excerpt,'word_count',r.word_count);
end $$;
revoke all on function public.manage_wip_excerpt_access(uuid),public.set_wip_excerpt_access(uuid,timestamptz,text),public.rotate_wip_excerpt_link(uuid) from public,anon,authenticated;
grant execute on function public.manage_wip_excerpt_access(uuid),public.set_wip_excerpt_access(uuid,timestamptz,text),public.rotate_wip_excerpt_link(uuid) to authenticated;
revoke all on function public.secure_wip_excerpt(text,uuid) from public,anon,authenticated;
grant execute on function public.secure_wip_excerpt(text,uuid) to service_role;
-- Retire the unguarded RPC, including service role: the deployed gateway uses the new RPC.
-- Keep its signature for later staged migration compatibility; it never returns text.
create or replace function public.get_wip_excerpt(p_token text)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$ select null::jsonb $$;
revoke all on function public.get_wip_excerpt(text) from public,anon,authenticated;
commit;
notify pgrst,'reload schema';
