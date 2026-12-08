// NFC-Aufsteller mit NXP NTAG 424 DNA ("Secure Unique NFC", SUN).
// Jeder Tipp erzeugt eine URL mit verschlüsselten Daten (UID + Zähler) und einer Signatur (CMAC).
// Abfotografierte oder kopierte Links funktionieren nicht: Der Zähler muss jedes Mal steigen.
// Referenz: NXP AN12196, Abschnitt "SUN message authentication".
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const ZERO_IV = Buffer.alloc(16);

function aesEcb(key: Buffer, block: Buffer): Buffer {
  const c = createCipheriv('aes-128-ecb', key, null);
  c.setAutoPadding(false);
  return Buffer.concat([c.update(block), c.final()]);
}

function shiftLeft(b: Buffer): Buffer {
  const out = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) out[i] = ((b[i] << 1) | (i < 15 ? b[i + 1] >> 7 : 0)) & 0xff;
  return out;
}

/** AES-CMAC nach RFC 4493 */
export function aesCmac(key: Buffer, msg: Buffer): Buffer {
  const L = aesEcb(key, Buffer.alloc(16));
  const k1 = shiftLeft(L); if (L[0] & 0x80) k1[15] ^= 0x87;
  const k2 = shiftLeft(k1); if (k1[0] & 0x80) k2[15] ^= 0x87;

  const n = Math.max(1, Math.ceil(msg.length / 16));
  const complete = msg.length > 0 && msg.length % 16 === 0;
  const last = Buffer.alloc(16);
  if (complete) {
    msg.copy(last, 0, (n - 1) * 16);
    for (let i = 0; i < 16; i++) last[i] ^= k1[i];
  } else {
    const rest = msg.subarray((n - 1) * 16);
    rest.copy(last); last[rest.length] = 0x80;
    for (let i = 0; i < 16; i++) last[i] ^= k2[i];
  }
  let x: Buffer = Buffer.alloc(16);
  for (let i = 0; i < n - 1; i++) {
    const blk = Buffer.from(msg.subarray(i * 16, i * 16 + 16));
    for (let j = 0; j < 16; j++) blk[j] ^= x[j];
    x = aesEcb(key, blk);
  }
  for (let j = 0; j < 16; j++) last[j] ^= x[j];
  return aesEcb(key, last);
}

export type SunResult = { uid: string; counter: number };

/** Prüft picc_data + cmac eines Tipps. Wirft bei ungültiger Signatur. */
export function verifySun(keyHex: string, piccHex: string, cmacHex: string): SunResult {
  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 16 || !/^[0-9a-f]{32}$/i.test(piccHex) || !/^[0-9a-f]{16}$/i.test(cmacHex)) {
    throw new Error('NFC_BAD_INPUT');
  }
  const d = createDecipheriv('aes-128-cbc', key, ZERO_IV);
  d.setAutoPadding(false);
  const plain = Buffer.concat([d.update(Buffer.from(piccHex, 'hex')), d.final()]);

  const tag = plain[0];
  const uidLen = tag & 0x0f;
  if (!(tag & 0x80) || !(tag & 0x40) || uidLen !== 7) throw new Error('NFC_BAD_PICC');
  const uid = plain.subarray(1, 8);
  const ctr = plain.subarray(8, 11);

  const sv2 = Buffer.concat([Buffer.from('3CC300010080', 'hex'), uid, ctr]);
  const sessionKey = aesCmac(key, sv2);
  const full = aesCmac(sessionKey, Buffer.alloc(0));
  const mac = Buffer.from([1, 3, 5, 7, 9, 11, 13, 15].map((i) => full[i]));

  const given = Buffer.from(cmacHex, 'hex');
  if (!timingSafeEqual(mac, given)) throw new Error('NFC_BAD_CMAC');
  return { uid: uid.toString('hex').toUpperCase(), counter: ctr.readUIntLE(0, 3) };
}

// ---------- Tag-Schlüssel verschlüsselt in der Datenbank ablegen (AES-256-GCM)
const master = (secret: string) => createHash('sha256').update(secret).digest();

export function sealKey(keyHex: string, secret: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', master(secret), iv);
  const enc = Buffer.concat([c.update(Buffer.from(keyHex, 'hex')), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}

export function openKey(sealed: string, secret: string): string {
  const [iv, tag, enc] = sealed.split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', master(secret), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('hex');
}

export const newTagKey = () => randomBytes(16).toString('hex').toUpperCase();
