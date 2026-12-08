import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Erzeugt eine Test-CA (statt Apple WWDR) und ein damit signiertes Pass-Zertifikat */
export function testCerts() {
  const d = mkdtempSync(join(tmpdir(), 'stempel-'));
  const run = (...a: string[]) => execFileSync('openssl', a, { cwd: d, stdio: 'pipe' });
  run('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.pem', '-days', '2', '-subj', '/CN=Test WWDR');
  run('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'pass.key', '-out', 'pass.csr', '-subj', '/UID=pass.test/CN=Pass Type ID: pass.test');
  run('x509', '-req', '-in', 'pass.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'pass.pem', '-days', '2');
  const r = (f: string) => readFileSync(join(d, f), 'utf8');
  return { dir: d, ca: r('ca.pem'), cert: r('pass.pem'), key: r('pass.key') };
}

export const shopFixture = (o: Record<string, unknown> = {}): any => ({
  id: '11111111-1111-1111-1111-111111111111', slug: 'cafe', name: 'Café Lumen', description: 'Kaffee-Treuekarte',
  reward_text: 'Gratis-Kaffee', reward_value_cents: 350, stamps_goal: 10, bg_color: '#1c1917', fg_color: '#fafaf9',
  label_color: '#a8a29e', accent_color: '#f59e0b', logo_url: null, strip_photo_url: null, stamp_symbol: 'cup',
  locations: [{ latitude: 52.5016, longitude: 13.3411 }], relevant_text: 'Du bist in der Nähe!', stamp_cooldown_seconds: 30,
  google_class_synced_at: null, active: true, updated_at: '2026-12-08T09:00:00Z', plan: 'pro', subscription_status: 'active',
  trial_ends_at: '2027-01-01T00:00:00Z', google_review_url: 'https://g.page/r/test/review', review_message: 'Bewerte uns!',
  referral_enabled: true, winback_enabled: false, winback_days: 30, winback_bonus: 1, winback_message: 'Wir vermissen dich',
  is_demo: false, expires_at: null, ...o,
});

export const cardFixture = (o: Record<string, unknown> = {}): any => ({
  id: 'c1', shop_id: '11111111-1111-1111-1111-111111111111', serial: 'K7Q2M9XR4TZB', auth_token: 'x'.repeat(48),
  customer_name: 'Lena', stamps: 7, rewards_available: 0, rewards_redeemed: 0, total_stamps: 17, visits: 3,
  last_message: null, referral_code: 'AB12CD34', review_requested_at: '2026-12-01T00:00:00Z', wallet: null, ...o,
});
