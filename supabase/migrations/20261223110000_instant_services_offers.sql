-- Additive MVP for Instant Service Requests and business offers.
-- Apply only after reviewing in a development Supabase project.
begin;

create table public.provider_service_preferences (
  provider_id uuid not null references public.service_providers(id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete restrict,
  locality_id uuid not null references public.locations(id) on delete restrict,
  accepts_instant_requests boolean not null default false,
  availability_status text not null default 'unavailable'
    check (availability_status in ('available', 'unavailable')),
  updated_at timestamptz not null default now(),
  primary key (provider_id, category_id, locality_id)
);
create index ix_provider_service_preferences_match
  on public.provider_service_preferences(category_id, locality_id, availability_status, provider_id)
  where accepts_instant_requests;
alter table public.provider_service_preferences enable row level security;
create policy "providers manage own instant preferences"
  on public.provider_service_preferences for all to authenticated
  using (exists (select 1 from public.service_providers p where p.id = provider_id and p.owner_user_id = (select auth.uid())) or public.is_admin())
  with check (exists (select 1 from public.service_providers p where p.id = provider_id and p.owner_user_id = (select auth.uid())) or public.is_admin());
grant select, insert, update, delete on public.provider_service_preferences to authenticated;

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict default auth.uid(),
  category_id uuid not null references public.service_categories(id) on delete restrict,
  subcategory_id uuid references public.service_categories(id) on delete restrict,
  locality_id uuid not null references public.locations(id) on delete restrict,
  description text not null check (char_length(trim(description)) between 8 and 2000),
  urgency text not null check (urgency in ('asap', 'today', 'scheduled')),
  preferred_at timestamptz,
  budget_min numeric(12,2) check (budget_min is null or budget_min >= 0),
  budget_max numeric(12,2) check (budget_max is null or budget_max >= 0),
  contact_preference text not null default 'phone' check (contact_preference in ('phone', 'in_app')),
  status text not null default 'submitted' check (status in ('draft','submitted','matching','provider_notified','accepted','in_progress','completed','cancelled','expired','unfulfilled')),
  assigned_provider_id uuid references public.service_providers(id) on delete set null,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (subcategory_id is null or subcategory_id <> category_id),
  check (budget_min is null or budget_max is null or budget_max >= budget_min),
  check ((urgency = 'scheduled' and preferred_at is not null) or (urgency <> 'scheduled')),
  unique (customer_id, idempotency_key)
);
create index ix_service_requests_customer on public.service_requests(customer_id, created_at desc);
create index ix_service_requests_active on public.service_requests(status, expires_at) where status in ('submitted','matching','provider_notified','accepted','in_progress');
create index ix_service_requests_matching on public.service_requests(category_id, locality_id, status, created_at desc);
alter table public.service_requests enable row level security;
grant select on public.service_requests to authenticated;

create table public.service_request_dispatches (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  provider_id uuid not null references public.service_providers(id) on delete restrict,
  batch_number smallint not null default 1 check (batch_number between 1 and 10),
  status text not null default 'notified' check (status in ('notified','accepted','declined','expired','cancelled')),
  dispatched_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (request_id, provider_id)
);
create index ix_request_dispatch_provider on public.service_request_dispatches(provider_id, status, dispatched_at desc);
create index ix_request_dispatch_request on public.service_request_dispatches(request_id, batch_number);
alter table public.service_request_dispatches enable row level security;
create policy "providers read their dispatched requests"
  on public.service_request_dispatches for select to authenticated
  using (exists (select 1 from public.service_providers p where p.id = provider_id and p.owner_user_id = (select auth.uid())) or public.is_admin());
grant select on public.service_request_dispatches to authenticated;

create policy "customers and admins read own service requests"
  on public.service_requests for select to authenticated
  using (
    customer_id = (select auth.uid())
    or exists (select 1 from public.service_request_dispatches d join public.service_providers p on p.id=d.provider_id
      where d.request_id=service_requests.id and p.owner_user_id=(select auth.uid()))
    or public.is_admin()
  );

