-- Run in the Supabase SQL editor.
-- Verifies the 8-digit reauthentication code emailed for account deletion.
-- Does not expose codes to the browser. Clients cannot read this table.

begin;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.account_delete_code_attempts (
    user_id uuid primary key references auth.users (id) on delete cascade,
    attempts integer not null default 0,
    updated_at timestamptz not null default now()
);

alter table public.account_delete_code_attempts
    add column if not exists verified_session_id uuid,
    add column if not exists verification_expires_at timestamptz;

alter table public.account_delete_code_attempts enable row level security;

revoke all on table public.account_delete_code_attempts from public, anon, authenticated;

create or replace function public.verify_delete_account_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
    v_uid uuid := auth.uid();
    v_session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
    v_email text;
    v_stored text;
    v_sent_at timestamptz;
    v_attempts integer := 0;
    v_attempt_at timestamptz;
    v_hash_sha224 text;
    v_hash_sha256 text;
    v_hash_sha224_lower text;
    v_hash_sha256_lower text;
    v_ok boolean := false;
begin
    if v_uid is null or v_session is null then
        raise exception 'not signed in';
    end if;

    if p_code is null or p_code !~ '^\d{8}$' then
        return false;
    end if;

    select u.email, u.reauthentication_token, u.reauthentication_sent_at
    into v_email, v_stored, v_sent_at
    from auth.users as u
    where u.id = v_uid
    for update;

    if v_email is null or v_email = '' or v_stored is null or v_stored = '' or v_sent_at is null then
        return false;
    end if;

    if v_sent_at < clock_timestamp() - interval '10 minutes' then
        return false;
    end if;

    select a.attempts, a.updated_at
    into v_attempts, v_attempt_at
    from public.account_delete_code_attempts as a
    where a.user_id = v_uid;

    if v_attempt_at is not null and v_attempt_at < v_sent_at then
        v_attempts := 0;
    end if;

    v_attempts := coalesce(v_attempts, 0) + 1;

    insert into public.account_delete_code_attempts (user_id, attempts, updated_at)
    values (v_uid, v_attempts, clock_timestamp())
    on conflict (user_id) do update
    set attempts = excluded.attempts,
        updated_at = excluded.updated_at;

    if v_attempts > 5 then
        return false;
    end if;

    v_hash_sha224 := encode(extensions.digest(convert_to(v_email || p_code, 'UTF8'), 'sha224'), 'hex');
    v_hash_sha256 := encode(extensions.digest(convert_to(v_email || p_code, 'UTF8'), 'sha256'), 'hex');
    v_hash_sha224_lower := encode(extensions.digest(convert_to(lower(v_email) || p_code, 'UTF8'), 'sha224'), 'hex');
    v_hash_sha256_lower := encode(extensions.digest(convert_to(lower(v_email) || p_code, 'UTF8'), 'sha256'), 'hex');

    v_ok := v_stored in (v_hash_sha224, v_hash_sha256, v_hash_sha224_lower, v_hash_sha256_lower);

    if not v_ok then
        return false;
    end if;

    update auth.users
    set reauthentication_token = '',
        reauthentication_sent_at = null
    where id = v_uid;

    update public.account_delete_code_attempts
    set verified_session_id = v_session,
        verification_expires_at = clock_timestamp() + interval '5 minutes'
    where user_id = v_uid;
    return true;
end;
$$;

revoke all on function public.verify_delete_account_code(text) from public, anon;
grant execute on function public.verify_delete_account_code(text) to authenticated;

CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
  END IF;

  -- Lock in the same order as code verification, then consume its one-use grant.
  PERFORM 1 FROM auth.users WHERE id = v_uid FOR UPDATE;
  DELETE FROM public.account_delete_code_attempts
  WHERE user_id = v_uid
    AND verified_session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
    AND verification_expires_at > clock_timestamp();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verify a fresh account deletion code in this session.' USING ERRCODE = '42501';
  END IF;

  -- Catalog first: FKs should cascade, but a listing with a wrong user_id still
  -- dies when the manuscript owner's account is removed.
  DELETE FROM public.library
  WHERE user_id = v_uid
     OR id IN (SELECT id FROM public.books WHERE user_id = v_uid);

  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;
commit;
