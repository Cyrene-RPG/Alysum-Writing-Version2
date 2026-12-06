BEGIN;
CREATE OR REPLACE FUNCTION public.get_book_hiatus(p_book_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $alysum$
    SELECT jsonb_build_object('isOnHiatus',coalesce(a.on_hiatus,false) AND NOT public.is_book_marked_complete(l.data,coalesce(b.publish_meta,'{}'::jsonb)),
        'lastAuthorUpdate',coalesce(a.last_author_update,to_timestamp(coalesce(b.updated,b.created)/1000.0),CASE WHEN jsonb_typeof(l.data->'updated')='number' THEN to_timestamp((l.data->>'updated')::numeric/1000.0) END),
        'isComplete',public.is_book_marked_complete(l.data,b.publish_meta),
        'canManage',coalesce(l.user_id=auth.uid() AND b.user_id=auth.uid(),false))
    FROM public.library l LEFT JOIN public.books b ON b.id=l.id AND b.user_id=l.user_id LEFT JOIN public.book_inactivity a ON a.book_id=l.id
    WHERE l.id=p_book_id AND (l.user_id=auth.uid() OR (
        coalesce(l.data->>'isPublished','true')='true' AND public.mc_visible(l.id)));
$alysum$;


NOTIFY pgrst, 'reload schema';
COMMIT;
