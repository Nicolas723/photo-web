-- Fase 4: borrador global de ajustes y permisos por columna en photos.

-- Borrador de los ajustes globales (navegación, pie, redes, contacto, idiomas activos).
-- Los privilegios de tabla existentes ya cubren la columna nueva; el público no lee site_settings.
alter table public.site_settings add column settings_draft jsonb;

-- anon y authenticated solo leen las columnas que el sitio público necesita.
-- original_name, original_key, mime, bytes, stored_bytes, error y demás quedan solo para service_role.
-- La política photos_public_read solo referencia id y status (y otras tablas), ambas concedidas.
revoke select on public.photos from anon, authenticated;
grant select (id, width, height, blur_data_url, exif, status, created_at) on public.photos to anon, authenticated;
