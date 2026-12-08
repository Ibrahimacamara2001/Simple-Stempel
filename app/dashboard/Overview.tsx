'use client';
import { useEffect, useState } from 'react';
import PlanGate from '@/components/PlanGate';

const LABEL: Record<string, string> = {
  signup: 'Neue Karte', stamp: 'Stempel', reward_earned: 'Karte voll', redeem: 'Prämie eingelöst', campaign: 'Nachricht gesendet',
};
const WEEKDAY = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

function Bars({ days }: { days: { day: string; stamps: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.stamps));
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 120 }} role="img" aria-label="Stempel pro Tag, letzte 30 Tage">
        {days.map((d) => (
          <div key={d.day} title={`${new Date(d.day).toLocaleDateString('de-DE')}: ${d.stamps}`}
            style={{ flex: 1, height: `${(d.stamps / max) * 100}%`, minHeight: 2, background: 'var(--text)', opacity: d.stamps ? 0.85 : 0.15, borderRadius: 3 }} />
        ))}
      </div>
      <div className="row between small muted" style={{ marginTop: 6 }}>
        <span>{new Date(days[0].day).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}</span>
        <span>heute</span>
      </div>
    </div>
  );
}

export default function Overview({ data }: { data: any }) {
  const { shop, stats, recent, analytics } = data;
  const [qr, setQr] = useState('');
  const [url, setUrl] = useState('');

  useEffect(() => {
    const u = `${location.origin}/k/${shop.slug}`;
    setUrl(u);
    import('qrcode').then((QR) => QR.toDataURL(u, { width: 600, margin: 1 })).then(setQr);
  }, [shop.slug]);

  const total = (stats?.apple || 0) + (stats?.google || 0);
  const tiles: [string, number | string][] = analytics ? [
    ['Karten gesamt', stats.cards], ['Wiederkehrende Gäste', stats.returning], ['Stempel (30 Tage)', stats.stamps],
    ['Eingelöst (30 Tage)', stats.redeemed], ['Neue Karten (30 Tage)', stats.new_cards], ['Offene Prämien', stats.open_rewards],
  ] : [['Karten gesamt', stats?.cards ?? 0], ['Neue Karten (30 Tage)', stats?.new_cards ?? 0], ['Offene Prämien', stats?.open_rewards ?? 0]];

  return (
    <div className="stack">
      <div className="grid noprint">
        {tiles.map(([l, v]) => <div key={l} className="panel stat"><span className="muted small">{l}</span><b>{v ?? 0}</b></div>)}
      </div>

      <div className="noprint">
        <PlanGate shop={shop} feature="analytics">
          {analytics && (
            <div className="grid">
              <div className="panel stack" style={{ gridColumn: 'span 2' }}>
                <h3>Stempel pro Tag</h3>
                {stats.per_day && <Bars days={stats.per_day} />}
              </div>
              <div className="panel stack">
                <h3>Stoßzeit</h3>
                <p style={{ fontSize: '1.4rem', margin: 0 }}>
                  {stats.peak_weekday ? `${WEEKDAY[stats.peak_weekday]}, ${stats.peak_hour} bis ${stats.peak_hour + 1} Uhr` : 'Noch zu wenig Daten'}
                </p>
                <h3 style={{ marginTop: 16 }}>Karte im Handy</h3>
                <p className="muted" style={{ margin: 0 }}>
                  Apple Wallet {total ? Math.round((stats.apple / total) * 100) : 0} % · Google {total ? Math.round((stats.google / total) * 100) : 0} %
                </p>
              </div>
            </div>
          )}
        </PlanGate>
      </div>

      <div className="grid">
        <div className="panel stack" style={{ textAlign: 'center' }}>
          <h2>{shop.name}: Stempelkarte holen</h2>
          <p className="muted">QR-Code scannen – Karte landet direkt in deiner Wallet. Ohne App.</p>
          {qr && <img src={qr} alt="QR-Code zur Anmeldung" style={{ width: '100%', maxWidth: 280, margin: '0 auto', display: 'block' }} />}
          <p className="small muted" style={{ wordBreak: 'break-all' }}>{url}</p>
          <div className="row noprint" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => print()}>Aufsteller drucken</button>
            <a className="btn secondary" href={url} target="_blank">Seite ansehen</a>
          </div>
        </div>

        <div className="panel noprint">
          <h2>Letzte Aktivität</h2>
          {!recent?.length ? <p className="muted">Noch nichts passiert.</p> : (
            <table><tbody>
              {recent.map((e: any, i: number) => (
                <tr key={i}>
                  <td>{LABEL[e.type] || e.type}{e.amount > 1 && e.type === 'stamp' ? ` ×${e.amount}` : ''}</td>
                  <td className="muted">{e.card?.customer_name || ''}</td>
                  <td className="muted small" style={{ textAlign: 'right' }}>
                    {new Date(e.created_at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  </td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
      </div>
    </div>
  );
}
