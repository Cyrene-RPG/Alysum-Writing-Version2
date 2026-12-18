-- READ ONLY: diagnose rejected Studio saves before changing any access policy.
-- Returns schema/policy metadata, not manuscript contents or authentication tokens.
SELECT policyname, permissive, roles, cmd, qual AS using_expression,
       with_check AS check_expression
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'books'
ORDER BY cmd, policyname;

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'books'
  AND column_name IN ('id', 'user_id', 'created', 'updated')
ORDER BY ordinal_position;

SELECT grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = 'books'
  AND grantee IN ('anon', 'authenticated')
ORDER BY grantee, privilege_type;

SELECT trigger_name, event_manipulation, action_timing, action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'public' AND event_object_table = 'books'
ORDER BY trigger_name, event_manipulation;
