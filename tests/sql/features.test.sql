-- Datenbank-Tests. Bricht beim ersten Fehler ab (ON_ERROR_STOP).
\set ON_ERROR_STOP 1
\o /dev/null
create or replace function pg_temp.eq(a anyelement, b anyelement, what text) returns void language plpgsql as $$
begin if a is distinct from b then raise exception 'FAIL %: erwartet %, bekommen %', what, b, a; end if;
      raise notice 'ok  %', what; end $$;
create or replace function pg_temp.fails(sql text, code text) returns void language plpgsql as $$
begin execute sql; raise exception 'FAIL: % hätte % werfen müssen', sql, code;
exception when others then
  if sqlerrm not like '%'||code||'%' then raise exception 'FAIL: % warf % statt %', sql, sqlerrm, code; end if;
  raise notice 'ok  % → %', left(sql, 60), code;
end $$;

insert into shops(id, slug, name, stamps_goal, stamp_cooldown_seconds, plan, subscription_status, google_review_url, reward_value_cents)
values ('11111111-1111-1111-1111-111111111111','cafe','Café',10,0,'pro','active','https://g.page/r/x/review',350),
       ('22222222-2222-2222-2222-222222222222','andere','Andere',10,0,'start','trialing',null,0),
       ('33333333-3333-3333-3333-333333333333','abgelaufen','Abgelaufen',10,0,'start','trialing',null,0);
update shops set trial_ends_at = now() - interval '1 day' where slug = 'abgelaufen';

insert into cards(id, shop_id, serial, auth_token, stamps, referral_code)
values ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','WERBER234567','t',0,'REF00001');
insert into cards(id, shop_id, serial, auth_token, stamps, referral_code, referred_by)
values ('aaaaaaaa-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','NEUKUNDE2345','t',0,'REF00002','aaaaaaaa-0000-0000-0000-000000000001');
insert into cards(shop_id, serial, auth_token) values ('33333333-3333-3333-3333-333333333333','ABGELAUFEN23','t');
insert into cards(shop_id, serial, auth_token, referral_code, referred_by)
values ('22222222-2222-2222-2222-222222222222','STARTPLAN234','t','REF00003','aaaaaaaa-0000-0000-0000-000000000001');

-- Freunde werben: erster Besuch → Neukunde 1+1, Werber +1
select pg_temp.eq((select (card).stamps from add_stamp('neukunde2345','11111111-1111-1111-1111-111111111111',null,1)), 2, 'Neukunde bekommt Stempel + Empfehlungsbonus');
select pg_temp.eq((select stamps from cards where serial='WERBER234567'), 1, 'Werber bekommt Empfehlungsbonus');
select pg_temp.eq((select visits from cards where serial='NEUKUNDE2345'), 1, 'Bonus zählt nicht als Besuch');
-- zweiter Besuch: kein weiterer Bonus, aber Bewertungsanfrage (Pro + Link)
select pg_temp.eq((select review_due from add_stamp('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null,1)), true, 'Bewertung nach 2. Besuch fällig');
select pg_temp.eq((select stamps from cards where serial='WERBER234567'), 1, 'kein doppelter Empfehlungsbonus');
select pg_temp.eq((select review_due from add_stamp('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null,1)), false, 'Bewertung nur einmal');
-- Start-Paket: kein Empfehlungsbonus
select pg_temp.eq((select (card).stamps from add_stamp('STARTPLAN234','22222222-2222-2222-2222-222222222222',null,1)), 1, 'Start-Paket ohne Empfehlungsbonus');
-- Überlauf auf Prämie
select pg_temp.eq((select rewards_earned from add_stamp('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null,7)), 1, 'Karte voll → Prämie');
select pg_temp.eq((select stamps from cards where serial='NEUKUNDE2345'), 1, 'Reststempel übertragen');
-- Fehlerfälle
select pg_temp.fails($$select * from add_stamp('ABGELAUFEN23','33333333-3333-3333-3333-333333333333',null,1)$$, 'SUBSCRIPTION_REQUIRED');
select pg_temp.fails($$select * from add_stamp('NEUKUNDE2345','22222222-2222-2222-2222-222222222222',null,1)$$, 'WRONG_SHOP');
select pg_temp.fails($$select * from add_stamp('GIBTSNICHT23','11111111-1111-1111-1111-111111111111',null,1)$$, 'CARD_NOT_FOUND');
select pg_temp.fails($$select * from add_stamp('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null,0)$$, 'BAD_AMOUNT');
update shops set stamp_cooldown_seconds = 60 where slug='cafe';
select pg_temp.fails($$select * from add_stamp('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null,1)$$, 'COOLDOWN');

-- Prämien-Nachweis: fortlaufende Nummern
select pg_temp.eq((select (redemption).number from redeem_reward('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null)), 1, 'Beleg Nr. 1');
select pg_temp.eq((select value_cents from redemptions where number=1), 350, 'Belegwert aus Shop');
select pg_temp.fails($$select * from redeem_reward('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null)$$, 'NO_REWARD');
update cards set rewards_available = 1 where serial='WERBER234567';
select pg_temp.eq((select (redemption).number from redeem_reward('WERBER234567','11111111-1111-1111-1111-111111111111',null)), 2, 'Beleg Nr. 2');

-- NFC: Zähler muss steigen, UID wird gelernt
insert into nfc_tags(id, shop_id, key_enc) values ('bbbbbbbb-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','x');
select pg_temp.eq((select counter from register_nfc_tap('bbbbbbbb-0000-0000-0000-000000000001','04de5f1eacc040',61)), 61, 'NFC-Tipp angenommen');
select pg_temp.eq((select uid from nfc_tags), '04DE5F1EACC040', 'UID gelernt');
select pg_temp.fails($$select * from register_nfc_tap('bbbbbbbb-0000-0000-0000-000000000001','04DE5F1EACC040',61)$$, 'TAP_REPLAY');
select pg_temp.fails($$select * from register_nfc_tap('bbbbbbbb-0000-0000-0000-000000000001','04AAAAAAAAAAAA',62)$$, 'TAG_MISMATCH');
select pg_temp.eq((select counter from register_nfc_tap('bbbbbbbb-0000-0000-0000-000000000001','04DE5F1EACC040',62)), 62, 'nächster Tipp ok');

-- Rate-Limit
select pg_temp.eq((select rate_hit('ip:1', 2, 60)), true, 'Rate 1');
select pg_temp.eq((select rate_hit('ip:1', 2, 60)), true, 'Rate 2');
select pg_temp.eq((select rate_hit('ip:1', 2, 60)), false, 'Rate 3 blockiert');

-- Auswertungen
select pg_temp.eq((select (shop_analytics('11111111-1111-1111-1111-111111111111', 30)->>'returning')::int), 1, 'Wiederkehrende Gäste');
select pg_temp.eq((select json_array_length(shop_analytics('11111111-1111-1111-1111-111111111111', 30)->'per_day')), 30, '30 Tage Verlauf');
select pg_temp.eq((select (shop_analytics('11111111-1111-1111-1111-111111111111', 30)->>'stamps')::int), 12, 'Stempelsumme inkl. Boni (11 Neukunde + 1 Werber)');

-- Rechte: anon darf nichts
set role anon;
select pg_temp.fails($$select * from add_stamp('NEUKUNDE2345','11111111-1111-1111-1111-111111111111',null,1)$$, 'permission denied');
select pg_temp.fails($$select * from cards$$, 'permission denied');
reset role;
\o
\pset tuples_only on
select 'ALLE DATENBANK-TESTS BESTANDEN';
