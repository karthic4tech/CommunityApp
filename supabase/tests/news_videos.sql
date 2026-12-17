-- Run in a development Supabase database after 20261222100000_news_videos.sql.
-- All fixtures are rolled back.
begin;

insert into auth.users(id) values
  ('de220000-0000-4000-8000-000000000001'),
  ('de220000-0000-4000-8000-000000000002'),
  ('de220000-0000-4000-8000-000000000003');
insert into public.profiles(id, full_name) values
  ('de220000-0000-4000-8000-000000000001', 'Video admin fixture'),
  ('de220000-0000-4000-8000-000000000002', 'Video member fixture'),
  ('de220000-0000-4000-8000-000000000003', 'Video other admin fixture');
insert into public.user_roles(user_id, role_code) values
  ('de220000-0000-4000-8000-000000000001', 'district_admin');

insert into public.news_videos
  (id, title, slug, description, category_id, video_id, video_url, status, published_at, created_by)
values
  ('de220000-0000-4000-8000-000000000010', 'Public test video', 'public-test-video-de220000',
   'Public video security test.', (select id from public.news_categories where slug='chidambaram-local-news'),
   'abcdefghijk', 'https://www.youtube.com/watch?v=abcdefghijk', 'published', now() - interval '1 minute',
   'de220000-0000-4000-8000-000000000001'),
  ('de220000-0000-4000-8000-000000000011', 'Draft test video', 'draft-test-video-de220000',
   null, null, 'lmnopqrstuv', 'https://www.youtube.com/watch?v=lmnopqrstuv', 'draft', null,
   'de220000-0000-4000-8000-000000000001'),
  ('de220000-0000-4000-8000-000000000012', 'Scheduled test video', 'scheduled-test-video-de220000',
   null, null, 'wxyzABCDEFG', 'https://www.youtube.com/watch?v=wxyzABCDEFG', 'published', now() + interval '1 day',
   'de220000-0000-4000-8000-000000000001'),
  ('de220000-0000-4000-8000-000000000013', 'Archived test video', 'archived-test-video-de220000',
   null, null, 'HIJKLMNOPQR', 'https://www.youtube.com/watch?v=HIJKLMNOPQR', 'archived', null,
   'de220000-0000-4000-8000-000000000001');

set local role anon;
do $$
begin
  if (select count(*) from public.news_videos) <> 1 then
    raise exception 'Anonymous users must only see due published videos';
  end if;
  if exists (select 1 from public.news_videos where id <> 'de220000-0000-4000-8000-000000000010') then
    raise exception 'Draft, archived, and future scheduled videos must not be public';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', 'de220000-0000-4000-8000-000000000002', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.news_videos) <> 1 then
    raise exception 'Authenticated non-admin access must match public visibility';
  end if;
  update public.news_videos set status='published'
  where id='de220000-0000-4000-8000-000000000011';
  if exists (select 1 from public.news_videos
    where id='de220000-0000-4000-8000-000000000011' and status='published') then
    raise exception 'Non-admin users must not publish videos';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', 'de220000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.news_videos) <> 4 then
    raise exception 'Authorized editors must manage all statuses';
  end if;
  update public.news_videos set status='published', published_at=now()
    where id='de220000-0000-4000-8000-000000000011';
  if not exists (
    select 1 from public.news_videos
    where id='de220000-0000-4000-8000-000000000011' and status='published'
  ) then raise exception 'Authorized editors must be able to publish videos'; end if;

  begin
    insert into public.news_videos
      (title,slug,video_id,video_url,created_by)
    values
      ('Duplicate video','duplicate-video-de220000','abcdefghijk',
       'https://www.youtube.com/watch?v=abcdefghijk',auth.uid());
    raise exception 'Duplicate provider/video IDs must be rejected';
  exception when unique_violation then null;
  end;

  begin
    insert into public.news_videos
      (title,slug,video_id,video_url,created_by)
    values
      ('Invalid provider video','invalid-video-de220000','not-valid',
       'https://www.youtube.com/watch?v=not-valid',auth.uid());
    raise exception 'Malformed YouTube IDs must be rejected';
  exception when check_violation then null;
  end;
end $$;
reset role;
rollback;
