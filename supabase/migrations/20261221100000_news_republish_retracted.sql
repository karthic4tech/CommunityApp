-- Allow publishers to explicitly restore a retracted article to public status.
-- Apply after 20261218100000_chidambaram_today.sql.
begin;

create or replace function public.news_republish_retracted_article(_article_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.has_role('district_admin') or public.has_role('super_admin')) then
    raise exception 'Publisher access required' using errcode = '42501';
  end if;

  update public.news_articles
  set status = 'published',
      published_at = now(),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      correction_notice = null
  where id = _article_id
    and status = 'retracted';

  if not found then
    raise exception 'Article not found or is not retracted';
  end if;

  return _article_id;
end
$$;

revoke all on function public.news_republish_retracted_article(uuid) from public, anon;
grant execute on function public.news_republish_retracted_article(uuid) to authenticated;

commit;
