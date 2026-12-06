-- Feedback del fotógrafo: fecha de sesión, estilo y portada por galería, y fuente del sitio.
alter table public.galleries
  add column session_date date,
  add column style jsonb,
  add column cover jsonb;

-- Solo para filas nuevas: las existentes conservan sus formatos.
alter table public.galleries alter column download_formats set default '{full,web}';

-- Fuente del sitio → Thunder (clave typography.pair). No se toca ningún otro token.
-- Solo donde el tema ya tiene contenido (un tema vacío resuelve al preset).
update public.site_settings
set theme = jsonb_set(theme, '{typography}', coalesce(theme->'typography', '{}'::jsonb) || '{"pair":"thunder"}'::jsonb)
where jsonb_typeof(theme) = 'object' and theme <> '{}'::jsonb;

update public.site_settings
set theme_draft = jsonb_set(theme_draft, '{typography}', coalesce(theme_draft->'typography', '{}'::jsonb) || '{"pair":"thunder"}'::jsonb)
where theme_draft is not null and jsonb_typeof(theme_draft) = 'object' and theme_draft <> '{}'::jsonb;
