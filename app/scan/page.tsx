'use client';
// Kassen-Ansicht: QR-Code scannen → Stempel geben / Prämie einlösen
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/browser';
import { ShopSwitcher, useMe } from '@/components/useMe';

type ScanCard = { serial: string; name: string | null; stamps: number; rewards_available: number; total_stamps: number };
type Flash = { kind: 'ok' | 'err' | 'warn'; text: string } | null;

export default function Scan() {
  const { me, shopId, setShopId, current, error } = useMe();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<any>(null);
  const [card, setCard] = useState<ScanCard | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState('');
  const [camError, setCamError] = useState('');
  const goal: number = current?.shop.stamps_goal || 10;

  const lookup = useCallback(async (raw: string) => {
    if (!shopId) return;
    setBusy(true); setFlash(null);
    try {
      const { card } = await api<{ card: ScanCard }>(`/api/stamp?shopId=${shopId}&serial=${encodeURIComponent(raw)}`);
      setCard(card);
      scannerRef.current?.stop();
    } catch (e: any) {
      setFlash({ kind: 'err', text: e.message });
    } finally { setBusy(false); }
  }, [shopId]);

  // Kamera starten, solange keine Karte offen ist
  useEffect(() => {
    if (!shopId || card) return;
    let stopped = false;
    let lastValue = '';
    (async () => {
      const QrScanner = (await import('qr-scanner')).default;
      if (stopped || !videoRef.current) return;
      const scanner = new QrScanner(videoRef.current, (r: { data: string }) => {
        if (r.data && r.data !== lastValue) { lastValue = r.data; navigator.vibrate?.(30); lookup(r.data); }
      }, { returnDetailedScanResult: true, highlightScanRegion: true, preferredCamera: 'environment' });
      scannerRef.current = scanner;
      scanner.start().catch(() => setCamError('Kamera nicht verfügbar – Kartennummer unten eintippen.'));
    })();
    return () => { stopped = true; scannerRef.current?.destroy(); scannerRef.current = null; };
  }, [shopId, card, lookup]);

  async function stamp(amount: number) {
    if (!card) return;
    setBusy(true);
    try {
      const r = await api<{ card: ScanCard; rewardsEarned: number; referralBonus: boolean }>('/api/stamp', {
        method: 'POST', json: { shopId, serial: card.serial, amount },
      });
      setCard(r.card);
      navigator.vibrate?.(r.rewardsEarned ? [60, 40, 60] : 60);
      setFlash(r.rewardsEarned
        ? { kind: 'ok', text: `🎉 Karte voll! ${current?.shop.reward_text} ist jetzt einlösbar.` }
        : { kind: 'ok', text: `${amount === 1 ? 'Stempel' : `${amount} Stempel`} vergeben ✓${r.referralBonus ? ' + Empfehlungsbonus für beide 🎁' : ''}` });
    } catch (e: any) {
      setFlash({ kind: e.status === 429 ? 'warn' : 'err', text: e.message });
    } finally { setBusy(false); }
  }

  async function redeem() {
    if (!card || !confirm(`${current?.shop.reward_text} jetzt einlösen?`)) return;
    setBusy(true);
    try {
      const r = await api<{ card: ScanCard; receipt: string }>('/api/redeem', { method: 'POST', json: { shopId, serial: card.serial } });
      setCard({ ...card, ...r.card });
      setFlash({ kind: 'ok', text: `Prämie eingelöst ✓ Beleg ${r.receipt} – bitte als Gratis-Artikel in der Kasse bonieren.` });
    } catch (e: any) {
      setFlash({ kind: 'err', text: e.message });
    } finally { setBusy(false); }
  }

  const next = () => { setCard(null); setFlash(null); setManual(''); };

  if (error) return <main className="wrap narrow"><div className="notice err">{error}</div></main>;
  if (!me) return <main className="wrap narrow muted">Lädt …</main>;
  if (!me.shops.length) return <main className="wrap narrow"><div className="notice warn">Dein Konto ist noch keinem Shop zugeordnet.</div></main>;

  return (
    <main className="wrap narrow stack">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{current?.shop.name}</h2>
        <div className="row">
          <ShopSwitcher me={me} shopId={shopId} setShopId={(id) => { next(); setShopId(id); }} />
          <a className="btn secondary" href="/dashboard">Übersicht</a>
        </div>
      </div>

      {!card ? (
        <>
          <div className="scanner"><video ref={videoRef} muted playsInline /></div>
          {camError && <div className="notice warn">{camError}</div>}
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) lookup(manual); }}>
            <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Kartennummer, z. B. K7Q2-M9XR-4TZB"
              autoCapitalize="characters" style={{ flex: 1 }} />
            <button className="btn" disabled={busy}>Suchen</button>
          </form>
        </>
      ) : (
        <div className="panel stack" style={{ textAlign: 'center' }}>
          <div className="muted">{card.name || 'Kunde'} · {card.total_stamps} Stempel insgesamt</div>
          <div className="bigcount">{card.stamps}<span className="muted" style={{ fontSize: '1.5rem' }}>/{goal}</span></div>
          {card.rewards_available > 0 && (
            <div className="notice ok"><b>{card.rewards_available}× {current?.shop.reward_text}</b> einlösbar</div>
          )}
          <button className="btn big" disabled={busy} onClick={() => stamp(1)}>+1 Stempel</button>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn secondary" disabled={busy} onClick={() => stamp(2)}>+2</button>
            <button className="btn secondary" disabled={busy} onClick={() => stamp(3)}>+3</button>
            {card.rewards_available > 0 && (
              <button className="btn secondary" disabled={busy} onClick={redeem}>Prämie einlösen</button>
            )}
          </div>
          <button className="btn secondary big" onClick={next}>Nächster Kunde</button>
        </div>
      )}
      {flash && <div className={`notice ${flash.kind}`}>{flash.text}</div>}
    </main>
  );
}
