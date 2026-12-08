// "Zu Apple Wallet hinzufügen" → lädt die .pkpass-Datei
import { buildPkpass } from '@/lib/apple/pass';
import { config } from '@/lib/config';
import { cardForCustomer } from '@/lib/customer';

export const runtime = 'nodejs';

export async function GET(req: Request, { params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params;
  if (!config.apple.enabled) return new Response('Apple Wallet ist noch nicht eingerichtet', { status: 503 });
  const found = await cardForCustomer(serial, new URL(req.url).searchParams.get('t'));
  if (!found) return new Response('Karte nicht gefunden', { status: 404 });

  const pkpass = await buildPkpass(found.shop, found.card);
  return new Response(new Uint8Array(pkpass), {
    headers: {
      'content-type': 'application/vnd.apple.pkpass',
      'content-disposition': `attachment; filename="${found.shop.slug}.pkpass"`,
      'cache-control': 'no-store',
    },
  });
}
