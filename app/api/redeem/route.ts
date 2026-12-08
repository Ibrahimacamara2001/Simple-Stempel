// Kasse: Prämie einlösen → Beleg mit fortlaufender Nummer
import { handle, json, requireShop } from '@/lib/http';
import { redeemCard } from '@/lib/stamping';

export const runtime = 'nodejs';

export const POST = handle(async (req) => {
  const { shopId, serial } = await req.json();
  const { user } = await requireShop(req, shopId);
  const { card, redemption } = await redeemCard(shopId, String(serial || ''), user.id);
  return json({
    card: { serial: card.serial, name: card.customer_name, stamps: card.stamps, rewards_available: card.rewards_available },
    receipt: `P-${String(redemption.number).padStart(5, '0')}`,
  });
});
