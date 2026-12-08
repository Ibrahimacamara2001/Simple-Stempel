// Hochgeladene Bilder vereinheitlichen (Format, Größe) – nutzt sharp
export type UploadKind = 'logo' | 'photo' | 'stamp';

export async function normalizeUpload(kind: UploadKind, input: Buffer): Promise<{ data: Buffer; type: string; ext: string }> {
  const sharp = (await import('sharp')).default;
  const img = sharp(input, { failOn: 'error' }).rotate(); // EXIF-Drehung übernehmen
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error('Kein gültiges Bild');
  if (kind === 'logo') {
    // Apple: max. 160×50 pt → 480×150 px @3x, transparent PNG
    const data = await img.trim({ threshold: 5 }).resize(480, 150, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    return { data, type: 'image/png', ext: 'png' };
  }
  if (kind === 'stamp') {
    // Produktfoto als Stempel: Hintergrund entfernen (falls nicht schon transparent), zuschneiden, quadratisch
    const { data, info } = await img.ensureAlpha().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
    const px = new Uint8Array(data.buffer, data.byteOffset, data.length);
    if (!hasTransparency(px)) removeBackground(px, info.width, info.height);
    const out = await sharp(Buffer.from(px), { raw: { width: info.width, height: info.height, channels: 4 } })
      .trim({ threshold: 1 })
      .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png().toBuffer();
    return { data: out, type: 'image/png', ext: 'png' };
  }
  // Kartenfoto: so groß wie die @3x-Stempelleiste, Zuschnitt erfolgt beim Rendern
  const data = await img.resize(1200, 400, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toBuffer();
  return { data, type: 'image/jpeg', ext: 'jpg' };
}

function hasTransparency(px: Uint8Array) {
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 200) clear++;
  return clear > px.length / 4 * 0.02;
}

/**
 * Einfarbigen Hintergrund (typisch für Produktfotos) vom Rand her entfernen.
 * Flutfüllung ab allen Randpixeln, die der Randfarbe ähneln; weiche Kante im Übergang.
 */
export function removeBackground(px: Uint8Array, w: number, h: number) {
  // Randfarbe = Median der Randpixel je Kanal
  const edge: number[][] = [[], [], []];
  const push = (x: number, y: number) => { const i = (y * w + x) * 4; for (let k = 0; k < 3; k++) edge[k].push(px[i + k]); };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  const ref = edge.map((a) => a.sort((m, n) => m - n)[a.length >> 1]);
  const dist = (i: number) => Math.hypot(px[i] - ref[0], px[i + 1] - ref[1], px[i + 2] - ref[2]);
  const HARD = 30, SOFT = 60;
  // Nur wenn der Rand wirklich einfarbig ist – sonst Bild unverändert lassen
  let close = 0, total = 0;
  for (let x = 0; x < w; x += 2) for (const y of [0, h - 1]) { total++; if (dist((y * w + x) * 4) < HARD) close++; }
  if (close / total < 0.7) return false;

  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p]) continue;
    const d = dist(p * 4);
    if (d >= SOFT) continue;
    seen[p] = 1;
    // weiche Kante: nahe an der Randfarbe → ganz durchsichtig, im Übergang teilweise
    px[p * 4 + 3] = d < HARD ? 0 : Math.round(px[p * 4 + 3] * (d - HARD) / (SOFT - HARD));
    if (d >= HARD) continue; // Übergangspixel nicht weiter ausbreiten
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  return true;
}
