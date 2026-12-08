-- Erweiterungen: Pakete & Abo, Design, Prämien-Nachweis, Freunde werben,
-- Rückholung, Google-Bewertungen, NFC-Aufsteller, Test-Karten, Rate-Limits, Auswertungen.

-- ---------------------------------------------------------------- Shops
alter table public.shops
  add column plan                  text not null default 'start' check (plan in ('start','plus','pro')),
  add column subscription_status   text not null default 'trialing'
                                     check (subscription_status in ('trialing','active','past_due','canceled','comped')),
  add column trial_ends_at         timestamptz not null default now() + interval '30 days',
  add column stripe_customer_id    text,
  add column stripe_subscription_id text,
  add column reward_value_cents    int  not null default 0 check (reward_value_cents >= 0),
  add column redemption_seq        int  not null default 0,
  add column stamp_symbol          text not null default 'check'
                                     check (stamp_symbol in ('check','star','heart','cup','scissors','paw')),
  add column strip_photo_url       text,
  add column google_review_url     text,
  add column review_message        text not null default 'Danke für deinen Besuch! Hat es dir gefallen? Wir freuen uns über eine Bewertung.',
  add column referral_enabled      boolean not null default true,
  add column winback_enabled       boolean not null default false,
  add column winback_days          int  not null default 30 check (winback_days between 7 and 365),
  add column winback_bonus         int  not null default 1 check (winback_bonus between 0 and 3),
  add column winback_message       text not null default 'Wir vermissen dich! Als kleines Dankeschön haben wir dir einen Stempel geschenkt.',
  add column is_demo               boolean not null default false,
  add column expires_at            timestamptz;

create index on public.shops(expires_at) where is_demo;

-- ---------------------------------------------------------------- Karten
alter table public.cards
  add column visits               int not null default 0,
  add column referral_code        text unique,
  add column referred_by          uuid references public.cards(id) on delete set null,
  add column referral_rewarded    boolean not null default false,
  add column review_requested_at  timestamptz,
  add column winback_sent_at      timestamptz,
  add column wallet               text check (wallet in ('apple','google')),
  add column last_message_at      timestamptz;

update public.cards set referral_code = upper(substr(md5(random()::text), 1, 8)) where referral_code is null;

alter table public.events add column source text not null default 'scan'
  check (source in ('scan','nfc','referral','winback','demo','admin'));

-- ---------------------------------------------------------------- Prämien-Nachweis
create table public.redemptions (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  card_id       uuid references public.cards(id) on delete set null,
  number        int  not null,
  reward_text   text not null,
  value_cents   int  not null default 0,
  staff_user_id uuid,
  created_at    timestamptz not null default now(),
  unique (shop_id, number)
);
create index on public.redemptions(shop_id, created_at);

-- ---------------------------------------------------------------- NFC-Aufsteller (NTAG 424 DNA, SUN)
create table public.nfc_tags (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  label         text not null default 'Theke',
  uid           text,                          -- wird beim ersten Tipp gelernt (7 Byte hex)
  key_enc       text not null,                 -- AES-Schlüssel des Tags, verschlüsselt (NFC_KEY_SECRET)
  last_counter  int  not null default -1,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);
create index on public.nfc_tags(shop_id);

create table public.nfc_taps (
  id          uuid primary key default gen_random_uuid(),
  tag_id      uuid not null references public.nfc_tags(id) on delete cascade,
  shop_id     uuid not null references public.shops(id) on delete cascade,
  counter     int  not null,
  card_id     uuid references public.cards(id) on delete set null,
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  unique (tag_id, counter)
);

-- ---------------------------------------------------------------- Rate-Limits (Anmeldung, Test-Karten)
create table public.rate_hits (
  key        text not null,
  created_at timestamptz not null default now()
);
create index on public.rate_hits(key, created_at);

alter table public.redemptions enable row level security;
alter table public.nfc_tags    enable row level security;
alter table public.nfc_taps    enable row level security;
alter table public.rate_hits   enable row level security;

-- ---------------------------------------------------------------- Helfer: Paket-Funktionen
create or replace function public.shop_has(s public.shops, feature text) returns boolean
language sql immutable set search_path = '' as $$
  select case feature
    when 'referral'  then s.plan in ('plus','pro')
    when 'messages'  then s.plan in ('plus','pro')
    when 'design'    then s.plan in ('plus','pro')
    when 'analytics' then s.plan in ('plus','pro')
    when 'winback'   then s.plan = 'pro'
    when 'reviews'   then s.plan = 'pro'
    else true end
$$;

