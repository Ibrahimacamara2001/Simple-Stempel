// Öffentliche Bilder für Google Wallet: /api/img/<slug>/icon.png und /api/img/<slug>/strip-<n>.png
import { shopBySlug } from '@/lib/cards';
import { renderIcon } from '@/lib/stampImage';
import { stripFor } from '@/lib/assets';
import { has } from '@/lib/plans';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  const { slug, file } = await params;
  const shop = await shopBySlug(slug);
  if (!shop) return new Response(null, { status: 404 });

  let png: Buffer | null = null;
  if (file === 'icon.png') {
    png = renderIcon(660, shop.bg_color, shop.accent_color, has(shop, 'design') ? shop.stamp_symbol : 'check');
  } else {
    const m = file.match(/^strip-(\d{1,2})\.png$/);
    const n = m ? Number(m[1]) : -1;
    if (n >= 0 && n <= shop.stamps_goal) {
      // Google empfiehlt 1032×336 px für das Hero-Bild
      png = await stripFor(shop, n, 1032, 336);
    }
  }
  if (!png) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' },
  });
}
