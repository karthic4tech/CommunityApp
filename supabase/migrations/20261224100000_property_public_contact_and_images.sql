-- Expose owner contact only with explicit consent and only while the property
-- listing is public. Keep the underlying contact columns private.
begin;

create or replace function public.get_public_property_contact(_property_id uuid)
returns table (
  contact_name text,
  mobile_number text,
  whatsapp_number text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.contact_name, p.mobile_number, nullif(p.whatsapp_number, '')
  from public.property_listings p
  where p.id = _property_id
    and p.contact_publish_consent is true
    and p.approval_status = 'approved'
    and p.availability_status = 'available'
    and p.published_at is not null
    and p.published_at <= now()
    and (p.expires_at is null or p.expires_at > now())
  limit 1;
$$;

revoke all on function public.get_public_property_contact(uuid) from public, anon, authenticated;
grant execute on function public.get_public_property_contact(uuid) to anon, authenticated;

-- Uploaded images stay in the private bucket. A visitor can request a signed
-- URL only when the second path segment identifies a currently public listing.
drop policy if exists property_storage_public_approved_read on storage.objects;
create policy property_storage_public_approved_read
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'property-images'
    and exists (
      select 1
      from public.property_listings p
      where p.id::text = (storage.foldername(name))[2]
        and p.approval_status = 'approved'
        and p.availability_status = 'available'
        and p.published_at is not null
        and p.published_at <= now()
        and (p.expires_at is null or p.expires_at > now())
    )
  );

notify pgrst, 'reload schema';
commit;
