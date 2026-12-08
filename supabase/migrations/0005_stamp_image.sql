-- Eigenes Produktfoto als Stempel (freigestellt, PNG mit Transparenz)
alter table shops add column if not exists stamp_image_url text;