create table public.service_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('submitted','matching_started','provider_notified','accepted','declined','status_changed','cancelled','expired','reported')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index ix_service_request_events_request on public.service_request_events(request_id, created_at);
alter table public.service_request_events enable row level security;
create policy "request participants read events"
  on public.service_request_events for select to authenticated
  using (
    exists (select 1 from public.service_requests r where r.id = request_id and r.customer_id = (select auth.uid()))
    or exists (select 1 from public.service_request_dispatches d join public.service_providers p on p.id=d.provider_id where d.request_id=service_request_events.request_id and p.owner_user_id=(select auth.uid()))
    or public.is_admin()
  );
grant select on public.service_request_events to authenticated;

create or replace function public.create_service_request(
  _category_id uuid, _subcategory_id uuid, _locality_id uuid, _description text,
  _urgency text, _preferred_at timestamptz, _budget_min numeric, _budget_max numeric,
  _contact_preference text, _idempotency_key uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  result_id uuid;
  recent_requests integer;
begin
  if caller is null then raise exception 'Sign in to request a service' using errcode='42501'; end if;
  if not exists (select 1 from auth.users u where u.id=caller and u.phone is not null and u.phone_confirmed_at is not null) then
    raise exception 'Verify your phone number before dispatch' using errcode='42501';
  end if;
  if _idempotency_key is null then raise exception 'An idempotency key is required'; end if;
  if _urgency='scheduled' and _preferred_at <= statement_timestamp() then
    raise exception 'Choose a future date and time for a scheduled request';
  end if;
  if not exists (select 1 from public.service_categories c where c.id=_category_id and c.is_active and c.parent_id is null) then
    raise exception 'Choose an active service category';
  end if;
  if _subcategory_id is not null and not exists (
    select 1 from public.service_categories c where c.id=_subcategory_id and c.parent_id=_category_id and c.is_active
  ) then raise exception 'Choose an active subcategory of the selected category'; end if;
  if not exists (select 1 from public.locations l where l.id=_locality_id and l.is_active) then
    raise exception 'Choose an active locality';
  end if;
  if not exists (select 1 from public.service_requests r where r.customer_id=caller and r.idempotency_key=_idempotency_key) then
    select count(*) into recent_requests from public.service_requests r
      where r.customer_id=caller and r.created_at >= statement_timestamp()-interval '1 hour';
    if recent_requests >= 5 then raise exception 'Request limit reached. Please try again later'; end if;
  end if;
  insert into public.service_requests(customer_id,category_id,subcategory_id,locality_id,description,urgency,preferred_at,budget_min,budget_max,contact_preference,idempotency_key)
  values(caller,_category_id,_subcategory_id,_locality_id,trim(_description),_urgency,_preferred_at,_budget_min,_budget_max,_contact_preference,_idempotency_key)
  on conflict (customer_id,idempotency_key) do update set idempotency_key=excluded.idempotency_key
  returning id into result_id;
  if not exists (select 1 from public.service_request_events e where e.request_id=result_id and e.event_type='submitted') then
    insert into public.service_request_events(request_id,actor_id,event_type) values(result_id,caller,'submitted');
  end if;
  return result_id;
end $$;
revoke all on function public.create_service_request(uuid,uuid,uuid,text,text,timestamptz,numeric,numeric,text,uuid) from public, anon;
grant execute on function public.create_service_request(uuid,uuid,uuid,text,text,timestamptz,numeric,numeric,text,uuid) to authenticated;

create or replace function public.dispatch_service_request(_request_id uuid, _batch_size smallint default 3)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  request_row public.service_requests;
  batch smallint;
  inserted_count integer;
begin
  if (select auth.uid()) is null or (
    not public.is_admin() and not exists(select 1 from public.service_requests r where r.id=_request_id and r.customer_id=(select auth.uid()))
  ) then raise exception 'Request owner or administrator required' using errcode='42501'; end if;
  select * into request_row from public.service_requests where id=_request_id for update;
  if request_row.id is null or request_row.status not in ('submitted','matching','provider_notified') or request_row.expires_at <= now() then
    raise exception 'Request is not eligible for dispatch';
  end if;
  select coalesce(max(batch_number),0)+1 into batch from public.service_request_dispatches where request_id=_request_id;
  if batch > 10 then raise exception 'Dispatch limit reached'; end if;
  if exists(select 1 from public.service_request_dispatches d where d.request_id=_request_id and d.dispatched_at > statement_timestamp()-interval '10 minutes') then
    raise exception 'Please wait before expanding provider notifications';
  end if;
  update public.service_requests set status='matching',updated_at=now() where id=_request_id and status in ('submitted','matching','provider_notified');
  with recursive covered(id) as (
    select request_row.locality_id
    union all select l.id from public.locations l join covered c on l.parent_id=c.id where l.is_active
  ), eligible as (
    select distinct p.provider_id
    from public.provider_service_preferences p
    join public.service_providers sp on sp.id=p.provider_id
    join public.service_listings sl on sl.provider_id=sp.id and sl.status='published'
    where p.category_id in (request_row.category_id,request_row.subcategory_id)
      and p.locality_id in (select id from covered)
      and p.accepts_instant_requests and p.availability_status='available'
      and sp.verification_status='verified'
      and exists (select 1 from public.listing_locations ll where ll.listing_id=sl.id and ll.location_id in (select id from covered))
      and not exists (select 1 from public.service_request_dispatches old where old.request_id=_request_id and old.provider_id=p.provider_id)
  ), inserted as (
    insert into public.service_request_dispatches(request_id,provider_id,batch_number)
    select _request_id, provider_id, batch from eligible
    order by md5(provider_id::text || date_trunc('day',now())::text)
    limit greatest(1,least(_batch_size,10))
    on conflict do nothing returning 1
  ) select count(*) into inserted_count from inserted;
  if inserted_count > 0 then
    update public.service_requests set status='provider_notified',updated_at=now() where id=_request_id;
    insert into public.service_request_events(request_id,actor_id,event_type,metadata)
    values(_request_id,(select auth.uid()),'provider_notified',jsonb_build_object('batch',batch,'count',inserted_count));
  end if;
  return inserted_count;
end $$;
revoke all on function public.dispatch_service_request(uuid,smallint) from public, anon;
grant execute on function public.dispatch_service_request(uuid,smallint) to authenticated;

create or replace function public.accept_service_request(_request_id uuid)
returns public.service_requests language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  provider uuid;
  result public.service_requests;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select p.id into provider from public.service_providers p
   join public.service_request_dispatches d on d.provider_id=p.id
   where p.owner_user_id=caller and p.verification_status='verified'
     and d.request_id=_request_id and d.status='notified'
   order by p.created_at limit 1;
  if provider is null then
    raise exception 'This request was not dispatched to your provider account' using errcode='42501';
  end if;
  select * into result from public.service_requests where id=_request_id for update;
  if result.status not in ('provider_notified','matching') or result.expires_at <= now() or result.assigned_provider_id is not null then
    raise exception 'This request is no longer available';
  end if;
  update public.service_requests set status='accepted',assigned_provider_id=provider,updated_at=now() where id=_request_id returning * into result;
  update public.service_request_dispatches set status=case when provider_id=provider then 'accepted' else 'cancelled' end,responded_at=now()
    where request_id=_request_id and status='notified';
  insert into public.service_request_events(request_id,actor_id,event_type) values(_request_id,caller,'accepted');
  return result;
end $$;
revoke all on function public.accept_service_request(uuid) from public, anon;
grant execute on function public.accept_service_request(uuid) to authenticated;

create or replace function public.decline_service_request(_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  update public.service_request_dispatches d set status='declined',responded_at=now()
   where d.request_id=_request_id and d.status='notified'
     and exists(select 1 from public.service_providers p where p.id=d.provider_id and p.owner_user_id=caller);
  if not found then raise exception 'This request was not available to decline' using errcode='42501'; end if;
  insert into public.service_request_events(request_id,actor_id,event_type)
   values(_request_id,caller,'declined');
end $$;
revoke all on function public.decline_service_request(uuid) from public, anon;
grant execute on function public.decline_service_request(uuid) to authenticated;

create or replace function public.customer_cancel_service_request(_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare request_row public.service_requests;
begin
  select * into request_row from public.service_requests where id=_request_id and customer_id=(select auth.uid()) for update;
  if request_row.id is null then raise exception 'Request not found' using errcode='42501'; end if;
  if request_row.status not in ('submitted','matching','provider_notified','accepted') then raise exception 'This request can no longer be cancelled'; end if;
  update public.service_requests set status='cancelled',updated_at=now() where id=_request_id;
  update public.service_request_dispatches set status='cancelled' where request_id=_request_id and status='notified';
  insert into public.service_request_events(request_id,actor_id,event_type) values(_request_id,(select auth.uid()),'cancelled');
end $$;
revoke all on function public.customer_cancel_service_request(uuid) from public, anon;
grant execute on function public.customer_cancel_service_request(uuid) to authenticated;

create or replace function public.provider_update_service_request(_request_id uuid, _next_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare caller uuid := (select auth.uid());
begin
  if caller is null or _next_status not in ('in_progress','completed') then
    raise exception 'Invalid request status update' using errcode='42501';
  end if;
  update public.service_requests r set status=_next_status,updated_at=now()
   where r.id=_request_id and r.assigned_provider_id in (
     select p.id from public.service_providers p where p.owner_user_id=caller
   ) and ((_next_status='in_progress' and r.status='accepted') or (_next_status='completed' and r.status='in_progress'));
  if not found then raise exception 'Request is not assigned to you or cannot transition to that status' using errcode='42501'; end if;
  insert into public.service_request_events(request_id,actor_id,event_type,metadata)
   values(_request_id,caller,case when _next_status='completed' then 'status_changed' else 'status_changed' end,jsonb_build_object('status',_next_status));
end $$;
revoke all on function public.provider_update_service_request(uuid,text) from public, anon;
grant execute on function public.provider_update_service_request(uuid,text) to authenticated;

create table public.business_offers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.service_providers(id) on delete restrict,
  created_by uuid not null references public.profiles(id) on delete restrict default auth.uid(),
  category_id uuid not null references public.service_categories(id) on delete restrict,
  locality_id uuid references public.locations(id) on delete set null,
  title_ta text not null check (char_length(trim(title_ta)) between 3 and 160),
  title_en text check (title_en is null or char_length(trim(title_en)) between 3 and 160),
  description_ta text not null check (char_length(trim(description_ta)) between 10 and 3000),
  description_en text check (description_en is null or char_length(description_en)<=3000),
  offer_type text not null check (offer_type in ('percentage_discount','fixed_discount','special_price','buy_one_get_one','free_addon','general_promotion')),
  original_price numeric(12,2) check (original_price is null or original_price>=0),
  offer_price numeric(12,2) check (offer_price is null or offer_price>=0),
  discount_value numeric(12,2) check (discount_value is null or discount_value>=0),
  image_path text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  coupon_code text check (coupon_code is null or char_length(coupon_code)<=60),
  redemption_instructions text not null check (char_length(trim(redemption_instructions)) between 1 and 1000),
  terms text not null check (char_length(trim(terms)) between 3 and 2000),
  status text not null default 'draft' check (status in ('draft','pending_review','approved','active','expired','rejected','paused','removed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '90 days'),
  check (original_price is null or offer_price is null or offer_price <= original_price),
  check (offer_type <> 'percentage_discount' or (original_price > 0 and offer_price is not null and round((original_price-offer_price)*100/original_price,2) between 0 and 100))
);
create index ix_business_offers_public on public.business_offers(status,starts_at,ends_at,created_at desc);
create index ix_business_offers_category on public.business_offers(category_id,status,ends_at);
create index ix_business_offers_business on public.business_offers(business_id,status,created_at desc);
alter table public.business_offers enable row level security;
create policy "public reads eligible approved offers"
  on public.business_offers for select to anon, authenticated
  using (status in ('approved','active') and starts_at <= now() and ends_at > now());
create policy "owners read own offers"
  on public.business_offers for select to authenticated
  using (exists(select 1 from public.service_providers p where p.id=business_id and p.owner_user_id=(select auth.uid())) or public.is_admin());
create policy "owners create own draft offers"
  on public.business_offers for insert to authenticated
  with check (created_by=(select auth.uid()) and status='draft' and exists(
    select 1 from public.service_providers p where p.id=business_id and p.owner_user_id=(select auth.uid()) and p.provider_type='business'
  ));
create policy "owners update own editable offers"
  on public.business_offers for update to authenticated
  using (exists(select 1 from public.service_providers p where p.id=business_id and p.owner_user_id=(select auth.uid())) and status in ('draft','rejected','paused'))
  with check (exists(select 1 from public.service_providers p where p.id=business_id and p.owner_user_id=(select auth.uid())) and status in ('draft','rejected','paused','pending_review'));
create policy "admins manage offers"
  on public.business_offers for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.business_offers to anon, authenticated;
revoke insert, update on public.business_offers from anon;

create or replace function public.public_business_offers(
  _category_id uuid default null,
  _locality_id uuid default null,
  _ending_soon boolean default false
) returns setof public.business_offers
language sql stable security invoker set search_path = '' as $$
  select o.* from public.business_offers o
  where o.status in ('approved','active')
    and o.starts_at <= statement_timestamp()
    and o.ends_at > statement_timestamp()
    and (_category_id is null or o.category_id = _category_id)
    and (_locality_id is null or o.locality_id = _locality_id)
    and (not _ending_soon or o.ends_at <= statement_timestamp() + interval '48 hours')
  order by o.ends_at asc, o.id
$$;
revoke all on function public.public_business_offers(uuid,uuid,boolean) from public;
grant execute on function public.public_business_offers(uuid,uuid,boolean) to anon, authenticated;

create table public.offer_reports (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.business_offers(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null default auth.uid(),
  reason text not null check (reason in ('misleading','expired','prohibited','incorrect_details','other')),
  details text check (details is null or char_length(details)<=1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);
alter table public.offer_reports enable row level security;
create policy "signed-in users report public offers"
  on public.offer_reports for insert to authenticated
  with check (reporter_id=(select auth.uid()) and exists(select 1 from public.business_offers o where o.id=offer_id and o.status in ('approved','active')));
create policy "admins review offer reports"
  on public.offer_reports for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant insert on public.offer_reports to authenticated;
grant select, update on public.offer_reports to authenticated;

create or replace function public.submit_business_offer(_offer_id uuid)
returns public.business_offers language plpgsql security definer set search_path = '' as $$
declare result public.business_offers;
begin
  update public.business_offers o set status='pending_review',updated_at=now()
   where o.id=_offer_id and o.created_by=(select auth.uid()) and o.status in ('draft','rejected')
     and exists(
       select 1 from public.service_providers p
       join public.service_listings sl on sl.provider_id=p.id and sl.status='published'
       where p.id=o.business_id and p.owner_user_id=(select auth.uid())
         and p.provider_type='business' and p.verification_status='verified'
     )
  returning o.* into result;
  if result.id is null then raise exception 'Offer not found or not editable' using errcode='42501'; end if;
  return result;
end $$;
revoke all on function public.submit_business_offer(uuid) from public, anon;
grant execute on function public.submit_business_offer(uuid) to authenticated;

create or replace function public.admin_review_business_offer(_offer_id uuid, _decision text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if _decision not in ('approve','reject','remove') then raise exception 'Invalid moderation decision'; end if;
  update public.business_offers set
    status=case _decision when 'approve' then case when starts_at<=now() and ends_at>now() then 'active' else 'approved' end when 'reject' then 'rejected' else 'removed' end,
    reviewed_by=(select auth.uid()),reviewed_at=now(),updated_at=now()
  where id=_offer_id and status in ('pending_review','approved','active','paused');
  if not found then raise exception 'Offer not found or cannot be moderated'; end if;
end $$;
revoke all on function public.admin_review_business_offer(uuid,text) from public, anon;
grant execute on function public.admin_review_business_offer(uuid,text) to authenticated;

create or replace function public.business_set_offer_pause(_offer_id uuid, _paused boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.business_offers o set
    status=case when _paused then 'paused' else 'pending_review' end,
    updated_at=now()
  where o.id=_offer_id and o.created_by=(select auth.uid())
    and ((_paused and o.status in ('approved','active')) or (not _paused and o.status='paused'))
    and exists(select 1 from public.service_providers p where p.id=o.business_id and p.owner_user_id=(select auth.uid()));
  if not found then raise exception 'Offer is not owned by you or cannot be paused/resubmitted' using errcode='42501'; end if;
end $$;
revoke all on function public.business_set_offer_pause(uuid,boolean) from public, anon;
grant execute on function public.business_set_offer_pause(uuid,boolean) to authenticated;

commit;
