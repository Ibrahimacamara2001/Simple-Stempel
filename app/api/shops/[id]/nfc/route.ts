// NFC-Aufsteller verwalten. Anlegen nur durch Admins (wir programmieren und verschicken die Tags).
import { db } from '@/lib/db';
import { config } from '@/lib/config';
import { handle, HttpError, isAdmin, json, requireShop } from '@/lib/http';
import { newTagKey, sealKey } from '@/lib/nfc';

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const { data } = await db().from('nfc_tags').select('id, label, uid, last_counter, active, created_at')
    .eq('shop_id', id).order('created_at');
  return json({ tags: data || [] });
});

export const POST = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  const { user } = await requireShop(req, id, true);
  if (!isAdmin(user)) throw new HttpError(403, 'NFC-Aufsteller werden von uns eingerichtet');
  if (!config.nfcSecret) throw new HttpError(500, 'NFC_KEY_SECRET ist nicht gesetzt');
  const label = String((await req.json().catch(() => ({}))).label || 'Theke').slice(0, 40);
  const key = newTagKey();
  const { data, error } = await db().from('nfc_tags')
    .insert({ shop_id: id, label, key_enc: sealKey(key, config.nfcSecret) }).select('id').single();
  if (error) throw new HttpError(500, error.message);
  // Schlüssel wird nur dieses eine Mal angezeigt → direkt in den Tag schreiben
  return json({
    tagId: data.id, key,
    url: `${config.baseUrl}/t/${data.id}?picc=00000000000000000000000000000000&cmac=0000000000000000`,
  }, 201);
});

export const PATCH = handle(async (req, { params }: Ctx) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const { tagId, active, label } = await req.json();
  const patch: Record<string, unknown> = {};
  if (typeof active === 'boolean') patch.active = active;
  if (label) patch.label = String(label).slice(0, 40);
  await db().from('nfc_tags').update(patch).eq('id', tagId).eq('shop_id', id);
  return json({ ok: true });
});
