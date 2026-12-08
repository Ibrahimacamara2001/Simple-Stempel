// Pakete und was sie können. Spiegelt public.shop_has() in der Datenbank.
import type { Plan, Shop } from './types';

export type Feature = 'design' | 'messages' | 'referral' | 'analytics' | 'winback' | 'reviews' | 'nfc';

export const PLANS: Record<Plan, { name: string; price: number; messagesPerMonth: number; features: Feature[]; pitch: string }> = {
  start: { name: 'Start', price: 19, messagesPerMonth: 0, features: [], pitch: 'Die digitale Stempelkarte, selbst eingerichtet.' },
  plus: {
    name: 'Plus', price: 29, messagesPerMonth: 4,
    features: ['design', 'messages', 'referral', 'analytics', 'nfc'],
    pitch: 'Für Betriebe, die ihre Gäste aktiv zurückholen.',
  },
  pro: {
    name: 'Pro', price: 39, messagesPerMonth: Infinity,
    features: ['design', 'messages', 'referral', 'analytics', 'nfc', 'winback', 'reviews'],
    pitch: 'Alles drin: unbegrenzt Nachrichten, Rückholung und Google-Bewertungen.',
  },
};

export const FEATURE_LABEL: Record<Feature, string> = {
  design: 'Eigenes Foto und Stempel-Symbol',
  messages: 'Nachrichten an Gäste',
  referral: 'Freunde werben',
  analytics: 'Auswertungen',
  nfc: 'NFC-Aufsteller',
  winback: 'Automatisch zurückholen',
  reviews: 'Google-Bewertungen anfragen',
};

/** Paket, das ein Feature mindestens braucht */
export const minPlanFor = (f: Feature): Plan => (PLANS.plus.features.includes(f) ? 'plus' : 'pro');

export function has(shop: Pick<Shop, 'plan' | 'is_demo'>, f: Feature) {
  return shop.is_demo || PLANS[shop.plan].features.includes(f);
}

/** Darf der Shop gerade stempeln? (Abo aktiv oder Testphase läuft) */
export function isActive(shop: Pick<Shop, 'subscription_status' | 'trial_ends_at' | 'is_demo' | 'active'>, now = Date.now()) {
  if (!shop.active) return false;
  if (shop.is_demo || shop.subscription_status === 'active' || shop.subscription_status === 'comped') return true;
  return shop.subscription_status === 'trialing' && new Date(shop.trial_ends_at).getTime() > now;
}

export function trialDaysLeft(shop: Pick<Shop, 'trial_ends_at'>, now = Date.now()) {
  return Math.max(0, Math.ceil((new Date(shop.trial_ends_at).getTime() - now) / 86_400_000));
}
