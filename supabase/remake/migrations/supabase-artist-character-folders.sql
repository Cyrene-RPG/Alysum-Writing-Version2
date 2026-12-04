-- Apply after the artist foundation schema.
BEGIN;

CREATE TABLE IF NOT EXISTS public.artist_character_folders (
  owner_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  id text NOT NULL DEFAULT gen_random_uuid()::text,
  name text NOT NULL CHECK (name = trim(name) AND char_length(name) BETWEEN 1 AND 80),
  PRIMARY KEY (owner_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS artist_character_folders_owner_name_idx
  ON public.artist_character_folders (owner_id, lower(name));

ALTER TABLE public.artist_character_folders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS artist_character_folders_own ON public.artist_character_folders;
CREATE POLICY artist_character_folders_own ON public.artist_character_folders
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

GRANT SELECT, INSERT, DELETE ON public.artist_character_folders TO authenticated;

ALTER TABLE public.artist_characters DROP CONSTRAINT IF EXISTS artist_characters_folder_fk;
ALTER TABLE public.artist_characters ADD CONSTRAINT artist_characters_folder_fk
  FOREIGN KEY (owner_id, folder_id) REFERENCES public.artist_character_folders (owner_id, id)
  ON DELETE SET NULL (folder_id)
  NOT VALID;

COMMIT;
