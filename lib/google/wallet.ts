// Google Wallet: Loyalty-Klasse pro Shop, Loyalty-Objekt pro Karte, "Speichern"-Link per JWT.
import { createSign, randomUUID } from 'node:crypto';
import { config } from '../config';
import { formatSerial, rewardStatus, type Card, type Shop } from '../types';
import { has } from '../plans';
import { referralUrl } from '../apple/pass';
import { cardColors } from '../assets';

const API = 'https://walletobjects.googleapis.com/walletobjects/v1';

const b64url = (v: Buffer | string) => Buffer.from(v).toString('base64url');
function signJwt(payload: object): string {
  const sa = config.google.serviceAccount;
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key);
  return `${head}.${body}.${b64url(sig)}`;
}

let tokenCache: { token: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.token;
  const sa = config.google.serviceAccount;
  const now = Math.floor(Date.now() / 1000);
  const assertion = signJwt({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`Google OAuth: ${res.status} ${await res.text()}`);
  const json = await res.json();
  tokenCache = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return tokenCache.token;
}

async function api(method: string, path: string, body?: object) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}

export const classId = (shop: Shop) => `${config.google.issuerId}.shop_${shop.id.replace(/-/g, '')}`;
export const objectId = (card: Card) => `${config.google.issuerId}.card_${card.serial}`;

const img = (uri: string, text: string) => ({
  sourceUri: { uri },
  contentDescription: { defaultValue: { language: 'de', value: text } },
});

export function classBody(shop: Shop) {
  const v = encodeURIComponent(shop.updated_at);
  return {
    id: classId(shop),
    issuerName: shop.name,
    programName: shop.description,
    programLogo: img(shop.logo_url || `${config.baseUrl}/api/img/${shop.slug}/icon.png?v=${v}`, shop.name),
    hexBackgroundColor: cardColors(shop).bg,
    reviewStatus: 'UNDER_REVIEW',
    countryCode: 'DE',
    multipleDevicesAndHoldersAllowedStatus: 'ONE_USER_ALL_DEVICES',
    merchantLocations: (shop.locations || []).slice(0, 10).map((l) => ({
      latitude: Number(l.latitude), longitude: Number(l.longitude),
    })),
  };
}

export function objectBody(shop: Shop, card: Card) {
  const v = encodeURIComponent(shop.updated_at);
  return {
    id: objectId(card),
    classId: classId(shop),
    state: 'ACTIVE',
    accountId: formatSerial(card.serial),
    accountName: card.customer_name || 'Stammkunde',
    loyaltyPoints: { label: 'Stempel', balance: { string: `${card.stamps}/${shop.stamps_goal}` } },
    secondaryLoyaltyPoints: { label: 'Prämie', balance: { string: rewardStatus(card, shop.reward_text) } },
    barcode: { type: 'QR_CODE', value: card.serial, alternateText: formatSerial(card.serial) },
    heroImage: img(`${config.baseUrl}/api/img/${shop.slug}/strip-${card.stamps}.png?v=${v}`,
      `${card.stamps} von ${shop.stamps_goal} Stempeln`),
    hexBackgroundColor: cardColors(shop).bg,
    textModulesData: [
      { id: 'reward', header: 'Prämie', body: `Nach ${shop.stamps_goal} Stempeln: ${shop.reward_text}` },
      ...(card.last_message ? [{ id: 'news', header: 'Neuigkeiten', body: card.last_message }] : []),
    ],
    linksModuleData: { uris: links(shop, card) },
  };
}

function links(shop: Shop, card: Card) {
  const out: { id: string; uri: string; description: string }[] = [];
  if (card.review_requested_at && shop.google_review_url && has(shop, 'reviews')) {
    out.push({ id: 'review', uri: shop.google_review_url, description: 'Jetzt auf Google bewerten ⭐' });
  }
  const ref = referralUrl(shop, card);
  if (ref && shop.referral_enabled && has(shop, 'referral')) {
    out.push({ id: 'referral', uri: ref, description: 'Freunde werben: beide +1 Stempel' });
  }
  return out;
}

/** Klasse anlegen bzw. aktualisieren (nach Änderungen an Name, Farben, Standorten) */
export async function upsertClass(shop: Shop) {
  const body = classBody(shop);
  const get = await api('GET', `/loyaltyClass/${body.id}`);
  const res = get.status === 404
    ? await api('POST', '/loyaltyClass', body)
    : await api('PUT', `/loyaltyClass/${body.id}`, body);
  if (!res.ok) throw new Error(`Google Klasse: ${res.status} ${await res.text()}`);
}

/** Link für den "Zu Google Wallet hinzufügen"-Button. Das Objekt wird beim Speichern angelegt. */
export function saveUrl(shop: Shop, card: Card): string {
  const sa = config.google.serviceAccount;
  const jwt = signJwt({
    iss: sa.client_email,
    aud: 'google',
    typ: 'savetowallet',
    origins: [config.baseUrl],
    payload: { loyaltyObjects: [objectBody(shop, card)] },
  });
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

/**
 * Objekt aktualisieren; optional eine Nachricht mit Benachrichtigung schicken.
 * Google erlaubt max. 3 Benachrichtigungen pro Karte und 24 h.
 * Gibt false zurück, wenn der Kunde die Karte (noch) nicht gespeichert hat.
 */
export async function updateObject(shop: Shop, card: Card, notify?: { header: string; body: string }) {
  const id = objectId(card);
  const res = await api('PUT', `/loyaltyObject/${id}`, objectBody(shop, card));
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Google Objekt: ${res.status} ${await res.text()}`);
  if (notify) {
    const m = await api('POST', `/loyaltyObject/${id}/addMessage`, {
      message: { id: randomUUID(), header: notify.header, body: notify.body, messageType: 'TEXT_AND_NOTIFY' },
    });
    if (!m.ok) console.warn('Google addMessage', m.status, await m.text());
  }
  return true;
}
