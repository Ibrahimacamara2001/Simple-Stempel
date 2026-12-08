import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: process.env.APP_NAME || 'Simple Stempel',
  description: 'Digitale Stempelkarten für Apple Wallet und Google Wallet',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1c1917' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
