'use client';
// Nachbau der Wallet-Karte in HTML mit Holo-Effekt (Neigung, Folienglanz, Goldfolien-Stempel)
import { useRef } from 'react';

type Props = {
  shop: { name: string; reward_text: string; stamps_goal: number; bg_color: string; fg_color: string;
          label_color: string; accent_color: string; logo_url?: string | null;
          stamp_symbol?: string | null; strip_photo_url?: string | null };
  stamps: number;
  name?: string | null;
};

export const SYMBOL_CHAR: Record<string, string> = { check: '✓', star: '★', heart: '♥', cup: '☕', scissors: '✂', paw: '🐾' };

export default function CardPreview({ shop, stamps, name }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const mark = SYMBOL_CHAR[shop.stamp_symbol || 'check'] || '✓';
  const photo = shop.strip_photo_url
    ? { backgroundImage: `linear-gradient(rgba(0,0,0,.38),rgba(0,0,0,.38)), url(${shop.strip_photo_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : {};
  const cols = shop.stamps_goal <= 6 ? shop.stamps_goal : Math.ceil(shop.stamps_goal / 2);

  const set = (x: number, y: number, o: number) => {
    const el = ref.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      el.style.setProperty('--rx', `${still ? 0 : (0.5 - y) * 14}deg`);
      el.style.setProperty('--ry', `${still ? 0 : (x - 0.5) * 18}deg`);
      el.style.setProperty('--o', String(o));
    });
  };

  return (
    <div className="holo"
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        e.currentTarget.classList.add('is-active');
        set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), 1);
      }}
      onPointerLeave={(e) => { e.currentTarget.classList.remove('is-active'); set(0.5, 0.5, 0); }}
      onPointerCancel={(e) => { e.currentTarget.classList.remove('is-active'); set(0.5, 0.5, 0); }}
    >
      <div ref={ref} className="wcard" style={{ background: shop.bg_color, color: shop.fg_color, ['--ac' as string]: shop.accent_color }}>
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
            <div key={i} className={`dot ${i < stamps ? 'on' : 'off'}`} style={i < stamps
              ? { color: shop.bg_color }
              : { boxShadow: `inset 0 0 0 3px ${shop.accent_color}99`, background: shop.strip_photo_url ? 'rgba(0,0,0,.45)' : undefined }}>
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
    </div>
  );
}
