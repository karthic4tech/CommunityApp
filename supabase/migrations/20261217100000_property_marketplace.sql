-- Independent CDM360 property marketplace. Additive; does not alter other modules.
begin;

create table if not exists public.property_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null default auth.uid(),
  title text not null check (char_length(trim(title)) between 3 and 160),
  slug text not null unique,
  description text not null default '' check (char_length(description) <= 10000),
  listing_purpose text not null check (listing_purpose in ('sale','rent','lease')),
  property_type text not null check (property_type in ('independent_house','apartment_flat','residential_plot','commercial_property','pg_hostel','agricultural_land')),
  price numeric(14,2) not null check (price > 0),
  deposit_amount numeric(14,2) check (deposit_amount is null or deposit_amount >= 0),
  area_sqft numeric(12,2) not null check (area_sqft > 0),
  bhk smallint check (bhk is null or bhk between 1 and 20),
  furnishing_status text check (furnishing_status is null or furnishing_status in ('unfurnished','semi_furnished','fully_furnished')),
  location text not null check (char_length(trim(location)) between 2 and 160),
  address text,
  google_maps_url text,
  latitude numeric(9,6) check (latitude is null or latitude between -90 and 90),
  longitude numeric(9,6) check (longitude is null or longitude between -180 and 180),
  contact_name text not null check (char_length(trim(contact_name)) between 1 and 120),
  mobile_number text not null check (mobile_number ~ '^[+]?[0-9 ()-]{7,20}$'),
  whatsapp_number text check (whatsapp_number is null or whatsapp_number ~ '^[+]?[0-9 ()-]{7,20}$'),
  listed_by text not null check (listed_by in ('owner','agent')),
  contact_publish_consent boolean not null default false,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  availability_status text not null default 'available' check (availability_status in ('available','sold','rented','leased','inactive')),
  is_featured boolean not null default false,
  rejection_reason text,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((listing_purpose = 'rent' and deposit_amount is not null) or listing_purpose <> 'rent'),
  check ((property_type in ('independent_house','apartment_flat','pg_hostel') and bhk is not null) or (property_type not in ('independent_house','apartment_flat','pg_hostel') and bhk is null)),
  check (google_maps_url is null or google_maps_url ~ '^https://')
);
create index if not exists ix_property_public_list on public.property_listings(listing_purpose, approval_status, availability_status, is_featured desc, published_at desc);
create index if not exists ix_property_owner on public.property_listings(user_id, created_at desc);
create index if not exists ix_property_location on public.property_listings(location);
create index if not exists ix_property_price on public.property_listings(price);
create index if not exists ix_property_type_bhk on public.property_listings(property_type, bhk);

create table if not exists public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.property_listings(id) on delete cascade,
  storage_path text not null unique,
  sort_order smallint not null default 0 check (sort_order between 0 and 4),
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists ux_property_primary_image on public.property_images(property_id) where is_primary;
create unique index if not exists ux_property_image_order on public.property_images(property_id, sort_order);
create table if not exists public.property_reports (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.property_listings(id) on delete cascade,
  report_reason text not null check (char_length(trim(report_reason)) between 2 and 100),
  description text check (description is null or char_length(description) <= 2000),
  report_status text not null default 'pending' check (report_status in ('pending','reviewed','dismissed')),
  created_at timestamptz not null default now()
);

alter table public.property_listings enable row level security;
alter table public.property_images enable row level security;
alter table public.property_reports enable row level security;
revoke all on public.property_listings, public.property_images, public.property_reports from anon, authenticated;
grant select (id,title,slug,description,listing_purpose,property_type,price,deposit_amount,area_sqft,bhk,furnishing_status,location,google_maps_url,latitude,longitude,listed_by,approval_status,availability_status,is_featured,published_at,expires_at,created_at,updated_at)
  on public.property_listings to anon, authenticated;
grant select on public.property_images to anon, authenticated;
grant select, insert, update, delete on public.property_listings, public.property_images to authenticated;
grant insert on public.property_reports to anon, authenticated;

