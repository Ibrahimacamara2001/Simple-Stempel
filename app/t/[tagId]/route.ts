// NFC-Aufsteller: Gast hält das Handy an den Aufsteller → diese URL öffnet sich mit Einmal-Code.
// /t/<tagId>?picc=<32 hex>&cmac=<16 hex>
import { db } from '@/lib/db';
import { config } from '@/lib/config';
import { openKey, verifySun } from '@/lib/nfc';
import { cardFromCookie } from '@/lib/cardCookie';
import { stampCard } from '@/lib/stamping';
import { shopById } from '@/lib/cards';
import { HttpError } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const redirect = (path: string) => Response.redirect(new URL(path, config.baseUrl), 303);
const fail = (code: string) => redirect(`/nfc?fehler=${code}`);

export async function GET(req: Request, { params }: { params: Promise<{ tagId: string }> }) {
  const { tagId } = await params;
  const url = new URL(req.url);
  const picc = url.searchParams.get('picc') || '';
  const cmac = url.searchParams.get('cmac') || '';
  if (!config.nfcSecret || !/^[0-9a-f-]{36}$/i.test(tagId)) return fail('ungueltig');

  const { data: tag } = await db().from('nfc_tags').select('*').eq('id', tagId).eq('active', true).maybeSingle();
  if (!tag) return fail('unbekannt');

  let sun;
  try { sun = verifySun(openKey(tag.key_enc, config.nfcSecret), picc, cmac); }
  catch { return fail('ungueltig'); }

  const { data: tap, error } = await db().rpc('register_nfc_tap', { p_tag_id: tagId, p_uid: sun.uid, p_counter: sun.counter });
  if (error) return fail(error.message.includes('TAP_REPLAY') ? 'benutzt' : 'ungueltig');

  const shop = await shopById(tag.shop_id);
  if (!shop) return fail('unbekannt');

  const card = await cardFromCookie(req.headers.get('cookie'), shop.id);
  if (!card) return redirect(`/k/${shop.slug}?tap=${tap.id}`); // Karte holen oder Nummer eingeben

  try {
    await stampCard({ shopId: shop.id, serial: card.serial, source: 'nfc' });
    await db().from('nfc_taps').update({ card_id: card.id, used_at: new Date().toISOString() }).eq('id', tap.id);
    return redirect(`/k/${shop.slug}/karte/${card.serial}?t=${card.auth_token}&gestempelt=1`);
  } catch (e) {
    const code = e instanceof HttpError && e.status === 429 ? 'zuschnell' : e instanceof HttpError && e.status === 402 ? 'inaktiv' : 'fehler';
    return redirect(`/k/${shop.slug}/karte/${card.serial}?t=${card.auth_token}&fehler=${code}`);
  }
}
