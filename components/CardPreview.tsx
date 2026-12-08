// Nachbau der Wallet-Karte in HTML (Vorschau auf Anmelde-, Karten- und Einstellungsseite)
type Props = {
  shop: { name: string; reward_text: string; stamps_goal: number; bg_color: string; fg_color: string;
          label_color: string; accent_color: string; logo_url?: string | null;
          stamp_symbol?: string | null; strip_photo_url?: string | null };
  stamps: number;
  name?: string | null;
};

export const SYMBOL_CHAR: Record<string, string> = { check: '✓', star: '★', heart: '♥', cup: '☕', scissors: '✂', paw: '🐾' };

export default function CardPreview({ shop, stamps, name }: Props) {
  const mark = SYMBOL_CHAR[shop.stamp_symbol || 'check'] || '✓';
  const photo = shop.strip_photo_url
    ? { backgroundImage: `linear-gradient(rgba(0,0,0,.38),rgba(0,0,0,.38)), url(${shop.strip_photo_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : {};
  const cols = shop.stamps_goal <= 6 ? shop.stamps_goal : Math.ceil(shop.stamps_goal / 2);
  return (
    <div className="wcard" style={{ background: shop.bg_color, color: shop.fg_color }}>
      <div className="top">
        {shop.logo_url
          ? <img src={shop.logo_url} alt={shop.name} style={{ maxHeight: 36, maxWidth: 160 }} />
          : <strong style={{ fontSize: '1.05rem' }}>{shop.name}</strong>}
        <div style={{ textAlign: 'right' }}>
          <div className="lbl" style={{ color: shop.label_color }}>STEMPEL</div>
          <div className="val">{stamps}/{shop.stamps_goal}</div>
        </div>
      </div>
      <div className="stamps" style={{ ['--cols' as string]: cols, ...photo }}>
        {Array.from({ length: shop.stamps_goal }, (_, i) => (
          <div key={i} className="dot" style={i < stamps
            ? { background: shop.accent_color, color: shop.bg_color }
            : { border: `3px solid ${shop.accent_color}`, opacity: .6, background: shop.strip_photo_url ? 'rgba(0,0,0,.45)' : undefined }}>
            {i < stamps ? mark : ''}
          </div>
        ))}
      </div>
      <div className="top">
        <div>
          <div className="lbl" style={{ color: shop.label_color }}>PRÄMIE</div>
          <div>{shop.reward_text}</div>
        </div>
        {name && (
          <div style={{ textAlign: 'right' }}>
            <div className="lbl" style={{ color: shop.label_color }}>NAME</div>
            <div>{name}</div>
          </div>
        )}
      </div>
    </div>
  );
}
