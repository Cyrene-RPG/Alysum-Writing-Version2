BEGIN;

-- ---------------------------------------------------------------------------
-- 6. Platform overview stats (users index header)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.staff_users_overview_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_joins jsonb := '[]'::jsonb;
  v_recent jsonb := '[]'::jsonb;
  v_today_start timestamptz;
  v_week_start timestamptz;
  v_chart_start timestamptz;
  v_local_today date;
BEGIN
  IF NOT public.is_moderation_staff() THEN
    RAISE EXCEPTION 'Moderation staff only.';
  END IF;

  -- Calendar days in Pacific time (site owner TZ); signup time from auth.users.
  v_local_today := (timezone('America/Los_Angeles', now()))::date;
  v_today_start := v_local_today::timestamp AT TIME ZONE 'America/Los_Angeles';
  v_week_start := (date_trunc('week', timezone('America/Los_Angeles', now())))::timestamp
    AT TIME ZONE 'America/Los_Angeles';
  v_chart_start := (v_local_today - 13)::timestamp AT TIME ZONE 'America/Los_Angeles';

  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.day ASC), '[]'::jsonb)
  INTO v_joins
  FROM (
    SELECT
      d::date AS day,
      COALESCE(c.cnt, 0)::integer AS count
    FROM generate_series(
      v_local_today - 13,
      v_local_today,
      interval '1 day'
    ) AS d
    LEFT JOIN (
      SELECT
        (timezone('America/Los_Angeles', au.created_at))::date AS day,
        COUNT(*)::integer AS cnt
      FROM auth.users au
      WHERE au.created_at >= v_chart_start
        AND au.deleted_at IS NULL
        AND COALESCE(au.is_anonymous, false) = false
      GROUP BY 1
    ) c ON c.day = d::date
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
  INTO v_recent
  FROM (
    SELECT
      au.id,
      COALESCE(u.username, split_part(COALESCE(au.email, ''), '@', 1), 'user') AS username,
      COALESCE(u.display_name, '') AS display_name,
      COALESCE(u.account_type, '') AS account_type,
      au.created_at,
      u.last_seen_at
    FROM auth.users au
    LEFT JOIN public.users u ON u.id = au.id
    WHERE au.deleted_at IS NULL
      AND COALESCE(au.is_anonymous, false) = false
    ORDER BY au.created_at DESC
    LIMIT 12
  ) t;

  RETURN jsonb_build_object(
    'totalUsers', (SELECT COUNT(*) FROM public.users),
    'authors', (SELECT COUNT(*) FROM public.users WHERE public.account_has_writer(account_type)),
    'readers', (SELECT COUNT(*) FROM public.users WHERE public.account_has_reader(account_type)),
    'onlineNow', (
      SELECT COUNT(*) FROM public.users
      WHERE last_seen_at >= now() - interval '5 minutes'
    ),
    'activeToday', (
      SELECT COUNT(*) FROM public.users
      WHERE last_seen_at >= now() - interval '24 hours'
    ),
    'activeWeek', (
      SELECT COUNT(*) FROM public.users
      WHERE last_seen_at >= now() - interval '7 days'
    ),
    'newThisWeek', (
      SELECT COUNT(*)
      FROM auth.users au
      WHERE au.created_at >= v_week_start
        AND au.deleted_at IS NULL
        AND COALESCE(au.is_anonymous, false) = false
    ),
    'newToday', (
      SELECT COUNT(*)
      FROM auth.users au
      WHERE au.created_at >= v_today_start
        AND au.deleted_at IS NULL
        AND COALESCE(au.is_anonymous, false) = false
    ),
    'joinsByDay', v_joins,
    'recentJoins', v_recent,
    'timezone', 'America/Los_Angeles',
    'suspendedAccounts', (
      SELECT COUNT(*) FROM public.author_moderation_status
      WHERE account_suspended OR account_terminated
    ),
    'totalBooks', (SELECT COUNT(*) FROM public.books),
    'publishedBooks', (SELECT COUNT(*) FROM public.books WHERE is_published),
    'usersNeedingAttention', (
      SELECT COUNT(DISTINCT u.id)
      FROM public.users u
      LEFT JOIN public.author_moderation_status ams ON ams.user_id = u.id
      WHERE COALESCE(ams.account_suspended, false)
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
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.staff_users_overview_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_users_overview_stats() TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
