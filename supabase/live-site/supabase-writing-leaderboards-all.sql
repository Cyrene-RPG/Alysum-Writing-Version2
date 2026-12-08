-- Include all opted-in writers, even with zero words. Apply after v2.
BEGIN;
CREATE OR REPLACE FUNCTION public.writing_leaderboard(p_period text DEFAULT 'week')
RETURNS TABLE (place bigint, display_name text, username text, avatar_url text, score bigint, is_me boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH bounds AS (
  SELECT (now() AT TIME ZONE 'UTC')::date AS today
), eligible AS (
  SELECT u.* FROM public.users u WHERE u.leaderboard_opt_in AND auth.uid() IS NOT NULL
), days AS (
  SELECT u.id, d.key AS day,
    CASE WHEN d.value ~ '^[0-9]{1,10}$' THEN d.value::bigint ELSE 0 END AS added,
    CASE WHEN (u.writing_day_removed->>d.key) ~ '^[0-9]{1,10}$' THEN (u.writing_day_removed->>d.key)::bigint ELSE 0 END AS removed
  FROM eligible u CROSS JOIN LATERAL jsonb_each_text(
    CASE WHEN jsonb_typeof(u.writing_day_totals)='object' THEN u.writing_day_totals ELSE '{}'::jsonb END
  ) d
  WHERE d.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
), scored AS (
  SELECT u.id, u.display_name, u.username, u.profile_image_url,
  CASE WHEN p_period='streak' THEN (
    SELECT COALESCE(min(n),600)::bigint FROM generate_series(0,599) AS offsets(n)
    WHERE NOT EXISTS (
      SELECT 1 FROM days d WHERE d.id=u.id AND d.added>0 AND d.day=
      to_char(b.today - n - CASE WHEN EXISTS(SELECT 1 FROM days d0 WHERE d0.id=u.id AND d0.day=to_char(b.today,'YYYY-MM-DD') AND d0.added>0) THEN 0 ELSE 1 END,'YYYY-MM-DD')
    )
  ) ELSE GREATEST(0,COALESCE((
    SELECT sum(d.added-d.removed)::bigint FROM days d WHERE d.id=u.id
    AND d.day <= to_char(b.today,'YYYY-MM-DD')
    AND d.day >= CASE p_period WHEN 'day' THEN to_char(b.today,'YYYY-MM-DD')
      WHEN 'week' THEN to_char(b.today-extract(dow from b.today)::int,'YYYY-MM-DD')
      WHEN 'month' THEN to_char(b.today,'YYYY-MM')||'-01' ELSE '0001-01-01' END
  ),0)) END AS score
  FROM eligible u CROSS JOIN bounds b
  WHERE p_period IN ('day','week','month','all','streak')
), ranked AS (
  SELECT s.*, rank() OVER (ORDER BY s.score DESC) AS place
  FROM scored s
)
SELECT r.place, COALESCE(NULLIF(r.display_name::text,''),NULLIF(r.username::text,''),'Writer'),
  r.username::text,r.profile_image_url::text,r.score,r.id::text=auth.uid()::text
FROM ranked r
ORDER BY r.place,r.username,r.id;
$$;
REVOKE ALL ON FUNCTION public.writing_leaderboard(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.writing_leaderboard(text) TO authenticated;
COMMIT;
