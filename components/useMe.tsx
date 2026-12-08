'use client';
// Lädt Sitzung + Shops; leitet ohne Login auf /login weiter
import { useEffect, useState } from 'react';
import { api, rememberedShop, rememberShop, supabase, type Me } from '@/lib/browser';

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [shopId, setShopIdState] = useState<string>('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase().auth.getSession();
      if (!data.session) { window.location.href = `/login?next=${encodeURIComponent(location.pathname)}`; return; }
      try {
        const m = await api<Me>('/api/me');
        if (!alive) return;
        setMe(m);
        const saved = rememberedShop();
        const pick = m.shops.find((s) => s.shop.id === saved)?.shop.id || m.shops[0]?.shop.id || '';
        setShopIdState(pick);
      } catch (e: any) {
        if (e.status === 401) { await supabase().auth.signOut(); location.href = '/login'; return; }
        setError(e.message);
      }
    })();
    return () => { alive = false; };
  }, []);

  const setShopId = (id: string) => { setShopIdState(id); rememberShop(id); };
  const current = me?.shops.find((s) => s.shop.id === shopId);
  return { me, shopId, setShopId, current, error, setMe };
}

export function ShopSwitcher({ me, shopId, setShopId }: { me: Me; shopId: string; setShopId: (id: string) => void }) {
  if (me.shops.length < 2) return null;
  return (
    <select value={shopId} onChange={(e) => setShopId(e.target.value)} style={{ width: 'auto' }} aria-label="Shop wählen">
      {me.shops.map(({ shop }) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
    </select>
  );
}

export async function logout() {
  await supabase().auth.signOut();
  location.href = '/login';
}
