'use client';
import { useState } from 'react';
import { api } from '@/lib/browser';
import PlanGate from '@/components/PlanGate';

export default function Automations({ shop, onSaved }: { shop: any; onSaved: () => void }) {
  const [f, setF] = useState({
    referral_enabled: shop.referral_enabled, winback_enabled: shop.winback_enabled, winback_days: shop.winback_days,
    winback_bonus: shop.winback_bonus, winback_message: shop.winback_message,
    google_review_url: shop.google_review_url || '', review_message: shop.review_message,
  });
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    try {
      await api(`/api/shops/${shop.id}`, { method: 'PATCH', json: { ...f, winback_days: Number(f.winback_days), winback_bonus: Number(f.winback_bonus) } });
      setMsg({ kind: 'ok', text: 'Gespeichert.' }); onSaved();
    } catch (err: any) { setMsg({ kind: 'err', text: err.message }); }
  }

  return (
    <form className="grid" onSubmit={save} style={{ alignItems: 'start' }}>
      <PlanGate shop={shop} feature="referral">
        <div className="panel stack">
          <h2>Freunde werben</h2>
          <p className="muted small">Jede Karte bekommt einen persönlichen Einladungslink. Kommt der Freund zum ersten Mal, bekommen beide einen Extra-Stempel.</p>
          <label className="check"><input type="checkbox" checked={f.referral_enabled} onChange={(e) => set('referral_enabled', e.target.checked)} />Aktiv</label>
        </div>
      </PlanGate>

      <PlanGate shop={shop} feature="winback">
        <div className="panel stack">
          <h2>Automatisch zurückholen</h2>
          <p className="muted small">War ein Gast länger nicht da, bekommt er eine Nachricht und auf Wunsch einen Bonus-Stempel. Nur mit Werbe-Einwilligung, höchstens einmal pro Zeitraum.</p>
          <label className="check"><input type="checkbox" checked={f.winback_enabled} onChange={(e) => set('winback_enabled', e.target.checked)} />Aktiv</label>
          <div className="row">
            <div style={{ flex: 1 }}><label>Nach … Tagen ohne Besuch</label><input type="number" min={7} max={365} value={f.winback_days} onChange={(e) => set('winback_days', e.target.value)} /></div>
            <div style={{ flex: 1 }}><label>Bonus-Stempel</label><input type="number" min={0} max={3} value={f.winback_bonus} onChange={(e) => set('winback_bonus', e.target.value)} /></div>
          </div>
          <div><label>Text</label><textarea maxLength={150} value={f.winback_message} onChange={(e) => set('winback_message', e.target.value)} /></div>
        </div>
      </PlanGate>

      <PlanGate shop={shop} feature="reviews">
        <div className="panel stack">
          <h2>Google-Bewertungen</h2>
          <p className="muted small">Nach dem 2. Besuch fragt die Karte einmalig freundlich nach einer Bewertung (mit Link auf der Kartenrückseite).</p>
          <div>
            <label>Dein Bewertungslink</label>
            <input value={f.google_review_url} onChange={(e) => set('google_review_url', e.target.value)} placeholder="https://g.page/r/…/review" />
            <p className="muted small" style={{ margin: '6px 0 0' }}>Google Unternehmensprofil → „Nach Rezensionen fragen“ → Link kopieren.</p>
          </div>
          <div><label>Text</label><textarea maxLength={150} value={f.review_message} onChange={(e) => set('review_message', e.target.value)} /></div>
        </div>
      </PlanGate>

      <div className="stack">
        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn big">Speichern</button>
      </div>
    </form>
  );
}
