-- Additive: existing links remain open, with no expiration until configured.
begin;
alter table public.snippet_beta_reads add column if not exists expires_at timestamptz, add column if not exists invited_email text;
alter table public.snippet_beta_guests add column if not exists revoked_at timestamptz, add column if not exists last_access_at timestamptz, add column if not exists authenticated_user_id uuid, add column if not exists authenticated_username text;
create table if not exists public.snippet_beta_access_events(
 id bigint generated always as identity primary key,
 beta_read_id uuid not null references public.snippet_beta_reads(id) on delete cascade,
 guest_id uuid not null references public.snippet_beta_guests(id) on delete cascade,
 accessed_at timestamptz not null default now()
);
alter table public.snippet_beta_access_events enable row level security;
revoke all on public.snippet_beta_access_events from public,anon,authenticated;
grant select,insert,delete on public.snippet_beta_access_events to service_role;
grant usage,select on sequence public.snippet_beta_access_events_id_seq to service_role;
create index if not exists snippet_beta_access_events_read_idx on public.snippet_beta_access_events(beta_read_id,accessed_at desc);
-- Atomically check access and return snapshot. A revoked reader cannot obtain a new response.
create or replace function public.secure_beta_read_snapshot(p_read uuid,p_guest uuid,p_user uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare r public.snippet_beta_reads; g public.snippet_beta_guests; result jsonb;
begin
 select * into r from public.snippet_beta_reads where id=p_read for share;
 if not found or r.status<>'active' or (r.expires_at is not null and r.expires_at<=now()) then return null; end if;
 select * into g from public.snippet_beta_guests where id=p_guest and beta_read_id=p_read for update;
 if not found or g.revoked_at is not null or g.acknowledged_at is null or (g.authenticated_user_id is not null and g.authenticated_user_id is distinct from p_user) then return null; end if;
 if nullif(r.invited_email,'') is not null and not exists(select 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and lower(u.email)=lower(r.invited_email)) then return null; end if;
 if p_user is not null and exists(select 1 from public.snippet_beta_guests b where b.beta_read_id=p_read and b.authenticated_user_id=p_user and b.revoked_at is not null) then return null; end if;
 update public.snippet_beta_guests set last_access_at=now() where id=p_guest;
 insert into public.snippet_beta_access_events(beta_read_id,guest_id) values(p_read,p_guest);
 -- Keep latest 200 events per invitation, no raw IP, email, tokens or prose in audit.
 delete from public.snippet_beta_access_events where beta_read_id=p_read and id in (select id from public.snippet_beta_access_events where beta_read_id=p_read order by id desc offset 200);
 select jsonb_build_object('id',r.id,'title',r.title,'authorUsername',r.author_username,'chapters',coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'content',c.content,'ordinal',c.ordinal) order by c.ordinal),'[]'::jsonb)) into result from public.snippet_beta_chapters c where c.beta_read_id=p_read;
 return result;
end $$;
revoke all on function public.secure_beta_read_snapshot(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.secure_beta_read_snapshot(uuid,uuid,uuid) to service_role;
commit;
notify pgrst,'reload schema';
