-- Apply before enabling direct messaging in production.
create table if not exists public.alysum_direct_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 4000),
 created_at timestamptz not null default now(),
 check (sender_id <> recipient_id)
);
alter table public.alysum_direct_messages enable row level security;
revoke all on public.alysum_direct_messages from anon, authenticated;
grant select on public.alysum_direct_messages to authenticated;
grant insert (sender_id,recipient_id,body) on public.alysum_direct_messages to authenticated;
create policy "Participants read messages" on public.alysum_direct_messages for select to authenticated using (auth.uid()=sender_id or auth.uid()=recipient_id);
create policy "Sender creates messages" on public.alysum_direct_messages for insert to authenticated with check (auth.uid()=sender_id and recipient_id<>auth.uid());
create index if not exists direct_messages_sender_idx on public.alysum_direct_messages(sender_id,created_at desc);
create index if not exists direct_messages_recipient_idx on public.alysum_direct_messages(recipient_id,created_at desc);
