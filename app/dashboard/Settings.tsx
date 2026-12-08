'use client';
import { useState } from 'react';
import { api } from '@/lib/browser';
import CardPreview, { SYMBOL_CHAR } from '@/components/CardPreview';
import { has } from '@/lib/plans';
import { supabase } from '@/lib/browser';
import { CARD_STYLES, CARD_STYLE_NAME } from '@/lib/types';

const SYMBOL_NAME: Record<string, string> = { check: 'Haken', star: 'Stern', heart: 'Herz', cup: 'Tasse', scissors: 'Schere', paw: 'Pfote' };

type Loc = { latitude: number | string; longitude: number | string; name?: string; relevantText?: string };

export default function Settings({ shop, onSaved }: { shop: any; onSaved: () => void }) {
  const [f, setF] = useState({ ...shop, logo_url: shop.logo_url || '', reward_value: (shop.reward_value_cents / 100).toFixed(2) });
  const design = has(shop, 'design');
  const [locs, setLocs] = useState<Loc[]>(shop.locations || []);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  function addHere() {
    if (!navigator.geolocation) return setMsg({ kind: 'err', text: 'Standort nicht verfügbar' });
    navigator.geolocation.getCurrentPosition(
      (p) => setLocs([...locs, { latitude: +p.coords.latitude.toFixed(6), longitude: +p.coords.longitude.toFixed(6), name: `Filiale ${locs.length + 1}` }]),
      () => setMsg({ kind: 'err', text: 'Standortfreigabe abgelehnt' }),
      { enableHighAccuracy: true },
    );
  }

  async function upload(kind: 'logo' | 'photo' | 'stamp', file: File | 'remove') {
    setMsg(null); setBusy(true);
    const fd = new FormData();
    fd.set('kind', kind);
    fd.set('file', file);
    const { data } = await supabase().auth.getSession();
    const res = await fetch(`/api/shops/${shop.id}/upload`, { method: 'POST', body: fd, headers: { authorization: `Bearer ${data.session?.access_token}` } });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ kind: 'err', text: body.error || 'Upload fehlgeschlagen' });
    setF({ ...f, logo_url: body.shop.logo_url || '', strip_photo_url: body.shop.strip_photo_url, stamp_image_url: body.shop.stamp_image_url });
    setMsg({ kind: 'ok', text: file === 'remove' ? 'Entfernt.' : 'Hochgeladen. Die Karten deiner Gäste werden aktualisiert.' });
    onSaved();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api(`/api/shops/${shop.id}`, {
        method: 'PATCH',
        json: {
          name: f.name, description: f.description, reward_text: f.reward_text, stamps_goal: Number(f.stamps_goal),
          bg_color: f.bg_color, fg_color: f.fg_color, label_color: f.label_color, accent_color: f.accent_color,
          card_style: f.card_style,
          reward_value_cents: Math.round(parseFloat(String(f.reward_value).replace(',', '.')) * 100) || 0,
          ...(design ? { stamp_symbol: f.stamp_symbol } : {}),
          relevant_text: f.relevant_text, stamp_cooldown_seconds: Number(f.stamp_cooldown_seconds),
          locations: locs.filter((l) => l.latitude !== '' && l.longitude !== ''),
        },
      });
      setMsg({ kind: 'ok', text: 'Gespeichert. Alle Karten der Kunden werden jetzt aktualisiert.' });
      onSaved();
    } catch (err: any) {
      setMsg({ kind: 'err', text: err.message });
    } finally { setBusy(false); }
  }

  return (
    <form className="grid" onSubmit={save} style={{ alignItems: 'start' }}>
      <div className="panel stack">
        <h2>Karte</h2>
        <div><label>Name</label><input value={f.name} onChange={set('name')} required /></div>
        <div><label>Beschreibung</label><input value={f.description} onChange={set('description')} /></div>
        <div className="row">
          <div style={{ flex: 2 }}><label>Prämie</label><input value={f.reward_text} onChange={set('reward_text')} /></div>
          <div style={{ flex: 1 }}><label>Stempel bis Prämie</label><input type="number" min={3} max={20} value={f.stamps_goal} onChange={set('stamps_goal')} /></div>
        </div>
        <div className="row">
          {[['bg_color', 'Hintergrund'], ['fg_color', 'Text'], ['label_color', 'Beschriftung'], ['accent_color', 'Stempel']].map(([k, l]) => (
            <div key={k} style={{ flex: 1, minWidth: 70 }}><label>{l}</label><input type="color" value={f[k]} onChange={set(k)} /></div>
          ))}
        </div>
        <div>
          <label>Wert der Prämie in € (für den Prämien-Nachweis)</label>
          <input value={f.reward_value} onChange={set('reward_value')} inputMode="decimal" />
        </div>
        <div>
          <label>Logo (PNG mit transparentem Hintergrund)</label>
          <div className="row">
            <input type="file" accept="image/png,image/jpeg" onChange={(e) => e.target.files?.[0] && upload('logo', e.target.files[0])} style={{ flex: 1 }} />
            {f.logo_url && <button type="button" className="btn secondary small" onClick={() => upload('logo', 'remove')}>Entfernen</button>}
          </div>
        </div>
        <div>
          <label>Kartenstil</label>
          <div className="style-pick" role="group" aria-label="Kartenstil">
            {CARD_STYLES.map((cs) => (
              <button key={cs} type="button" aria-pressed={f.card_style === cs} onClick={() => setF({ ...f, card_style: cs })}>{CARD_STYLE_NAME[cs]}</button>
            ))}
          </div>
          {f.card_style === 'paper' && <p className="muted small" style={{ margin: '6px 0 0' }}>Papier hat feste Papierfarben. Die Stempel-Farbe bestimmt die Stempelfarbe.</p>}
        </div>
        <div>
          <label>Stempel-Symbol {!design && <span className="muted small">(ab Plus)</span>}</label>
          <div className="row">
            {Object.keys(SYMBOL_CHAR).map((s) => (
              <button key={s} type="button" disabled={!design} title={SYMBOL_NAME[s]} onClick={() => setF({ ...f, stamp_symbol: s })}
                className={`btn ${f.stamp_symbol === s ? '' : 'secondary'}`} style={{ width: 48, padding: 10 }}>{SYMBOL_CHAR[s]}</button>
            ))}
          </div>
        </div>
        <div>
          <label>Produktfoto als Stempel {!design && <span className="muted small">(ab Plus)</span>}</label>
          <p className="muted small" style={{ margin: '0 0 6px' }}>Zum Beispiel Ihr Kaffee oder Ihre Bowl. Am besten vor einfarbigem Hintergrund fotografiert, den Hintergrund entfernen wir automatisch. Ersetzt das Symbol.</p>
          <div className="row">
            <input type="file" accept="image/png,image/jpeg" disabled={!design} onChange={(e) => e.target.files?.[0] && upload('stamp', e.target.files[0])} style={{ flex: 1 }} />
            {f.stamp_image_url && <button type="button" className="btn secondary small" onClick={() => upload('stamp', 'remove')}>Entfernen</button>}
          </div>
        </div>
        <div>
          <label>Foto hinter den Stempeln {!design && <span className="muted small">(ab Plus)</span>}</label>
          <div className="row">
            <input type="file" accept="image/png,image/jpeg" disabled={!design} onChange={(e) => e.target.files?.[0] && upload('photo', e.target.files[0])} style={{ flex: 1 }} />
            {f.strip_photo_url && <button type="button" className="btn secondary small" onClick={() => upload('photo', 'remove')}>Entfernen</button>}
          </div>
        </div>
        <div>
          <label>Sperrzeit zwischen zwei Stempeln (Sekunden)</label>
          <input type="number" min={0} value={f.stamp_cooldown_seconds} onChange={set('stamp_cooldown_seconds')} />
        </div>
      </div>

      <div className="stack">
        <CardPreview shop={{ ...f, stamps_goal: Number(f.stamps_goal) || 10, logo_url: f.logo_url || null, strip_photo_url: design ? f.strip_photo_url : null, stamp_image_url: design ? f.stamp_image_url : null }} stamps={Math.min(3, Number(f.stamps_goal) || 3)} name="Max" />

        <div className="panel stack">
          <h2>Standorte</h2>
          <p className="muted small">In der Nähe dieser Orte schlägt das Handy die Karte automatisch auf dem Sperrbildschirm vor (max. 10).</p>
          <div><label>Hinweistext</label><textarea value={f.relevant_text} onChange={set('relevant_text')} maxLength={120} /></div>
          {locs.map((l, i) => (
            <div key={i} className="row">
              <input value={l.name || ''} placeholder="Name" onChange={(e) => setLocs(locs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} style={{ flex: 2, minWidth: 100 }} />
              <input value={l.latitude} placeholder="Breite" inputMode="decimal" onChange={(e) => setLocs(locs.map((x, j) => j === i ? { ...x, latitude: e.target.value } : x))} style={{ flex: 1, minWidth: 90 }} />
              <input value={l.longitude} placeholder="Länge" inputMode="decimal" onChange={(e) => setLocs(locs.map((x, j) => j === i ? { ...x, longitude: e.target.value } : x))} style={{ flex: 1, minWidth: 90 }} />
              <button type="button" className="btn secondary" onClick={() => setLocs(locs.filter((_, j) => j !== i))} aria-label="Entfernen">✕</button>
            </div>
          ))}
          {locs.length < 10 && (
            <div className="row">
              <button type="button" className="btn secondary" onClick={addHere}>Aktuellen Standort hinzufügen</button>
              <button type="button" className="btn secondary" onClick={() => setLocs([...locs, { latitude: '', longitude: '' }])}>Manuell</button>
            </div>
          )}
          <p className="muted small">Tipp: In Google Maps lange auf den Laden drücken, dann werden die Koordinaten angezeigt.</p>
        </div>

        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn big" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
      </div>
    </form>
  );
}
