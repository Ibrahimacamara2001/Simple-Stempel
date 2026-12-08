export type ShopLocation = { latitude: number; longitude: number; relevantText?: string; name?: string };
export type Plan = 'start' | 'plus' | 'pro';
export type StampSymbol = 'check' | 'star' | 'heart' | 'cup' | 'scissors' | 'paw';
export const STAMP_SYMBOLS: StampSymbol[] = ['check', 'star', 'heart', 'cup', 'scissors', 'paw'];
export type CardStyle = 'foil' | 'metal' | 'glass' | 'paper';
export const CARD_STYLES: CardStyle[] = ['foil', 'metal', 'glass', 'paper'];
export const CARD_STYLE_NAME: Record<CardStyle, string> = { foil: 'Folie', metal: 'Metall', glass: 'Glas', paper: 'Papier' };
/** Papierkarten haben feste Papierfarben, die Stempelfarbe bleibt frei */
export const PAPER = { bg: '#efe3cc', fg: '#2b2420', label: '#7a6c5d' };

export type Shop = {
  id: string;
  slug: string;
  name: string;
  description: string;
  reward_text: string;
  reward_value_cents: number;
  stamps_goal: number;
  bg_color: string;
  fg_color: string;
  label_color: string;
  accent_color: string;
  logo_url: string | null;
  strip_photo_url: string | null;
  /** Freigestelltes Produktfoto, ersetzt das Symbol auf gestempelten Feldern */
  stamp_image_url: string | null;
  stamp_symbol: StampSymbol;
  card_style: CardStyle;
  locations: ShopLocation[];
  relevant_text: string;
  stamp_cooldown_seconds: number;
  google_class_synced_at: string | null;
  active: boolean;
  updated_at: string;
  plan: Plan;
  subscription_status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'comped';
  trial_ends_at: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  google_review_url: string | null;
  review_message: string;
  referral_enabled: boolean;
  winback_enabled: boolean;
  winback_days: number;
  winback_bonus: number;
  winback_message: string;
  is_demo: boolean;
  expires_at: string | null;
};

export type Card = {
  id: string;
  shop_id: string;
  serial: string;
  auth_token: string;
  customer_name: string | null;
  customer_email: string | null;
  marketing_consent: boolean;
  stamps: number;
  rewards_available: number;
  rewards_redeemed: number;
  total_stamps: number;
  visits: number;
  last_stamp_at: string | null;
  last_message: string | null;
  last_message_at: string | null;
  referral_code: string | null;
  referred_by: string | null;
  review_requested_at: string | null;
  winback_sent_at: string | null;
  wallet: 'apple' | 'google' | null;
  google_object_created: boolean;
  created_at: string;
  updated_at: string;
};

/** K7Q2M9XR4TZB → K7Q2-M9XR-4TZB */
export const formatSerial = (s: string) => s.match(/.{1,4}/g)!.join('-');
/** Eingabe normalisieren: Leerzeichen/Bindestriche weg, Großbuchstaben */
export const normalizeSerial = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Statustext für eingelöste/verfügbare Prämien */
export function rewardStatus(card: Pick<Card, 'rewards_available' | 'rewards_redeemed'>, reward: string) {
  if (card.rewards_available > 0) return `${card.rewards_available}× ${reward} einlösbar 🎉`;
  if (card.rewards_redeemed > 0) return 'eingelöst ✓';
  return 'noch nicht erreicht';
}

export const euro = (cents: number) =>
  (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

/** Kartendaten, die das Kassenpersonal sehen darf */
export const publicCard = (c: Card) => ({
  serial: c.serial, name: c.customer_name, stamps: c.stamps, visits: c.visits,
  rewards_available: c.rewards_available, total_stamps: c.total_stamps, last_stamp_at: c.last_stamp_at,
});
