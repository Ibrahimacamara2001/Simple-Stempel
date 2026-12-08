-- Stempelkarte – Grundschema
-- Alle Tabellen haben RLS aktiv und KEINE Policies: Zugriff nur serverseitig
-- über den Service-Role-Key (Next.js API-Routen). Der Browser liest nie direkt.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- Shops
create table public.shops (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name                    text not null,
  description             text not null default 'Treuekarte',
  reward_text             text not null default 'Gratis-Kaffee',
  stamps_goal             int  not null default 10 check (stamps_goal between 3 and 20),
  bg_color                text not null default '#1c1917',
  fg_color                text not null default '#fafaf9',
  label_color             text not null default '#a8a29e',
  accent_color            text not null default '#f59e0b',
  logo_url                text,                       -- PNG, öffentlich erreichbar
  locations               jsonb not null default '[]',-- [{ "latitude":52.5, "longitude":13.4, "relevantText":"…" }]
  relevant_text           text not null default 'Schön, dass du in der Nähe bist! Zeig deine Karte an der Kasse.',
  stamp_cooldown_seconds  int  not null default 30,
  google_class_synced_at  timestamptz,
  active                  boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- ---------------------------------------------------------------- Mitglieder (Inhaber / Personal)
create table public.shop_members (
  shop_id    uuid not null references public.shops(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null default 'staff' check (role in ('owner','staff')),
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index on public.shop_members(user_id);

-- ---------------------------------------------------------------- Karten
create table public.cards (
  id                 uuid primary key default gen_random_uuid(),
  shop_id            uuid not null references public.shops(id) on delete cascade,
  serial             text not null unique,      -- 12 Zeichen, steht im QR-Code
  auth_token         text not null,             -- für Apple-Webservice & Download-Links
  customer_name      text,
  customer_email     text,
  marketing_consent  boolean not null default false,
  stamps             int not null default 0,
  rewards_available  int not null default 0,
  rewards_redeemed   int not null default 0,
  total_stamps       int not null default 0,
  last_stamp_at      timestamptz,
  last_message       text,                      -- letzte Kampagnen-Nachricht (Apple Rückseite)
  google_object_created boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index on public.cards(shop_id);
create index on public.cards(updated_at);

-- ---------------------------------------------------------------- Ereignisse (Statistik)
create table public.events (
  id            bigint generated always as identity primary key,
  shop_id       uuid not null references public.shops(id) on delete cascade,
  card_id       uuid references public.cards(id) on delete cascade,
  type          text not null check (type in ('signup','stamp','reward_earned','redeem','campaign')),
  amount        int not null default 1,
  staff_user_id uuid,
  created_at    timestamptz not null default now()
);
create index on public.events(shop_id, created_at desc);

-- ---------------------------------------------------------------- Apple-Geräte
create table public.apple_registrations (
  device_library_id text not null,
  push_token        text not null,
  serial            text not null references public.cards(serial) on delete cascade,
  created_at        timestamptz not null default now(),
  primary key (device_library_id, serial)
);
create index on public.apple_registrations(serial);

-- ---------------------------------------------------------------- Kampagnen
create table public.campaigns (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  message     text not null,
  apple_sent  int not null default 0,
  google_sent int not null default 0,
  created_by  uuid,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS an, keine Policies
alter table public.shops               enable row level security;
alter table public.shop_members        enable row level security;
alter table public.cards               enable row level security;
alter table public.events              enable row level security;
alter table public.apple_registrations enable row level security;
alter table public.campaigns           enable row level security;

-- ---------------------------------------------------------------- updated_at automatisch
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- shops.updated_at wird bewusst von der App gesetzt (nur bei Design-/Inhaltsänderungen),
-- damit Bild-URLs und Google-Klassen-Sync daran hängen können.
create trigger cards_touch before update on public.cards
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- Stempel vergeben (atomar)
-- Ergebnis: Kartenzeile + Info, wie viele Prämien gerade freigeschaltet wurden.
-- Fehlercodes: CARD_NOT_FOUND, WRONG_SHOP, COOLDOWN
create or replace function public.add_stamp(
  p_serial text, p_shop_id uuid, p_staff uuid, p_amount int default 1
) returns table (card public.cards, rewards_earned int)
language plpgsql security definer set search_path = '' as $$
declare
  c      public.cards;
  s      public.shops;
  total  int;
  earned int;
begin
  if p_amount < 1 or p_amount > 10 then raise exception 'BAD_AMOUNT'; end if;

  select * into c from public.cards where serial = upper(p_serial) for update;
  if not found then raise exception 'CARD_NOT_FOUND'; end if;
  if c.shop_id <> p_shop_id then raise exception 'WRONG_SHOP'; end if;

  select * into s from public.shops where id = c.shop_id;
  if c.last_stamp_at is not null
     and c.last_stamp_at > now() - make_interval(secs => s.stamp_cooldown_seconds) then
    raise exception 'COOLDOWN';
  end if;

  total  := c.stamps + p_amount;
  earned := total / s.stamps_goal;

  update public.cards set
    stamps            = total % s.stamps_goal,
    rewards_available = rewards_available + earned,
    total_stamps      = total_stamps + p_amount,
    last_stamp_at     = now()
  where id = c.id
  returning * into c;

  insert into public.events (shop_id, card_id, type, amount, staff_user_id)
  values (c.shop_id, c.id, 'stamp', p_amount, p_staff);
  if earned > 0 then
    insert into public.events (shop_id, card_id, type, amount, staff_user_id)
    values (c.shop_id, c.id, 'reward_earned', earned, p_staff);
  end if;

  return query select c, earned;
end $$;

-- ---------------------------------------------------------------- Prämie einlösen (atomar)
create or replace function public.redeem_reward(
  p_serial text, p_shop_id uuid, p_staff uuid
) returns public.cards
language plpgsql security definer set search_path = '' as $$
declare c public.cards;
begin
  select * into c from public.cards where serial = upper(p_serial) for update;
  if not found then raise exception 'CARD_NOT_FOUND'; end if;
  if c.shop_id <> p_shop_id then raise exception 'WRONG_SHOP'; end if;
  if c.rewards_available < 1 then raise exception 'NO_REWARD'; end if;

  update public.cards set
    rewards_available = rewards_available - 1,
    rewards_redeemed  = rewards_redeemed + 1
  where id = c.id
  returning * into c;

  insert into public.events (shop_id, card_id, type, amount, staff_user_id)
  values (c.shop_id, c.id, 'redeem', 1, p_staff);
  return c;
end $$;

-- Nur der Server (service_role) darf die Funktionen aufrufen
revoke all on function public.add_stamp(text, uuid, uuid, int)  from public, anon, authenticated;
revoke all on function public.redeem_reward(text, uuid, uuid)    from public, anon, authenticated;
grant execute on function public.add_stamp(text, uuid, uuid, int) to service_role;
grant execute on function public.redeem_reward(text, uuid, uuid)  to service_role;

-- ---------------------------------------------------------------- Statistik je Shop
create or replace function public.shop_stats(p_shop_id uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'cards',            (select count(*) from public.cards where shop_id = p_shop_id),
    'stamps_30d',       (select coalesce(sum(amount),0) from public.events
                          where shop_id = p_shop_id and type = 'stamp'
                            and created_at > now() - interval '30 days'),
    'redeemed_30d',     (select count(*) from public.events
                          where shop_id = p_shop_id and type = 'redeem'
                            and created_at > now() - interval '30 days'),
    'signups_30d',      (select count(*) from public.events
                          where shop_id = p_shop_id and type = 'signup'
                            and created_at > now() - interval '30 days'),
    'apple_devices',    (select count(*) from public.apple_registrations r
                          join public.cards c on c.serial = r.serial
                          where c.shop_id = p_shop_id),
    'open_rewards',     (select coalesce(sum(rewards_available),0) from public.cards
                          where shop_id = p_shop_id)
  )
$$;
revoke all on function public.shop_stats(uuid) from public, anon, authenticated;
grant execute on function public.shop_stats(uuid) to service_role;
