-- Run after 20261223110000_instant_services_offers.sql in a development DB.
-- Verifies security boundaries and required workflow functions without creating
-- persistent users, businesses, requests, or sample offers.
begin;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'service_requests',
    'service_request_dispatches',
    'service_request_events',
    'provider_service_preferences',
    'business_offers',
    'offer_reports'
  ] loop
    if not exists (
      select 1 from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=table_name and c.relrowsecurity
    ) then
      raise exception 'RLS must be enabled for public.%', table_name;
    end if;
  end loop;

  if exists (
    select 1
    from pg_catalog.pg_policy p
    join pg_catalog.pg_class c on c.oid=p.polrelid
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public'
      and c.relname in ('service_requests','service_request_dispatches','service_request_events')
      and p.polcmd in ('r','*')
      and (
        0 = any(p.polroles)
        or exists (
          select 1 from pg_catalog.pg_roles r
          where r.rolname='anon' and r.oid=any(p.polroles)
        )
      )
  ) then
    raise exception 'Anonymous clients must not have a read policy for private service request data';
  end if;
  if has_function_privilege('anon','public.create_service_request(uuid,uuid,uuid,text,text,timestamptz,numeric,numeric,text,uuid)','execute') then
    raise exception 'Anonymous clients must not create dispatched service requests';
  end if;
  if not has_function_privilege('authenticated','public.accept_service_request(uuid)','execute') then
    raise exception 'Authenticated providers need the guarded atomic acceptance RPC';
  end if;
  if not has_function_privilege('authenticated','public.submit_business_offer(uuid)','execute')
     or not has_function_privilege('authenticated','public.admin_review_business_offer(uuid,text)','execute') then
    raise exception 'Offer submission and moderation RPCs must be available to authenticated callers';
  end if;
  if not has_function_privilege('anon','public.public_business_offers(uuid,uuid,boolean)','execute') then
    raise exception 'Public offer discovery must be available anonymously';
  end if;
end $$;

rollback;
