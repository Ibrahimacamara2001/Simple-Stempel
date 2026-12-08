// Baut die signierte .pkpass-Datei für eine Stempelkarte.
import { createHash } from 'node:crypto';
import { config } from '../config';
import { createZip } from '../zip';
import { signDetached } from './cms';
import { renderIcon, hexToRgb } from '../stampImage';
import { cardColors, fetchImage, isPng, stripFor } from '../assets';
import { has } from '../plans';
import { formatSerial, rewardStatus, type Card, type Shop } from '../types';

const rgb = (hex: string) => `rgb(${hexToRgb(hex).join(', ')})`;

export const referralUrl = (shop: Shop, card: Card) =>
  card.referral_code ? `${config.baseUrl}/k/${shop.slug}?ref=${card.referral_code}` : null;

export function buildPassJson(shop: Shop, card: Card, hasLogo: boolean) {
  const back: object[] = [];
  if (card.last_message) {
    back.push({ key: 'news', label: 'Neuigkeiten', value: card.last_message, changeMessage: '%@' });
  }
  if (card.review_requested_at && shop.google_review_url && has(shop, 'reviews')) {
    back.push({
      key: 'review', label: 'Bewerte uns', value: shop.google_review_url,
      attributedValue: `<a href="${shop.google_review_url}">Jetzt auf Google bewerten ⭐</a>`,
    });
  }
  const ref = referralUrl(shop, card);
  if (ref && shop.referral_enabled && has(shop, 'referral')) {
    back.push({
      key: 'referral', label: 'Freunde werben',
      value: `Teile diesen Link. Beim ersten Besuch deiner Freunde bekommt ihr beide einen Extra-Stempel: ${ref}`,
      attributedValue: `Beim ersten Besuch deiner Freunde bekommt ihr beide einen Extra-Stempel. <a href="${ref}">Link teilen</a>`,
    });
  }
  back.push(
    {
      key: 'howto', label: 'So funktioniert’s',
      value: `Zeig diese Karte bei jedem Einkauf an der Kasse. Nach ${shop.stamps_goal} Stempeln bekommst du: ${shop.reward_text}.`,
    },
    { key: 'total', label: 'Stempel insgesamt', value: card.total_stamps },
    { key: 'cardno', label: 'Kartennummer', value: formatSerial(card.serial) },
    { key: 'powered', label: '', value: `Digitale Stempelkarte von ${config.appName}` },
  );

  return {
    formatVersion: 1,
    passTypeIdentifier: config.apple.passTypeId,
    teamIdentifier: config.apple.teamId,
    serialNumber: card.serial,
    authenticationToken: card.auth_token,
    webServiceURL: `${config.baseUrl}/api/apple`,
    organizationName: shop.name,
    description: `${shop.name} – ${shop.description}`,
    ...(hasLogo ? {} : { logoText: shop.name }),
    backgroundColor: rgb(cardColors(shop).bg),
    foregroundColor: rgb(cardColors(shop).fg),
    labelColor: rgb(cardColors(shop).label),
    sharingProhibited: true,
    ...(shop.is_demo && shop.expires_at ? { expirationDate: shop.expires_at } : {}),
    barcodes: [{
      format: 'PKBarcodeFormatQR', message: card.serial, messageEncoding: 'iso-8859-1', altText: formatSerial(card.serial),
    }],
    locations: (shop.locations || []).slice(0, 10).map((l) => ({
      latitude: Number(l.latitude), longitude: Number(l.longitude), relevantText: l.relevantText || shop.relevant_text,
    })),
    storeCard: {
      headerFields: [{
        key: 'stamps', label: 'STEMPEL', value: `${card.stamps}/${shop.stamps_goal}`, changeMessage: 'Neuer Stempel! Stand: %@',
      }],
      secondaryFields: [
        { key: 'reward', label: 'PRÄMIE', value: shop.reward_text },
        {
          key: 'status', label: 'STATUS', value: rewardStatus(card, shop.reward_text),
          textAlignment: 'PKTextAlignmentRight', changeMessage: '%@',
        },
      ],
      auxiliaryFields: card.customer_name ? [{ key: 'name', label: 'NAME', value: card.customer_name }] : [],
      backFields: back,
    },
  };
}

export async function buildPkpass(shop: Shop, card: Card): Promise<Buffer> {
  const logoRaw = await fetchImage(shop.logo_url);
  const logo = logoRaw && isPng(logoRaw) ? logoRaw : null;
  const files: Record<string, Buffer> = {};

  files['pass.json'] = Buffer.from(JSON.stringify(buildPassJson(shop, card, !!logo)));

  const [s1, s2, s3] = await Promise.all([1, 2, 3].map((k) => stripFor(shop, card.stamps, 375 * k, 123 * k)));
  files['strip.png'] = s1;
  files['strip@2x.png'] = s2;
  files['strip@3x.png'] = s3;

  const sym = has(shop, 'design') ? shop.stamp_symbol : 'check';
  const iconBg = cardColors(shop).bg;
  files['icon.png'] = renderIcon(29, iconBg, shop.accent_color, sym);
  files['icon@2x.png'] = renderIcon(58, iconBg, shop.accent_color, sym);
  files['icon@3x.png'] = renderIcon(87, iconBg, shop.accent_color, sym);
  if (logo) {
    files['logo.png'] = logo;
    files['logo@2x.png'] = logo;
    files['logo@3x.png'] = logo;
  }

  const manifest: Record<string, string> = {};
  for (const [name, data] of Object.entries(files)) manifest[name] = createHash('sha1').update(data).digest('hex');
  files['manifest.json'] = Buffer.from(JSON.stringify(manifest));
  files['signature'] = signDetached({
    content: files['manifest.json'],
    certPem: config.apple.certPem,
    keyPem: config.apple.keyPem,
    keyPassphrase: config.apple.keyPassphrase,
    chainPems: [config.apple.wwdrPem],
  });
  return createZip(files);
}
