// Apple Wallet Webservice: aktuelle Version einer Karte ausliefern
import { config } from '@/lib/config';
import { cardBySerial, shopById } from '@/lib/cards';
import { appleAuth } from '@/lib/apple/webservice';
import { buildPkpass } from '@/lib/apple/pass';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ passTypeId: string; serial: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { passTypeId, serial } = await params;
  if (passTypeId !== config.apple.passTypeId) return new Response(null, { status: 404 });
  if (!(await appleAuth(req, serial))) return new Response(null, { status: 401 });

  const card = await cardBySerial(serial);
  const shop = card && (await shopById(card.shop_id));
  if (!card || !shop) return new Response(null, { status: 404 });

  const modified = new Date(Math.max(new Date(card.updated_at).getTime(), new Date(shop.updated_at).getTime()));
  // Bewusst kein 304: Zeitstempel in Sekunden würden schnelle Doppel-Stempel verschlucken.

  const pkpass = await buildPkpass(shop, card);
  return new Response(new Uint8Array(pkpass), {
    headers: {
      'content-type': 'application/vnd.apple.pkpass',
      'last-modified': modified.toUTCString(),
    },
  });
}
