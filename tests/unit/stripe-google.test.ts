import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, verify } from 'node:crypto';
import { formEncode, verifyStripeSignature, mapStatus } from '../../lib/stripe';
import { shopFixture, cardFixture } from './helpers';

test('Stripe: Formular-Kodierung verschachtelter Parameter', () => {
  const q = formEncode({ mode: 'subscription', line_items: [{ price: 'p_1', quantity: 1 }], metadata: { shop_id: 'x' }, skip: undefined });
  assert.equal(decodeURIComponent(q.toString()), 'mode=subscription&line_items[0][price]=p_1&line_items[0][quantity]=1&metadata[shop_id]=x');
});

test('Stripe: Webhook-Signatur', () => {
  const body = '{"id":"evt_1"}';
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', 'whsec_test').update(`${t}.${body}`).digest('hex');
  assert.ok(verifyStripeSignature(body, `t=${t},v1=${sig}`, 'whsec_test'));
  assert.ok(!verifyStripeSignature(body + ' ', `t=${t},v1=${sig}`, 'whsec_test'), 'veränderter Inhalt');
  assert.ok(!verifyStripeSignature(body, `t=${t - 1000},v1=${sig}`, 'whsec_test'), 'zu alt');
  assert.ok(!verifyStripeSignature(body, null, 'whsec_test'));
  assert.equal(mapStatus('unpaid'), 'past_due');
  assert.equal(mapStatus('incomplete_expired'), 'canceled');
});

test('Google Wallet: Speichern-Link ist korrekt signiert', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_ISSUER_ID = '3388000000000000001';
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: 'sa@test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  });
  process.env.PUBLIC_BASE_URL = 'https://stempel.example.de';
  const g = await import('../../lib/google/wallet');
  const url = g.saveUrl(shopFixture(), cardFixture());
  const [h, b, s] = url.split('/').pop()!.split('.');
  assert.ok(verify('RSA-SHA256', Buffer.from(`${h}.${b}`), publicKey, Buffer.from(s, 'base64url')));
  const obj = JSON.parse(Buffer.from(b, 'base64url').toString()).payload.loyaltyObjects[0];
  assert.equal(obj.id, '3388000000000000001.card_K7Q2M9XR4TZB');
  assert.equal(obj.loyaltyPoints.balance.string, '7/10');
  assert.deepEqual(obj.linksModuleData.uris.map((u: any) => u.id), ['review', 'referral']);
});
