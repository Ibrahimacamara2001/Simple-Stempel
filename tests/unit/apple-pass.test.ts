import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { testCerts, shopFixture, cardFixture } from './helpers';

const certs = testCerts();
process.env.APPLE_PASS_TYPE_ID = 'pass.test';
process.env.APPLE_TEAM_ID = 'ABCDE12345';
process.env.APPLE_PASS_CERT_PEM = Buffer.from(certs.cert).toString('base64'); // Base64-Variante testen
process.env.APPLE_PASS_KEY_PEM = certs.key;
process.env.APPLE_WWDR_CERT_PEM = certs.ca;
process.env.PUBLIC_BASE_URL = 'https://stempel.example.de';

test('pkpass: Signatur ist mit openssl verifizierbar, Manifest stimmt', async () => {
  const { buildPkpass } = await import('../../lib/apple/pass');
  const zip = await buildPkpass(shopFixture(), cardFixture());
  const out = join(certs.dir, 'x'); mkdirSync(out);
  writeFileSync(join(certs.dir, 'p.pkpass'), zip);
  execFileSync('unzip', ['-q', join(certs.dir, 'p.pkpass'), '-d', out]);
  execFileSync('openssl', ['cms', '-verify', '-binary', '-inform', 'DER', '-in', join(out, 'signature'),
    '-content', join(out, 'manifest.json'), '-CAfile', join(certs.dir, 'ca.pem'), '-purpose', 'any', '-out', '/dev/null'], { stdio: 'pipe' });

  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  for (const f of ['pass.json', 'icon.png', 'icon@2x.png', 'strip.png', 'strip@3x.png']) assert.ok(manifest[f], `${f} im Manifest`);
  const { createHash } = await import('node:crypto');
  assert.equal(createHash('sha1').update(readFileSync(join(out, 'pass.json'))).digest('hex'), manifest['pass.json']);
});

test('pass.json: Felder, Standorte, Bewertungs- und Empfehlungslink', async () => {
  const { buildPassJson } = await import('../../lib/apple/pass');
  const p: any = buildPassJson(shopFixture(), cardFixture({ last_message: 'Heute doppelt!' }), false);
  assert.equal(p.serialNumber, 'K7Q2M9XR4TZB');
  assert.equal(p.webServiceURL, 'https://stempel.example.de/api/apple');
  assert.equal(p.storeCard.headerFields[0].value, '7/10');
  assert.equal(p.locations[0].relevantText, 'Du bist in der Nähe!');
  const keys = p.storeCard.backFields.map((f: any) => f.key);
  assert.deepEqual(keys.slice(0, 3), ['news', 'review', 'referral']);
  assert.match(p.storeCard.backFields[2].value, /\/k\/cafe\?ref=AB12CD34/);
});

test('pass.json: Start-Paket zeigt keine Pro-Funktionen', async () => {
  const { buildPassJson } = await import('../../lib/apple/pass');
  const p: any = buildPassJson(shopFixture({ plan: 'start' }), cardFixture(), false);
  const keys = p.storeCard.backFields.map((f: any) => f.key);
  assert.ok(!keys.includes('review') && !keys.includes('referral'));
});

test('pass.json: Papierstil nutzt Papierfarben statt der Shop-Farben', async () => {
  const { buildPassJson } = await import('../../lib/apple/pass');
  const p: any = buildPassJson(shopFixture({ card_style: 'paper', bg_color: '#000000' }), cardFixture(), false);
  assert.equal(p.backgroundColor, 'rgb(239, 227, 204)');
  assert.equal(p.foregroundColor, 'rgb(43, 36, 32)');
});
