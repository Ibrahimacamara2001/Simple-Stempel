// Offenen NFC-Tipp einer Karte gutschreiben (nach Anmeldung oder Eingabe der Kartennummer)
import { db } from './db';
import { stampCard } from './stamping';

export async function consumeTap(tapId: string, shopId: string, serial: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tapId)) return false;
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  // Atomar "reservieren": nur ein offener, frischer Tipp dieses Shops
  const { data } = await db().from('nfc_taps')
    .update({ used_at: new Date().toISOString() })
    .eq('id', tapId).eq('shop_id', shopId).is('used_at', null).gt('created_at', since)
    .select('id');
  if (!data?.length) return false;
  const r = await stampCard({ shopId, serial, source: 'nfc' });
  await db().from('nfc_taps').update({ card_id: r.card.id }).eq('id', tapId);
  return true;
}
