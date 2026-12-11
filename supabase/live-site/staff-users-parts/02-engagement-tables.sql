BEGIN;

-- ---------------------------------------------------------------------------
-- 0b. Ensure engagement tables exist (same shapes as sibling-tables stubs)
-- Creates empty comments/likes if missing so staff RPCs never fail.
-- Enables RLS + policies (Supabase warns if tables are created without RLS).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id text NOT NULL,
  chapter_id text NOT NULL DEFAULT '',
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  username text NOT NULL DEFAULT '',
  display_name text NOT NULL DEFAULT '',
  text text NOT NULL DEFAULT '',
  parent_id uuid REFERENCES public.comments (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz
);

CREATE INDEX IF NOT EXISTS comments_book_id_idx ON public.comments (book_id);
CREATE INDEX IF NOT EXISTS comments_user_id_idx ON public.comments (user_id);
CREATE INDEX IF NOT EXISTS comments_book_chapter_idx ON public.comments (book_id, chapter_id);
CREATE INDEX IF NOT EXISTS comments_book_chapter_created_idx ON public.comments (book_id, chapter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS comments_parent_id_idx ON public.comments (parent_id) WHERE parent_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.likes (
  id text PRIMARY KEY,
  book_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS likes_book_id_idx ON public.likes (book_id);
CREATE INDEX IF NOT EXISTS likes_user_id_idx ON public.likes (user_id);

CREATE TABLE IF NOT EXISTS public.chapter_reactions (
  id text PRIMARY KEY,
  book_id text NOT NULL,
  chapter_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reaction_type text NOT NULL CHECK (reaction_type IN ('love', 'funny', 'spicy', 'suspenseful', 'emotional', 'profound', 'heartwarming', 'shocking', 'good_writing', 'compelling_plot', 'great_character', 'strong_dialog')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chapter_reactions_book_id_idx ON public.chapter_reactions (book_id);
CREATE INDEX IF NOT EXISTS chapter_reactions_book_chapter_idx ON public.chapter_reactions (book_id, chapter_id);
CREATE INDEX IF NOT EXISTS chapter_reactions_user_id_idx ON public.chapter_reactions (user_id);

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "comments_select_public" ON public.comments;
CREATE POLICY "comments_select_public" ON public.comments
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "comments_insert_own" ON public.comments;
CREATE POLICY "comments_insert_own" ON public.comments
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_update_own" ON public.comments;
CREATE POLICY "comments_update_own" ON public.comments
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_delete_own" ON public.comments;
CREATE POLICY "comments_delete_own" ON public.comments
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "comments_delete_as_library_owner" ON public.comments;
CREATE POLICY "comments_delete_as_library_owner" ON public.comments
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.library lib
      WHERE lib.id::text = comments.book_id
        AND lib.user_id::text = (auth.uid())::text
    )
  );

DROP POLICY IF EXISTS "likes_select_public" ON public.likes;
CREATE POLICY "likes_select_public" ON public.likes
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "likes_insert_own" ON public.likes;
CREATE POLICY "likes_insert_own" ON public.likes
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "likes_update_own" ON public.likes;
CREATE POLICY "likes_update_own" ON public.likes
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chapter_reactions_select_public" ON public.chapter_reactions;
CREATE POLICY "chapter_reactions_select_public" ON public.chapter_reactions
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "chapter_reactions_insert_own" ON public.chapter_reactions;
CREATE POLICY "chapter_reactions_insert_own" ON public.chapter_reactions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chapter_reactions_delete_own" ON public.chapter_reactions;
CREATE POLICY "chapter_reactions_delete_own" ON public.chapter_reactions
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON public.comments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.comments TO authenticated;
GRANT SELECT ON public.likes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.likes TO authenticated;
GRANT SELECT ON public.chapter_reactions TO anon, authenticated;
GRANT INSERT, DELETE ON public.chapter_reactions TO authenticated;

ALTER TABLE public.chapter_reactions DROP CONSTRAINT IF EXISTS chapter_reactions_reaction_type_check;
ALTER TABLE public.chapter_reactions ADD CONSTRAINT chapter_reactions_reaction_type_check
  CHECK (reaction_type IN ('love', 'funny', 'spicy', 'suspenseful', 'emotional', 'profound', 'heartwarming', 'shocking', 'good_writing', 'compelling_plot', 'great_character', 'strong_dialog'));


COMMIT;
