BEGIN;

-- Staff user browser: search users, inspect profiles, books, moderation & activity.
-- Run AFTER supabase-library-reports.sql (requires is_moderation_staff()).
-- Safe to re-run.
--
-- Supabase SQL Editor may warn about:
--   1) DROP FUNCTION — only removes old helper/overload functions, not tables or user rows
--   2) RLS — comments/likes are created with RLS enabled below
-- You can proceed / run the query.

-- ---------------------------------------------------------------------------
-- 0. Presence — last_seen_at for "who's online" in staff tools
-- ---------------------------------------------------------------------------

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_login text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS beta_read_shelf jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS beta_read_notes_by_book jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_read_book_id text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_read_chapter_index integer;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_read_chapter_title text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_read_story_title text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_read_author text;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS current_read_updated_at timestamptz;

CREATE OR REPLACE FUNCTION public.touch_user_presence()
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You must be logged in.';
  END IF;

  UPDATE public.users u
  SET last_seen_at = now()
  WHERE u.id = auth.uid()
    AND (u.last_seen_at IS NULL OR u.last_seen_at < now() - interval '90 seconds')
  RETURNING u.last_seen_at INTO v_seen;

  IF v_seen IS NULL THEN
    SELECT last_seen_at INTO v_seen FROM public.users WHERE id = auth.uid();
  END IF;

  RETURN v_seen;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_user_presence() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.touch_user_presence() TO authenticated;

COMMIT;
