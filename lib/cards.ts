// Kernlogik: Karten anlegen, Änderungen an Apple & Google melden.
import { randomBytes } from 'node:crypto';
import { db } from './db';
import { config } from './config';
import { pushToDevices } from './apple/apns';
import * as google from './google/wallet';
import type { Card, Shop } from './types';

export { generateSerial } from './serial';
import { generateSerial } from './serial';

export async function shopBySlug(slug: string): Promise<Shop | null> {
  const { data } = await db().from('shops').select('*').eq('slug', slug).eq('active', true).maybeSingle();
  return data as Shop | null;
}
export async function shopById(id: string): Promise<Shop | null> {
  const { data } = await db().from('shops').select('*').eq('id', id).maybeSingle();
  return data as Shop | null;
}
export async function cardBySerial(serial: string): Promise<Card | null> {
  const { data } = await db().from('cards').select('*').eq('serial', serial.toUpperCase()).maybeSingle();
  return data as Card | null;
}

export async function createCard(shop: Shop, input: { name?: string; email?: string; consent?: boolean; ref?: string }) {
  let referredBy: string | null = null;
  if (input.ref && /^[A-Z0-9]{6,12}$/i.test(input.ref)) {
    const { data } = await db().from('cards').select('id').eq('shop_id', shop.id)
      .eq('referral_code', input.ref.toUpperCase()).maybeSingle();
    referredBy = data?.id ?? null;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db().from('cards').insert({
      shop_id: shop.id,
      serial: generateSerial(),
      referral_code: generateSerial().slice(0, 8),
      referred_by: referredBy,
      auth_token: randomBytes(24).toString('hex'),
      customer_name: input.name?.trim().slice(0, 40) || null,
      customer_email: input.email?.trim().toLowerCase().slice(0, 120) || null,
      marketing_consent: !!input.consent,
    }).select('*').single();
    if (!error) {
      await db().from('events').insert({ shop_id: shop.id, card_id: data.id, type: 'signup' });
      return data as Card;
    }
    if (error.code !== '23505') throw error; // nur bei Kollision von Seriennummer/Code erneut versuchen
  }
  throw new Error('Karte konnte nicht angelegt werden');
}

/** Google-Klasse aktualisieren, wenn sich der Shop seit dem letzten Sync geändert hat */
export async function ensureGoogleClass(shop: Shop) {
  if (!config.google.enabled) return;
  if (shop.google_class_synced_at && shop.google_class_synced_at >= shop.updated_at) return;
  await google.upsertClass(shop);
  const now = new Date().toISOString();
  await db().from('shops').update({ google_class_synced_at: now }).eq('id', shop.id);
  shop.google_class_synced_at = now;
}

async function pushApple(serials: string[]) {
  if (!config.apple.enabled || !serials.length) return 0;
  const { data: regs } = await db().from('apple_registrations').select('push_token').in('serial', serials);
  const tokens: string[] = [...new Set<string>((regs || []).map((r: { push_token: string }) => r.push_token))];
  const results = await pushToDevices(tokens);
  // Abgemeldete Geräte (410 / BadDeviceToken) aufräumen
  const dead = results.filter((r) => r.status === 410 || r.reason === 'BadDeviceToken').map((r) => r.token);
  if (dead.length) await db().from('apple_registrations').delete().in('push_token', dead);
  return results.filter((r) => r.status === 200).length;
}

export type ChangeKind = 'stamp' | 'reward' | 'redeem' | 'campaign';

/** Nach jeder Kartenänderung aufrufen: Apple-Push + Google-Update (Fehler werden nur geloggt) */
export async function notifyCardChanged(shop: Shop, card: Card, kind: ChangeKind) {
  const tasks: Promise<unknown>[] = [pushApple([card.serial])];
  if (config.google.enabled) {
    const notify =
      kind === 'reward' ? { header: 'Prämie freigeschaltet 🎉', body: `Du kannst jetzt einlösen: ${shop.reward_text}` } :
      kind === 'campaign' && card.last_message ? { header: shop.name, body: card.last_message } :
      undefined;
    tasks.push(ensureGoogleClass(shop).then(() => google.updateObject(shop, card, notify)));
  }
  const res = await Promise.allSettled(tasks);
  res.forEach((r) => r.status === 'rejected' && console.error('notifyCardChanged', r.reason));
}

/**
 * Mehrere Karten eines Shops neu ausspielen.
 * - Design-Änderung: alle Karten, ohne Benachrichtigung
 * - Kampagne: nur Gäste mit Werbe-Einwilligung, mit Benachrichtigung
 */
export async function refreshAllCards(shop: Shop, kind: ChangeKind, message?: string, onlyIds?: string[]) {
  const consentOnly = kind === 'campaign';
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  if (message !== undefined) { patch.last_message = message; patch.last_message_at = now; }

  let upd = db().from('cards').update(patch).eq('shop_id', shop.id);
  if (consentOnly) upd = upd.eq('marketing_consent', true);
  if (onlyIds) upd = upd.in('id', onlyIds);
  await upd;

  let apple = 0, googleCount = 0;
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    let q = db().from('cards').select('*').eq('shop_id', shop.id);
    if (consentOnly) q = q.eq('marketing_consent', true);
    if (onlyIds) q = q.in('id', onlyIds);
    const { data } = await q.order('created_at').range(from, from + pageSize - 1);
    const cards = (data || []) as Card[];
    if (!cards.length) break;
    apple += await pushApple(cards.map((c) => c.serial)).catch((e) => { console.error(e); return 0; });
    if (config.google.enabled) {
      await ensureGoogleClass(shop);
      for (let i = 0; i < cards.length; i += 10) {
        const batch = await Promise.allSettled(cards.slice(i, i + 10).map((c) =>
          google.updateObject(shop, c, kind === 'campaign' && message ? { header: shop.name, body: message } : undefined)));
        googleCount += batch.filter((b) => b.status === 'fulfilled' && b.value).length;
      }
    }
    if (cards.length < pageSize) break;
  }
  return { apple, google: googleCount };
}
