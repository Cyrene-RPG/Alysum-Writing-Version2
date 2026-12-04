-- Test/staging only. Narrow public directory projection; do not grant access to private user fields.
CREATE OR REPLACE FUNCTION public.public_art_directory()
RETURNS TABLE(id uuid, username text, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT u.id, u.username::text, u.display_name::text FROM public.users u
 WHERE u.username IS NOT NULL AND (u.commission_open IS TRUE
 OR EXISTS (SELECT 1 FROM public.artist_characters c WHERE c.owner_id=u.id AND c.visibility='public' AND c.offer_kind IN ('buy','adopt') AND c.offer_status <> 'closed')
 OR EXISTS (SELECT 1 FROM public.artist_artworks a WHERE a.owner_id=u.id AND a.visibility='public' AND a.offer_kind='buy' AND a.offer_status <> 'closed' AND a.protection_declared IN ('glaze','nightshade','both')));
$$;
REVOKE ALL ON FUNCTION public.public_art_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_art_directory() TO anon, authenticated;
