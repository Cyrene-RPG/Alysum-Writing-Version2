BEGIN;

-- ---------------------------------------------------------------------------
-- 3. User books (drafts + published, moderation visibility)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.staff_list_user_books(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_moderation_staff() THEN
    RAISE EXCEPTION 'Moderation staff only.';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(row_to_json(t)::jsonb ORDER BY t.updated DESC)
    FROM (
      SELECT
        b.id,
        b.title,
        b.words,
        b.is_published,
        b.library_type,
        b.created,
        b.updated,
        b.published_chapter_ids,
        b.publish_meta,
        lbm.visibility,
        lbm.hidden_reason AS moderation_reason,
        lbm.updated_at AS moderation_updated_at,
        lib.data ->> 'views' AS library_views,
        (SELECT COUNT(*)::integer FROM public.library_reports r WHERE r.book_id = b.id) AS report_count,
        (SELECT COUNT(*)::integer FROM public.comments c WHERE c.book_id = b.id) AS comment_count,
        (SELECT COUNT(*)::integer FROM public.likes lk WHERE lk.book_id = b.id) AS like_count
      FROM public.books b
      LEFT JOIN public.library_book_moderation lbm ON lbm.book_id = b.id
      LEFT JOIN public.library lib ON lib.id = b.id
      WHERE b.user_id = p_user_id
    ) t
  ), '[]'::jsonb);
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Moderation & safety history for a user
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.staff_get_user_safety(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_moderation_staff() THEN
    RAISE EXCEPTION 'Moderation staff only.';
  END IF;

  RETURN jsonb_build_object(
    'strikes', COALESCE((
      SELECT jsonb_agg(to_jsonb(ms) ORDER BY ms.created_at DESC)
      FROM public.moderation_strikes ms
      WHERE ms.user_id = p_user_id
    ), '[]'::jsonb),
    'violations', COALESCE((
      SELECT jsonb_agg(to_jsonb(v) ORDER BY v.created_at DESC)
      FROM public.moderation_violations v
      WHERE v.author_id = p_user_id
    ), '[]'::jsonb),
    'reports_as_author', COALESCE((
      SELECT jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC)
      FROM (
        SELECT r.*
        FROM public.library_reports r
        WHERE r.author_id = p_user_id
        ORDER BY r.created_at DESC
        LIMIT 50
      ) t
    ), '[]'::jsonb),
    'reports_as_reporter', COALESCE((
      SELECT jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC)
      FROM (
        SELECT r.*
        FROM public.library_reports r
        WHERE r.reporter_id = p_user_id
        ORDER BY r.created_at DESC
        LIMIT 50
      ) t
    ), '[]'::jsonb),
    'appeals', COALESCE((
      SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC)
      FROM public.moderation_appeals a
      JOIN public.moderation_violations v ON v.id = a.violation_id
      WHERE v.author_id = p_user_id
    ), '[]'::jsonb),
    'audit_log', COALESCE((
      SELECT jsonb_agg(to_jsonb(al) ORDER BY al.created_at DESC)
      FROM public.moderation_audit_log al
      WHERE al.actor_id = p_user_id
         OR al.payload ->> 'author_id' = p_user_id::text
         OR al.payload ->> 'user_id' = p_user_id::text
      LIMIT 40
    ), '[]'::jsonb)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Engagement: comments, beta shares, blocks, current read
-- ---------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.staff_list_user_books(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.staff_get_user_safety(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_list_user_books(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_get_user_safety(uuid) TO authenticated;

COMMIT;
