-- Apply after the artist foundation, shop and character-folder migrations.
begin;

alter table public.artist_character_folders add column if not exists cover_character_id text;
grant update (cover_character_id) on public.artist_character_folders to authenticated;
alter table public.users add column if not exists artist_showcase jsonb not null default '{}';
alter table public.artist_artworks
  add column if not exists artist_credit text not null default '',
  add column if not exists category text not null default 'finished',
  add column if not exists gallery_position integer not null default 0;

create table if not exists public.artist_artwork_tags (
  owner_id uuid not null,
  artwork_id text not null,
  character_id text not null,
  primary key (owner_id, artwork_id, character_id),
  foreign key (owner_id, artwork_id) references public.artist_artworks(owner_id,id) on delete cascade,
  foreign key (owner_id, character_id) references public.artist_characters(owner_id,id) on delete cascade
);
create index if not exists artist_tags_character_idx on public.artist_artwork_tags(owner_id,character_id);
alter table public.artist_artwork_tags enable row level security;
drop policy if exists artist_tags_owner on public.artist_artwork_tags;
create policy artist_tags_owner on public.artist_artwork_tags for all to authenticated
using (owner_id=auth.uid()) with check (owner_id=auth.uid());
drop policy if exists artist_tags_public on public.artist_artwork_tags;
create policy artist_tags_public on public.artist_artwork_tags for select using (
  exists (select 1 from public.artist_characters c where c.owner_id=artist_artwork_tags.owner_id and c.id=artist_artwork_tags.character_id and c.visibility='public')
  and exists (select 1 from public.artist_artworks a where a.owner_id=artist_artwork_tags.owner_id and a.id=artist_artwork_tags.artwork_id and a.visibility='public' and a.protection_declared is not null)
);
grant select on public.artist_artwork_tags to anon, authenticated;
grant insert, delete on public.artist_artwork_tags to authenticated;

-- The designer credit follows the character independently of its current owner.
create or replace function public.artist_keep_creator() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.creator_id is distinct from old.creator_id then
    raise exception 'The original designer credit is permanent.';
  end if;
  return new;
end;
$$;
drop trigger if exists artist_keep_creator on public.artist_characters;
create trigger artist_keep_creator before update of creator_id on public.artist_characters
  for each row execute function public.artist_keep_creator();

-- Preserve shared pieces when their original character is removed.
alter table public.artist_artworks drop constraint if exists artist_artworks_owner_id_character_id_fkey;
alter table public.artist_artworks add constraint artist_artworks_owner_id_character_id_fkey
  foreign key (owner_id, character_id) references public.artist_characters(owner_id,id)
  on delete set null (character_id);

create or replace function public.artist_character_images(artist uuid, character_key text)
returns setof public.artist_artworks language sql stable security invoker set search_path = '' as $$
  select a.* from public.artist_artworks a where a.owner_id=artist and
    (a.character_id=character_key or exists (
      select 1 from public.artist_artwork_tags t where t.owner_id=a.owner_id
      and t.artwork_id=a.id and t.character_id=character_key
    ));
$$;
grant execute on function public.artist_character_images(uuid,text) to anon,authenticated;

-- Save tags and shared image details together, including an empty tag selection.
create or replace function public.artist_save_image_details(piece text, tags text[], caption_text text,
  credit text, category_name text, position_num integer)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.artist_artworks set caption=left(caption_text,2000), artist_credit=left(credit,200),
    category=category_name, gallery_position=position_num, updated_at=now()
    where owner_id=auth.uid() and id=piece;
  if not found then raise exception 'Image no longer available.'; end if;
  delete from public.artist_artwork_tags where owner_id=auth.uid() and artwork_id=piece;
  insert into public.artist_artwork_tags(owner_id,artwork_id,character_id)
    select distinct auth.uid(),piece,t from unnest(tags) as t;
end;
$$;
revoke all on function public.artist_save_image_details(text,text[],text,text,text,integer) from public;
grant execute on function public.artist_save_image_details(text,text[],text,text,text,integer) to authenticated;
commit;
