'use client';
import { useEffect, useState } from 'react';

export default function CardExtras({ serial, token, referral, shopName }: {
  serial: string; token: string; referral: string | null; shopName: string;
}) {
  const [copied, setCopied] = useState(false);

  // Karte in diesem Browser merken → NFC-Tipps funktionieren ohne Eingabe
  useEffect(() => {
    fetch('/api/remember', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial, token }) })
      .catch(() => {});
  }, [serial, token]);

  if (!referral) return null;

  async function share() {
    const text = `Hol dir die Stempelkarte von ${shopName} – bei deinem ersten Besuch bekommen wir beide einen Extra-Stempel!`;
    if (navigator.share) { await navigator.share({ title: shopName, text, url: referral! }).catch(() => {}); return; }
    await navigator.clipboard.writeText(`${text} ${referral}`);
    setCopied(true);
  }

  return (
    <div className="panel stack" style={{ textAlign: 'center' }}>
      <h3>Freunde werben</h3>
      <p className="muted small">Beim ersten Besuch deiner Freunde bekommt ihr beide einen Extra-Stempel.</p>
      <button className="btn secondary" onClick={share}>{copied ? 'Link kopiert ✓' : 'Einladung teilen'}</button>
    </div>
  );
}
