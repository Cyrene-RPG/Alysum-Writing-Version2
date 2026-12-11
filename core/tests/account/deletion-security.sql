-- Run with psql against a fresh disposable database.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create schema extensions;
create schema auth;
create table auth.users (
    id uuid primary key,
    email text,
    reauthentication_token text,
    reauthentication_sent_at timestamptz
);
create function auth.jwt() returns jsonb language sql stable as $$
    select current_setting('request.jwt.claims')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
    select (auth.jwt() ->> 'sub')::uuid
$$;
create table public.books (id text primary key, user_id uuid);
create table public.library (id text primary key, user_id uuid);
\ir ../../server/database/migrations/supabase-delete-account-code.sql
\ir ../../server/database/migrations/supabase-delete-account-code.sql

insert into auth.users values (
    '00000000-0000-0000-0000-000000000001', 'reader@example.test',
    encode(extensions.digest('reader@example.test12345678', 'sha224'), 'hex'), now()
);
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000001"}';
create function pg_temp.expect_denial() returns void language plpgsql as $$
begin
    perform public.delete_own_account();
    raise exception 'deletion unexpectedly succeeded';
exception when insufficient_privilege then
    return;
end;
$$;

set role authenticated;
select pg_temp.expect_denial();
do $$
begin
    for attempt in 1..5 loop
        assert not public.verify_delete_account_code('00000000');
    end loop;
    assert not public.verify_delete_account_code('12345678'), 'attempt limit';
end;
$$;
select pg_temp.expect_denial();

reset role;
-- Model a later email issuance even on clocks with millisecond precision.
update public.account_delete_code_attempts set updated_at = now() - interval '1 minute';
update auth.users set reauthentication_sent_at = clock_timestamp();
set role authenticated;
do $$
begin
    assert public.verify_delete_account_code('12345678'), 'fresh code';
    assert not public.verify_delete_account_code('12345678'), 'code reuse';
end;
$$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000002"}';
select pg_temp.expect_denial();
reset role;
update public.account_delete_code_attempts set verification_expires_at = now();
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000001"}';
set role authenticated;
select pg_temp.expect_denial();
reset role;
update auth.users set
    reauthentication_token = encode(extensions.digest('reader@example.test87654321', 'sha224'), 'hex'),
    reauthentication_sent_at = clock_timestamp();
set role authenticated;
do $$ begin assert public.verify_delete_account_code('87654321'); end $$;
select public.delete_own_account();
select pg_temp.expect_denial();
reset role;
do $$
begin
    assert not exists (select from auth.users), 'verified account deleted';
    assert not has_function_privilege('anon', 'public.delete_own_account()', 'execute');
    assert not has_table_privilege('authenticated', 'public.account_delete_code_attempts', 'update');
end;
$$;
