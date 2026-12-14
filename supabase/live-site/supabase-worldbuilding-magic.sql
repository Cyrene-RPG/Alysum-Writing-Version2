-- New, independent storage for the World Building Encyclopedia's Magic Systems.
-- Run in the live Supabase SQL editor. Does not read or change legacy worldbuilding data.
BEGIN;
CREATE TABLE IF NOT EXISTS public.magic_systems (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    document jsonb NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    request_id uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS magic_systems_owner_updated ON public.magic_systems(owner_id, updated_at DESC);
ALTER TABLE public.magic_systems ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS magic_systems_select_owner ON public.magic_systems;
DROP POLICY IF EXISTS magic_systems_insert_owner ON public.magic_systems;
DROP POLICY IF EXISTS magic_systems_update_owner ON public.magic_systems;
CREATE POLICY magic_systems_select_owner ON public.magic_systems FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY magic_systems_insert_owner ON public.magic_systems FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY magic_systems_update_owner ON public.magic_systems FOR UPDATE TO authenticated USING (owner_id = (SELECT auth.uid())) WITH CHECK (owner_id = (SELECT auth.uid()));
REVOKE ALL ON public.magic_systems FROM anon, authenticated;
GRANT SELECT ON public.magic_systems TO authenticated;

-- The writer cannot bypass version checks using direct table writes.
CREATE OR REPLACE FUNCTION public.save_magic_system(p_owner_id uuid, p_id uuid, p_expected_version integer, p_document jsonb, p_request_id uuid)
RETURNS public.magic_systems LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    writer uuid := auth.uid();
    saved public.magic_systems;
BEGIN
    IF writer IS NULL OR writer IS DISTINCT FROM p_owner_id THEN RAISE EXCEPTION 'Sign in to the account that owns this magic system.' USING ERRCODE = '42501'; END IF;
    IF p_id IS NULL OR p_request_id IS NULL OR p_expected_version IS NULL OR p_expected_version < 0 THEN
        RAISE EXCEPTION 'Invalid save request.' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_document) IS DISTINCT FROM 'object'
        OR p_document->>'kind' IS DISTINCT FROM 'alysum-magic-system'
        OR p_document->'schemaVersion' IS DISTINCT FROM '1'::jsonb
        OR jsonb_typeof(p_document->'answers') IS DISTINCT FROM 'object'
        OR octet_length(p_document::text) > 1500000 THEN
        RAISE EXCEPTION 'Invalid or oversized magic-system document.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM (VALUES ('title',200),('world',200),('summary',10000),('notes',200000)) AS field(name, maximum)
        WHERE jsonb_typeof(p_document->field.name) IS DISTINCT FROM 'string' OR length(p_document->>field.name) > field.maximum) THEN
        RAISE EXCEPTION 'Invalid magic-system details.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_each(p_document->'answers') AS answer(id, value)
        WHERE answer.id !~ '^[a-z][a-z0-9-]{0,99}$' OR jsonb_typeof(answer.value) IS DISTINCT FROM 'object'
        OR jsonb_typeof(answer.value->'text') IS DISTINCT FROM 'string' OR length(answer.value->>'text') > 100000
        OR jsonb_typeof(answer.value->'revisit') IS DISTINCT FROM 'boolean'
        OR jsonb_typeof(answer.value->'notApplicable') IS DISTINCT FROM 'boolean') THEN
        RAISE EXCEPTION 'Invalid magic-system answer.' USING ERRCODE = '22023';
    END IF;
    IF p_expected_version = 0 THEN
        INSERT INTO public.magic_systems(id,owner_id,document,version,request_id)
            VALUES(p_id,writer,p_document,1,p_request_id) ON CONFLICT(id) DO NOTHING;
    END IF;
    SELECT * INTO saved FROM public.magic_systems WHERE id = p_id AND owner_id = writer FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'This magic system is unavailable to your account.' USING ERRCODE = '42501'; END IF;
    IF saved.request_id = p_request_id THEN RETURN saved; END IF;
    IF saved.version <> p_expected_version THEN
        RAISE EXCEPTION 'This magic system changed in another tab or device.' USING ERRCODE = 'P0002';
    END IF;
    UPDATE public.magic_systems SET document = p_document, version = version + 1, request_id = p_request_id, updated_at = clock_timestamp()
        WHERE id = p_id AND owner_id = writer RETURNING * INTO saved;
    RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.save_magic_system(uuid,uuid,integer,jsonb,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_magic_system(uuid,uuid,integer,jsonb,uuid) TO authenticated;
COMMIT;
