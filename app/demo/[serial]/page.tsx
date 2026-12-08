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

  return (
    <main className="wrap narrow stack">
      <div style={{ textAlign: 'center' }}>
        <h1>Deine Test-Karte</h1>
        <p className="muted">1. Karte ins Wallet holen · 2. unten selbst stempeln · 3. zusehen, wie sich die Karte live aktualisiert. Nach 24 Stunden ist sie wieder weg.</p>
      </div>
      <div className="stack">
        {config.apple.enabled && <a className="btn big" href={`/api/pass/${card.serial}${q}`}>Zu Apple Wallet hinzufügen</a>}
        {config.google.enabled && <a className="btn big secondary" href={`/api/google/${card.serial}${q}`}>Zu Google Wallet hinzufügen</a>}
      </div>
      <DemoStamper shop={shop} serial={card.serial} token={card.auth_token} initial={card.stamps} />
    </main>
  );
}
