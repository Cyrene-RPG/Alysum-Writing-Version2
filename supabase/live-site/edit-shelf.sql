-- Independent editing copies. Install after the live books schema.
BEGIN;
CREATE TABLE IF NOT EXISTS public.book_edit_drafts (
    owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    book_id text NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    revision uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, book_id)
);
ALTER TABLE public.book_edit_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.book_edit_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE (document, revision, updated_at) ON public.book_edit_drafts TO authenticated;
DROP POLICY IF EXISTS edit_draft_owner ON public.book_edit_drafts;
CREATE POLICY edit_draft_owner ON public.book_edit_drafts FOR ALL TO authenticated
USING (owner_id = (SELECT auth.uid()) AND EXISTS (
    SELECT FROM public.books b WHERE b.id = book_edit_drafts.book_id AND b.user_id = (SELECT auth.uid())
));
NOTIFY pgrst, 'reload schema';
COMMIT;
