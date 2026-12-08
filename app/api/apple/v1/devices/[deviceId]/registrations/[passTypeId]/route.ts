// Apple Wallet Webservice: "Welche Karten auf diesem Gerät haben sich geändert?"
import { db } from '@/lib/db';
import { config } from '@/lib/config';

type Ctx = { params: Promise<{ deviceId: string; passTypeId: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { deviceId, passTypeId } = await params;
  if (passTypeId !== config.apple.passTypeId) return new Response(null, { status: 404 });

  const since = new URL(req.url).searchParams.get('passesUpdatedSince');
  const { data: regs } = await db().from('apple_registrations').select('serial').eq('device_library_id', deviceId);
  const serials = (regs || []).map((r) => r.serial as string);
  if (!serials.length) return new Response(null, { status: 204 });

  let q = db().from('cards').select('serial, updated_at').in('serial', serials);
  if (since && /^\d+$/.test(since)) q = q.gt('updated_at', new Date(Number(since)).toISOString());
  const { data: cards } = await q;
  if (!cards?.length) return new Response(null, { status: 204 });

  // Tag = jüngster Zeitstempel in ms; Apple schickt ihn beim nächsten Mal als passesUpdatedSince zurück
  const last = Math.max(...cards.map((c) => new Date(c.updated_at as string).getTime()));
  return Response.json({ serialNumbers: cards.map((c) => c.serial), lastUpdated: String(last + 1) });
}
