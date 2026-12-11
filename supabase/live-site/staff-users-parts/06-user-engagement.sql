BEGIN;

CREATE OR REPLACE FUNCTION public.staff_get_user_engagement(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile jsonb;
  v_comments jsonb := '[]'::jsonb;
  v_beta_shares jsonb := '[]'::jsonb;
  v_blocks_made jsonb := '[]'::jsonb;
  v_blocks_recv jsonb := '[]'::jsonb;
  v_beta_reports jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.is_moderation_staff() THEN
    RAISE EXCEPTION 'Moderation staff only.';
  END IF;

  SELECT to_jsonb(u) INTO v_profile FROM public.users u WHERE u.id = p_user_id;
  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
  INTO v_comments
  FROM (
    SELECT c.id, c.book_id, c.text, c.chapter_id, c.parent_id, c.created_at, c.updated_at
    FROM public.comments c
    WHERE c.user_id = p_user_id
    ORDER BY c.created_at DESC
    LIMIT 30
  ) t;

  IF to_regclass('public.manuscript_shares') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_beta_shares
    FROM (
      SELECT
        ms.id,
        ms.book_id,
        ms.author_id,
        ms.reader_id,
        ms.status,
        ms.invited_email,
        ms.permissions,
        ms.expires_at,
        ms.created_at,
        ms.accepted_at
      FROM public.manuscript_shares ms
      WHERE ms.author_id = p_user_id
         OR ms.reader_id = p_user_id
      ORDER BY ms.created_at DESC
      LIMIT 30
    ) t;
  END IF;

  IF to_regclass('public.user_blocks') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_blocks_made
    FROM (
      SELECT ub.*, u.username AS blocked_username
      FROM public.user_blocks ub
      LEFT JOIN public.users u ON u.id = ub.blocked_id
      WHERE ub.blocker_id = p_user_id
    ) t;

    SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_blocks_recv
    FROM (
      SELECT ub.*, u.username AS blocker_username
      FROM public.user_blocks ub
      LEFT JOIN public.users u ON u.id = ub.blocker_id
      WHERE ub.blocked_id = p_user_id
    ) t;
  END IF;

  IF to_regclass('public.beta_message_reports') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(bmr) ORDER BY bmr.created_at DESC), '[]'::jsonb)
    INTO v_beta_reports
    FROM (
      SELECT bmr.*
      FROM public.beta_message_reports bmr
      WHERE bmr.reporter_id = p_user_id OR bmr.reported_user_id = p_user_id
      ORDER BY bmr.created_at DESC
      LIMIT 30
    ) bmr;
  END IF;

  RETURN jsonb_build_object(
    'recent_comments', COALESCE(v_comments, '[]'::jsonb),
    'beta_shelf', v_profile -> 'beta_read_shelf',
    'beta_read_notes_by_book', v_profile -> 'beta_read_notes_by_book',
    'current_read', jsonb_build_object(
      'book_id', v_profile ->> 'current_read_book_id',
      'chapter_index', v_profile -> 'current_read_chapter_index',
      'chapter_title', v_profile ->> 'current_read_chapter_title',
      'story_title', v_profile ->> 'current_read_story_title',
      'author', v_profile ->> 'current_read_author',
      'updated_at', v_profile -> 'current_read_updated_at'
    ),
    'beta_shares', COALESCE(v_beta_shares, '[]'::jsonb),
    'blocks_made', COALESCE(v_blocks_made, '[]'::jsonb),
    'blocks_received', COALESCE(v_blocks_recv, '[]'::jsonb),
    'beta_message_reports', COALESCE(v_beta_reports, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.staff_get_user_engagement(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_get_user_engagement(uuid) TO authenticated;

COMMIT;
