'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/browser';
import { logout, ShopSwitcher, useMe } from '@/components/useMe';
import Overview from './Overview';
import Settings from './Settings';
import Automations from './Automations';
import Campaign from './Campaign';
import Team from './Team';
import Billing from './Billing';
import Exports from './Exports';
import Nfc from './Nfc';

type Tab = 'overview' | 'settings' | 'automations' | 'campaign' | 'nfc' | 'exports' | 'team' | 'billing';

export default function Dashboard() {
  const { me, shopId, setShopId, current, error } = useMe();
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<any>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!shopId) return;
    setData(await api(`/api/shops/${shopId}`));
  }, [shopId]);
  useEffect(() => { setData(null); load().catch(() => {}); }, [load]);
  useEffect(() => {
    const p = new URLSearchParams(location.search).get('abo');
    if (p === 'ok') { setNotice('Danke! Dein Abo ist eingerichtet.'); setTab('billing'); }
  }, []);

  if (error) return <main className="wrap"><div className="notice err">{error}</div></main>;
  if (!me) return <main className="wrap muted">Lädt …</main>;

  const owner = current?.role === 'owner';
  const tabs: [Tab, string][] = [['overview', 'Übersicht'],
    ...(owner ? ([
      ['settings', 'Karte & Standorte'], ['automations', 'Automationen'], ['campaign', 'Nachricht senden'],
      ['nfc', 'NFC'], ['exports', 'Belege & Export'], ['team', 'Team'], ['billing', 'Paket & Abo'],
    ] as [Tab, string][]) : [])];

  return (
    <main className="wrap stack">
      <div className="row between noprint">
        <div className="row">
          <h1 style={{ margin: 0 }}>{current?.shop.name || 'Dashboard'}</h1>
          <ShopSwitcher me={me} shopId={shopId} setShopId={setShopId} />
        </div>
        <div className="row">
          <a className="btn secondary" href="/einrichten">+ Standort</a>
          {me.isAdmin && <a className="btn secondary" href="/admin">Admin</a>}
          {current && <a className="btn" href="/scan">Scanner öffnen</a>}
          <button className="btn secondary" onClick={logout}>Abmelden</button>
        </div>
      </div>

      {notice && <div className="notice ok">{notice}</div>}
      {data && !data.active && (
        <div className="notice err noprint">
          Deine Testphase ist abgelaufen – Stempeln ist pausiert. {owner && <button className="btn small" onClick={() => setTab('billing')}>Paket wählen</button>}
        </div>
      )}
      {data?.active && data.shop.subscription_status === 'trialing' && (
        <div className="notice warn noprint">Gratis-Testphase: noch {data.trialDaysLeft} Tage. {owner && <button className="btn secondary small" onClick={() => setTab('billing')}>Jetzt buchen</button>}</div>
      )}

      {!me.shops.length ? (
        <div className="panel stack">
          <h2>Willkommen!</h2>
          <p>Leg jetzt deine erste Stempelkarte an – dauert etwa 10 Minuten, der erste Monat ist gratis.</p>
          <a className="btn" href="/einrichten">Karte einrichten</a>
        </div>
      ) : (
        <>
          <nav className="tabs noprint">
            {tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
          </nav>
          {!data ? <p className="muted">Lädt …</p> : (
            <>
              {tab === 'overview' && <Overview data={data} />}
              {tab === 'settings' && <Settings shop={data.shop} onSaved={load} />}
              {tab === 'automations' && <Automations shop={data.shop} onSaved={load} />}
              {tab === 'campaign' && <Campaign shop={data.shop} used={data.stats?.messages_this_month ?? 0} onSent={load} />}
              {tab === 'nfc' && <Nfc shop={data.shop} isAdmin={me.isAdmin} />}
              {tab === 'exports' && <Exports shop={data.shop} />}
              {tab === 'team' && <Team shopId={shopId} />}
              {tab === 'billing' && <Billing shop={data.shop} active={data.active} trialDaysLeft={data.trialDaysLeft} onChanged={load} />}
            </>
          )}
        </>
      )}
    </main>
  );
}
