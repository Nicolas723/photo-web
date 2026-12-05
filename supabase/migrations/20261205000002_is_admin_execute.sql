-- is_admin() solo debe ejecutarse desde roles autenticados y de servidor.
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
