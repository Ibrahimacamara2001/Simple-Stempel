'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/browser';
import PlanGate from '@/components/PlanGate';

type Tag = { id: string; label: string; uid: string | null; last_counter: number; active: boolean };

export default function Nfc({ shop, isAdmin }: { shop: any; isAdmin: boolean }) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [created, setCreated] = useState<{ tagId: string; key: string; url: string } | null>(null);
  const [msg, setMsg] = useState('');
  const load = () => api<{ tags: Tag[] }>(`/api/shops/${shop.id}/nfc`).then((r) => setTags(r.tags));
  useEffect(() => { load().catch(() => {}); }, [shop.id]);

  async function create() {
    try { setCreated(await api(`/api/shops/${shop.id}/nfc`, { method: 'POST', json: { label: 'Theke' } })); load(); }
    catch (e: any) { setMsg(e.message); }
  }
  async function toggle(t: Tag) {
    await api(`/api/shops/${shop.id}/nfc`, { method: 'PATCH', json: { tagId: t.id, active: !t.active } }); load();
  }

  return (
    <PlanGate shop={shop} feature="nfc">
      <div className="grid" style={{ alignItems: 'start' }}>
        <div className="panel stack">
          <h2>NFC-Aufsteller</h2>
          <p className="muted small">Gäste halten ihr Handy an den Aufsteller und bekommen sofort einen Stempel – ohne dass dein Team scannen muss. Jeder Tipp erzeugt einen einmaligen Code; Abfotografieren oder Kopieren funktioniert nicht.</p>
          {!tags.length ? <p className="muted">Noch kein Aufsteller. Wir schicken dir einen fertig eingerichteten Aufsteller per Post.</p> : (
            <table><tbody>
              {tags.map((t) => (
                <tr key={t.id}>
                  <td>{t.label}</td>
                  <td className="muted small">{t.last_counter >= 0 ? `${t.last_counter + 1} Tipps` : 'noch nicht benutzt'}</td>
                  <td style={{ textAlign: 'right' }}><button className="btn secondary small" onClick={() => toggle(t)}>{t.active ? 'Sperren' : 'Aktivieren'}</button></td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
        {isAdmin && (
          <div className="panel stack">
            <h2>Admin: Tag einrichten</h2>
            <p className="muted small">Erzeugt Schlüssel + URL für einen NTAG 424 DNA. Der Schlüssel wird nur einmal angezeigt.</p>
            <button className="btn" onClick={create}>Neuen Tag anlegen</button>
            {msg && <div className="notice err">{msg}</div>}
            {created && (
              <div className="notice warn small" style={{ wordBreak: 'break-all' }}>
                <b>AES-Schlüssel (SDM Meta Read + File Read):</b><br />{created.key}<br /><br />
                <b>SDM-URL:</b><br />{created.url}<br /><br />
                PICC-Daten bei <code>picc=</code> spiegeln, CMAC bei <code>cmac=</code> (siehe README → NFC).
              </div>
            )}
          </div>
        )}
      </div>
    </PlanGate>
  );
}
