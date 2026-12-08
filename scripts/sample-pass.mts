// Test ohne Datenbank: baut mit deinen echten Apple-Zertifikaten eine Beispielkarte.
// Aufruf:  npm run sample-pass   → erzeugt beispiel.pkpass (per AirDrop/Mail aufs iPhone schicken)
import { writeFileSync } from 'node:fs';
import { buildPkpass } from '../lib/apple/pass';

const shop: any = {
  id: 'demo', slug: 'demo', name: 'Café Lumen', description: 'Kaffee-Treuekarte', reward_text: 'Gratis-Kaffee',
  stamps_goal: 10, bg_color: '#1c1917', fg_color: '#fafaf9', label_color: '#a8a29e', accent_color: '#f59e0b',
  logo_url: null, relevant_text: 'Du bist in der Nähe – Lust auf einen Kaffee?',
  // Deinen eigenen Standort eintragen, um die Sperrbildschirm-Anzeige zu testen:
  locations: [{ latitude: 52.520008, longitude: 13.404954 }],
  stamp_cooldown_seconds: 30, updated_at: new Date().toISOString(),
};
const card: any = {
  serial: 'DEMO23456789', auth_token: 'demo-token-not-registered-0000', customer_name: 'Test',
  stamps: 7, rewards_available: 0, rewards_redeemed: 0, total_stamps: 7, last_message: null,
};

writeFileSync('beispiel.pkpass', await buildPkpass(shop, card));
console.log('✓ beispiel.pkpass erstellt – per AirDrop oder Mail aufs iPhone schicken und öffnen.');
