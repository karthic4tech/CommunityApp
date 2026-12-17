-- Secure edit access for admins and owners of pending property submissions.
begin;

create or replace function public.can_edit_property_details(_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.property_listings p
    where p.id = _property_id
      and (
        public.is_admin()
        or (
          p.user_id = (select auth.uid())
          and p.approval_status = 'pending'
        )
      )
  );
$$;

create or replace function public.get_property_edit_details(_property_id uuid)
returns table (
  id uuid,
  slug text,
  title text,
  description text,
  listing_purpose text,
  property_type text,
  price numeric,
  deposit_amount numeric,
  area_sqft numeric,
  bhk smallint,
  furnishing_status text,
  location text,
  address text,
  google_maps_url text,
  contact_name text,
  mobile_number text,
  whatsapp_number text,
  listed_by text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.slug, p.title, p.description, p.listing_purpose, p.property_type,
    p.price, p.deposit_amount, p.area_sqft, p.bhk, p.furnishing_status,
    p.location, p.address, p.google_maps_url, p.contact_name,
    p.mobile_number, p.whatsapp_number, p.listed_by
  from public.property_listings p
  where p.id = _property_id
    and public.can_edit_property_details(p.id);
$$;

create or replace function public.update_property_details(_property_id uuid, _details jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to edit this property' using errcode = '42501';
  end if;
  if not public.can_edit_property_details(_property_id) then
    raise exception 'You do not have permission to edit this property' using errcode = '42501';
  end if;
  if jsonb_typeof(_details) is distinct from 'object' then
    raise exception 'Property details must be an object';
  end if;

  update public.property_listings p
  set
    title = coalesce(_details->>'title', p.title),
    description = coalesce(_details->>'description', p.description),
    listing_purpose = coalesce(_details->>'listing_purpose', p.listing_purpose),
    property_type = coalesce(_details->>'property_type', p.property_type),
    price = coalesce(nullif(_details->>'price', '')::numeric, p.price),
    deposit_amount = case
      when _details ? 'deposit_amount' then nullif(_details->>'deposit_amount', '')::numeric
      else p.deposit_amount
    end,
    area_sqft = coalesce(nullif(_details->>'area_sqft', '')::numeric, p.area_sqft),
    bhk = case
      when _details ? 'bhk' then nullif(_details->>'bhk', '')::smallint
      else p.bhk
    end,
    furnishing_status = case
      when _details ? 'furnishing_status' then nullif(_details->>'furnishing_status', '')
      else p.furnishing_status
    end,
    location = coalesce(_details->>'location', p.location),
    address = case when _details ? 'address' then nullif(_details->>'address', '') else p.address end,
    google_maps_url = case
      when _details ? 'google_maps_url' then nullif(_details->>'google_maps_url', '')
      else p.google_maps_url
    end,
    contact_name = coalesce(_details->>'contact_name', p.contact_name),
    mobile_number = coalesce(_details->>'mobile_number', p.mobile_number),
    whatsapp_number = case
      when _details ? 'whatsapp_number' then nullif(_details->>'whatsapp_number', '')
      else p.whatsapp_number
    end,
    listed_by = coalesce(_details->>'listed_by', p.listed_by)
  where p.id = _property_id;

  if not found then
    raise exception 'Property not found';
  end if;
  return _property_id;
end;
$$;

revoke all on function public.can_edit_property_details(uuid) from public, anon, authenticated;
revoke all on function public.get_property_edit_details(uuid) from public, anon, authenticated;
revoke all on function public.update_property_details(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.can_edit_property_details(uuid) to authenticated;
grant execute on function public.get_property_edit_details(uuid) to authenticated;
grant execute on function public.update_property_details(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
