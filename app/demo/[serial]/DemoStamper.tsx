'use client';
import { useState } from 'react';
import CardPreview from '@/components/CardPreview';

export default function DemoStamper({ shop, serial, token, initial }: { shop: any; serial: string; token: string; initial: number }) {
  const [stamps, setStamps] = useState(initial);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function stamp() {
    setBusy(true); setMsg('');
    const res = await fetch('/api/demo/stamp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial, token }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg(d.error || 'Kurz warten und noch einmal'); return; }
    setStamps(d.stamps);
    navigator.vibrate?.(50);
    setMsg(d.rewardsEarned ? `🎉 Karte voll! So sieht die Prämie aus: ${shop.reward_text}` : 'Gestempelt ✓ Schau auf dein Handy – die Wallet-Karte aktualisiert sich gleich.');
  }

  return (
    <div className="stack">
      <CardPreview shop={shop} stamps={stamps} />
      <button className="btn big" onClick={stamp} disabled={busy}>Selbst stempeln</button>
      {msg && <div className="notice ok">{msg}</div>}
    </div>
  );
}
