// Exporte für Inhaber: Prämien-Nachweis (PDF/CSV) und Kundenliste (CSV, DSGVO-Datenexport)
import { db } from '@/lib/db';
import { shopById } from '@/lib/cards';
import { handle, HttpError, requireShop } from '@/lib/http';
import { monthRange, receiptNo, redemptionsPdf, toCsv } from '@/lib/report';
import { euro } from '@/lib/types';

export const runtime = 'nodejs';

const file = (body: BodyInit, type: string, name: string) => new Response(body, {
  headers: { 'content-type': type, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store' },
});

export const GET = handle(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const shop = await shopById(id);
  if (!shop) throw new HttpError(404, 'Shop nicht gefunden');
  const url = new URL(req.url);
  const type = url.searchParams.get('type');
  const format = url.searchParams.get('format') || 'csv';

  if (type === 'redemptions') {
    const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);
    let from: string, to: string;
    try { [from, to] = monthRange(month); } catch { throw new HttpError(400, 'Monat im Format JJJJ-MM'); }
    const { data } = await db().from('redemptions').select('number, created_at, reward_text, value_cents, card:cards(serial)')
      .eq('shop_id', id).gte('created_at', from).lt('created_at', to).order('number');
    const rows = (data || []).map((r: any) => ({ ...r, card_serial: r.card?.serial ?? null }));
    const base = `praemien-${shop.slug}-${month}`;
    if (format === 'pdf') {
      const pdf = await redemptionsPdf({ shopName: shop.name, period: month, rows });
      return file(new Uint8Array(pdf), 'application/pdf', `${base}.pdf`);
    }
    const csv = toCsv(rows.map((r) => ({
      nr: receiptNo(r.number), datum: new Date(r.created_at).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' }),
      praemie: r.reward_text, wert: euro(r.value_cents), karte: r.card_serial,
    })), [['nr', 'Nr.'], ['datum', 'Datum'], ['praemie', 'Prämie'], ['wert', 'Wert'], ['karte', 'Karte']]);
    return file(csv, 'text/csv; charset=utf-8', `${base}.csv`);
  }

  if (type === 'cards') {
    const { data } = await db().from('cards')
      .select('serial, customer_name, customer_email, marketing_consent, stamps, rewards_available, rewards_redeemed, total_stamps, visits, wallet, created_at, last_stamp_at')
      .eq('shop_id', id).order('created_at');
    const csv = toCsv((data || []) as Record<string, unknown>[], [
      ['serial', 'Kartennummer'], ['customer_name', 'Name'], ['customer_email', 'E-Mail'],
      ['marketing_consent', 'Werbe-Einwilligung'], ['stamps', 'Stempel aktuell'], ['rewards_available', 'Offene Prämien'],
      ['rewards_redeemed', 'Eingelöste Prämien'], ['total_stamps', 'Stempel gesamt'], ['visits', 'Besuche'],
      ['wallet', 'Wallet'], ['created_at', 'Angemeldet am'], ['last_stamp_at', 'Letzter Stempel'],
    ]);
    return file(csv, 'text/csv; charset=utf-8', `kunden-${shop.slug}.csv`);
  }
  throw new HttpError(400, 'Unbekannter Export');
});
