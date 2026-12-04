begin;
-- Apply before enabling direct messaging in production.
create table if not exists public.alysum_direct_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 4000),
 created_at timestamptz not null default now(),
 check (sender_id <> recipient_id)
);
alter table public.alysum_direct_messages enable row level security;
revoke all on public.alysum_direct_messages from anon, authenticated;
grant select on public.alysum_direct_messages to authenticated;
grant insert (sender_id,recipient_id,body) on public.alysum_direct_messages to authenticated;
drop policy if exists "Participants read messages" on public.alysum_direct_messages;
create policy "Participants read messages" on public.alysum_direct_messages for select to authenticated using (auth.uid()=sender_id or auth.uid()=recipient_id);
drop policy if exists "Sender creates messages" on public.alysum_direct_messages;
create policy "Sender creates messages" on public.alysum_direct_messages for insert to authenticated with check (auth.uid()=sender_id and recipient_id<>auth.uid());
create index if not exists direct_messages_sender_idx on public.alysum_direct_messages(sender_id,created_at desc);
create index if not exists direct_messages_recipient_idx on public.alysum_direct_messages(recipient_id,created_at desc);

-- Install after moderation center and email verification migrations.
create table if not exists public.dm_consent (uid uuid primary key references auth.users(id) on delete cascade, version int not null, accepted_at timestamptz default now());
create table if not exists public.dm_blocks (uid uuid references auth.users(id) on delete cascade, peer uuid references auth.users(id) on delete cascade, primary key(uid,peer),check(uid<>peer));
create table if not exists public.dm_reports (id uuid primary key default gen_random_uuid(), reporter uuid references auth.users(id), peer uuid references auth.users(id), reason text not null check(char_length(reason) between 1 and 4000), created_at timestamptz default now(), closed_at timestamptz,check(reporter<>peer));
create table if not exists public.dm_staff_replies (id uuid primary key default gen_random_uuid(), report_id uuid not null references public.dm_reports(id), staff_id uuid references auth.users(id), body text not null check(char_length(btrim(body)) between 1 and 4000), created_at timestamptz default now());
alter table public.dm_consent enable row level security;
alter table public.dm_blocks enable row level security;
alter table public.dm_reports enable row level security;
alter table public.dm_staff_replies enable row level security;
revoke all on public.dm_consent,public.dm_blocks,public.dm_reports,public.dm_staff_replies from public,anon,authenticated;
revoke insert on public.alysum_direct_messages from authenticated;
create or replace function public.dm_accept() returns void language sql security definer set search_path=pg_catalog,public as $$ insert into public.dm_consent(uid,version) values(auth.uid(),1) on conflict(uid) do update set version=1,accepted_at=now() $$;
create or replace function public.dm_state(p_peer uuid) returns jsonb language sql security definer set search_path=pg_catalog,public as $$ select jsonb_build_object('accepted',exists(select 1 from public.dm_consent where uid=auth.uid() and version=1),'blocked',exists(select 1 from public.dm_blocks where uid=auth.uid() and peer=p_peer),'replies',coalesce((select jsonb_agg(jsonb_build_object('body',s.body,'created_at',s.created_at) order by s.created_at) from public.dm_staff_replies s join public.dm_reports r on r.id=s.report_id where (r.reporter=auth.uid() and r.peer=p_peer) or (r.peer=auth.uid() and r.reporter=p_peer)),'[]')) $$;
create or replace function public.dm_block(p_peer uuid,p_block boolean) returns void language plpgsql security definer set search_path=pg_catalog,public as $$ begin
perform pg_advisory_xact_lock(hashtextextended(least(auth.uid(),p_peer)::text||greatest(auth.uid(),p_peer)::text,0));
if p_block then insert into public.dm_blocks values(auth.uid(),p_peer) on conflict do nothing; else delete from public.dm_blocks where uid=auth.uid() and peer=p_peer; end if; end $$;
create or replace function public.dm_send(p_peer uuid,p_body text) returns void language plpgsql security definer set search_path=pg_catalog,public as $$ begin
perform pg_advisory_xact_lock(hashtextextended(least(auth.uid(),p_peer)::text||greatest(auth.uid(),p_peer)::text,0));
if not exists(select 1 from public.dm_consent where uid=auth.uid() and version=1) then raise exception 'Accept communication rules first'; end if;
if exists(select 1 from public.dm_blocks where (uid=auth.uid() and peer=p_peer) or (uid=p_peer and peer=auth.uid())) then raise exception 'Messaging unavailable for this conversation'; end if;
if (select count(*) from public.alysum_direct_messages where sender_id=auth.uid() and created_at>now()-interval '1 minute')>=15 then raise exception 'Please wait before sending more messages'; end if;
insert into public.alysum_direct_messages(sender_id,recipient_id,body) values(auth.uid(),p_peer,btrim(p_body)); end $$;
create or replace function public.dm_report(p_peer uuid,p_reason text) returns void language plpgsql security definer set search_path=pg_catalog,public as $$ begin
if not exists(select 1 from public.alysum_direct_messages where (sender_id=auth.uid() and recipient_id=p_peer) or (recipient_id=auth.uid() and sender_id=p_peer)) then raise exception 'No conversation to report'; end if;
insert into public.dm_reports(reporter,peer,reason) values(auth.uid(),p_peer,btrim(p_reason)); end $$;
create or replace function public.dm_staff_list() returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$ begin
if public.mc_verified() is not true or coalesce(public.mc_role(auth.uid()),'') not in ('admin','moderator') then raise exception 'Fresh staff verification required'; end if;
return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select least(sender_id,recipient_id) a,greatest(sender_id,recipient_id) b,public.mc_name(least(sender_id,recipient_id)) name_a,public.mc_name(greatest(sender_id,recipient_id)) name_b,max(created_at) updated from public.alysum_direct_messages group by 1,2 order by 5 desc)t); end $$;
create or replace function public.dm_staff_view(p_a uuid,p_b uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$ begin
if public.mc_verified() is not true or coalesce(public.mc_role(auth.uid()),'') not in ('admin','moderator') then raise exception 'Fresh staff verification required'; end if;
return jsonb_build_object('messages',(select coalesce(jsonb_agg(to_jsonb(t) order by created_at),'[]') from (select sender_id,body,created_at from public.alysum_direct_messages where (sender_id=p_a and recipient_id=p_b) or (sender_id=p_b and recipient_id=p_a) union all select s.staff_id,s.body,s.created_at from public.dm_staff_replies s join public.dm_reports r on r.id=s.report_id where (r.reporter=p_a and r.peer=p_b) or (r.reporter=p_b and r.peer=p_a))t),'reports',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from public.dm_reports r where (reporter=p_a and peer=p_b) or (reporter=p_b and peer=p_a))); end $$;
create or replace function public.dm_staff_reply(p_report uuid,p_body text) returns void language plpgsql security definer set search_path=pg_catalog,public as $$ begin
if public.mc_verified() is not true or coalesce(public.mc_role(auth.uid()),'') not in ('admin','moderator') then raise exception 'Fresh staff verification required'; end if;
perform 1 from public.dm_reports where id=p_report and closed_at is null for update;
if not found then raise exception 'An open participant report is required'; end if;
insert into public.dm_staff_replies(report_id,staff_id,body) values(p_report,auth.uid(),btrim(p_body)); end $$;
revoke all on function public.dm_accept(),public.dm_state(uuid),public.dm_block(uuid,boolean),public.dm_send(uuid,text),public.dm_report(uuid,text),public.dm_staff_list(),public.dm_staff_view(uuid,uuid),public.dm_staff_reply(uuid,text) from public,anon,authenticated;
grant execute on function public.dm_accept(),public.dm_state(uuid),public.dm_block(uuid,boolean),public.dm_send(uuid,text),public.dm_report(uuid,text),public.dm_staff_list(),public.dm_staff_view(uuid,uuid),public.dm_staff_reply(uuid,text) to authenticated;
notify pgrst,'reload schema';

commit;
