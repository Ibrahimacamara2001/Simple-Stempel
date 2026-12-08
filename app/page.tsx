import CardPreview from '@/components/CardPreview';

const demo = {
  name: 'Café Lumen', reward_text: 'Gratis-Kaffee', stamps_goal: 10,
  bg_color: '#1c1917', fg_color: '#fafaf9', label_color: '#a8a29e', accent_color: '#f59e0b',
};

export default function Home() {
  return (
    <main className="wrap narrow stack" style={{ paddingTop: 48 }}>
      <h1>Die Stempelkarte, die nie zu Hause liegt.</h1>
      <p className="muted">
        Kunden scannen einen QR-Code an der Theke und haben ihre Karte direkt in Apple Wallet oder Google Wallet.
        Jeder Stempel kommt live aufs Handy – und in der Nähe des Ladens erinnert das Handy von selbst daran.
      </p>
      <CardPreview shop={demo} stamps={7} />
      <div className="row" style={{ justifyContent: 'center', marginTop: 32 }}>
        <a className="btn" href="/dashboard">Zum Händler-Bereich</a>
      </div>
    </main>
  );
}
