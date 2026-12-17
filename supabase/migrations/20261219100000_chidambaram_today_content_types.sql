-- Additive expansion of Chidambaram Today content and media.
-- Apply only after 20261218100000_chidambaram_today.sql.
begin;

alter table public.news_articles
  add column if not exists content_type text not null default 'manual',
  add column if not exists source_published_at timestamptz,
  add column if not exists public_byline text not null default 'Chidambaram Today Editorial Desk',
  add column if not exists published_by uuid references public.profiles(id) on delete set null,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists is_breaking boolean not null default false,
  add column if not exists tags text[] not null default '{}';

alter table public.news_articles alter column body_ta drop not null;
alter table public.news_articles drop constraint if exists news_articles_source_url_check;
alter table public.news_articles
  add constraint news_articles_content_type_check check (content_type in ('manual','external','hybrid')),
  add constraint news_articles_source_url_http_check
    check (source_url is null or source_url ~ '^https?://[^[:space:]]+$'),
  add constraint news_articles_content_requirements_check check (
    (content_type = 'manual' and body_ta is not null and char_length(trim(body_ta)) >= 20)
    or (content_type = 'hybrid' and body_ta is not null and char_length(trim(body_ta)) >= 20
      and source_url is not null)
    or (content_type = 'external' and source_url is not null)
  ),
  add constraint news_articles_byline_check check (char_length(trim(public_byline)) between 2 and 120),
  add constraint news_articles_tags_check check (cardinality(tags) <= 20);

grant select (content_type, source_published_at, public_byline, is_breaking, tags)
  on public.news_articles to anon;
grant insert (content_type, source_published_at, public_byline, tags)
  on public.news_articles to authenticated;
grant update (content_type, source_published_at, public_byline, tags)
  on public.news_articles to authenticated;

create index if not exists ix_news_articles_content_type
  on public.news_articles(content_type, published_at desc) where status = 'published';

create table if not exists public.news_media (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.news_articles(id) on delete cascade,
  media_type text not null check (media_type in ('image','video')),
  storage_path text,
  external_url text,
  title text not null default '',
  caption text not null default '',
  alt_text text not null default '',
  credit text not null default '',
  rights_status text not null default 'permission_pending'
    check (rights_status in ('owned','licensed','public_domain','permission_pending','restricted')),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  check ((storage_path is not null) <> (external_url is not null)),
  check (external_url is null or external_url ~ '^https://[^[:space:]]+$'),
  check (media_type <> 'video' or external_url is null
    or external_url ~ '^https://(www[.]youtube[.]com/embed/|www[.]youtube-nocookie[.]com/embed/)[A-Za-z0-9_-]{6,}$'),
  check (media_type <> 'image' or char_length(trim(alt_text)) between 3 and 300)
);
create index if not exists ix_news_media_article_order on public.news_media(article_id, sort_order, created_at);

alter table public.news_media enable row level security;
revoke all on public.news_media from anon, authenticated;
grant select on public.news_media to anon, authenticated;
grant insert, update, delete on public.news_media to authenticated;

create policy news_media_public_read on public.news_media
  for select to anon, authenticated using (
    rights_status in ('owned','licensed','public_domain')
    and exists (
      select 1 from public.news_articles a
      join public.news_categories c on c.id = a.category_id
      where a.id = article_id and a.status = 'published'
        and a.published_at <= now() and c.is_active
    )
  );
create policy news_media_editor_read on public.news_media
  for select to authenticated using (
    exists (select 1 from public.news_articles a where a.id = article_id
      and (a.author_id = (select auth.uid()) or public.has_role('moderator')
        or public.has_role('district_admin') or public.has_role('super_admin')))
  );
create policy news_media_author_manage on public.news_media
  for all to authenticated using (
    exists (select 1 from public.news_articles a where a.id = article_id
      and a.author_id = (select auth.uid()) and a.status = 'draft')
  ) with check (
    exists (select 1 from public.news_articles a where a.id = article_id
      and a.author_id = (select auth.uid()) and a.status = 'draft')
  );
create policy news_media_editor_manage on public.news_media
  for all to authenticated using (
    public.has_role('moderator') or public.has_role('district_admin') or public.has_role('super_admin')
  ) with check (
    public.has_role('moderator') or public.has_role('district_admin') or public.has_role('super_admin')
  );

-- Capture the authenticated actor on each ordinary edit. Workflow RPCs continue
-- to own review/publish state transitions and retain their transaction boundary.
create or replace function public.news_record_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := (select auth.uid());
  if new.status = 'published' and old.status is distinct from 'published' then
    new.published_by := (select auth.uid());
  end if;
  return new;
end $$;
revoke all on function public.news_record_updated_by() from public, anon, authenticated;
drop trigger if exists news_record_updated_by on public.news_articles;
create trigger news_record_updated_by before update on public.news_articles
  for each row execute function public.news_record_updated_by();

commit;
