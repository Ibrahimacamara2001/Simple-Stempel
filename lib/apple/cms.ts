// PKCS#7 / CMS "detached" Signatur für die manifest.json eines Apple-Passes.
// Ohne Fremdbibliothek: kleiner DER-Encoder + Node-Crypto.
import { createHash, createPrivateKey, sign, X509Certificate, KeyObject } from 'node:crypto';

// ---------- DER-Bausteine
function len(n: number): Buffer {
  if (n < 0x80) return Buffer.from([n]);
  const bytes: number[] = [];
  while (n > 0) { bytes.unshift(n & 0xff); n >>= 8; }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}
const tlv = (tag: number, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), len(body.length), body]);
};
const seq = (...p: Buffer[]) => tlv(0x30, ...p);
const set = (...p: Buffer[]) => tlv(0x31, ...p);
const octet = (b: Buffer) => tlv(0x04, b);
const int = (n: number) => tlv(0x02, Buffer.from([n]));
const nul = () => Buffer.from([0x05, 0x00]);
const ctx = (n: number, ...p: Buffer[]) => tlv(0xa0 + n, ...p); // [n] constructed

function oid(dotted: string): Buffer {
  const [a, b, ...rest] = dotted.split('.').map(Number);
  const out = [40 * a + b];
  for (const v of rest) {
    const chunk: number[] = [v & 0x7f];
    let x = v >>> 7;
    while (x > 0) { chunk.unshift((x & 0x7f) | 0x80); x >>>= 7; }
    out.push(...chunk);
  }
  return tlv(0x06, Buffer.from(out));
}

function utcTime(d: Date): Buffer {
  const p = (n: number) => String(n).padStart(2, '0');
  const s = `${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
            `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  return tlv(0x17, Buffer.from(s, 'ascii'));
}

// ---------- minimaler DER-Leser (für Issuer + Seriennummer aus dem Zertifikat)
type Node = { tag: number; start: number; headerLen: number; len: number };
function read(buf: Buffer, pos: number): Node {
  const tag = buf[pos];
  let l = buf[pos + 1];
  let h = 2;
  if (l & 0x80) {
    const n = l & 0x7f;
    l = 0;
    for (let i = 0; i < n; i++) l = (l << 8) | buf[pos + 2 + i];
    h += n;
  }
  return { tag, start: pos, headerLen: h, len: l };
}
const raw = (buf: Buffer, n: Node) => buf.subarray(n.start, n.start + n.headerLen + n.len);
function children(buf: Buffer, n: Node): Node[] {
  const out: Node[] = [];
  let p = n.start + n.headerLen;
  const end = p + n.len;
  while (p < end) { const c = read(buf, p); out.push(c); p += c.headerLen + c.len; }
  return out;
}

function issuerAndSerial(certDer: Buffer): Buffer {
  const cert = read(certDer, 0);
  const tbs = children(certDer, cert)[0];
  const f = children(certDer, tbs);
  const i = f[0].tag === 0xa0 ? 1 : 0; // optionales [0] version
  const serial = f[i];
  const issuer = f[i + 2];
  return seq(raw(certDer, issuer), raw(certDer, serial));
}

function pemToDer(pem: string): Buffer {
  return new X509Certificate(pem).raw;
}

const OID = {
  data: '1.2.840.113549.1.7.1',
  signedData: '1.2.840.113549.1.7.2',
  sha256: '2.16.840.1.101.3.4.2.1',
  rsa: '1.2.840.113549.1.1.1',
  ecdsaSha256: '1.2.840.10045.4.3.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
};

export function signDetached(opts: {
  content: Buffer;
  certPem: string;
  keyPem: string;
  keyPassphrase?: string;
  chainPems?: string[];
  signingTime?: Date;
}): Buffer {
  const key: KeyObject = createPrivateKey({ key: opts.keyPem, passphrase: opts.keyPassphrase });
  const certDer = pemToDer(opts.certPem);
  const chainDer = (opts.chainPems || []).filter(Boolean).map(pemToDer);

  const digest = createHash('sha256').update(opts.content).digest();
  const sha256Alg = seq(oid(OID.sha256), nul());

  // Signierte Attribute (DER-SET → Elemente sortiert)
  const attrs = [
    seq(oid(OID.contentType), set(oid(OID.data))),
    seq(oid(OID.signingTime), set(utcTime(opts.signingTime || new Date()))),
    seq(oid(OID.messageDigest), set(octet(digest))),
  ].sort(Buffer.compare);

  const signedAttrsForSig = set(...attrs);           // mit SET-Tag 0x31 signieren
  const signedAttrsImplicit = ctx(0, ...attrs);       // in SignerInfo als [0] IMPLICIT

  const isEc = key.asymmetricKeyType === 'ec';
  const signature = sign('sha256', signedAttrsForSig, isEc ? { key, dsaEncoding: 'der' } : key);
  const sigAlg = isEc ? seq(oid(OID.ecdsaSha256)) : seq(oid(OID.rsa), nul());

  const signerInfo = seq(
    int(1),
    issuerAndSerial(certDer),
    sha256Alg,
    signedAttrsImplicit,
    sigAlg,
    octet(signature),
  );

  const signedData = seq(
    int(1),
    set(sha256Alg),
    seq(oid(OID.data)),                               // detached: kein eContent
    ctx(0, certDer, ...chainDer),                     // certificates [0] IMPLICIT
    set(signerInfo),
  );

  return seq(oid(OID.signedData), ctx(0, signedData));
}
