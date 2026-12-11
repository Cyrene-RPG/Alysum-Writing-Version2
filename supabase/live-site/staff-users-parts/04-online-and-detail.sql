BEGIN;

CREATE OR REPLACE FUNCTION public.staff_list_online_users(p_limit integer DEFAULT 30)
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
    SELECT jsonb_agg(row_to_json(t)::jsonb ORDER BY t.last_seen_at DESC)
    FROM (
      SELECT
        u.id,
        u.username,
        u.display_name,
        u.account_type,
        u.profile_image_url,
        u.last_seen_at
      FROM public.users u
      WHERE u.last_seen_at >= now() - interval '5 minutes'
      ORDER BY u.last_seen_at DESC
      LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 30), 100))
    ) t
  ), '[]'::jsonb);
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. User overview (profile, auth, counts, moderation flags)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.staff_get_user_detail(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_profile public.users%ROWTYPE;
  v_auth jsonb;
  v_mod public.author_moderation_status%ROWTYPE;
  v_reporter public.reporter_scores%ROWTYPE;
  v_counts jsonb;
  v_beta_owned bigint := 0;
  v_beta_part bigint := 0;
  v_blocks_made bigint := 0;
  v_blocks_recv bigint := 0;
BEGIN
  IF NOT public.is_moderation_staff() THEN
    RAISE EXCEPTION 'Moderation staff only.';
  END IF;

  SELECT * INTO v_profile FROM public.users u WHERE u.id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  SELECT jsonb_build_object(
    'auth_created_at', au.created_at,
    'last_sign_in_at', au.last_sign_in_at,
    'email_confirmed_at', au.email_confirmed_at,
    'phone', au.phone,
    'providers', au.raw_app_meta_data -> 'providers',
    'auth_email', au.email
  )
  INTO v_auth
  FROM auth.users au
  WHERE au.id = p_user_id;

  SELECT * INTO v_mod
  FROM public.author_moderation_status ams
  WHERE ams.user_id = p_user_id;

  SELECT * INTO v_reporter
  FROM public.reporter_scores rs
  WHERE rs.user_id = p_user_id;

  IF to_regclass('public.manuscript_shares') IS NOT NULL THEN
    SELECT COUNT(*) INTO v_beta_owned FROM public.manuscript_shares ms WHERE ms.author_id = p_user_id;
    SELECT COUNT(*) INTO v_beta_part FROM public.manuscript_shares ms WHERE ms.reader_id = p_user_id;
  END IF;

  IF to_regclass('public.user_blocks') IS NOT NULL THEN
    SELECT COUNT(*) INTO v_blocks_made FROM public.user_blocks ub WHERE ub.blocker_id = p_user_id;
    SELECT COUNT(*) INTO v_blocks_recv FROM public.user_blocks ub WHERE ub.blocked_id = p_user_id;
  END IF;

  SELECT jsonb_build_object(
    'books', (SELECT COUNT(*) FROM public.books b WHERE b.user_id = p_user_id),
    'published_books', (SELECT COUNT(*) FROM public.books b WHERE b.user_id = p_user_id AND b.is_published),
    'draft_books', (SELECT COUNT(*) FROM public.books b WHERE b.user_id = p_user_id AND NOT b.is_published),
    'book_words_total', (
      SELECT COALESCE(SUM(b.words), 0)::bigint FROM public.books b WHERE b.user_id = p_user_id
    ),
    'profile_words', (SELECT words FROM public.users WHERE id = p_user_id),
    'comments', (SELECT COUNT(*) FROM public.comments c WHERE c.user_id = p_user_id),
    'likes_given', (SELECT COUNT(*) FROM public.likes l WHERE l.user_id = p_user_id),
    'likes_on_books', (
      SELECT COUNT(*)
      FROM public.likes l
      JOIN public.books b ON b.id = l.book_id
      WHERE b.user_id = p_user_id
    ),
    'reads_on_books', (
      SELECT COALESCE(SUM(
        CASE
          WHEN (l.data ->> 'views') ~ '^[0-9]+$' THEN (l.data ->> 'views')::bigint
          ELSE 0
        END
      ), 0)
      FROM public.library l
      JOIN public.books b ON b.id = l.id
      WHERE b.user_id = p_user_id
    ),
    'reports_against', (SELECT COUNT(*) FROM public.library_reports r WHERE r.author_id = p_user_id),
    'reports_filed', (SELECT COUNT(*) FROM public.library_reports r WHERE r.reporter_id = p_user_id),
    'open_violations', (
      SELECT COUNT(*) FROM public.moderation_violations v
      WHERE v.author_id = p_user_id AND v.status IN ('open', 'deadline_missed', 'appealed')
    ),
    'pending_reports', (
      SELECT COUNT(*) FROM public.library_reports r
      WHERE r.author_id = p_user_id AND r.status IN ('pending', 'reviewing')
    ),
    'pending_appeals', (
      SELECT COUNT(*) FROM public.moderation_appeals a
      JOIN public.moderation_violations v ON v.id = a.violation_id
      WHERE v.author_id = p_user_id AND a.status IN ('pending', 'reviewing')
    ),
    'active_strikes', (
      SELECT COUNT(*) FROM public.moderation_strikes ms
      WHERE ms.user_id = p_user_id AND ms.expires_at > now()
    ),
    'beta_shares_owned', v_beta_owned,
    'beta_shares_participant', v_beta_part,
    'blocks_made', v_blocks_made,
    'blocks_received', v_blocks_recv
  ) INTO v_counts;

  RETURN jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'auth', COALESCE(v_auth, '{}'::jsonb),
    'moderation_status', CASE WHEN v_mod.user_id IS NULL THEN NULL ELSE to_jsonb(v_mod) END,
    'reporter_score', CASE WHEN v_reporter.user_id IS NULL THEN NULL ELSE to_jsonb(v_reporter) END,
    'counts', v_counts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.staff_list_online_users(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.staff_get_user_detail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_list_online_users(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.staff_get_user_detail(uuid) TO authenticated;

COMMIT;
