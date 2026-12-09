-- STAGE 1: additive only. Apply before enabling the gateway client.
-- No existing grants, manuscript rows, publishing policies or reading functions are changed.
begin;
create table if not exists public.library_read_request_limits(
 address_hash text primary key check (address_hash ~ '^[a-f0-9]{64}$'),
 window_start timestamptz not null,
 hits integer not null check (hits between 1 and 61)
);
alter table public.library_read_request_limits enable row level security;
revoke all on public.library_read_request_limits from public,anon,authenticated;
grant select,insert,update,delete on public.library_read_request_limits to service_role;
create index if not exists library_read_limits_window_idx on public.library_read_request_limits(window_start);
create or replace function public.allow_library_read_request(p_key text)
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
declare total integer; ts timestamptz:=clock_timestamp();
begin
 if p_key is null or p_key !~ '^[a-f0-9]{64}$' then return false; end if;
 insert into public.library_read_request_limits(address_hash,window_start,hits)
 values(p_key,ts,1)
 on conflict(address_hash) do update
 set window_start=case when library_read_request_limits.window_start<=ts-interval '1 minute' then ts else library_read_request_limits.window_start end,
 hits=case when library_read_request_limits.window_start<=ts-interval '1 minute' then 1 else least(library_read_request_limits.hits+1,61) end
 returning hits into total;
 return total<=60;
end $$;
revoke all on function public.allow_library_read_request(text) from public,anon,authenticated;
grant execute on function public.allow_library_read_request(text) to service_role;
grant execute on function public.get_published_book(text) to service_role;
commit;
notify pgrst,'reload schema';
-- Maintenance: periodically remove expired counters (only pseudonymous rate-limit records):
-- delete from public.library_read_request_limits where window_start < now()-interval '1 day';
