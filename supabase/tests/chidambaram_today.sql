-- Run in a development Supabase database after
-- 20261218100000_chidambaram_today.sql. All fixtures are rolled back.
begin;

insert into auth.users(id) values
  ('de180000-0000-4000-8000-000000000001'),
  ('de180000-0000-4000-8000-000000000002'),
  ('de180000-0000-4000-8000-000000000003');
insert into public.profiles(id, full_name) values
  ('de180000-0000-4000-8000-000000000001', 'News author fixture'),
  ('de180000-0000-4000-8000-000000000002', 'News moderator fixture'),
  ('de180000-0000-4000-8000-000000000003', 'News publisher fixture');
insert into public.user_roles(user_id, role_code) values
  ('de180000-0000-4000-8000-000000000002', 'moderator'),
  ('de180000-0000-4000-8000-000000000003', 'district_admin');

insert into public.news_articles
  (id, slug, title_ta, summary_ta, body_ta, category_id, source_name, author_id)
values
  ('de180000-0000-4000-8000-000000000010', 'news-security-fixture',
   'பாதுகாப்பு சோதனை செய்தி', 'பாதுகாப்பு சோதனைக்கான செய்தி விவரம்',
   'இந்த செய்தி பாதுகாப்பு மற்றும் ஆசிரியர் பணிச்சூழல் சோதனைக்காக உருவாக்கப்பட்ட நீளமான உரை ஆகும். '
     || 'இது வெளியிடப்படாத நிலையில் பொதுமக்களுக்கு தெரியக் கூடாது.',
   (select id from public.news_categories where slug = 'chidambaram-local-news'),
   'Test editorial desk', 'de180000-0000-4000-8000-000000000001');

set local role anon;
do $$
begin
  if exists (select 1 from public.news_articles where id = 'de180000-0000-4000-8000-000000000010') then
    raise exception 'Anonymous users must not read drafts';
  end if;
  begin
    perform 1 from public.news_article_revisions;
    raise exception 'Anonymous users must not read revisions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.news_audit_events;
    raise exception 'Anonymous users must not read editorial audit events';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', 'de180000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $$
begin
  if not exists (select 1 from public.news_articles where id = 'de180000-0000-4000-8000-000000000010') then
    raise exception 'Authors must read their own drafts';
  end if;
  begin
    update public.news_articles set status = 'published'
    where id = 'de180000-0000-4000-8000-000000000010';
    raise exception 'Authors must not directly publish drafts';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.news_audit_events(article_id, actor_id, action)
    values ('de180000-0000-4000-8000-000000000010', auth.uid(), 'published');
    raise exception 'Clients must not forge editorial audit events';
  exception when insufficient_privilege then null;
  end;
  perform public.news_submit_for_review('de180000-0000-4000-8000-000000000010');
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', 'de180000-0000-4000-8000-000000000002', true);
set local role authenticated;
do $$
begin
  perform public.news_editorial_action('de180000-0000-4000-8000-000000000010', 'approve');
  if (select status from public.news_articles where id = 'de180000-0000-4000-8000-000000000010') <> 'approved' then
    raise exception 'Moderator must be able to approve a submitted story';
  end if;
  begin
    perform public.news_editorial_action('de180000-0000-4000-8000-000000000010', 'publish');
    raise exception 'Moderator must not publish';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', 'de180000-0000-4000-8000-000000000003', true);
set local role authenticated;
do $$
begin
  perform public.news_editorial_action('de180000-0000-4000-8000-000000000010', 'publish');
  if not exists (
    select 1 from public.news_article_revisions
    where article_id = 'de180000-0000-4000-8000-000000000010'
  ) then raise exception 'Status transitions must preserve a revision'; end if;
  if not exists (
    select 1 from public.news_audit_events
    where article_id = 'de180000-0000-4000-8000-000000000010' and action = 'published'
  ) then raise exception 'Publishing must be audited'; end if;
end;
$$;
reset role;

set local role anon;
do $$
begin
  if not exists (
    select 1 from public.news_articles
    where id = 'de180000-0000-4000-8000-000000000010' and status = 'published'
  ) then raise exception 'Anonymous visitors must read published articles'; end if;
end;
$$;
reset role;

select set_config('request.jwt.claim.sub', 'de180000-0000-4000-8000-000000000003', true);
set local role authenticated;
select public.news_editorial_action(
  'de180000-0000-4000-8000-000000000010', 'retract', 'Correction: fixture withdrawn.'
);
reset role;

set local role anon;
do $$
begin
  if exists (select 1 from public.news_articles where id = 'de180000-0000-4000-8000-000000000010') then
    raise exception 'Retracted articles must no longer be publicly readable';
  end if;
end;
$$;
reset role;
rollback;
