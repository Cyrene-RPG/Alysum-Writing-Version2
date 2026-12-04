# Artist hub

Signed-in hub at `/artist` for accounts with Artist access. Run `supabase/remake/migrations/supabase-artist-foundation.sql` on your **staging** Supabase project before characters save.

Phase 0: artist focus onboarding + private character roster. No legacy `character_profile_sheets` import.

For folders in My characters, apply `supabase/remake/migrations/supabase-artist-character-folders.sql` after the artist foundation schema on the target Supabase project.
