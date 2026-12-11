BEGIN;

-- Drop previous experimental helpers if a prior broken migration created them.
-- (Supabase may warn about DROP — these only remove unused helper functions, not user data.)
DROP FUNCTION IF EXISTS public.staff_table_exists(text);
DROP FUNCTION IF EXISTS public.staff_safe_count_by_user(text, uuid);
DROP FUNCTION IF EXISTS public.staff_safe_count_by_uuid_col(text, text, uuid);
DROP FUNCTION IF EXISTS public.staff_safe_count_likes_on_user_books(uuid);
DROP FUNCTION IF EXISTS public.staff_safe_count_by_book_id(text, text);
DROP FUNCTION IF EXISTS public.staff_safe_recent_comments(uuid, integer);
DROP FUNCTION IF EXISTS public.staff_safe_beta_shares(uuid, integer);
DROP FUNCTION IF EXISTS public.staff_safe_blocks_made(uuid);
DROP FUNCTION IF EXISTS public.staff_safe_blocks_received(uuid);
DROP FUNCTION IF EXISTS public.staff_safe_beta_message_reports(uuid, integer);

-- ---------------------------------------------------------------------------
-- 1. Search / list users
-- ---------------------------------------------------------------------------

-- Drop legacy overloads so PostgREST is not ambiguous (5-arg vs 6-arg).
DROP FUNCTION IF EXISTS public.staff_search_users(text, integer, integer);
DROP FUNCTION IF EXISTS public.staff_search_users(integer, integer, text);
DROP FUNCTION IF EXISTS public.staff_search_users(integer, integer, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.staff_search_users(integer, integer, text, boolean, boolean, boolean);

CREATE OR REPLACE FUNCTION public.staff_search_users(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_query text DEFAULT '',
  p_online_only boolean DEFAULT false,
  p_active_today boolean DEFAULT false,
  p_needs_attention boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_query text;
  v_limit integer;
  v_offset integer;
  v_total bigint;
  v_users jsonb;
BEGIN
  IF NOT public.is_moderation_staff() THEN
    RAISE EXCEPTION 'Moderation staff only.';
  END IF;

  v_query := trim(COALESCE(p_query, ''));
  v_limit := GREATEST(1, LEAST(COALESCE(p_limit, 50), 100));
  v_offset := GREATEST(0, COALESCE(p_offset, 0));

  SELECT COUNT(*) INTO v_total
  FROM public.users u
  LEFT JOIN public.author_moderation_status ams ON ams.user_id = u.id
  WHERE
    (v_query = ''
      OR u.id::text = v_query
      OR lower(u.username) LIKE '%' || lower(v_query) || '%'
      OR lower(u.display_name) LIKE '%' || lower(v_query) || '%'
      OR lower(COALESCE(u.email, '')) LIKE '%' || lower(v_query) || '%')
    AND (NOT p_online_only OR u.last_seen_at >= now() - interval '5 minutes')
    AND (NOT p_active_today OR u.last_seen_at >= now() - interval '24 hours')
    AND (NOT p_needs_attention OR (
      COALESCE(ams.account_suspended, false)
      OR COALESCE(ams.account_terminated, false)
      OR COALESCE(ams.publishing_revoked, false)
      OR EXISTS (
        SELECT 1 FROM public.moderation_strikes ms
        WHERE ms.user_id = u.id AND ms.expires_at > now()
      )
      OR EXISTS (
        SELECT 1 FROM public.library_reports r
        WHERE r.author_id = u.id AND r.status IN ('pending', 'reviewing')
      )
      OR EXISTS (
        SELECT 1 FROM public.moderation_violations v
        WHERE v.author_id = u.id AND v.status IN ('open', 'deadline_missed', 'appealed')
      )
      OR EXISTS (
        SELECT 1 FROM public.moderation_appeals a
        JOIN public.moderation_violations v ON v.id = a.violation_id
        WHERE v.author_id = u.id AND a.status IN ('pending', 'reviewing')
      )
    ));

  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.attention_score DESC, t.sort_seen DESC NULLS LAST), '[]'::jsonb)
  INTO v_users
  FROM (
    SELECT
      u.id,
      u.username,
      u.display_name,
      u.email,
      u.account_type,
      u.profile_image_url,
      u.words,
      u.streak,
      u.last_login,
      u.last_seen_at,
      u.created_at,
      u.updated_at,
      COALESCE((
        SELECT SUM(b.words)::bigint FROM public.books b WHERE b.user_id = u.id
      ), 0) AS book_words_total,
      (u.last_seen_at >= now() - interval '5 minutes') AS is_online,
      (u.last_seen_at >= now() - interval '30 minutes') AS is_recent,
      COALESCE(u.last_seen_at, au.last_sign_in_at) AS sort_seen,
      (SELECT COUNT(*)::integer FROM public.books b WHERE b.user_id = u.id) AS book_count,
      (SELECT COUNT(*)::integer FROM public.books b WHERE b.user_id = u.id AND b.is_published) AS published_count,
      (
        SELECT COUNT(*)::integer
        FROM public.moderation_strikes ms
        WHERE ms.user_id = u.id AND ms.expires_at > now()
      ) AS active_strikes,
      (
        SELECT COUNT(*)::integer
        FROM public.library_reports r
        WHERE r.author_id = u.id AND r.status IN ('pending', 'reviewing')
      ) AS pending_reports,
      (
        SELECT COUNT(*)::integer
        FROM public.moderation_violations v
        WHERE v.author_id = u.id AND v.status IN ('open', 'deadline_missed', 'appealed')
      ) AS open_violations,
      (
        SELECT COUNT(*)::integer
        FROM public.moderation_appeals a
        JOIN public.moderation_violations v ON v.id = a.violation_id
        WHERE v.author_id = u.id AND a.status IN ('pending', 'reviewing')
      ) AS pending_appeals,
      COALESCE(ams.publishing_revoked, false) AS publishing_revoked,
      COALESCE(ams.account_suspended, false) AS account_suspended,
      COALESCE(ams.account_terminated, false) AS account_terminated,
      ams.publishing_suspended_until,
      au.last_sign_in_at,
      (
        (CASE WHEN COALESCE(ams.account_terminated, false) THEN 100 ELSE 0 END)
        + (CASE WHEN COALESCE(ams.account_suspended, false) THEN 80 ELSE 0 END)
        + (SELECT COUNT(*)::integer * 10 FROM public.library_reports r
           WHERE r.author_id = u.id AND r.status IN ('pending', 'reviewing'))
        + (SELECT COUNT(*)::integer * 15 FROM public.moderation_appeals a
           JOIN public.moderation_violations v ON v.id = a.violation_id
           WHERE v.author_id = u.id AND a.status IN ('pending', 'reviewing'))
        + (SELECT COUNT(*)::integer * 8 FROM public.moderation_violations v
           WHERE v.author_id = u.id AND v.status IN ('open', 'deadline_missed'))
        + (SELECT COUNT(*)::integer * 5 FROM public.moderation_strikes ms
           WHERE ms.user_id = u.id AND ms.expires_at > now())
      ) AS attention_score
    FROM public.users u
    LEFT JOIN auth.users au ON au.id = u.id
    LEFT JOIN public.author_moderation_status ams ON ams.user_id = u.id
    WHERE
      (v_query = ''
        OR u.id::text = v_query
        OR lower(u.username) LIKE '%' || lower(v_query) || '%'
        OR lower(u.display_name) LIKE '%' || lower(v_query) || '%'
        OR lower(COALESCE(u.email, '')) LIKE '%' || lower(v_query) || '%')
      AND (NOT p_online_only OR u.last_seen_at >= now() - interval '5 minutes')
      AND (NOT p_active_today OR u.last_seen_at >= now() - interval '24 hours')
      AND (NOT p_needs_attention OR (
        COALESCE(ams.account_suspended, false)
        OR COALESCE(ams.account_terminated, false)
        OR COALESCE(ams.publishing_revoked, false)
        OR EXISTS (
          SELECT 1 FROM public.moderation_strikes ms
          WHERE ms.user_id = u.id AND ms.expires_at > now()
        )
        OR EXISTS (
          SELECT 1 FROM public.library_reports r
          WHERE r.author_id = u.id AND r.status IN ('pending', 'reviewing')
        )
        OR EXISTS (
          SELECT 1 FROM public.moderation_violations v
          WHERE v.author_id = u.id AND v.status IN ('open', 'deadline_missed', 'appealed')
        )
        OR EXISTS (
          SELECT 1 FROM public.moderation_appeals a
          JOIN public.moderation_violations v ON v.id = a.violation_id
          WHERE v.author_id = u.id AND a.status IN ('pending', 'reviewing')
        )
      ))
    ORDER BY attention_score DESC, sort_seen DESC NULLS LAST, u.created_at DESC
    LIMIT v_limit
    OFFSET v_offset
  ) t;

  RETURN jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'users', v_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.staff_search_users(integer, integer, text, boolean, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_search_users(integer, integer, text, boolean, boolean, boolean) TO authenticated;

COMMIT;
