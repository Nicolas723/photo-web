-- La clave secreta usa el rol service_role: salta RLS pero necesita privilegios de tabla.
grant all on public.projects, public.project_photos, public.photos, public.site_settings,
  public.admins to service_role;
grant select on public.public_site_settings to service_role;
