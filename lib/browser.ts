'use client';
// Nur im Browser: Login über Supabase (Magic Link) und API-Aufrufe mit Token
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let sb: SupabaseClient | null = null;
export function supabase() {
  if (!sb) {
    sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return sb;
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init.json !== undefined ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${data.session?.access_token || ''}`,
      ...init.headers,
    },
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Fehler ${res.status}`), { status: res.status });
  return body as T;
}

export type MeShop = { shop: any; role: 'owner' | 'staff' };
export type Me = { email: string; isAdmin: boolean; shops: MeShop[] };

const KEY = 'stempel.shopId';
export const rememberShop = (id: string) => { try { localStorage.setItem(KEY, id); } catch {} };
export const rememberedShop = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
