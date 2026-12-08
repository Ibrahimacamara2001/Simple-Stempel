'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/browser';

type Member = { user_id: string; role: string; email?: string };

export default function Team({ shopId }: { shopId: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);

  const load = () => api<{ members: Member[] }>(`/api/shops/${shopId}/members`).then((r) => setMembers(r.members));
  useEffect(() => { load().catch(() => {}); }, [shopId]);

  async function invite(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    try {
      await api(`/api/shops/${shopId}/members`, { method: 'POST', json: { email, role } });
      setMsg({ kind: 'ok', text: `${email} wurde eingeladen und bekommt eine E-Mail.` });
      setEmail(''); load();
    } catch (err: any) { setMsg({ kind: 'err', text: err.message }); }
  }

  async function remove(m: Member) {
    if (!confirm(`${m.email} entfernen?`)) return;
    try { await api(`/api/shops/${shopId}/members?userId=${m.user_id}`, { method: 'DELETE' }); load(); }
    catch (err: any) { setMsg({ kind: 'err', text: err.message }); }
  }

  return (
    <div className="grid" style={{ alignItems: 'start' }}>
      <div className="panel">
        <h2>Team</h2>
        <table><tbody>
          {members.map((m) => (
            <tr key={m.user_id}>
              <td>{m.email}</td>
              <td className="muted">{m.role === 'owner' ? 'Inhaber' : 'Personal'}</td>
              <td style={{ textAlign: 'right' }}><button className="btn secondary small" onClick={() => remove(m)}>Entfernen</button></td>
            </tr>
          ))}
        </tbody></table>
      </div>
      <form className="panel stack" onSubmit={invite}>
        <h2>Person einladen</h2>
        <p className="muted small">Personal kann nur scannen und stempeln. Inhaber können zusätzlich Karte, Aktionen und Team verwalten.</p>
        <div><label>E-Mail</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div>
          <label>Rolle</label>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="staff">Personal</option><option value="owner">Inhaber</option>
          </select>
        </div>
        {msg && <div className={`notice ${msg.kind}`}>{msg.text}</div>}
        <button className="btn">Einladen</button>
      </form>
    </div>
  );
}
