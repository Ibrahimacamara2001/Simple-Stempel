'use client';
// Self-Service: Betrieb legt ein Konto an (Login-Link per E-Mail), danach geht es zur Einrichtung
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/browser';

export default function Register() {
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => { if (data.session) location.href = '/einrichten'; });
    const { data } = supabase().auth.onAuthStateChange((_e, s) => { if (s) location.href = '/einrichten'; });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('agb') !== 'on') { setError('Bitte AGB und Datenschutz bestätigen'); return; }
    setState('busy'); setError('');
    const plan = new URLSearchParams(location.search).get('paket') || '';
    const { error } = await supabase().auth.signInWithOtp({
      email: String(f.get('email')),
      options: { emailRedirectTo: `${location.origin}/einrichten${plan ? `?paket=${plan}` : ''}`, shouldCreateUser: true },
    });
    if (error) { setError(error.message); setState('idle'); } else setState('sent');
  }

  return (
    <main className="wrap narrow stack" style={{ paddingTop: 48 }}>
      <h1>Stempelkarte starten</h1>
      <p className="muted">1 Monat gratis · keine Einrichtungsgebühr · monatlich kündbar</p>
      {state === 'sent' ? (
        <div className="notice ok">Fast geschafft: Wir haben dir einen Link geschickt. Öffne ihn auf diesem Gerät, um deine Karte einzurichten.</div>
      ) : (
        <form className="panel stack" onSubmit={submit}>
          <div><label htmlFor="email">E-Mail deines Betriebs</label><input id="email" name="email" type="email" required autoComplete="email" /></div>
          <label className="check"><input type="checkbox" name="agb" />
            <span>Ich akzeptiere die <a href="/agb" target="_blank">AGB</a> und habe die <a href="/datenschutz" target="_blank">Datenschutzerklärung</a> gelesen.</span>
          </label>
          {error && <div className="notice err">{error}</div>}
          <button className="btn big" disabled={state === 'busy'}>Weiter</button>
          <p className="muted small" style={{ textAlign: 'center' }}>Schon registriert? <a href="/login">Zum Login</a></p>
        </form>
      )}
    </main>
  );
}
