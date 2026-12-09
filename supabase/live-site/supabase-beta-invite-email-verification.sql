-- Optional legacy Beta Rooms migration. Existing accepted shares and open invitations stay intact.
BEGIN;
CREATE OR REPLACE FUNCTION public.accept_manuscript_invite(p_token text)
RETURNS public.manuscript_shares
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.manuscript_shares;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_token IS NULL OR length(trim(p_token)) < 8 THEN
    RAISE EXCEPTION 'invalid_token';
  END IF;

  SELECT * INTO v_row
  FROM public.manuscript_shares
  WHERE invite_token = trim(p_token)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  IF v_row.status = 'revoked' THEN
    RAISE EXCEPTION 'invite_revoked';
  END IF;

  -- Invite links keep working after acceptance (and for author preview).
  IF v_row.status = 'active' THEN
    IF v_row.author_id = v_uid OR v_row.reader_id = v_uid THEN
      IF v_row.expires_at IS NOT NULL AND v_row.expires_at < now() THEN
        RAISE EXCEPTION 'invite_expired';
      END IF;
      RETURN v_row;
    END IF;
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  IF v_row.status = 'expired' THEN
    RAISE EXCEPTION 'invite_expired';
  END IF;

  IF v_row.status <> 'pending' THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  -- Author can open a pending invite to preview the waiting room.
  IF v_row.author_id = v_uid THEN
    RETURN v_row;
  END IF;

  IF v_row.expires_at IS NOT NULL AND v_row.expires_at < now() THEN
    UPDATE public.manuscript_shares SET status = 'expired' WHERE id = v_row.id;
    RAISE EXCEPTION 'invite_expired';
  END IF;

  -- A named invite is only redeemable by its intended verified email account.
  IF nullif(btrim(v_row.invited_email),'') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id=v_uid AND u.email_confirmed_at IS NOT NULL
      AND lower(btrim(u.email))=lower(btrim(v_row.invited_email))
  ) THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  UPDATE public.manuscript_shares
  SET
    reader_id = v_uid,
    status = 'active',
    accepted_at = now(),
    expires_at = NULL
  WHERE id = v_row.id
  RETURNING * INTO v_row;

  INSERT INTO public.beta_audit_log (table_name, row_id, actor_id, action, payload)
  VALUES (
    'manuscript_shares',
    v_row.id::text,
    v_uid,
    'invite_accepted',
    jsonb_build_object('book_id', v_row.book_id)
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_manuscript_invite(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accept_manuscript_invite(text) TO authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
