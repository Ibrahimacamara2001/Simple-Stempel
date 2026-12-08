import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aesCmac, verifySun, sealKey, openKey } from '../../lib/nfc';

test('AES-CMAC: RFC 4493 Testvektoren', () => {
  const k = Buffer.from('2b7e151628aed2a6abf7158809cf4f3c', 'hex');
  assert.equal(aesCmac(k, Buffer.alloc(0)).toString('hex'), 'bb1d6929e95937287fa37d129b756746');
  assert.equal(aesCmac(k, Buffer.from('6bc1bee22e409f96e93d7e117393172a', 'hex')).toString('hex'), '070a16b46b4d4144f79bdd9dd04a287c');
  assert.equal(aesCmac(k, Buffer.from('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411', 'hex')).toString('hex'),
    'dfa66747de9ae63030ca32611497c827');
});

test('SUN: NXP AN12196 Beispiel wird erkannt', () => {
  const r = verifySun('00000000000000000000000000000000', 'EF963FF7828658A599F3041510671E88', '94EED9EE65337086');
  assert.deepEqual(r, { uid: '04DE5F1EACC040', counter: 61 });
});

test('SUN: manipulierte Signatur oder falscher Schlüssel wird abgelehnt', () => {
  assert.throws(() => verifySun('00000000000000000000000000000000', 'EF963FF7828658A599F3041510671E88', '94EED9EE65337087'), /NFC_BAD/);
  assert.throws(() => verifySun('11111111111111111111111111111111', 'EF963FF7828658A599F3041510671E88', '94EED9EE65337086'), /NFC_BAD/);
  assert.throws(() => verifySun('00000000000000000000000000000000', 'zz', '94EED9EE65337086'), /NFC_BAD_INPUT/);
});

test('Tag-Schlüssel: verschlüsselt speichern und wieder öffnen', () => {
  const sealed = sealKey('00112233445566778899AABBCCDDEEFF', 'geheim');
  assert.equal(openKey(sealed, 'geheim').toUpperCase(), '00112233445566778899AABBCCDDEEFF');
  assert.throws(() => openKey(sealed, 'falsch'));
});
