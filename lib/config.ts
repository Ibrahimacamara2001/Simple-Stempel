// Zentrale Konfiguration aus Umgebungsvariablen (siehe .env.example)

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Umgebungsvariable ${name} fehlt`);
  return v;
}
const opt = (name: string) => process.env[name] || undefined;

/** PEM-Inhalte dürfen als Text mit \n oder Base64 gesetzt werden. */
function pem(name: string): string | undefined {
  const v = opt(name);
  if (!v) return undefined;
  if (v.includes('-----BEGIN')) return v.replace(/\\n/g, '\n');
  return Buffer.from(v, 'base64').toString('utf8');
}

export const config = {
  appName: process.env.APP_NAME || 'Simple Stempel',
  get baseUrl() {
    return (opt('PUBLIC_BASE_URL') || 'http://localhost:3000').replace(/\/$/, '');
  },
  get adminEmails() {
    return (opt('ADMIN_EMAILS') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  },
  get nfcSecret() { return opt('NFC_KEY_SECRET'); },
  get cronSecret() { return opt('CRON_SECRET'); },
  stripe: {
    get enabled() { return !!(opt('STRIPE_SECRET_KEY') && opt('STRIPE_WEBHOOK_SECRET')); },
    get secretKey() { return req('STRIPE_SECRET_KEY'); },
    get webhookSecret() { return req('STRIPE_WEBHOOK_SECRET'); },
    price(plan: 'start' | 'plus' | 'pro') { return opt(`STRIPE_PRICE_${plan.toUpperCase()}`); },
  },
  supabase: {
    get url() { return req('NEXT_PUBLIC_SUPABASE_URL'); },
    get serviceKey() { return req('SUPABASE_SERVICE_ROLE_KEY'); },
  },
  apple: {
    get enabled() { return !!(opt('APPLE_PASS_TYPE_ID') && opt('APPLE_TEAM_ID') && pem('APPLE_PASS_CERT_PEM') && pem('APPLE_PASS_KEY_PEM')); },
    get passTypeId() { return req('APPLE_PASS_TYPE_ID'); },
    get teamId() { return req('APPLE_TEAM_ID'); },
    get certPem() { return pem('APPLE_PASS_CERT_PEM')!; },
    get keyPem() { return pem('APPLE_PASS_KEY_PEM')!; },
    get keyPassphrase() { return opt('APPLE_PASS_KEY_PASSPHRASE'); },
    get wwdrPem() { return pem('APPLE_WWDR_CERT_PEM')!; },
    get apnsHost() { return opt('APNS_HOST') || 'https://api.push.apple.com'; },
  },
  google: {
    get enabled() { return !!(opt('GOOGLE_ISSUER_ID') && opt('GOOGLE_SERVICE_ACCOUNT_JSON')); },
    get issuerId() { return req('GOOGLE_ISSUER_ID'); },
    get serviceAccount(): { client_email: string; private_key: string } {
      const raw = req('GOOGLE_SERVICE_ACCOUNT_JSON');
      return JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    },
  },
};