create policy property_public_listing_read on public.property_listings for select to anon, authenticated
using (approval_status = 'approved' and published_at is not null and availability_status = 'available' and (expires_at is null or expires_at > now()));
create policy property_owner_read on public.property_listings for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy property_owner_insert on public.property_listings for insert to authenticated with check (user_id = (select auth.uid()) and approval_status = 'pending' and not is_featured and published_at is null);
create policy property_owner_update on public.property_listings for update to authenticated using (user_id = (select auth.uid()) and not public.is_admin())
with check (user_id = (select auth.uid()) and approval_status = 'pending' and not is_featured and published_at is null);
create policy property_admin_manage on public.property_listings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy property_image_public_read on public.property_images for select to anon, authenticated using (
 exists(select 1 from public.property_listings p where p.id = property_id and p.approval_status='approved' and p.published_at is not null and p.availability_status='available' and (p.expires_at is null or p.expires_at > now()))
);
create policy property_image_owner_read on public.property_images for select to authenticated using (exists(select 1 from public.property_listings p where p.id=property_id and p.user_id=(select auth.uid())));
create policy property_image_owner_manage on public.property_images for all to authenticated using (exists(select 1 from public.property_listings p where p.id=property_id and p.user_id=(select auth.uid()) and p.approval_status='pending')) with check (exists(select 1 from public.property_listings p where p.id=property_id and p.user_id=(select auth.uid()) and p.approval_status='pending'));
create policy property_image_admin_manage on public.property_images for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy property_report_submit on public.property_reports for insert to anon, authenticated with check (exists(select 1 from public.property_listings p where p.id=property_id and p.approval_status='approved'));
create policy property_report_admin_read on public.property_reports for select to authenticated using (public.is_admin());
create policy property_report_admin_update on public.property_reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.protect_property_workflow()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.user_id := (select auth.uid());
      new.approval_status := 'pending'; new.availability_status := 'available';
      new.is_featured := false; new.published_at := null; new.rejection_reason := null;
    else
      if new.user_id is distinct from old.user_id or new.slug is distinct from old.slug
        or new.approval_status is distinct from old.approval_status
        or new.availability_status is distinct from old.availability_status
        or new.is_featured is distinct from old.is_featured
        or new.published_at is distinct from old.published_at
        or new.created_at is distinct from old.created_at
        or new.contact_publish_consent is distinct from old.contact_publish_consent then
        raise exception 'Administrative property fields cannot be changed by owner' using errcode='42501';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists protect_property_workflow on public.property_listings;
create trigger protect_property_workflow before insert or update on public.property_listings for each row execute function public.protect_property_workflow();

create or replace function public.admin_review_property(_id uuid, _decision text, _reason text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if _decision not in ('approve','reject','sold','rented','leased','inactive','available') then raise exception 'Unsupported property decision'; end if;
  update public.property_listings set
    approval_status = case when _decision='approve' then 'approved' when _decision='reject' then 'rejected' else approval_status end,
    availability_status = case when _decision in ('sold','rented','leased','inactive','available') then _decision else availability_status end,
    published_at = case when _decision='approve' then coalesce(published_at, now()) when _decision='reject' then null else published_at end,
    rejection_reason = case when _decision='reject' then nullif(trim(_reason),'') else null end
  where id=_id;
  if not found then raise exception 'Property not found'; end if;
  return _id;
end $$;
revoke all on function public.admin_review_property(uuid,text,text) from public, anon;
grant execute on function public.admin_review_property(uuid,text,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('property-images','property-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
create policy property_storage_owner_insert on storage.objects for insert to authenticated
with check (bucket_id='property-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy property_storage_owner_read on storage.objects for select to authenticated
using(bucket_id='property-images' and ((storage.foldername(name))[1]=(select auth.uid())::text or public.is_admin()));
create policy property_storage_owner_delete on storage.objects for delete to authenticated
using(bucket_id='property-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy property_storage_admin_manage on storage.objects for all to authenticated
using(bucket_id='property-images' and public.is_admin()) with check(bucket_id='property-images' and public.is_admin());

commit;
