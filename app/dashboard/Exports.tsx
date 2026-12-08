'use client';
import { useState } from 'react';
import { supabase } from '@/lib/browser';

export default function Exports({ shop }: { shop: any }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [err, setErr] = useState('');

  async function download(query: string) {
    setErr('');
    const { data } = await supabase().auth.getSession();
    const res = await fetch(`/api/shops/${shop.id}/export?${query}`, { headers: { authorization: `Bearer ${data.session?.access_token}` } });
    if (!res.ok) { setErr((await res.json().catch(() => ({}))).error || 'Export fehlgeschlagen'); return; }
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'export';
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="grid" style={{ alignItems: 'start' }}>
      <div className="panel stack">
        <h2>Prämien-Nachweis</h2>
        <p className="muted small">Jede eingelöste Prämie hat eine fortlaufende Nummer mit Datum und Wert – für deine Steuerberatung. Ersetzt nicht die Registrierkasse.</p>
        <div><label>Monat</label><input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
        <div className="row">
          <button className="btn" onClick={() => download(`type=redemptions&format=pdf&month=${month}`)}>PDF</button>
          <button className="btn secondary" onClick={() => download(`type=redemptions&format=csv&month=${month}`)}>CSV</button>
        </div>
      </div>
      <div className="panel stack">
        <h2>Kundendaten exportieren</h2>
        <p className="muted small">Alle Karten mit Stempelstand, Einwilligung und Kontaktdaten. Deine Daten gehören dir.</p>
        <button className="btn secondary" onClick={() => download('type=cards')}>CSV herunterladen</button>
      </div>
      {err && <div className="notice err">{err}</div>}
    </div>
  );
}
