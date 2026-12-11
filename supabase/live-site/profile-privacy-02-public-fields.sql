-- Run after deploying the client that uses my_profile() for private reads.
BEGIN;
DO $$
DECLARE
    allowed_fields CONSTANT text[] := ARRAY[
        'id', 'username', 'display_name', 'profile_image_url', 'account_type',
        'bio', 'support_links', 'xp', 'reputation', 'artist_bio', 'artist_showcase',
        'artist_focus', 'commission_open', 'commission_summary', 'commission_prices',
        'commission_url', 'commission_slots'
    ];
    all_columns text;
    public_columns text;
BEGIN
    IF to_regprocedure('public.my_profile()') IS NULL THEN
        RAISE EXCEPTION 'Install profile-privacy-01-owner-access.sql first.';
    END IF;
    SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum),
           string_agg(quote_ident(attname), ', ' ORDER BY attnum) FILTER (
               WHERE attname = ANY (allowed_fields)
           )
    INTO all_columns, public_columns
    FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.users'::regclass AND attnum > 0 AND NOT attisdropped;

    REVOKE SELECT ON public.users FROM PUBLIC, anon, authenticated;
    EXECUTE format('REVOKE SELECT (%s) ON public.users FROM PUBLIC, anon, authenticated', all_columns);
    EXECUTE format('GRANT SELECT (%s) ON public.users TO anon, authenticated', public_columns);

    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute a
        CROSS JOIN (VALUES ('anon'), ('authenticated')) AS client(role_name)
        WHERE a.attrelid = 'public.users'::regclass AND a.attnum > 0 AND NOT a.attisdropped
          AND has_column_privilege(client.role_name, a.attrelid, a.attnum, 'SELECT')
          AND a.attname <> ALL (allowed_fields)
    ) THEN
        RAISE EXCEPTION 'A client role still inherits private profile access. Review its role memberships.';
    END IF;
END;
$$;
NOTIFY pgrst, 'reload schema';
COMMIT;
