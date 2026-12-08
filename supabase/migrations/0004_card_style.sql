-- Kartenstile: Folie (Standard), Metall, Glas, Papier
alter table public.shops
  add column card_style text not null default 'foil' check (card_style in ('foil','metal','glass','paper'));
