// Test-Karte ohne Anmeldung (für die Website). Hält 24 Stunden, dann löscht der Cron sie.
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { config } from '@/lib/config';
import { createCard } from '@/lib/cards';
import { handle, HttpError } from '@/lib/http';
import { limit } from '@/lib/rate';
import { cleanShopInput } from '@/lib/shopInput';
import { preflight, withCors } from '@/lib/cors';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

const BRANCHEN: Record<string, { reward: string; goal: number; symbol: string; product?: string }> = {
  cafe: { reward: '10. Kaffee gratis', goal: 10, symbol: 'cup', product: 'kaffee' },
  acai: { reward: '6. Bowl gratis', goal: 6, symbol: 'heart', product: 'acai' },
  baeckerei: { reward: 'Jedes 10. Gebäck gratis', goal: 10, symbol: 'heart', product: 'croissant' },
  barber: { reward: '8. Schnitt geschenkt', goal: 8, symbol: 'scissors' },
  friseur: { reward: 'Pflege-Upgrade gratis', goal: 6, symbol: 'scissors' },
  nagelstudio: { reward: 'Gratis Nail-Art', goal: 6, symbol: 'star' },
  pizzeria: { reward: '10. Pizza aufs Haus', goal: 10, symbol: 'star', product: 'pizza' },
  tierbedarf: { reward: 'Leckerli-Tüte gratis', goal: 8, symbol: 'paw' },
};

const inner = handle(async (req) => {
  await limit(req, 'demo', 5, 3600);
  const body = await req.json().catch(() => ({}));
  const b = BRANCHEN[body.branche] || BRANCHEN.cafe;
  const name = String(body.name || '').trim().slice(0, 40) || 'Mein Betrieb';
  const wanted = Number(body.stamps_goal);
  const goal = Number.isInteger(wanted) && wanted >= 3 && wanted <= 12 ? wanted : b.goal;

  const input = cleanShopInput({
    name, reward_text: String(body.reward_text || b.reward).slice(0, 60), stamps_goal: goal,
    bg_color: body.bg_color || '#1c1917', accent_color: body.accent_color || '#f59e0b',
    stamp_symbol: body.stamp_symbol === 'photo' ? b.symbol : body.stamp_symbol || b.symbol, card_style: body.card_style || 'foil', description: 'Test-Stempelkarte',
    relevant_text: 'Das ist deine Test-Karte. So meldet sich die Karte, wenn Gäste in der Nähe sind.',
    stamp_cooldown_seconds: 2,
  });
  const { data: shop, error } = await db().from('shops').insert({
    ...input, stamp_image_url: body.stamp_symbol === 'photo' && b.product ? `${config.baseUrl}/stamps/${b.product}.png` : null,
    slug: `demo-${randomBytes(5).toString('hex')}`, is_demo: true, plan: 'pro', subscription_status: 'comped',
    expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
  }).select('*').single();
  if (error) throw new HttpError(500, 'Test-Karte konnte nicht erstellt werden');

  const card = await createCard(shop, { name: String(body.customer || 'Gast').slice(0, 20) });
  await db().from('cards').update({ stamps: Math.min(3, shop.stamps_goal - 1) }).eq('id', card.id);
  return Response.json({ url: `${config.baseUrl}/demo/${card.serial}?t=${card.auth_token}` }, { status: 201 });
});

export async function POST(req: Request, ctx: unknown) {
  return withCors(req, await inner(req, ctx));
}