-- ---------------------------------------------------------------- Stempel buchen (intern)
create or replace function public._apply_stamps(
  p_card_id uuid, p_amount int, p_source text, p_staff uuid, p_count_visit boolean
) returns table (card public.cards, rewards_earned int)
language plpgsql security definer set search_path = '' as $$
declare c public.cards; s public.shops; total int; earned int;
begin
  select * into c from public.cards where id = p_card_id for update;
  select * into s from public.shops where id = c.shop_id;
  total  := c.stamps + p_amount;
  earned := total / s.stamps_goal;
  update public.cards set
    stamps            = total % s.stamps_goal,
    rewards_available = rewards_available + earned,
    total_stamps      = total_stamps + p_amount,
    visits            = visits + case when p_count_visit then 1 else 0 end,
    last_stamp_at     = case when p_count_visit then now() else last_stamp_at end
  where id = c.id returning * into c;

  insert into public.events (shop_id, card_id, type, amount, staff_user_id, source)
  values (c.shop_id, c.id, 'stamp', p_amount, p_staff, p_source);
  if earned > 0 then
    insert into public.events (shop_id, card_id, type, amount, staff_user_id, source)
    values (c.shop_id, c.id, 'reward_earned', earned, p_staff, p_source);
  end if;
  return query select c, earned;
end $$;

-- ---------------------------------------------------------------- Stempel vergeben (öffentlich für den Server)
drop function if exists public.add_stamp(text, uuid, uuid, int);
create or replace function public.add_stamp(
  p_serial text, p_shop_id uuid, p_staff uuid, p_amount int default 1, p_source text default 'scan'
) returns table (card public.cards, rewards_earned int, referrer public.cards, referrer_earned int, review_due boolean)
language plpgsql security definer set search_path = '' as $$
declare
  c public.cards; s public.shops; r public.cards; rec record; earned int; r_earned int := 0;
  first_visit boolean; due boolean := false;
begin
  if p_amount < 1 or p_amount > 10 then raise exception 'BAD_AMOUNT'; end if;

  select * into c from public.cards where serial = upper(p_serial) for update;
  if not found then raise exception 'CARD_NOT_FOUND'; end if;
  if c.shop_id <> p_shop_id then raise exception 'WRONG_SHOP'; end if;

  select * into s from public.shops where id = c.shop_id;
  if not s.active then raise exception 'SHOP_INACTIVE'; end if;
  if not s.is_demo and s.subscription_status not in ('active','comped')
     and not (s.subscription_status = 'trialing' and s.trial_ends_at > now()) then
    raise exception 'SUBSCRIPTION_REQUIRED';
  end if;
  if c.last_stamp_at is not null
     and c.last_stamp_at > now() - make_interval(secs => s.stamp_cooldown_seconds) then
    raise exception 'COOLDOWN';
  end if;

  first_visit := c.visits = 0;
  select * into rec from public._apply_stamps(c.id, p_amount, p_source, p_staff, true);
  c := rec.card; earned := rec.rewards_earned;

  -- Freunde werben: erster Besuch eines geworbenen Gastes → beide +1
  if first_visit and c.referred_by is not null and not c.referral_rewarded
     and s.referral_enabled and public.shop_has(s, 'referral') then
    select * into rec from public._apply_stamps(c.id, 1, 'referral', p_staff, false);
    earned := earned + rec.rewards_earned;
    update public.cards set referral_rewarded = true where id = c.id returning * into c;
    select * into rec from public._apply_stamps(c.referred_by, 1, 'referral', p_staff, false);
    r := rec.card; r_earned := rec.rewards_earned;
  end if;

  -- Google-Bewertung: einmalig nach dem 2. Besuch
  if c.visits = 2 and c.review_requested_at is null and s.google_review_url is not null
     and public.shop_has(s, 'reviews') then
    update public.cards set review_requested_at = now(), last_message = s.review_message, last_message_at = now()
      where id = c.id returning * into c;
    due := true;
  end if;

  return query select c, earned, r, r_earned, due;
end $$;

