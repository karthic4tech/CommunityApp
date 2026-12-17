-- YouTube-only first release of the News Videos module. No video files are stored.
begin;

create table public.news_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 240),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (description is null or char_length(description) <= 5000),
  category_id uuid references public.news_categories(id) on delete set null,
  news_id uuid references public.news_articles(id) on delete set null,
  video_provider text not null default 'youtube'
    check (video_provider in ('youtube')),
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  video_url text not null,
  thumbnail_url text,
  is_featured boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint news_videos_provider_video_id_unique unique (video_provider, video_id),
  constraint news_videos_canonical_youtube_url check (
    video_url = 'https://www.youtube.com/watch?v=' || video_id
  ),
  constraint news_videos_thumbnail_https check (
    thumbnail_url is null or (
      thumbnail_url ~ '^https://'
      and thumbnail_url ~ '^https://(i[.]ytimg[.]com|img[.]youtube[.]com)/'
    )
  )
);

create index ix_news_videos_publication
  on public.news_videos(published_at desc, id)
  where status = 'published';
create index ix_news_videos_category_publication
  on public.news_videos(category_id, published_at desc, id)
  where status = 'published';
create index ix_news_videos_featured
  on public.news_videos(is_featured, published_at desc, id)
  where status = 'published' and is_featured;
create index ix_news_videos_admin
  on public.news_videos(status, updated_at desc);

create trigger news_videos_touch_updated_at
  before update on public.news_videos
  for each row execute function public.news_touch_updated_at();

alter table public.news_videos enable row level security;
revoke all on public.news_videos from anon, authenticated;
grant select on public.news_videos to anon, authenticated;
grant insert, update on public.news_videos to authenticated;

create policy news_videos_public_read
  on public.news_videos for select to anon
  using (
    status = 'published'
    and published_at is not null
    and published_at <= now()
    and (category_id is null or exists (
      select 1 from public.news_categories c
      where c.id = category_id and c.is_active
    ))
  );

create policy news_videos_authenticated_read
  on public.news_videos for select to authenticated
  using (
    (
      status = 'published'
      and published_at is not null
      and published_at <= now()
      and (category_id is null or exists (
        select 1 from public.news_categories c
        where c.id = category_id and c.is_active
      ))
    )
    or public.has_role('moderator')
    or public.has_role('district_admin')
    or public.has_role('super_admin')
  );

create policy news_videos_editor_insert
  on public.news_videos for insert to authenticated
  with check (
    (select auth.uid()) is not null
    and created_by = (select auth.uid())
    and (
      public.has_role('moderator')
      or public.has_role('district_admin')
      or public.has_role('super_admin')
    )
  );

create policy news_videos_editor_update
  on public.news_videos for update to authenticated
  using (
    public.has_role('moderator')
    or public.has_role('district_admin')
    or public.has_role('super_admin')
  )
  with check (
    public.has_role('moderator')
    or public.has_role('district_admin')
    or public.has_role('super_admin')
  );

commit;
