'use client';
import { useState } from 'react';
import { api } from '@/lib/browser';
import { FEATURE_LABEL, PLANS, type Feature } from '@/lib/plans';

const STATUS: Record<string, string> = {
  trialing: 'Testphase', active: 'Aktiv', past_due: 'Zahlung offen', canceled: 'Gekündigt', comped: 'Freigeschaltet',
};

export default function Billing({ shop, active, trialDaysLeft, onChanged }: { shop: any; active: boolean; trialDaysLeft: number; onChanged: () => void }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const hasSub = !!shop.stripe_subscription_id && shop.subscription_status !== 'canceled';

  async function go(path: string, body: object) {
    setBusy(true); setErr('');
    try {
      const r = await api<{ url?: string }>(path, { method: 'POST', json: body });
      if (r.url) location.href = r.url; else onChanged();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="stack">
      <div className="panel row between">
        <div>
          <div className="muted small">Aktuelles Paket</div>
          <h2 style={{ margin: 0 }}>{PLANS[shop.plan as keyof typeof PLANS].name} · {STATUS[shop.subscription_status]}</h2>
          {shop.subscription_status === 'trialing' && <div className="muted">{active ? `Noch ${trialDaysLeft} Tage gratis` : 'Testphase abgelaufen'}</div>}
        </div>
        {hasSub && <button className="btn secondary" disabled={busy} onClick={() => go('/api/billing/portal', { shopId: shop.id })}>Abo verwalten</button>}
      </div>

      <div className="grid">
        {(Object.keys(PLANS) as (keyof typeof PLANS)[]).map((k) => {
          const p = PLANS[k];
          const current = shop.plan === k;
          return (
            <div key={k} className="panel stack" style={current ? { borderColor: 'var(--text)', borderWidth: 2 } : {}}>
              <h3>{p.name}</h3>
              <div><b style={{ fontSize: '1.75rem' }}>{p.price} €</b> <span className="muted">/ Monat netto</span></div>
              <p className="muted small">{p.pitch}</p>
              <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
                <li>Apple & Google Wallet, QR-Stempeln</li>
                <li>Standort-Hinweis, Prämien-Nachweis</li>
                {p.features.map((f: Feature) => <li key={f}>{FEATURE_LABEL[f]}</li>)}
                {Number.isFinite(p.messagesPerMonth) && p.messagesPerMonth > 0 && <li>{p.messagesPerMonth} Nachrichten pro Monat</li>}
                {!Number.isFinite(p.messagesPerMonth) && <li>Unbegrenzt Nachrichten</li>}
              </ul>
              {!hasSub && (
                <div className="row">
                  {!current && shop.subscription_status === 'trialing' && active && (
                    <button className="btn secondary" disabled={busy} onClick={() => go('/api/billing/plan', { shopId: shop.id, plan: k })}>Testen</button>
                  )}
                  <button className="btn" disabled={busy} onClick={() => go('/api/billing/checkout', { shopId: shop.id, plan: k })}>Buchen</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="muted small">Monatlich kündbar. Die restliche Testphase bleibt beim Buchen gratis.</p>
      {err && <div className="notice err">{err}</div>}
    </div>
  );
}
