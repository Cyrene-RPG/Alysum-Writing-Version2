BEGIN;
INSERT INTO public.book_inactivity(book_id,last_author_update)
SELECT l.id,to_timestamp(coalesce(b.updated,b.created,0)/1000.0) FROM public.library l JOIN public.books b ON b.id=l.id
ON CONFLICT(book_id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.get_book_hiatus(p_book_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
    SELECT jsonb_build_object('isOnHiatus',coalesce(a.on_hiatus,false) AND NOT public.is_book_marked_complete(l.data,b.publish_meta),
        'lastAuthorUpdate',coalesce(a.last_author_update,to_timestamp(coalesce(b.updated,b.created,0)/1000.0)),
        'isComplete',public.is_book_marked_complete(l.data,b.publish_meta),
        'canManage',coalesce(l.user_id=auth.uid() AND b.user_id=auth.uid(),false))
    FROM public.library l JOIN public.books b ON b.id=l.id LEFT JOIN public.book_inactivity a ON a.book_id=l.id
    WHERE l.id=p_book_id AND (l.user_id=auth.uid() OR (
        coalesce(l.data->>'isPublished','true')='true' AND public.mc_visible(l.id)));
$$;

CREATE OR REPLACE FUNCTION public.set_book_hiatus(p_book_id text,p_on_hiatus boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE complete boolean;
BEGIN
    IF auth.uid() IS NULL OR p_on_hiatus IS NULL THEN RAISE EXCEPTION 'Sign in and choose a hiatus status.'; END IF;
    SELECT public.is_book_marked_complete(l.data,b.publish_meta) INTO complete
        FROM public.library l JOIN public.books b ON b.id=l.id
        WHERE l.id=p_book_id AND l.user_id=auth.uid() AND b.user_id=auth.uid();
    IF NOT FOUND THEN RAISE EXCEPTION 'Only the author can change this book’s hiatus status.'; END IF;
    IF complete AND p_on_hiatus THEN RAISE EXCEPTION 'Completed books cannot be put on hiatus.'; END IF;
    INSERT INTO public.book_inactivity(book_id,last_author_update,on_hiatus)
        SELECT l.id,to_timestamp(coalesce(b.updated,b.created,0)/1000.0),p_on_hiatus
        FROM public.library l JOIN public.books b ON b.id=l.id
        WHERE l.id=p_book_id AND l.user_id=auth.uid() AND b.user_id=auth.uid()
        ON CONFLICT(book_id) DO UPDATE SET on_hiatus=excluded.on_hiatus;
    RETURN public.get_book_hiatus(p_book_id);
END;
$$;


NOTIFY pgrst, 'reload schema';
COMMIT;
