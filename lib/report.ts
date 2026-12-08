// Exporte: Prämien-Nachweis (PDF/CSV) und Kundenliste (CSV)
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { euro } from './types';

/** CSV für deutsches Excel: Semikolon, BOM, Anführungszeichen escapen */
export function toCsv(rows: Record<string, unknown>[], columns: [string, string][]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map(([, h]) => esc(h)).join(';')];
  for (const r of rows) lines.push(columns.map(([k]) => esc(r[k])).join(';'));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export type RedemptionRow = { number: number; created_at: string; reward_text: string; value_cents: number; card_serial?: string | null };

export const receiptNo = (n: number) => `P-${String(n).padStart(5, '0')}`;
const dateDe = (iso: string) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Standard-PDF-Schriften kennen nur WinAnsi → nicht darstellbare Zeichen ersetzen
const ansi = (s: string) => s.replace(/[–—]/g, '-').replace(/[„“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...')
  .replace(/[^\x20-\x7E\xA0-\xFF€]/g, '');

export async function redemptionsPdf(opts: { shopName: string; period: string; rows: RedemptionRow[] }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Prämien-Nachweis ${opts.shopName} ${opts.period}`);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4: [number, number] = [595.28, 841.89];
  const M = 50, rowH = 18;
  const cols = [M, M + 80, M + 210, M + 420];
  const total = opts.rows.reduce((s, r) => s + r.value_cents, 0);

  let page = doc.addPage(A4);
  let y = A4[1] - M;
  const text = (t: string, x: number, yy: number, f = font, size = 10, color = rgb(0.1, 0.1, 0.1)) =>
    page.drawText(ansi(t), { x, y: yy, size, font: f, color });

  const header = () => {
    text('Nr.', cols[0], y, bold); text('Datum', cols[1], y, bold); text('Prämie', cols[2], y, bold);
    const w = bold.widthOfTextAtSize('Wert', 10); text('Wert', A4[0] - M - w, y, bold);
    y -= 6; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.7, color: rgb(0.6, 0.6, 0.6) });
    y -= rowH - 4;
  };

  text('Prämien-Nachweis', M, y, bold, 18); y -= 24;
  text(`${opts.shopName} · Zeitraum ${opts.period}`, M, y, font, 11, rgb(0.35, 0.35, 0.35)); y -= 16;
  text(`${opts.rows.length} eingelöste Prämien · Gesamtwert ${euro(total)}`, M, y, font, 11, rgb(0.35, 0.35, 0.35)); y -= 30;
  header();

  for (const r of opts.rows) {
    if (y < M + 40) { page = doc.addPage(A4); y = A4[1] - M; header(); }
    text(receiptNo(r.number), cols[0], y);
    text(dateDe(r.created_at), cols[1], y);
    text(r.reward_text.slice(0, 38), cols[2], y);
    const v = euro(r.value_cents); text(v, A4[0] - M - font.widthOfTextAtSize(ansi(v), 10), y);
    y -= rowH;
  }
  if (!opts.rows.length) { text('Keine eingelösten Prämien in diesem Zeitraum.', M, y); y -= rowH; }

  y -= 10;
  page.drawLine({ start: { x: M, y: y + 12 }, end: { x: A4[0] - M, y: y + 12 }, thickness: 0.7, color: rgb(0.6, 0.6, 0.6) });
  const sum = `Summe ${euro(total)}`;
  text(sum, A4[0] - M - bold.widthOfTextAtSize(ansi(sum), 11), y - 4, bold, 11);
  text('Hinweis: Ersetzt nicht die Registrierkasse. Gratis-Prämien wie gewohnt als 0-Euro-Artikel bonieren.',
    M, M - 10, font, 8, rgb(0.45, 0.45, 0.45));
  return doc.save();
}

/** "2026-11" → [Start, Ende) in UTC passend zur Berliner Zeitzone (vereinfacht: ganzer Kalendermonat) */
export function monthRange(month: string): [string, string] {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Monat im Format JJJJ-MM');
  const [y, m] = month.split('-').map(Number);
  return [new Date(Date.UTC(y, m - 1, 1)).toISOString(), new Date(Date.UTC(y, m, 1)).toISOString()];
}
