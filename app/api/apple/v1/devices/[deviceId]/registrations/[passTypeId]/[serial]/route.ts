// Apple Wallet Webservice: Gerät für Updates einer Karte registrieren / abmelden
import { db } from '@/lib/db';
import { config } from '@/lib/config';
import { appleAuth } from '@/lib/apple/webservice';

type Ctx = { params: Promise<{ deviceId: string; passTypeId: string; serial: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { deviceId, passTypeId, serial } = await params;
  if (passTypeId !== config.apple.passTypeId) return new Response(null, { status: 404 });
  if (!(await appleAuth(req, serial))) return new Response(null, { status: 401 });

  const { pushToken } = await req.json().catch(() => ({}));
  if (!pushToken) return new Response(null, { status: 400 });

  const { data: existing } = await db().from('apple_registrations').select('push_token')
    .eq('device_library_id', deviceId).eq('serial', serial).maybeSingle();
  if (existing) {
    if (existing.push_token !== pushToken) {
      await db().from('apple_registrations').update({ push_token: pushToken })
        .eq('device_library_id', deviceId).eq('serial', serial);
    }
    return new Response(null, { status: 200 });
  }
  await db().from('apple_registrations').insert({ device_library_id: deviceId, push_token: pushToken, serial });
  await db().from('cards').update({ wallet: 'apple' }).eq('serial', serial);
  return new Response(null, { status: 201 });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { deviceId, passTypeId, serial } = await params;
  if (passTypeId !== config.apple.passTypeId) return new Response(null, { status: 404 });
  if (!(await appleAuth(req, serial))) return new Response(null, { status: 401 });
  await db().from('apple_registrations').delete().eq('device_library_id', deviceId).eq('serial', serial);
  return new Response(null, { status: 200 });
}
