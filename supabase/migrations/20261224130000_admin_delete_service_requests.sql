-- Allow physical deletion of service requests from the admin portal only.
-- Child dispatches and request events are removed by their existing ON DELETE CASCADE constraints.
grant delete on public.service_requests to authenticated;

create policy "admins delete service requests"
  on public.service_requests for delete to authenticated
  using (public.is_admin());
