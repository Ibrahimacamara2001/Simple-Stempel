// Logo, Kartenfoto oder Produktfoto (als Stempel) hochladen (nur Inhaber). Speichert in Supabase Storage (Bucket "assets").
import { after } from 'next/server';
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { refreshAllCards, shopById } from '@/lib/cards';
import { handle, HttpError, json, requireShop } from '@/lib/http';
import { has, minPlanFor, PLANS } from '@/lib/plans';
import { normalizeUpload, type UploadKind } from '@/lib/imageUpload';

export const runtime = 'nodejs';
const COLUMN = { logo: 'logo_url', photo: 'strip_photo_url', stamp: 'stamp_image_url' } as const;
export const maxDuration = 60;

export const POST = handle(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  await requireShop(req, id, true);
  const shop = await shopById(id);
  if (!shop) throw new HttpError(404, 'Shop nicht gefunden');

  const form = await req.formData();
  const kind = String(form.get('kind')) as UploadKind;
  if (!['logo', 'photo', 'stamp'].includes(kind)) throw new HttpError(400, 'Unbekannte Bildart');
  if (kind !== 'logo' && !has(shop, 'design')) {
    throw new HttpError(402, `Eigene Fotos gibt es ab dem Paket ${PLANS[minPlanFor('design')].name}`);
  }

  const field = form.get('file');
  if (field === 'remove' || field === null) {
    const patch = { [COLUMN[kind]]: null };
    const { data } = await db().from('shops').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
    after(() => refreshAllCards(data, 'stamp').catch(console.error));
    return json({ shop: data });
  }
  if (!(field instanceof Blob)) throw new HttpError(400, 'Datei fehlt');
  if (field.size > 8 * 1024 * 1024) throw new HttpError(413, 'Bild ist größer als 8 MB');

  let out;
  try {
    out = await normalizeUpload(kind, Buffer.from(await field.arrayBuffer()));
  } catch {
    throw new HttpError(400, 'Das Bild konnte nicht gelesen werden (PNG oder JPG verwenden)');
  }

  const path = `${id}/${kind}-${randomBytes(6).toString('hex')}.${out.ext}`;
  const { error } = await db().storage.from('assets').upload(path, out.data, { contentType: out.type, upsert: false });
  if (error) throw new HttpError(500, `Upload fehlgeschlagen: ${error.message}`);
  const url = db().storage.from('assets').getPublicUrl(path).data.publicUrl;

  const patch = { [COLUMN[kind]]: url };
  const { data } = await db().from('shops').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
  after(() => refreshAllCards(data, 'stamp').catch(console.error));
  return json({ shop: data, url });
});
