'use client';
// Betreiber-Bereich: neuen Kunden-Shop anlegen
import { useState } from 'react';
import { api } from '@/lib/browser';
import { useMe } from '@/components/useMe';

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export default function Admin() {
  const { me, error } = useMe();
  const [f, setF] = useState({ name: '', slug: '', reward_text: 'Gratis-Kaffee', stamps_goal: 10, owner_email: '', description: 'Treuekarte', plan: 'pro' });
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <main className="wrap narrow"><div className="notice err">{error}</div></main>;
  if (!me) return <main className="wrap narrow muted">Lädt …</main>;
  if (!me.isAdmin) return <main className="wrap narrow"><div className="notice err">Nur für Admins.</div></main>;

  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      await api('/api/admin/shops', { method: 'POST', json: { ...f, stamps_goal: Number(f.stamps_goal), owner_email: f.owner_email || undefined } });
      setMsg({ kind: 'ok', text: `Shop angelegt. Anmeldeseite: ${location.origin}/k/${f.slug}` });
    } catch (err: any) { setMsg({ kind: 'err', text: err.message }); }
    finally { setBusy(false); }
  }

  return (
    <main className="wrap narrow stack">
      <div className="row between"><h1 style={{ margin: 0 }}>Neuer Shop</h1><a className="btn secondary" href="/dashboard">Zurück</a></div>
      <form className="panel stack" onSubmit={create}>
        <div><label>Name des Ladens</label>
          <input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, slug: slugify(e.target.value) })} /></div>
        <div><label>Kürzel (für den Link /k/…)</label>
          <input required pattern="[a-z0-9\-]{2,40}" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></div>
        <div className="row">
          <div style={{ flex: 2 }}><label>Prämie</label><input value={f.reward_text} onChange={(e) => setF({ ...f, reward_text: e.target.value })} /></div>
          <div style={{ flex: 1 }}><label>Stempel</label><input type="number" min={3} max={20} value={f.stamps_goal} onChange={(e) => setF({ ...f, stamps_goal: Number(e.target.value) })} /></div>
        </div>
        <div><label>Paket (kostenlos freigeschaltet)</label>
          <select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}>
            <option value="start">Start</option><option value="plus">Plus</option><option value="pro">Pro</option>
          </select></div>
        <div><label>E-Mail des Inhabers (bekommt Einladung)</label>
          <input type="email" value={f.owner_email} onChange={(e) => setF({ ...f, owner_email: e.target.value })} /></div>
        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn big" disabled={busy}>Shop anlegen</button>
      </form>
    </main>
  );
}
