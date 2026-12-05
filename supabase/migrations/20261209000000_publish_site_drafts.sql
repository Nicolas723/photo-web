-- Publica el borrador global en una sola sentencia: cada *_draft no null pasa a su columna
-- publicada y todos los borradores vuelven a null. Solo la llama el servidor (service_role)
-- tras requireAdminAction.
create function public.publish_site_drafts() returns void
language sql
security definer
set search_path = ''
as $$
  update public.site_settings
  set settings = coalesce(settings_draft, settings),
      theme = coalesce(theme_draft, theme),
      home = coalesce(home_draft, home),
      about = coalesce(about_draft, about),
      contact = coalesce(contact_draft, contact),
      settings_draft = null,
      theme_draft = null,
      home_draft = null,
      about_draft = null,
      contact_draft = null,
      updated_at = now()
  where id = 1
$$;

revoke all on function public.publish_site_drafts() from public, anon, authenticated;
grant execute on function public.publish_site_drafts() to service_role;
