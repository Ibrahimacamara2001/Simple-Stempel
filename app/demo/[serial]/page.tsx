// Test-Karte: ins Wallet holen und selbst abstempeln
import { notFound } from 'next/navigation';
import { cardForCustomer } from '@/lib/customer';
import { config } from '@/lib/config';
import DemoStamper from './DemoStamper';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false }, title: 'Deine Test-Karte' };

export default async function DemoPage({ params, searchParams }: {
  params: Promise<{ serial: string }>; searchParams: Promise<{ t?: string }>;
}) {
  const { serial } = await params;
  const { t } = await searchParams;
  const found = await cardForCustomer(serial, t || null);
  if (!found || !found.shop.is_demo) notFound();
  const { card, shop } = found;
  const q = `?t=${encodeURIComponent(card.auth_token)}`;
  // Schließen führt zurück zur Website, von der die Test-Karte kam
  const website = process.env.WEBSITE_URL || 'https://simple-stempel-webseite.vercel.app';

  return (
    <main className="demo">
      <DemoStamper shop={shop} serial={card.serial} token={card.auth_token} initial={card.stamps}
        orderUrl="/registrieren?paket=plus" closeUrl={website}
        wallet={(config.apple.enabled || config.google.enabled) && (
          <div className="demo-actions">
            {config.apple.enabled && <a className="btn big secondary" href={`/api/pass/${card.serial}${q}`}>Apple Wallet</a>}
            {config.google.enabled && <a className="btn big secondary" href={`/api/google/${card.serial}${q}`}>Google Wallet</a>}
          </div>
        )} />
    </main>
  );
}
