# Supabase SQL

Table blueprints only. Live accounts, books, and editor text stay in the cloud.

Do **not** run `remake/` SQL on the live project. Live `public.books` uses text ids and `created` / `updated` as epoch milliseconds. Remake `supabase-books.sql` uses uuid ids and `created_at` / `updated_at`.

| Folder | What it is |
| --- | --- |
| `live-site/` | SQL from the current production site (users, books, library, versions, beta, collab, encyclopedia, …) |
| `remake/` | Migrations written for this remake (`books`, `users.bio`) |
| `recovery/` | One-off live-site repair (`fix-studio-access.sql`) |

For existing and new live-site installations, run [supabase-delete-account-code.sql](../core/server/database/migrations/supabase-delete-account-code.sql) after the base schema. It installs both Settings account-deletion RPCs in one transaction and replaces the older deletion function.

### Profile privacy rollout

1. Run [owner access](live-site/profile-privacy-01-owner-access.sql) to install the signed-in user's private profile reader.
2. Deploy the updated website. Verify login, Settings, and profile backup with a test account.
3. Run [public field permissions](live-site/profile-privacy-02-public-fields.sql). Public author and artist lookups keep access to their directory fields. Full profile reads go through the owner reader. If a later migration adds an optional directory column from the allowlist, rerun this step to grant access to that column.
