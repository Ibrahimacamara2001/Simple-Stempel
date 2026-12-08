// Shop lesen inkl. Statistik (GET) und Einstellungen ändern (PATCH, nur Inhaber)
import { after } from 'next/server';
import { db } from '@/lib/db';
import { refreshAllCards, shopById } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { cleanShopInput } from '@/lib/shopInput';
import { has, isActive, trialDaysLeft } from '@/lib/plans';

export const runtime = 'nodejs';
export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  const { role } = await requireShop(req, id);
  const shop = await shopById(id);
  if (!shop) throw new HttpError(404, 'Shop nicht gefunden');

  const [{ data: stats }, { data: recent }] = await Promise.all([
    db().rpc('shop_analytics', { p_shop_id: id, p_days: 30 }),
    db().from('events').select('type, amount, created_at, card:cards(customer_name, serial)')
      .eq('shop_id', id).order('created_at', { ascending: false }).limit(15),
  ]);
  // Detail-Auswertungen nur ab Plus; Basiszahlen immer
  const full = has(shop, 'analytics');
  const basic = stats && { cards: stats.cards, open_rewards: stats.open_rewards, new_cards: stats.new_cards, messages_this_month: stats.messages_this_month };
  return json({ shop, role, stats: full ? stats : basic, analytics: full, active: isActive(shop), trialDaysLeft: trialDaysLeft(shop), recent });
});

export const PATCH = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const patch = cleanShopInput(await req.json());
  if (!Object.keys(patch).length) throw new HttpError(400, 'Keine Änderungen');
  const current = await shopById(id);
  if (current && 'stamp_symbol' in patch && patch.stamp_symbol !== current.stamp_symbol && !has(current, 'design')) {
    throw new HttpError(402, 'Eigene Stempel-Symbole gibt es ab dem Paket Plus');
  }

  const { data, error } = await db().from('shops')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id).select('*').single();
  if (error) throw new HttpError(400, error.message);

  // alle Karten mit neuem Design/Text neu ausspielen
  after(() => refreshAllCards(data, 'stamp').catch(console.error));
  return json({ shop: data });
});
