'use client';
import { useState } from 'react';

export default function SignupForm({ slug, refCode, tap }: { slug: string; refCode?: string; tap?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [claim, setClaim] = useState('');
  const [claimed, setClaimed] = useState('');

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError('');
    const f = new FormData(e.currentTarget);
    const res = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        slug, name: f.get('name'), email: f.get('email'), consent: f.get('consent') === 'on',
        website: f.get('website'), ref: refCode, tap,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error || 'Das hat nicht geklappt'); setBusy(false); return; }
    window.location.href = `/k/${slug}/karte/${data.serial}?t=${data.token}${data.stamped ? '&gestempelt=1' : ''}`;
  }

  async function claimTap(e: React.FormEvent) {
    e.preventDefault(); setError('');
    const res = await fetch('/api/nfc/claim', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug, tap, serial: claim }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || 'Das hat nicht geklappt');
    else setClaimed(`Stempel gutgeschrieben ✓ Du hast jetzt ${data.stamps} Stempel. Die Karte in deiner Wallet aktualisiert sich gleich.`);
  }

  if (claimed) return <div className="notice ok">{claimed}</div>;

  return (
    <>
      <form className="panel stack" onSubmit={submit}>
        <div>
          <label htmlFor="name">Vorname (optional)</label>
          <input id="name" name="name" autoComplete="given-name" maxLength={40} />
        </div>
        <div>
          <label htmlFor="email">E-Mail (optional)</label>
          <input id="email" name="email" type="email" autoComplete="email" maxLength={120} />
          <p className="muted small" style={{ margin: '6px 0 0' }}>Nur, falls du dein Handy wechselst und die Karte wiederhaben willst.</p>
        </div>
        <label className="check">
          <input type="checkbox" name="consent" />
          <span>Ich möchte über Aktionen informiert werden (jederzeit widerrufbar).</span>
        </label>
        <input name="website" tabIndex={-1} autoComplete="off" style={{ position: 'absolute', left: -9999 }} aria-hidden />
        {error && <div className="notice err">{error}</div>}
        <button className="btn big" disabled={busy}>{busy ? 'Einen Moment …' : 'Stempelkarte holen'}</button>
      </form>

      {tap && (
        <form className="panel stack" onSubmit={claimTap}>
          <h3>Du hast schon eine Karte?</h3>
          <p className="muted small">Die Kartennummer steht unter dem QR-Code bzw. auf der Rückseite deiner Karte in der Wallet.</p>
          <div className="row">
            <input value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="z. B. K7Q2-M9XR-4TZB" autoCapitalize="characters" style={{ flex: 1 }} />
            <button className="btn secondary">Stempel holen</button>
          </div>
        </form>
      )}
    </>
  );
}
