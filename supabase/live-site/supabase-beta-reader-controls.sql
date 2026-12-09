-- Additive migration. Existing beta reads stay open until their owner changes settings.
begin;
alter table public.snippet_beta_reads add column if not exists expires_at timestamptz, add column if not exists invited_email text;
alter table public.snippet_beta_guests add column if not exists revoked_at timestamptz, add column if not exists last_read_at timestamptz, add column if not exists authenticated_user_id uuid, add column if not exists authenticated_username text;
create index if not exists snippet_beta_revoked_account_idx on public.snippet_beta_guests(beta_read_id,authenticated_user_id) where revoked_at is not null;
revoke all on public.snippet_beta_reads,public.snippet_beta_chapters,public.snippet_beta_guests,public.snippet_beta_threads,public.snippet_beta_comments from public,anon,authenticated;
commit;
notify pgrst,'reload schema';
