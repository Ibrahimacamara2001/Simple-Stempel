// Gemeinsame Stempel-/Einlöse-Logik für Kasse, NFC und Test-Karten
import { after } from 'next/server';
import { db } from './db';
import { notifyCardChanged, shopById } from './cards';
import { dbError } from './http';
import { normalizeSerial, type Card } from './types';

export type StampResult = { card: Card; rewardsEarned: number; referrer: Card | null; reviewDue: boolean };

export async function stampCard(opts: {
  shopId: string; serial: string; staff?: string | null; amount?: number;
  source?: 'scan' | 'nfc' | 'demo' | 'admin';
}): Promise<StampResult> {
  const { data, error } = await db().rpc('add_stamp', {
    p_serial: normalizeSerial(opts.serial), p_shop_id: opts.shopId, p_staff: opts.staff ?? null,
    p_amount: opts.amount ?? 1, p_source: opts.source ?? 'scan',
  });
  if (error) throw dbError(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as {
    card: Card; rewards_earned: number; referrer: Card | null; referrer_earned: number; review_due: boolean;
  };
  const referrer = row.referrer && row.referrer.id ? row.referrer : null;

  const shop = await shopById(opts.shopId);
  if (shop) {
    after(async () => {
      const kind = row.rewards_earned > 0 ? 'reward' : row.review_due ? 'campaign' : 'stamp';
      await notifyCardChanged(shop, row.card, kind);
      if (referrer) await notifyCardChanged(shop, referrer, row.referrer_earned > 0 ? 'reward' : 'stamp');
    });
  }
  return { card: row.card, rewardsEarned: row.rewards_earned, referrer, reviewDue: row.review_due };
}

export async function redeemCard(shopId: string, serial: string, staff: string) {
  const { data, error } = await db().rpc('redeem_reward', {
    p_serial: normalizeSerial(serial), p_shop_id: shopId, p_staff: staff,
  });
  if (error) throw dbError(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { card: Card; redemption: { number: number } };
  const shop = await shopById(shopId);
  if (shop) after(() => notifyCardChanged(shop, row.card, 'redeem'));
  return row;
}
