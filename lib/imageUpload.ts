// Hochgeladene Bilder vereinheitlichen (Format, Größe) – nutzt sharp
export type UploadKind = 'logo' | 'photo';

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
  // Kartenfoto: so groß wie die @3x-Stempelleiste, Zuschnitt erfolgt beim Rendern
  const data = await img.resize(1200, 400, { fit: 'cover', position: 'attention' }).jpeg({ quality: 82 }).toBuffer();
  return { data, type: 'image/jpeg', ext: 'jpg' };
}
