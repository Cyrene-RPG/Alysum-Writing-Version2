begin;
alter table public.resource_posts drop constraint if exists resource_posts_body_check;
alter table public.resource_posts add constraint resource_posts_body_check check (char_length(body) between 1 and 200000);
commit;
