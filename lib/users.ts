import { db } from './db';
import { config } from './config';

/** Nutzer per E-Mail finden oder einladen (Einladungs-Mail mit Login-Link) */
export async function findOrInviteUser(email: string): Promise<string> {
  const mail = email.trim().toLowerCase();
  const { data, error } = await db().auth.admin.inviteUserByEmail(mail, {
    redirectTo: `${config.baseUrl}/dashboard`,
  });
  if (!error && data.user) return data.user.id;

  // existiert schon → suchen
  for (let page = 1; page <= 50; page++) {
    const { data: list } = await db().auth.admin.listUsers({ page, perPage: 200 });
    const hit = list?.users.find((u) => u.email?.toLowerCase() === mail);
    if (hit) return hit.id;
    if (!list || list.users.length < 200) break;
  }
  throw new Error(error?.message || 'Nutzer konnte nicht angelegt werden');
}
