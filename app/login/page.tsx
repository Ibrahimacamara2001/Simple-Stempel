'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/browser';

export default function Login() {
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');

  const next = () => new URLSearchParams(location.search).get('next') || '/dashboard';

  useEffect(() => {
    // Nach Klick auf den Link in der Mail ist die Sitzung schon da
    supabase().auth.getSession().then(({ data }) => { if (data.session) location.href = next(); });
    const { data } = supabase().auth.onAuthStateChange((_e, s) => { if (s) location.href = next(); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('busy'); setError('');
    const email = String(new FormData(e.currentTarget).get('email'));
    const { error } = await supabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/login?next=${encodeURIComponent(next())}`, shouldCreateUser: false },
    });
    if (error) { setError('Zu dieser E-Mail gibt es kein Konto. Registriere dich oder frag den Inhaber nach einer Einladung.'); setState('idle'); }
    else setState('sent');
  }

  return (
    <main className="wrap narrow stack" style={{ paddingTop: 64 }}>
      <h1>Händler-Login</h1>
      {state === 'sent' ? (
        <div className="notice ok">Wir haben dir einen Login-Link geschickt. Öffne ihn auf diesem Gerät.</div>
      ) : (
        <form className="panel stack" onSubmit={submit}>
          <div>
            <label htmlFor="email">E-Mail</label>
            <input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          {error && <div className="notice err">{error}</div>}
          <button className="btn big" disabled={state === 'busy'}>Login-Link senden</button>
          <p className="muted small" style={{ textAlign: 'center' }}>Noch kein Konto? <a href="/registrieren">Jetzt 1 Monat gratis testen</a></p>
        </form>
      )}
    </main>
  );
}
