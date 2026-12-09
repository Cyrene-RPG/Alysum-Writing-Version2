-- Apply ONLY after verifying live Library and both excerpt link formats.
-- No manuscript content is changed. Existing internal SECURITY DEFINER callers retain access.
begin;
grant execute on function public.get_published_book(text),public.get_wip_excerpt(text) to service_role;
revoke execute on function public.get_published_book(text),public.get_wip_excerpt(text) from public,anon,authenticated;
-- Retain owner publishing permissions. Restrictive policy intersects every existing permissive SELECT policy.
alter table public.library enable row level security;
revoke select on public.library from public,anon;
drop policy if exists library_gateway_owner_read on public.library;
create policy library_gateway_owner_read on public.library for select to authenticated using(user_id=auth.uid());
drop policy if exists library_gateway_restrict_read on public.library;
create policy library_gateway_restrict_read on public.library as restrictive for select to authenticated using(user_id=auth.uid() or public.mc_verified());
-- mc_verified is security-definer and returns only a boolean for the current session.
grant execute on function public.mc_verified() to authenticated;
commit;
notify pgrst,'reload schema';
