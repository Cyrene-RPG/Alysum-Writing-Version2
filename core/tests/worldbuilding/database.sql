SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE
    writer uuid := '10000000-0000-0000-0000-000000000001';
    system_id uuid := '20000000-0000-0000-0000-000000000001';
    request_id uuid := '30000000-0000-0000-0000-000000000001';
    document jsonb := '{"kind":"alysum-magic-system","schemaVersion":1,"title":"Private magic","world":"Salt archive","summary":"Original rules","notes":"Private notes","answers":{"foundations-01":{"text":"A memory for a tide","revisit":true,"notApplicable":false}}}';
    saved public.magic_systems;
BEGIN
    saved := public.save_magic_system(writer,system_id,0,document,request_id);
    IF saved.version<>1 THEN RAISE EXCEPTION 'First save failed';END IF;
    saved := public.save_magic_system(writer,system_id,0,document,request_id);
    IF saved.version<>1 OR (SELECT count(*) FROM public.magic_systems)<>1 THEN RAISE EXCEPTION 'Retry duplicated a save';END IF;
    saved := public.save_magic_system(writer,system_id,1,jsonb_set(document,'{notes}','"New notes"'),'30000000-0000-0000-0000-000000000002');
    IF saved.version<>2 OR saved.document->>'notes'<>'New notes' THEN RAISE EXCEPTION 'Update failed';END IF;
    BEGIN PERFORM public.save_magic_system(writer,system_id,1,document,'30000000-0000-0000-0000-000000000003');RAISE EXCEPTION 'Stale save succeeded';EXCEPTION WHEN no_data_found THEN NULL;END;
    BEGIN UPDATE public.magic_systems SET document='{}';RAISE EXCEPTION 'Direct update succeeded';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
    BEGIN INSERT INTO public.magic_systems VALUES(system_id,writer,document,1,request_id,now());RAISE EXCEPTION 'Direct insert succeeded';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
    BEGIN PERFORM public.save_magic_system(writer,system_id,2,'{}','30000000-0000-0000-0000-000000000004');RAISE EXCEPTION 'Invalid document saved';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
    BEGIN PERFORM public.save_magic_system(writer,system_id,2,jsonb_set(document,'{answers,foundations-01,text}','42'),'30000000-0000-0000-0000-000000000004');RAISE EXCEPTION 'Invalid answer saved';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
END;
$$;
-- New note metadata is retained by the existing private JSON save RPC.
DO $$
DECLARE
    body text := E'## First\n\none\n\n---\n\n## Second\n\ntwo';
    document jsonb;
    saved public.magic_systems;
BEGIN
    document := jsonb_build_object('kind','alysum-magic-system','schemaVersion',1,'title','Notebook','world','','summary','','notes',body,'answers','{}'::jsonb,'activeNoteId','second',
        'notePages',jsonb_build_array(jsonb_build_object('id','first','title','First','start',strpos(body,'one')-1,'end',strpos(body,'one')+2,'pinned',true,'archived',false),
        jsonb_build_object('id','second','title','Second','start',strpos(body,'two')-1,'end',strpos(body,'two')+2,'pinned',false,'archived',true)));
    saved := public.save_magic_system('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002',0,document,'30000000-0000-0000-0000-000000000011');
    IF saved.document->'notePages' IS DISTINCT FROM document->'notePages' OR saved.document->>'notes'<>body OR saved.document->>'activeNoteId'<>'second' THEN RAISE EXCEPTION 'Notebook metadata or text lost';END IF;
END;$$;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$BEGIN
    IF (SELECT count(*) FROM public.magic_systems)<>0 THEN RAISE EXCEPTION 'Private answers leaked';END IF;
    BEGIN PERFORM public.save_magic_system('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',2,'{}','30000000-0000-0000-0000-000000000005');RAISE EXCEPTION 'Owner substitution succeeded';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
    BEGIN PERFORM public.save_magic_system('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',2,'{"kind":"alysum-magic-system","schemaVersion":1,"title":"Attack","world":"","summary":"","notes":"","answers":{}}','30000000-0000-0000-0000-000000000005');RAISE EXCEPTION 'Another account overwrote a system';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END;$$;
RESET ROLE;
SET ROLE anon;
DO $$BEGIN
    BEGIN PERFORM * FROM public.magic_systems;RAISE EXCEPTION 'Anonymous answers read';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
    BEGIN PERFORM public.save_magic_system(NULL,NULL,0,'{}',NULL);RAISE EXCEPTION 'Anonymous save succeeded';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END;$$;
RESET ROLE;
DELETE FROM auth.users WHERE id='10000000-0000-0000-0000-000000000001';
DO $$BEGIN IF EXISTS(SELECT 1 FROM public.magic_systems) THEN RAISE EXCEPTION 'Account deletion left private answers';END IF;END;$$;
SELECT 'PASS worldbuilding private saves, ownership, validation, conflicts, idempotency, and account deletion';
