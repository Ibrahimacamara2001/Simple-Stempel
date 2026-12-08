'use client';
// Einrichtungs-Assistent: Name, Prämie, Look, Paket → Shop angelegt, 30 Tage gratis
import { useEffect, useState } from 'react';
import { api, rememberShop, supabase } from '@/lib/browser';
import CardPreview, { SYMBOL_CHAR } from '@/components/CardPreview';
import { PLANS } from '@/lib/plans';
import { CARD_STYLES, CARD_STYLE_NAME } from '@/lib/types';

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

const PRESETS = [
  { label: 'Café', reward: '10. Kaffee gratis', goal: 10, symbol: 'cup' },
  { label: 'Bäckerei', reward: 'Jedes 10. Gebäck gratis', goal: 10, symbol: 'heart' },
  { label: 'Barber / Friseur', reward: '8. Schnitt geschenkt', goal: 8, symbol: 'scissors' },
  { label: 'Nagelstudio', reward: 'Gratis Nail-Art', goal: 6, symbol: 'star' },
  { label: 'Restaurant', reward: 'Jedes 10. Menü gratis', goal: 10, symbol: 'star' },
  { label: 'Tierbedarf', reward: 'Leckerli-Tüte gratis', goal: 8, symbol: 'paw' },
];

export default function Setup() {
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(1);
  const [f, setF] = useState({
    name: '', slug: '', reward_text: '10. Kaffee gratis', stamps_goal: 10, stamp_symbol: 'cup',
    bg_color: '#15282d', accent_color: '#d6a14a', reward_value: '3,50', plan: 'plus', card_style: 'foil',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase().auth.getSession().then(({ data }) => {
      if (!data.session) location.href = '/registrieren';
      else setReady(true);
    });
    const p = new URLSearchParams(location.search).get('paket');
    if (p && p in PLANS) setF((x) => ({ ...x, plan: p }));
  }, []);

  async function finish() {
    setBusy(true); setError('');
    try {
      const { shop } = await api('/api/onboarding', {
        method: 'POST',
        json: { ...f, reward_value_cents: Math.round(parseFloat(f.reward_value.replace(',', '.')) * 100) || 0 },
      });
      rememberShop(shop.id);
      location.href = '/dashboard';
    } catch (e: any) { setError(e.message); setBusy(false); }
  }

  if (!ready) return <main className="wrap narrow muted">Lädt …</main>;

  return (
    <main className="wrap stack">
      <div className="row between"><h1 style={{ margin: 0 }}>Deine Stempelkarte</h1><span className="muted">Schritt {step} von 3</span></div>
      <div className="grid" style={{ alignItems: 'start' }}>
        <div className="panel stack">
          {step === 1 && (<>
            <div><label>Name deines Betriebs</label>
              <input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, slug: slugify(e.target.value) })} placeholder="z. B. Café Lumen" /></div>
            <div><label>Branche</label>
              <div className="row">{PRESETS.map((p) => (
                <button key={p.label} type="button" className="btn secondary small"
                  onClick={() => setF({ ...f, reward_text: p.reward, stamps_goal: p.goal, stamp_symbol: p.symbol })}>{p.label}</button>
              ))}</div></div>
            <div className="row">
              <div style={{ flex: 2 }}><label>Prämie</label><input value={f.reward_text} onChange={(e) => setF({ ...f, reward_text: e.target.value })} /></div>
              <div style={{ flex: 1 }}><label>Stempel</label><input type="number" min={3} max={20} value={f.stamps_goal} onChange={(e) => setF({ ...f, stamps_goal: Number(e.target.value) })} /></div>
            </div>
            <div><label>Wert der Prämie in €</label><input value={f.reward_value} onChange={(e) => setF({ ...f, reward_value: e.target.value })} inputMode="decimal" /></div>
            <button className="btn big" disabled={f.name.trim().length < 2} onClick={() => setStep(2)}>Weiter</button>
          </>)}

          {step === 2 && (<>
            <div><label>Kartenstil</label>
              <div className="style-pick" role="group" aria-label="Kartenstil">
                {CARD_STYLES.map((cs) => (
                  <button key={cs} type="button" aria-pressed={f.card_style === cs} onClick={() => setF({ ...f, card_style: cs })}>{CARD_STYLE_NAME[cs]}</button>
                ))}
              </div></div>
            <div className="row">
              <div style={{ flex: 1 }}><label>Hintergrund</label><input type="color" value={f.bg_color} onChange={(e) => setF({ ...f, bg_color: e.target.value })} /></div>
              <div style={{ flex: 1 }}><label>Stempel</label><input type="color" value={f.accent_color} onChange={(e) => setF({ ...f, accent_color: e.target.value })} /></div>
            </div>
            <div><label>Stempel-Symbol</label>
              <div className="row">{Object.keys(SYMBOL_CHAR).map((s) => (
                <button key={s} type="button" className={`btn ${f.stamp_symbol === s ? '' : 'secondary'}`} style={{ width: 48, padding: 10 }}
                  onClick={() => setF({ ...f, stamp_symbol: s })}>{SYMBOL_CHAR[s]}</button>
              ))}</div></div>
            <div><label>Link für deine Gäste</label>
              <div className="row"><span className="muted small">…/k/</span><input style={{ flex: 1 }} value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} /></div></div>
            <p className="muted small">Logo und Foto lädst du danach im Dashboard hoch.</p>
            <div className="row"><button className="btn secondary" onClick={() => setStep(1)}>Zurück</button><button className="btn" onClick={() => setStep(3)}>Weiter</button></div>
          </>)}

          {step === 3 && (<>
            <label>Paket für deine Testphase (jederzeit wechselbar)</label>
            {(Object.keys(PLANS) as (keyof typeof PLANS)[]).map((k) => (
              <label key={k} className="check panel" style={{ padding: 12, borderColor: f.plan === k ? 'var(--text)' : undefined }}>
                <input type="radio" name="plan" checked={f.plan === k} onChange={() => setF({ ...f, plan: k })} />
                <span><b>{PLANS[k].name}</b> · {PLANS[k].price} €/Monat<br /><span className="muted small">{PLANS[k].pitch}</span></span>
              </label>
            ))}
            <p className="muted small">Die ersten 30 Tage sind gratis, ohne Zahlungsdaten. Danach buchst du im Dashboard.</p>
            {error && <div className="notice err">{error}</div>}
            <div className="row"><button className="btn secondary" onClick={() => setStep(2)}>Zurück</button>
              <button className="btn" disabled={busy} onClick={finish}>{busy ? 'Wird angelegt …' : 'Karte erstellen'}</button></div>
          </>)}
        </div>
        <CardPreview shop={{ ...f, name: f.name || 'Dein Betrieb', fg_color: '#fafaf9', label_color: '#a8a29e' }} stamps={3} name="Lena" />
      </div>
    </main>
  );
}
