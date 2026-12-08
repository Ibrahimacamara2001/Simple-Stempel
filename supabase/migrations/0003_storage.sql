-- Öffentlicher Speicher für Logos und Kartenfotos (nur Supabase, nicht im lokalen Test-Postgres)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assets', 'assets', true, 5242880, array['image/png','image/jpeg'])
on conflict (id) do nothing;
