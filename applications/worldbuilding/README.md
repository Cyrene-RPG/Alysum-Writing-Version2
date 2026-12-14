# World Building Encyclopedia

New, independent application at `/worldbuilding`. The first release contains only Magic Systems: 240 original prompts in 24 topics. No legacy worldbuilding or encyclopedia modules, templates, tables, or content are used.

The library opens with system cards. Each system has an overview with six topic groups, a guided editor showing one question at a time, a separate Free Notes notebook, a collected reading view, and search. Desktop places topic navigation beside the question; phones use a topic picker and previous/next steps. The exact question is saved across reloads; Back and Forward follow the workspace history. Start with notes opens the notebook directly and never requires answering any question.

Writers can create multiple systems with names, world/project labels, overviews, free notes, question answers, revisit flags, and not-applicable flags. The last topic and question are saved. Search includes all question prompts, guidance, and answers. Read encyclopedia displays the writer's collected answers. Backups import as a new system; Markdown exports include all prompts and answers.

Every edit immediately stages a device copy before debounced account saves. Each open tab retains a separate recovery copy. Serialized saves, request IDs, and expected versions prevent stale acknowledgments or another device's edits from silently overwriting answers. A conflict retains the device copy and offers backup/recovery into a separate system. Account changes close the workspace; the RPC checks the expected owner as well as the signed-in user.

## Account storage setup

Run `supabase/live-site/supabase-worldbuilding-magic.sql` in the live Supabase SQL editor before enabling cross-device syncing. It creates only the new `magic_systems` table and `save_magic_system` RPC, with private owner access and account-deletion cleanup. It does not alter any existing worldbuilding storage. The migration is rerunnable. Without it, the UI explicitly reports that syncing is unavailable, retains device saves, and offers backups. A device save is never labeled as an account save.

## Verification

`node --test core/tests/worldbuilding/*.test.js` runs 21 checks covering prompt integrity, lossless backups, storage isolation, failures, conflicts, and in-flight edits. `applications/worldbuilding/tests/browser.mjs` checks the actual page in Chromium and WebKit at phone and desktop sizes, including reload, search, notes/flags, multiple systems, backup round-trip, local mode, and account isolation. CI also tests the migration twice against PostgreSQL and checks owner-only access, RPC identity, validation, idempotency, and version conflicts. Browser tests use synthetic sessions and local test storage only.

## Multiple notes

Free Notes now has individual titled pages, a title/body search, pinning, duplication, and a reversible archive. Desktop shows the list beside the editor. Phones show either the list or the selected note, with a back control and persistent New note action. Note selection is included in workspace history and can resume after reload. Individual notes download as Markdown without the questionnaire. Active notes appear in the collected encyclopedia; backups retain archived notes too.

Older free-notes text becomes a stable first page. Note text is stored once in the existing JSON document’s notes field, with title, pin/archive state, selection, timestamps, and exact text ranges in notePages. The data layer decodes these ranges for editing and preserves a readable plain-text copy for older clients. No new SQL migration is required.
