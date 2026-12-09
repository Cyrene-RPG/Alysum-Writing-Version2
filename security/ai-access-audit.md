# AI protection: database verification

Cloudflare middleware denies recognized AI user agents before moderation lookup. robots.txt denies them sitewide. This is not identity verification; spoofed browsers may retrieve deliberately public content.

## Direct database bypass
The repository migration supabase-library-public-reading.sql grants anon and authenticated EXECUTE on get_published_book(text), returning published book JSON with chapter bodies. It filters scheduled chapter IDs and moderation visibility. The earlier AI-protection migration grants authenticated SELECT on raw library rows. Direct Supabase REST calls do not traverse Cloudflare Pages. Do not revoke these grants blindly: logged-out reading, publishing and other features depend on them. Follow-up: move public body retrieval behind a server endpoint, preserve catalog and link sharing, enforce publication and purchase checks, add distributed rate limiting, then restrict raw grants. Public text remains copyable. No SQL migration is applied here.

## Read-only live audit
Run these configuration-only queries in Supabase SQL Editor; they do not return manuscript text.

```sql
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public'
and (tablename in ('books','library','book_editors','collab_memberships') or tablename like '%beta%' or tablename like '%purchase_pass%' or tablename like '%author_access%')
order by tablename,policyname;

select c.relname,c.relrowsecurity,
has_table_privilege('anon',c.oid,'SELECT') as anon_select,
has_table_privilege('authenticated',c.oid,'SELECT') as authenticated_select
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p','v')
and (c.relname in ('books','library','library_catalog') or c.relname like '%beta%' or c.relname like '%purchase_pass%' or c.relname like '%author_access%');

select p.proname,pg_get_function_identity_arguments(p.oid) as arguments,p.prosecdef,
has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
and (p.proname like '%book%' or p.proname like '%beta%' or p.proname like '%author_access%' or p.proname like '%purchase_pass%');
```

Use synthetic test books to verify logged-out, unrelated signed-in, owner, collaborator and buyer access for published, scheduled, hidden, locked and unpublished chapters. Verify known crawler 403 responses on pretty and file routes, robots.txt availability, normal readers, and preview host protection. Configure edge rate limits only after direct body reads move behind that edge; do not disrupt legitimate users or shared IPs.
