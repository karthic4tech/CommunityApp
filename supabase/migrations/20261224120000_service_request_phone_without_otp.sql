-- Collect a customer-provided callback number without requiring SMS/phone OTP.
-- Numbers remain visible only to the customer, dispatched providers, and admins
-- through the existing service_requests RLS policy.
alter table public.service_requests
  add column customer_phone text;

alter table public.service_requests
  add constraint service_requests_customer_phone_format
  check (customer_phone is null or customer_phone ~ '^\+[1-9][0-9]{7,14}$');

drop function if exists public.create_service_request(
  uuid, uuid, uuid, text, text, timestamptz, numeric, numeric, text, uuid
);

create function public.create_service_request(
  _category_id uuid, _subcategory_id uuid, _locality_id uuid, _description text,
  _customer_phone text, _urgency text, _preferred_at timestamptz,
  _budget_min numeric, _budget_max numeric, _contact_preference text,
  _idempotency_key uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  result_id uuid;
  recent_requests integer;
begin
  if caller is null then raise exception 'Sign in to request a service' using errcode='42501'; end if;
  if _customer_phone is null or _customer_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Enter a valid contact phone number';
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
  insert into public.service_requests(
    customer_id,category_id,subcategory_id,locality_id,description,customer_phone,
    urgency,preferred_at,budget_min,budget_max,contact_preference,idempotency_key
  )
  values(
    caller,_category_id,_subcategory_id,_locality_id,trim(_description),_customer_phone,
    _urgency,_preferred_at,_budget_min,_budget_max,_contact_preference,_idempotency_key
  )
  on conflict (customer_id,idempotency_key) do update
    set idempotency_key=excluded.idempotency_key, customer_phone=excluded.customer_phone
  returning id into result_id;
  if not exists (select 1 from public.service_request_events e where e.request_id=result_id and e.event_type='submitted') then
    insert into public.service_request_events(request_id,actor_id,event_type) values(result_id,caller,'submitted');
  end if;
  return result_id;
end $$;

revoke all on function public.create_service_request(uuid,uuid,uuid,text,text, text,timestamptz,numeric,numeric,text,uuid) from public, anon;
grant execute on function public.create_service_request(uuid,uuid,uuid,text,text,text,timestamptz,numeric,numeric,text,uuid) to authenticated;
