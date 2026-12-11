-- Install before deploying the client update. Takes no caller-supplied user ID.
BEGIN;
CREATE OR REPLACE FUNCTION public.my_profile()
RETURNS SETOF public.users
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT u.* FROM public.users AS u WHERE u.id = (SELECT auth.uid());
$$;
REVOKE ALL ON FUNCTION public.my_profile() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_profile() TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
