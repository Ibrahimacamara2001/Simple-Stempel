// Leerer Push an Apple Wallet → iPhone holt sich den aktualisierten Pass.
// Für Wallet-Pässe verlangt Apple Zertifikat-Auth (Pass-Type-Zertifikat), kein .p8-Token.
import http2 from 'node:http2';
import { config } from '../config';

export type PushResult = { token: string; status: number; reason?: string };

export async function pushToDevices(tokens: string[]): Promise<PushResult[]> {
  if (!tokens.length || !config.apple.enabled) return [];

  const client = http2.connect(config.apple.apnsHost, {
    cert: config.apple.certPem,
    key: config.apple.keyPem,
    passphrase: config.apple.keyPassphrase,
  });

  const send = (token: string) =>
    new Promise<PushResult>((resolve) => {
      const req = client.request({
        ':method': 'POST',
        ':path': `/3/device/${token}`,
        'apns-topic': config.apple.passTypeId,
        'content-type': 'application/json',
      });
      let status = 0;
      let body = '';
      req.on('response', (h) => { status = Number(h[':status']); });
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        let reason: string | undefined;
        try { reason = body ? JSON.parse(body).reason : undefined; } catch { /* leer */ }
        resolve({ token, status, reason });
      });
      req.on('error', (e) => resolve({ token, status: 0, reason: e.message }));
      req.end('{}');
    });

  try {
    const results: PushResult[] = [];
    // in Paketen à 50, damit große Kampagnen die Verbindung nicht fluten
    for (let i = 0; i < tokens.length; i += 50) {
      results.push(...(await Promise.all(tokens.slice(i, i + 50).map(send))));
    }
    return results;
  } finally {
    client.close();
  }
}
