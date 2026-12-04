# Artist hub

Signed-in hub at `/artist` for accounts with Artist access. Run `supabase/remake/migrations/supabase-artist-foundation.sql` on your **staging** Supabase project before characters save.

Phase 0: artist focus onboarding + private character roster. No legacy `character_profile_sheets` import.

For folders in My characters, apply `supabase/remake/migrations/supabase-artist-character-folders.sql` after the artist foundation schema on the target Supabase project.

For folder covers, multi-character galleries, and profile curation, run
`supabase/remake/migrations/supabase-artist-showcase.sql` after the character-folder and shop migrations, before deploying this version.
Older artworks keep their original character and default to Finished piece. Drawing references are opt-in for public characters and can feature a public, protected image. Profile pins, ordering, and collections only display public characters.

Apply `supabase/remake/migrations/supabase-artist-artwork-credit.sql` after the showcase migration for artwork source labels and credits. Existing images keep their credit and can be classified in the character editor.
