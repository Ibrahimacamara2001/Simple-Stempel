# Simple Stempel – digitale Stempelkarten für Apple Wallet & Google Wallet

Self-Service-Plattform für Betriebe: online registrieren, Karte in 10 Minuten gestalten, 30 Tage gratis testen,
danach per Stripe-Abo (Start / Plus / Pro). Gäste brauchen keine App – die Karte liegt in Apple oder Google Wallet.

```
Gast scannt QR an der Theke   ─► /k/<betrieb>       ─► Karte in Apple/Google Wallet
Kasse scannt Karte             ─► /scan              ─► +1 Stempel ─► Push ─► Karte aktualisiert sich live
Gast hält Handy an NFC-Schild  ─► /t/<tag>?picc&cmac ─► Einmal-Code geprüft ─► Stempel ohne Personal
Gast ist in der Nähe           ─► Handy schlägt die Karte auf dem Sperrbildschirm vor
Betrieb                        ─► /registrieren → /einrichten → /dashboard
Website                        ─► POST /api/demo     ─► Test-Karte ohne Anmeldung (24 h)
```

## Funktionen

| | Start 19 € | Plus 29 € | Pro 39 € |
|---|:-:|:-:|:-:|
| Apple- & Google-Wallet-Karte, Logo, Farben, Prämie | ✓ | ✓ | ✓ |
| Stempeln per QR-Scan, Prämie einlösen, Sperrzeit gegen Doppelstempel | ✓ | ✓ | ✓ |
| Standort-Hinweis auf dem Sperrbildschirm (bis 10 Filialen) | ✓ | ✓ | ✓ |
| Prämien-Nachweis mit fortlaufender Nummer (PDF/CSV), Kundendaten-Export | ✓ | ✓ | ✓ |
| Eigenes Foto hinter den Stempeln, 6 Stempel-Symbole | | ✓ | ✓ |
| NFC-Aufsteller mit fälschungssicheren Einmal-Codes | | ✓ | ✓ |
| Nachrichten an Gäste (nur mit Einwilligung) | | 4 / Monat | unbegrenzt |
| Freunde werben (beide +1 Stempel) | | ✓ | ✓ |
| Auswertungen: Stammgäste, Verlauf, Stoßzeit, Apple/Google-Anteil | | ✓ | ✓ |
| Automatisch zurückholen nach längerer Pause (+ Bonus-Stempel) | | | ✓ |
| Google-Bewertung nach dem 2. Besuch anfragen | | | ✓ |

Preise und Pakete: `lib/plans.ts` (App) und `public.shop_has()` (Datenbank).

## Aufbau

| Teil | Dateien |
|---|---|
| Datenbank | `supabase/migrations/` – alle Tabellen mit RLS ohne Policies (Zugriff nur über den Server). Stempeln, Einlösen, NFC-Zähler und Rate-Limits sind atomare SQL-Funktionen. |
| Apple Wallet | `lib/apple/` – Pass bauen, PKCS#7-Signatur (ohne Fremdbibliothek), 5 Webservice-Endpunkte, APNs-Push |
| Google Wallet | `lib/google/wallet.ts` – Klasse je Betrieb, Objekt je Karte, signierter Speichern-Link, Benachrichtigungen |
| Bilder | `lib/stampImage.ts` – Stempelleiste mit Symbolen als PNG (ohne Abhängigkeit), mit Foto über `sharp` |
| NFC | `lib/nfc.ts` – NTAG 424 DNA SUN: AES-CMAC, Entschlüsselung, Zähler gegen Wiederholung |
| Abo | `lib/stripe.ts`, `app/api/billing/`, `app/api/stripe/webhook` |
| Automationen | `app/api/cron/daily` (Rückholen, Test-Karten löschen), Bewertung/Empfehlung in `add_stamp()` |
| Web-App | `app/` – Anmeldung Gast, Kartenseite, Scanner, Dashboard, Registrierung, Einrichtung, Admin |

## Tests

```bash
npm test            # 20 Unit-Tests: Pass-Signatur (openssl), Bilder, NFC (NXP- & RFC-Testvektoren), Stripe, Google, PDF/CSV, Regeln
npm run test:db     # 30 Datenbank-Tests gegen echtes Postgres (PGHOST/PGUSER setzen)
```
GitHub Actions führt bei jedem Push Typprüfung, Unit-Tests, `next build` und die Datenbank-Tests aus.

---

## Einrichtung

### 1. Supabase
1. Projekt anlegen (Region Frankfurt).
2. **SQL Editor**: `0001_init.sql`, `0002_features.sql`, `0003_storage.sql` der Reihe nach ausführen.
3. **Authentication → URL Configuration**: Site URL = App-Domain, Redirect URL `https://<app-domain>/**`.
4. **Authentication → Email**: eigenen SMTP-Server eintragen (der eingebaute ist stark limitiert).
5. **Project Settings → API**: URL, `anon`- und `service_role`-Key in die Umgebungsvariablen.

