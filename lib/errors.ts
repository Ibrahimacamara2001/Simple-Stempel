// Fehlerklassen ohne Framework-Abhängigkeit (auch in Tests nutzbar)
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Postgres-Fehlermeldungen aus add_stamp/redeem_reward in Klartext übersetzen */
export function dbError(message: string): HttpError {
  const map: Record<string, [number, string]> = {
    CARD_NOT_FOUND: [404, 'Karte nicht gefunden'],
    WRONG_SHOP: [409, 'Diese Karte gehört zu einem anderen Shop'],
    COOLDOWN: [429, 'Diese Karte wurde gerade erst gestempelt'],
    NO_REWARD: [409, 'Keine Prämie zum Einlösen vorhanden'],
    BAD_AMOUNT: [400, 'Ungültige Anzahl'],
    SUBSCRIPTION_REQUIRED: [402, 'Die Testphase ist abgelaufen – bitte ein Paket wählen'],
    SHOP_INACTIVE: [403, 'Dieser Shop ist deaktiviert'],
    TAP_REPLAY: [409, 'Dieser NFC-Code wurde schon benutzt – bitte erneut antippen'],
    TAG_MISMATCH: [409, 'Unbekannter NFC-Aufsteller'],
    TAG_NOT_FOUND: [404, 'NFC-Aufsteller nicht gefunden'],
  };
  const key = Object.keys(map).find((k) => message.includes(k));
  return key ? new HttpError(map[key][0], map[key][1]) : new HttpError(500, 'Datenbankfehler');
}
