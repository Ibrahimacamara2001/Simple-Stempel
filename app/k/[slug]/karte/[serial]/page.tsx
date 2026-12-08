// Kundenseite: Karte zur Wallet hinzufügen, Stand ansehen, Freunde einladen
import { notFound } from 'next/navigation';
import { cardForCustomer } from '@/lib/customer';
import { config } from '@/lib/config';
import { has } from '@/lib/plans';
import { referralUrl } from '@/lib/apple/pass';
import { formatSerial } from '@/lib/types';
import CardPreview from '@/components/CardPreview';
import CardExtras from './CardExtras';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

type Props = {
  params: Promise<{ slug: string; serial: string }>;
  searchParams: Promise<{ t?: string; gestempelt?: string; fehler?: string }>;
};

const FEHLER: Record<string, string> = {
  zuschnell: 'Du wurdest gerade erst gestempelt – nächster Stempel beim nächsten Besuch.',
  inaktiv: 'Stempeln ist bei diesem Betrieb gerade nicht möglich.',
  fehler: 'Das Stempeln hat nicht geklappt. Bitte an der Kasse Bescheid sagen.',
};

export default async function CardPage({ params, searchParams }: Props) {
  const { serial } = await params;
  const { t, gestempelt, fehler } = await searchParams;
  const found = await cardForCustomer(serial, t || null);
  if (!found) notFound();
  const { card, shop } = found;
  const q = `?t=${encodeURIComponent(card.auth_token)}`;
  const ref = shop.referral_enabled && has(shop, 'referral') ? referralUrl(shop, card) : null;
  const inWallet = !!card.wallet;

  return (
    <main className="wrap narrow stack">
      <div style={{ textAlign: 'center' }}>
        {gestempelt ? (
          <>
            <h1>Stempel gesammelt ✓</h1>
            <p className="muted">Du hast jetzt {card.stamps} von {shop.stamps_goal}.{card.rewards_available > 0 ? ` 🎉 ${shop.reward_text} ist einlösbar!` : ''}</p>
          </>
        ) : (
          <>
            <h1>{inWallet ? 'Deine Stempelkarte' : `Fast geschafft${card.customer_name ? `, ${card.customer_name}` : ''}!`}</h1>
            <p className="muted">{inWallet ? 'Die Karte in deiner Wallet ist immer aktuell.' : 'Speichere die Karte in deiner Wallet – dann hast du sie immer dabei.'}</p>
          </>
        )}
        {fehler && <div className="notice warn">{FEHLER[fehler] || FEHLER.fehler}</div>}
      </div>

      <CardPreview shop={shop} stamps={card.stamps} name={card.customer_name} />

      <div className="stack">
        {config.apple.enabled && <a className="btn big" href={`/api/pass/${card.serial}${q}`}>Zu Apple Wallet hinzufügen</a>}
        {config.google.enabled && <a className="btn big secondary" href={`/api/google/${card.serial}${q}`}>Zu Google Wallet hinzufügen</a>}
        {!config.apple.enabled && !config.google.enabled && (
          <div className="notice warn">Die Wallet-Anbindung wird gerade eingerichtet. Zeig bis dahin einfach diese Nummer an der Kasse.</div>
        )}
      </div>

      <CardExtras serial={card.serial} token={card.auth_token} referral={ref} shopName={shop.name} />

      <p className="muted small" style={{ textAlign: 'center' }}>Kartennummer {formatSerial(card.serial)}</p>
    </main>
  );
}
