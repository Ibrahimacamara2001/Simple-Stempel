// Apple Wallet schickt hier Fehler zum Pass (z. B. falsche Signatur) – landet in den Vercel-Logs
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  console.warn('[Apple Wallet Log]', JSON.stringify(body));
  return new Response(null, { status: 200 });
}
