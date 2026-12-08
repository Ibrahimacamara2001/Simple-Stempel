import { test } from 'node:test';
import assert from 'node:assert/strict';
import { has, isActive, trialDaysLeft, PLANS } from '../../lib/plans';
import { cleanShopInput } from '../../lib/shopInput';
import { toCsv, redemptionsPdf, monthRange, receiptNo } from '../../lib/report';
import { formatSerial, normalizeSerial, rewardStatus } from '../../lib/types';
import { generateSerial } from '../../lib/serial';
import { readCookie, cookieName } from '../../lib/cardCookie';

test('Pakete: Funktionen und Aktiv-Status', () => {
  assert.ok(!has({ plan: 'start', is_demo: false }, 'messages'));
  assert.ok(has({ plan: 'plus', is_demo: false }, 'referral'));
  assert.ok(!has({ plan: 'plus', is_demo: false }, 'winback'));
  assert.ok(has({ plan: 'start', is_demo: true }, 'winback'), 'Test-Karten zeigen alles');
  assert.equal(PLANS.plus.messagesPerMonth, 4);
  const now = Date.parse('2026-12-08T00:00:00Z');
  assert.ok(isActive({ active: true, is_demo: false, subscription_status: 'trialing', trial_ends_at: '2026-12-10T00:00:00Z' }, now));
  assert.ok(!isActive({ active: true, is_demo: false, subscription_status: 'trialing', trial_ends_at: '2026-12-01T00:00:00Z' }, now));
  assert.ok(isActive({ active: true, is_demo: false, subscription_status: 'comped', trial_ends_at: '2020-01-01T00:00:00Z' }, now));
  assert.ok(!isActive({ active: false, is_demo: false, subscription_status: 'active', trial_ends_at: '2030-01-01T00:00:00Z' }, now));
  assert.equal(trialDaysLeft({ trial_ends_at: '2026-12-10T00:00:00Z' }, now), 2);
});

test('Shop-Eingaben werden geprüft', () => {
  assert.deepEqual(cleanShopInput({ bg_color: '#AABBCC', stamps_goal: '8' }), { bg_color: '#aabbcc', stamps_goal: 8 });
  assert.throws(() => cleanShopInput({ bg_color: 'red' }), /#RRGGBB/);
  assert.throws(() => cleanShopInput({ stamps_goal: 50 }), /3 bis 20/);
  assert.throws(() => cleanShopInput({ stamp_symbol: 'bombe' }), /Symbol/);
  assert.throws(() => cleanShopInput({ card_style: 'neon' }), /Kartenstil/);
  assert.deepEqual(cleanShopInput({ card_style: 'paper' }), { card_style: 'paper' });
  assert.throws(() => cleanShopInput({ logo_url: 'http://unsicher.de/x.png' }), /https/);
  assert.throws(() => cleanShopInput({ locations: [{ latitude: 200, longitude: 0 }] }), /Koordinaten/);
  assert.throws(() => cleanShopInput({ winback_days: 2 }), /7 bis 365/);
});

test('Seriennummern', () => {
  const s = generateSerial();
  assert.match(s, /^[2-9A-HJ-NP-Z]{12}$/);
  assert.equal(formatSerial('K7Q2M9XR4TZB'), 'K7Q2-M9XR-4TZB');
  assert.equal(normalizeSerial('k7q2-m9xr 4tzb'), 'K7Q2M9XR4TZB');
  assert.equal(rewardStatus({ rewards_available: 2, rewards_redeemed: 0 }, 'Kaffee'), '2× Kaffee einlösbar 🎉');
});

test('Karten-Cookie', () => {
  const name = cookieName('11111111-2222-3333-4444-555555555555');
  assert.equal(readCookie(`a=1; ${name}=ABC.tok; b=2`, name), 'ABC.tok');
  assert.equal(readCookie('a=1', name), null);
});

test('CSV für Excel (Semikolon, BOM, Escaping)', () => {
  const csv = toCsv([{ a: 'x;y', b: 'sag "hi"' }], [['a', 'A'], ['b', 'B']]);
  assert.ok(csv.startsWith('﻿A;B\r\n'));
  assert.ok(csv.includes('"x;y";"sag ""hi"""'));
});

test('Prämien-Nachweis als PDF', async () => {
  assert.equal(receiptNo(42), 'P-00042');
  assert.deepEqual(monthRange('2026-12'), ['2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z']);
  const rows = Array.from({ length: 60 }, (_, i) => ({ number: i + 1, created_at: '2026-12-05T10:00:00Z', reward_text: 'Gratis-Kaffee – groß', value_cents: 350 }));
  const pdf = Buffer.from(await redemptionsPdf({ shopName: 'Café Lumen', period: '2026-12', rows }));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  const { PDFDocument } = await import('pdf-lib');
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 2, '60 Zeilen → 2 Seiten');
});