### 2. Apple Wallet (Apple Developer Account, 99 $/Jahr)
Ein Pass-Type-Zertifikat reicht für **alle** Betriebe.
1. developer.apple.com → Identifiers → **Pass Type IDs** → z. B. `pass.de.simpledigital.stempel`.
2. Schlüssel + Anfrage erzeugen:
   ```bash
   openssl genrsa -out pass.key 2048
   openssl req -new -key pass.key -out pass.csr -subj "/CN=Simple Stempel/emailAddress=deine@mail.de"
   ```
3. Bei der Pass Type ID → **Create Certificate** → `pass.csr` hochladen → `pass.cer` laden.
4. Umwandeln + Apple-Zwischenzertifikat:
   ```bash
   openssl x509 -inform DER -in pass.cer -out pass-cert.pem
   curl -O https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer
   openssl x509 -inform DER -in AppleWWDRCAG4.cer -out wwdr.pem
   for f in pass-cert.pem pass.key wwdr.pem; do echo "$f: $(base64 < $f | tr -d '\n')"; done
   ```
5. **Test ohne Server:** `.env.local` füllen, `npm install`, `npm run sample-pass` → `beispiel.pkpass` per AirDrop aufs iPhone.

> Das Zertifikat läuft nach 1 Jahr ab – rechtzeitig erneuern, sonst bekommen iPhones keine Updates mehr.

### 3. Google Wallet (kostenlos)
1. pay.google.com/business/console → Google Wallet API → Issuer-Konto → **Issuer ID**.
2. Google Cloud: **Google Wallet API** aktivieren → Dienstkonto → JSON-Schlüssel.
3. Wallet-Konsole → **Nutzer**: Dienstkonto-E-Mail als Entwickler eintragen.
4. Anfangs Demo-Modus (nur Test-Nutzer). Wenn alles läuft: **Publishing access** beantragen.

### 4. Stripe (optional, für Self-Service-Abos)
1. Produkt „Stempelkarte“ mit drei monatlichen Preisen (19/29/39 € netto) → Preis-IDs in `STRIPE_PRICE_*`.
2. **Developers → Webhooks**: Endpunkt `https://<app-domain>/api/stripe/webhook`, Events
   `checkout.session.completed`, `customer.subscription.created/updated/deleted` → Signing Secret in `STRIPE_WEBHOOK_SECRET`.
3. **Settings → Billing → Customer portal** aktivieren (Paketwechsel zwischen den drei Preisen erlauben).
4. Steuern: Stripe Tax aktivieren oder Preise als netto ausweisen.

Ohne Stripe läuft alles außer „Buchen“: Betriebe können 30 Tage testen, du kannst über `/admin` Betriebe kostenlos freischalten.

### 5. Vercel
1. Repo importieren, alle Variablen aus `.env.example` setzen (`CRON_SECRET` und `NFC_KEY_SECRET` z. B. mit `openssl rand -hex 32`).
2. Deployen, App-Domain verbinden. Der tägliche Cron (`vercel.json`) läuft um 10 Uhr (MEZ).

> `PUBLIC_BASE_URL` steckt in jeder ausgegebenen Karte. Nach dem Start nicht mehr ändern.

### 6. NFC-Aufsteller (NTAG 424 DNA)
1. Dashboard des Betriebs → **NFC** → (als Admin) **Neuen Tag anlegen** → Schlüssel + URL notieren.
2. Tag mit **NXP TagWriter** oder **TagXplorer** beschreiben:
   - NDEF-URL: `https://<app-domain>/t/<tagId>?picc=00000000000000000000000000000000&cmac=0000000000000000`
   - SDM aktivieren, *UID mirroring* + *SDMReadCtr mirroring* an, PICC-Daten verschlüsselt an der Stelle von `picc=`,
     SDMMAC an der Stelle von `cmac=` (Input-Offset = MAC-Offset).
   - Schlüssel für *SDM Meta Read* und *SDM File Read* = angezeigter AES-Schlüssel. App-Master-Key ändern!
3. Antippen testen: erster Tipp ohne Karte → Anmeldeseite, Stempel wird nach der Anmeldung gutgeschrieben.

Der Browser merkt sich die Karte per Cookie (gesetzt auf der Kartenseite). Wiederholte oder kopierte Links scheitern am Zähler.

## Vor dem Live-Gang
- Impressum, Datenschutzerklärung, AGB auf der Website (Vorlagen im Website-Repo, juristisch prüfen lassen).
- AV-Vertrag (Art. 28 DSGVO) mit jedem Betrieb – die Gäste-Daten verarbeitest du im Auftrag.
- Supabase-Backups prüfen, Vercel-Firewall gegen Missbrauch der öffentlichen Endpunkte.
