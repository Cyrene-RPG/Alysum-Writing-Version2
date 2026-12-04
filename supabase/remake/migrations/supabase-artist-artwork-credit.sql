-- Apply after supabase-artist-showcase.sql.
begin;
alter table public.artist_artworks add column if not exists art_source text;
alter table public.artist_artworks drop constraint if exists artist_artwork_source_check;
alter table public.artist_artworks add constraint artist_artwork_source_check check (
  art_source is null or art_source = 'own' or
  (art_source in ('commission','gift','trade','other') and length(trim(artist_credit)) > 0)
);

create or replace function public.artist_save_credited_image_details(piece text, tags text[],
  caption_text text, credit text, category_name text, position_num integer, source_name text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.artist_artworks set art_source=source_name, artist_credit=left(trim(credit),200)
    where owner_id=auth.uid() and id=piece;
  perform public.artist_save_image_details(piece,tags,caption_text,trim(credit),category_name,position_num);
end;
$$;
revoke all on function public.artist_save_credited_image_details(text,text[],text,text,text,integer,text) from public;
grant execute on function public.artist_save_credited_image_details(text,text[],text,text,text,integer,text) to authenticated;
commit;