-- ---------------------------------------------------------------- Prämie einlösen + Beleg mit fortlaufender Nummer
drop function if exists public.redeem_reward(text, uuid, uuid);
create or replace function public.redeem_reward(p_serial text, p_shop_id uuid, p_staff uuid)
returns table (card public.cards, redemption public.redemptions)
language plpgsql security definer set search_path = '' as $$
declare c public.cards; s public.shops; red public.redemptions;
begin
  select * into c from public.cards where serial = upper(p_serial) for update;
  if not found then raise exception 'CARD_NOT_FOUND'; end if;
  if c.shop_id <> p_shop_id then raise exception 'WRONG_SHOP'; end if;
  if c.rewards_available < 1 then raise exception 'NO_REWARD'; end if;

  update public.shops set redemption_seq = redemption_seq + 1 where id = c.shop_id returning * into s;
  update public.cards set rewards_available = rewards_available - 1, rewards_redeemed = rewards_redeemed + 1
    where id = c.id returning * into c;
  insert into public.redemptions (shop_id, card_id, number, reward_text, value_cents, staff_user_id)
    values (s.id, c.id, s.redemption_seq, s.reward_text, s.reward_value_cents, p_staff) returning * into red;
  insert into public.events (shop_id, card_id, type, amount, staff_user_id) values (c.shop_id, c.id, 'redeem', 1, p_staff);
  return query select c, red;
end $$;

-- ---------------------------------------------------------------- NFC-Tipp registrieren (Zähler muss steigen)
create or replace function public.register_nfc_tap(p_tag_id uuid, p_uid text, p_counter int)
returns public.nfc_taps
language plpgsql security definer set search_path = '' as $$
declare t public.nfc_tags; tap public.nfc_taps;
begin
  select * into t from public.nfc_tags where id = p_tag_id and active for update;
  if not found then raise exception 'TAG_NOT_FOUND'; end if;
  if t.uid is not null and t.uid <> upper(p_uid) then raise exception 'TAG_MISMATCH'; end if;
  if p_counter <= t.last_counter then raise exception 'TAP_REPLAY'; end if;
  update public.nfc_tags set last_counter = p_counter, uid = coalesce(uid, upper(p_uid)) where id = t.id;
  insert into public.nfc_taps (tag_id, shop_id, counter) values (t.id, t.shop_id, p_counter) returning * into tap;
  return tap;
end $$;

-- ---------------------------------------------------------------- Rate-Limit
create or replace function public.rate_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.rate_hits where created_at < now() - interval '1 day';
  select count(*) into n from public.rate_hits
    where key = p_key and created_at > now() - make_interval(secs => p_window_seconds);
  if n >= p_limit then return false; end if;
  insert into public.rate_hits(key) values (p_key);
  return true;
end $$;

-- ---------------------------------------------------------------- Auswertungen
create or replace function public.shop_analytics(p_shop_id uuid, p_days int default 30)
returns json language sql stable security definer set search_path = '' as $$
  with ev as (
    select type, amount, created_at at time zone 'Europe/Berlin' as t
    from public.events where shop_id = p_shop_id and created_at > now() - make_interval(days => p_days)
  ), days as (
    select generate_series((now() at time zone 'Europe/Berlin')::date - (p_days - 1),
                           (now() at time zone 'Europe/Berlin')::date, interval '1 day')::date as d
  )
  select json_build_object(
    'cards',         (select count(*) from public.cards where shop_id = p_shop_id),
    'new_cards',     (select count(*) from ev where type = 'signup'),
    'returning',     (select count(*) from public.cards where shop_id = p_shop_id and visits >= 2),
    'stamps',        (select coalesce(sum(amount),0) from ev where type = 'stamp'),
    'redeemed',      (select count(*) from ev where type = 'redeem'),
    'open_rewards',  (select coalesce(sum(rewards_available),0) from public.cards where shop_id = p_shop_id),
    'apple',         (select count(*) from public.cards where shop_id = p_shop_id and wallet = 'apple'),
    'google',        (select count(*) from public.cards where shop_id = p_shop_id and wallet = 'google'),
    'per_day',       (select json_agg(json_build_object('day', d, 'stamps',
                        (select coalesce(sum(amount),0) from ev where type = 'stamp' and t::date = d)) order by d) from days),
    'peak_weekday',  (select extract(isodow from t)::int from ev where type = 'stamp'
                        group by 1 order by sum(amount) desc limit 1),
    'peak_hour',     (select extract(hour from t)::int from ev where type = 'stamp'
                        group by 1 order by sum(amount) desc limit 1),
    'messages_this_month', (select count(*) from public.campaigns where shop_id = p_shop_id
                        and created_at >= date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin')
  )
$$;

-- ---------------------------------------------------------------- Rechte: nur der Server
do $$
declare f text;
begin
  foreach f in array array[
    'public._apply_stamps(uuid,int,text,uuid,boolean)',
    'public.add_stamp(text,uuid,uuid,int,text)',
    'public.redeem_reward(text,uuid,uuid)',
    'public.register_nfc_tap(uuid,text,int)',
    'public.rate_hit(text,int,int)',
    'public.shop_analytics(uuid,int)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
