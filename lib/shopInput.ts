import { HttpError } from './errors';
import { CARD_STYLES, STAMP_SYMBOLS } from './types';

const HEX = /^#[0-9a-fA-F]{6}$/;
const text = (v: unknown, max: number, field: string) => {
  const s = String(v ?? '').trim();
  if (!s) throw new HttpError(400, `${field} darf nicht leer sein`);
  return s.slice(0, max);
};

/** Erlaubte Shop-Felder prüfen und bereinigen (für Anlegen + Bearbeiten) */
export function cleanShopInput(body: Record<string, any>) {
  const out: Record<string, unknown> = {};
  if ('name' in body) out.name = text(body.name, 60, 'Name');
  if ('description' in body) out.description = text(body.description, 60, 'Beschreibung');
  if ('reward_text' in body) out.reward_text = text(body.reward_text, 60, 'Prämie');
  if ('relevant_text' in body) out.relevant_text = text(body.relevant_text, 120, 'Standort-Text');
  if ('stamps_goal' in body) {
    const n = Number(body.stamps_goal);
    if (!Number.isInteger(n) || n < 3 || n > 20) throw new HttpError(400, 'Stempelziel: 3 bis 20');
    out.stamps_goal = n;
  }
  if ('stamp_cooldown_seconds' in body) {
    const n = Number(body.stamp_cooldown_seconds);
    if (!Number.isInteger(n) || n < 0 || n > 86400) throw new HttpError(400, 'Sperrzeit ungültig');
    out.stamp_cooldown_seconds = n;
  }
  for (const k of ['bg_color', 'fg_color', 'label_color', 'accent_color']) {
    if (k in body) {
      if (!HEX.test(body[k])) throw new HttpError(400, `Farbe ${k} muss #RRGGBB sein`);
      out[k] = body[k].toLowerCase();
    }
  }
  if ('logo_url' in body) {
    const u = String(body.logo_url || '').trim();
    if (u && !/^https:\/\/\S+$/.test(u)) throw new HttpError(400, 'Logo-URL muss mit https:// beginnen');
    out.logo_url = u || null;
  }
  if ('locations' in body) {
    if (!Array.isArray(body.locations) || body.locations.length > 10) throw new HttpError(400, 'Max. 10 Standorte');
    out.locations = body.locations.map((l: any) => {
      const lat = Number(l.latitude), lng = Number(l.longitude);
      if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) throw new HttpError(400, 'Koordinaten ungültig');
      return {
        latitude: lat, longitude: lng,
        ...(l.name ? { name: String(l.name).slice(0, 60) } : {}),
        ...(l.relevantText ? { relevantText: String(l.relevantText).slice(0, 120) } : {}),
      };
    });
  }
  if ('active' in body) out.active = !!body.active;
  if ('reward_value_cents' in body) {
    const n = Math.round(Number(body.reward_value_cents));
    if (!Number.isFinite(n) || n < 0 || n > 100000) throw new HttpError(400, 'Wert der Prämie ungültig');
    out.reward_value_cents = n;
  }
  if ('stamp_symbol' in body) {
    if (!STAMP_SYMBOLS.includes(body.stamp_symbol)) throw new HttpError(400, 'Unbekanntes Stempel-Symbol');
    out.stamp_symbol = body.stamp_symbol;
  }
  if ('card_style' in body) {
    if (!CARD_STYLES.includes(body.card_style)) throw new HttpError(400, 'Unbekannter Kartenstil');
    out.card_style = body.card_style;
  }
  if ('google_review_url' in body) {
    const u = String(body.google_review_url || '').trim();
    if (u && !/^https:\/\/\S+$/.test(u)) throw new HttpError(400, 'Bewertungslink muss mit https:// beginnen');
    out.google_review_url = u || null;
  }
  if ('review_message' in body) out.review_message = text(body.review_message, 150, 'Bewertungstext');
  if ('winback_message' in body) out.winback_message = text(body.winback_message, 150, 'Rückhol-Text');
  for (const k of ['referral_enabled', 'winback_enabled']) if (k in body) out[k] = !!body[k];
  if ('winback_days' in body) {
    const n = Number(body.winback_days);
    if (!Number.isInteger(n) || n < 7 || n > 365) throw new HttpError(400, 'Rückholung: 7 bis 365 Tage');
    out.winback_days = n;
  }
  if ('winback_bonus' in body) {
    const n = Number(body.winback_bonus);
    if (!Number.isInteger(n) || n < 0 || n > 3) throw new HttpError(400, 'Bonus: 0 bis 3 Stempel');
    out.winback_bonus = n;
  }
  return out;
}
