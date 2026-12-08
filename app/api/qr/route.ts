// QR-Code als SVG für Links dieser App (z. B. Test-Karte auf der Website) – ohne Drittanbieter
import QRCode from 'qrcode';
import { config } from '@/lib/config';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get('u') || '';
  if (!u.startsWith(`${config.baseUrl}/`) || u.length > 500) return new Response('Nur Links dieser App', { status: 400 });
  const svg = await QRCode.toString(u, { type: 'svg', margin: 1, width: 440, errorCorrectionLevel: 'M' });
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' } });
}
