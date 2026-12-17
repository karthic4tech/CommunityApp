-- Atomically publish an external news link for district/super administrators.
begin;

create or replace function public.news_publish_external_link(
  _slug text,
  _title_ta text,
  _title_en text,
  _summary_ta text,
  _summary_en text,
  _category_id uuid,
  _source_name text,
  _source_url text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  article_id uuid;
begin
  if actor_id is null
    or not (public.has_role('district_admin') or public.has_role('super_admin')) then
    raise exception 'District administrator or super administrator access required'
      using errcode = '42501';
  end if;

  if _source_url !~ '^https://[^[:space:]]+$' then
    raise exception 'A valid HTTPS source URL is required';
  end if;

  if not exists (
    select 1 from public.news_categories
    where id = _category_id and is_active
  ) then
    raise exception 'Select an active news category';
  end if;

  insert into public.news_articles (
    slug, title_ta, title_en, summary_ta, summary_en, body_ta,
    category_id, status, published_at, reviewed_by, reviewed_at,
    author_id, source_name, source_url, content_type
  )
  values (
    _slug, _title_ta, nullif(trim(_title_en), ''),
    _summary_ta, nullif(trim(_summary_en), ''), null,
    _category_id, 'published', now(), actor_id, now(),
    actor_id, _source_name, _source_url, 'external'
  )
  returning id into article_id;

  return article_id;
end;
$$;

revoke all on function public.news_publish_external_link(text,text,text,text,text,uuid,text,text)
  from public, anon;
grant execute on function public.news_publish_external_link(text,text,text,text,text,uuid,text,text)
  to authenticated;

commit;
