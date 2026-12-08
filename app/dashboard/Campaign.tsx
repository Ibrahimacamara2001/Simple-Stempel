'use client';
import { useState } from 'react';
import { api } from '@/lib/browser';
import { PLANS } from '@/lib/plans';
import PlanGate from '@/components/PlanGate';

const IDEAS = ['Heute doppelte Stempel auf alle Getränke ☕', 'Das neue Wochenmenü ist da – komm vorbei!', 'Wir haben am Sonntag ausnahmsweise geöffnet.'];

export default function Campaign({ shop, used, onSent }: { shop: any; used: number; onSent: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const quota = PLANS[shop.plan as 'start' | 'plus' | 'pro'].messagesPerMonth;

  async function send() {
    if (!confirm('Nachricht an alle Gäste mit Werbe-Einwilligung senden?')) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ sent: { apple: number; google: number } }>(`/api/shops/${shop.id}/campaign`, { method: 'POST', json: { message: text } });
      setMsg({ kind: 'ok', text: `Gesendet: ${r.sent.apple} iPhones, ${r.sent.google} Android-Geräte.` });
      setText(''); onSent();
    } catch (e: any) {
      setMsg({ kind: 'err', text: e.message });
    } finally { setBusy(false); }
  }

  return (
    <PlanGate shop={shop} feature="messages">
      <div className="panel stack" style={{ maxWidth: 560 }}>
        <h2>Nachricht an deine Gäste</h2>
        <p className="muted small">
          Erscheint auf dem Sperrbildschirm und auf der Kartenrückseite – nur bei Gästen, die Aktionen zugestimmt haben.
          {Number.isFinite(quota) ? ` Diesen Monat: ${used} von ${quota} genutzt.` : ' Unbegrenzt in deinem Paket.'}
        </p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={150} placeholder="z. B. Heute doppelte Stempel!" />
        <div className="small muted">{text.length}/150</div>
        <div className="row">
          {IDEAS.map((i) => <button key={i} type="button" className="btn secondary small" onClick={() => setText(i)}>{i.slice(0, 28)}…</button>)}
        </div>
        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn big" disabled={busy || text.trim().length < 3} onClick={send}>{busy ? 'Wird gesendet …' : 'Senden'}</button>
      </div>
    </PlanGate>
  );
}
