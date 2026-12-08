import { redirect } from 'next/navigation';

// Rechtstexte liegen auf der Website (WEBSITE_URL)
export default function Page() {
  redirect(`${process.env.WEBSITE_URL || ''}/datenschutz.html`);
}
