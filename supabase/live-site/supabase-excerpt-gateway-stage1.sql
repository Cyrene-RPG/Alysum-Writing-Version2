-- Apply before final lockdown if the service role does not already have execute.
begin;
grant execute on function public.get_wip_excerpt(text) to service_role;
commit;
notify pgrst,'reload schema';
