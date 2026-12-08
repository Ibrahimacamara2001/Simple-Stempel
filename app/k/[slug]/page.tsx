// Öffentliche Anmeldeseite eines Shops (QR-Aufsteller, Empfehlungslink oder NFC-Tipp ohne gemerkte Karte)
import { notFound } from 'next/navigation';
import { shopBySlug } from '@/lib/cards';
import { has } from '@/lib/plans';
import CardPreview from '@/components/CardPreview';
import SignupForm from './SignupForm';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ ref?: string; tap?: string }> };

export async function generateMetadata({ params }: Props) {
  const shop = await shopBySlug((await params).slug);
  return { title: shop ? `${shop.name} – Stempelkarte` : 'Stempelkarte' };
}

export default async function SignupPage({ params, searchParams }: Props) {
  const shop = await shopBySlug((await params).slug);
  if (!shop || shop.is_demo) notFound();
  const { ref, tap } = await searchParams;
  const referral = !!ref && shop.referral_enabled && has(shop, 'referral');

  return (
    <main className="wrap narrow stack">
      <div style={{ textAlign: 'center' }}>
        <h1>{shop.name}</h1>
        <p className="muted">
          Deine digitale Stempelkarte. {shop.stamps_goal} Stempel sammeln, dann gibt’s: <b>{shop.reward_text}</b>.
        </p>
        {referral && <div className="notice ok">Du wurdest eingeladen: Bei deinem ersten Besuch bekommst du einen Extra-Stempel.</div>}
        {tap && <div className="notice ok">Fast geschafft! Hol dir kurz deine Karte – der Stempel von eben wird direkt gutgeschrieben.</div>}
      </div>
      <CardPreview shop={shop} stamps={0} />
      <SignupForm slug={shop.slug} refCode={referral ? ref : undefined} tap={tap} />
    </main>
  );
}
