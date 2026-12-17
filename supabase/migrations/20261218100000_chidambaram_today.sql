-- Chidambaram Today: isolated editorial data model.
-- Authors are authenticated users; existing moderators review; existing
-- district/super administrators publish. No existing role or feature is changed.
begin;

create table if not exists public.news_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ta text not null check (char_length(trim(name_ta)) between 1 and 120),
  name_en text not null check (char_length(trim(name_en)) between 1 and 120),
  description_ta text not null default '',
  description_en text not null default '',
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.news_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_ta text not null check (char_length(trim(title_ta)) between 3 and 240),
  title_en text,
  summary_ta text not null check (char_length(trim(summary_ta)) between 10 and 600),
  summary_en text,
  -- Plain text/Markdown only. Clients render text, never trusted HTML.
  body_ta text not null check (char_length(trim(body_ta)) between 20 and 100000),
  body_en text,
  category_id uuid not null references public.news_categories(id) on delete restrict,
  featured_image_path text,
  author_id uuid not null references public.profiles(id) on delete restrict default auth.uid(),
  status text not null default 'draft'
    check (status in ('draft','in_review','approved','published','retracted','archived')),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  source_name text not null check (char_length(trim(source_name)) between 2 and 160),
  source_url text check (source_url is null or source_url ~ '^https://'),
  is_featured boolean not null default false,
  is_sponsored boolean not null default false,
  correction_notice text,
  seo_title text check (seo_title is null or char_length(seo_title) <= 180),
  seo_description text check (seo_description is null or char_length(seo_description) <= 300),
  check ((status = 'published' and published_at is not null) or status <> 'published'),
  check (status not in ('published','approved') or reviewed_by is not null),
  check (correction_notice is null or char_length(trim(correction_notice)) between 5 and 1000)
);

create table if not exists public.news_article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.news_articles(id) on delete cascade,
  revision_number integer not null check (revision_number > 0),
  edited_by uuid not null references public.profiles(id) on delete restrict,
  change_summary text not null check (char_length(trim(change_summary)) between 2 and 500),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default now(),
  unique(article_id, revision_number)
);

