// Fehlerseite für NFC-Tipps
const TEXT: Record<string, [string, string]> = {
  benutzt: ['Bitte noch einmal antippen', 'Dieser Code wurde schon verwendet. Halte dein Handy einfach erneut an den Aufsteller.'],
  ungueltig: ['Das hat nicht geklappt', 'Der NFC-Code ist ungültig. Bitte direkt am Aufsteller im Laden antippen.'],
  unbekannt: ['Aufsteller nicht gefunden', 'Dieser NFC-Aufsteller ist nicht (mehr) aktiv. Sag kurz an der Kasse Bescheid.'],
};

export default async function NfcError({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const { fehler } = await searchParams;
  const [title, text] = TEXT[fehler || ''] || TEXT.ungueltig;
  return (
    <main className="wrap narrow stack" style={{ paddingTop: 64, textAlign: 'center' }}>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
    </main>
  );
}
