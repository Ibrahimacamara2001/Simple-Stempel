'use client';
import { useState, type ReactNode } from 'react';
import CardPreview from '@/components/CardPreview';

export default function DemoStamper({ shop, serial, token, initial, orderUrl, closeUrl, wallet }: {
  shop: any; serial: string; token: string; initial: number; orderUrl: string; closeUrl: string; wallet?: ReactNode;
}) {
  const [stamps, setStamps] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function stamp() {
    setBusy(true); setError('');
    const res = await fetch('/api/demo/stamp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial, token }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    // Kein Erfolgstext: die Karte selbst zeigt den neuen Stempel
    if (!res.ok) { setError(d.error || 'Kurz warten und noch einmal'); return; }
    setStamps(d.stamps);
    navigator.vibrate?.(50);
  }

  return (
    <>
      <CardPreview shop={shop} stamps={stamps} />
      {wallet}
      <button className="btn big" onClick={stamp} disabled={busy}>Selbst stempeln</button>
      {error && <p className="muted small" role="status" style={{ margin: 0, textAlign: 'center' }}>{error}</p>}
      <div className="demo-actions">
        <a className="btn big gold" href={orderUrl}>Karte bestellen</a>
        <a className="btn big secondary" href={closeUrl}>Schließen</a>
      </div>
    </>
  );
}