create table if not exists public.news_slug_redirects (
  old_slug text primary key check (old_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  article_id uuid not null references public.news_articles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (old_slug <> '')
);

create table if not exists public.news_audit_events (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.news_articles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('created','submitted','approved','published','retracted','archived','corrected','slug_changed','updated')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists ix_news_articles_public_feed on public.news_articles(published_at desc, id) where status = 'published';
create index if not exists ix_news_articles_category_feed on public.news_articles(category_id, published_at desc, id) where status = 'published';
create index if not exists ix_news_articles_editor_queue on public.news_articles(status, updated_at desc);
create index if not exists ix_news_articles_author on public.news_articles(author_id, updated_at desc);
create index if not exists ix_news_revisions_article on public.news_article_revisions(article_id, revision_number desc);
create index if not exists ix_news_audit_article on public.news_audit_events(article_id, created_at desc);

alter table public.news_categories enable row level security;
alter table public.news_articles enable row level security;
alter table public.news_article_revisions enable row level security;
alter table public.news_slug_redirects enable row level security;
alter table public.news_audit_events enable row level security;

revoke all on public.news_categories, public.news_articles, public.news_article_revisions,
  public.news_slug_redirects, public.news_audit_events from anon, authenticated;

grant select on public.news_categories to anon, authenticated;
grant insert, update, delete on public.news_categories to authenticated;
grant select (id, slug, title_ta, title_en, summary_ta, summary_en, body_ta, body_en,
  category_id, featured_image_path, status, published_at, updated_at, created_at,
  source_name, source_url, is_featured, is_sponsored, correction_notice, seo_title, seo_description)
  on public.news_articles to anon;
grant select on public.news_articles to authenticated;
grant insert (slug, title_ta, title_en, summary_ta, summary_en, body_ta, body_en,
  category_id, featured_image_path, source_name, source_url, seo_title, seo_description)
  on public.news_articles to authenticated;
grant update (slug, title_ta, title_en, summary_ta, summary_en, body_ta, body_en,
  category_id, featured_image_path, source_name, source_url, is_featured, is_sponsored,
  correction_notice, seo_title, seo_description)
  on public.news_articles to authenticated;
grant select on public.news_article_revisions to authenticated;
grant select on public.news_audit_events to authenticated;
grant select on public.news_slug_redirects to anon, authenticated;

create policy news_categories_public_read on public.news_categories
  for select to anon, authenticated using (is_active);
create policy news_categories_admin_read_inactive on public.news_categories
  for select to authenticated using (public.is_admin());
create policy news_categories_admin_manage on public.news_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Do not call is_admin() or has_role() from an anonymous policy.
create policy news_articles_public_read on public.news_articles
  for select to anon using (
    status = 'published' and published_at <= now()
    and exists (select 1 from public.news_categories c where c.id = category_id and c.is_active)
  );
create policy news_articles_authenticated_read on public.news_articles
  for select to authenticated using (
    (status = 'published' and published_at <= now()
      and exists (select 1 from public.news_categories c where c.id = category_id and c.is_active))
    or author_id = (select auth.uid())
    or public.has_role('moderator')
    or public.has_role('district_admin')
    or public.has_role('super_admin')
  );
create policy news_articles_author_insert on public.news_articles
  for insert to authenticated with check (
    author_id = (select auth.uid()) and status = 'draft'
    and reviewed_by is null and reviewed_at is null and published_at is null
    and not is_featured and not is_sponsored
  );
create policy news_articles_author_edit_draft on public.news_articles
  for update to authenticated using (author_id = (select auth.uid()) and status = 'draft')
  with check (author_id = (select auth.uid()) and status = 'draft');
create policy news_articles_editor_update on public.news_articles
  for update to authenticated using (public.has_role('moderator') or public.has_role('district_admin') or public.has_role('super_admin'))
  with check (public.has_role('moderator') or public.has_role('district_admin') or public.has_role('super_admin'));

create policy news_revisions_read on public.news_article_revisions
  for select to authenticated using (
    exists (select 1 from public.news_articles a where a.id = article_id
      and (a.author_id = (select auth.uid()) or public.has_role('moderator')
        or public.has_role('district_admin') or public.has_role('super_admin')))
);
create policy news_redirects_public_read on public.news_slug_redirects
  for select to anon, authenticated using (
    exists (select 1 from public.news_articles a join public.news_categories c on c.id = a.category_id
      where a.id = article_id and a.status = 'published' and a.published_at <= now() and c.is_active)
  );
create policy news_redirects_admin_manage on public.news_slug_redirects
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy news_audit_read on public.news_audit_events
  for select to authenticated using (
    exists (select 1 from public.news_articles a where a.id = article_id
      and (a.author_id = (select auth.uid()) or public.has_role('moderator')
        or public.has_role('district_admin') or public.has_role('super_admin')))
  );
create or replace function public.news_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.news_touch_updated_at() from public, anon, authenticated;
drop trigger if exists news_touch_updated_at on public.news_articles;
create trigger news_touch_updated_at before update on public.news_articles
  for each row execute function public.news_touch_updated_at();

create or replace function public.news_capture_revision_and_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  next_revision integer;
  action_name text;
begin
  if tg_op = 'INSERT' then
    insert into public.news_audit_events(article_id, actor_id, action)
    values(new.id, (select auth.uid()), 'created');
    return new;
  end if;

  if new.slug is distinct from old.slug then
    if old.status = 'published' and not public.is_admin() then
      raise exception 'Published article URLs may only be changed by an administrator' using errcode = '42501';
    end if;
    insert into public.news_slug_redirects(old_slug, article_id)
      values(old.slug, old.id) on conflict(old_slug) do nothing;
  end if;
  if not (public.has_role('moderator') or public.has_role('district_admin') or public.has_role('super_admin'))
      and (new.is_featured is distinct from old.is_featured or new.is_sponsored is distinct from old.is_sponsored) then
    raise exception 'Only editorial staff may set featured or sponsored status' using errcode = '42501';
  end if;

  if (new.slug is distinct from old.slug
      or new.status is distinct from old.status or new.title_ta is distinct from old.title_ta
      or new.title_en is distinct from old.title_en or new.summary_ta is distinct from old.summary_ta
      or new.summary_en is distinct from old.summary_en or new.body_ta is distinct from old.body_ta
      or new.body_en is distinct from old.body_en or new.category_id is distinct from old.category_id
      or new.source_name is distinct from old.source_name or new.source_url is distinct from old.source_url
      or new.featured_image_path is distinct from old.featured_image_path
      or new.is_featured is distinct from old.is_featured or new.is_sponsored is distinct from old.is_sponsored
      or new.correction_notice is distinct from old.correction_notice
      or new.seo_title is distinct from old.seo_title or new.seo_description is distinct from old.seo_description) then
    select coalesce(max(revision_number), 0) + 1 into next_revision
      from public.news_article_revisions where article_id = old.id;
    insert into public.news_article_revisions(article_id, revision_number, edited_by, change_summary, snapshot)
    values(old.id, next_revision, coalesce((select auth.uid()), old.author_id),
      coalesce(nullif(trim(new.correction_notice), ''), 'Editorial content or publication state updated'),
      jsonb_build_object('slug',old.slug,'title_ta',old.title_ta,'title_en',old.title_en,
        'summary_ta',old.summary_ta,'summary_en',old.summary_en,'body_ta',old.body_ta,
        'body_en',old.body_en,'category_id',old.category_id,'featured_image_path',old.featured_image_path,
        'status',old.status,'published_at',old.published_at,'source_name',old.source_name,
        'source_url',old.source_url,'is_featured',old.is_featured,'is_sponsored',old.is_sponsored,
        'correction_notice',old.correction_notice,'seo_title',old.seo_title,'seo_description',old.seo_description));
  end if;
  action_name := case
    when new.status = 'in_review' and old.status is distinct from new.status then 'submitted'
    when new.status = 'approved' and old.status is distinct from new.status then 'approved'
    when new.status = 'published' and old.status is distinct from new.status then 'published'
    when new.status = 'retracted' and old.status is distinct from new.status then 'retracted'
    when new.status = 'archived' and old.status is distinct from new.status then 'archived'
    when new.slug is distinct from old.slug then 'slug_changed'
    when new.correction_notice is distinct from old.correction_notice then 'corrected'
    else 'updated' end;
  if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
    insert into public.news_audit_events(article_id, actor_id, action)
      values(old.id, coalesce((select auth.uid()), old.author_id), action_name);
  end if;
  return new;
end $$;
revoke all on function public.news_capture_revision_and_audit() from public, anon, authenticated;
drop trigger if exists news_capture_revision_and_audit on public.news_articles;
create trigger news_capture_revision_and_audit after insert or update on public.news_articles
  for each row execute function public.news_capture_revision_and_audit();

create or replace function public.news_submit_for_review(_article_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not exists (select 1 from public.news_articles where id=_article_id and author_id=(select auth.uid()) and status='draft') then
    raise exception 'Draft not found or not editable' using errcode = '42501';
  end if;
  update public.news_articles set status = 'in_review'
  where id = _article_id and author_id = (select auth.uid()) and status = 'draft';
  if not found then raise exception 'Draft not found or not editable' using errcode = '42501'; end if;
  return _article_id;
end $$;

create or replace function public.news_editorial_action(_article_id uuid, _action text, _correction text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare current_status text;
begin
  if not (public.has_role('moderator') or public.has_role('district_admin') or public.has_role('super_admin')) then
    raise exception 'Editorial access required' using errcode = '42501';
  end if;
  select status into current_status from public.news_articles where id = _article_id for update;
  if not found then raise exception 'Article not found'; end if;
  if _action = 'approve' then
    update public.news_articles set status='approved', reviewed_by=(select auth.uid()), reviewed_at=now(), published_at=null
      where id=_article_id and current_status='in_review';
  elsif _action = 'publish' then
    if not (public.has_role('district_admin') or public.has_role('super_admin')) then
      raise exception 'Publisher access required' using errcode = '42501';
    end if;
    update public.news_articles set status='published', reviewed_by=(select auth.uid()), reviewed_at=now(), published_at=coalesce(published_at,now())
      where id=_article_id and current_status='approved';
  elsif _action = 'retract' then
    if nullif(trim(_correction), '') is null or char_length(trim(_correction)) < 5 then
      raise exception 'A retraction notice is required';
    end if;
    if not (public.has_role('district_admin') or public.has_role('super_admin')) then
      raise exception 'Publisher access required' using errcode = '42501';
    end if;
    update public.news_articles set status='retracted', correction_notice=nullif(trim(_correction),'')
      where id=_article_id and current_status='published';
  elsif _action = 'request_changes' then
    if nullif(trim(_correction), '') is null or char_length(trim(_correction)) < 5 then
      raise exception 'A change request note is required';
    end if;
    update public.news_articles set status='draft', reviewed_by=(select auth.uid()), reviewed_at=now(), correction_notice=nullif(trim(_correction),'')
      where id=_article_id and current_status='in_review';
  else
    raise exception 'Unsupported editorial action';
  end if;
  if not found then raise exception 'Invalid editorial state transition'; end if;
  return _article_id;
end $$;

revoke all on function public.news_submit_for_review(uuid) from public, anon;
revoke all on function public.news_editorial_action(uuid,text,text) from public, anon;
grant execute on function public.news_submit_for_review(uuid) to authenticated;
grant execute on function public.news_editorial_action(uuid,text,text) to authenticated;

insert into public.news_categories(slug,name_ta,name_en,sort_order) values
  ('chidambaram-local-news','சிதம்பரம் செய்திகள்','Chidambaram Local News',1),
  ('temple-festivals','கோவில் மற்றும் திருவிழாக்கள்','Temple & Festivals',2),
  ('education-colleges','கல்வி மற்றும் கல்லூரிகள்','Education & Colleges',3),
  ('jobs-opportunities','வேலைவாய்ப்பு செய்திகள்','Jobs & Opportunities',4),
  ('tourism-travel','சுற்றுலா செய்திகள்','Tourism & Travel',5),
  ('public-notices','பொது அறிவிப்புகள்','Public Notices',6),
  ('business-markets','வணிகம் மற்றும் சந்தை','Business & Markets',7),
  ('community-events','சமூக நிகழ்வுகள்','Community & Events',8)
on conflict(slug) do nothing;

commit;
