import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WARKOP POINT — POS & Kitchen Suite',
  description:
    'Aplikasi kasir POS, Kitchen Display System (KDS), pelacakan pesanan pelanggan, serta rekap omzet dan manajemen stok untuk warkop.',
  openGraph: {
    title: 'WARKOP POINT — POS & Kitchen Suite',
    description:
      'Aplikasi kasir POS, Kitchen Display System (KDS), pelacakan pesanan pelanggan, serta rekap omzet dan manajemen stok untuk warkop.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WARKOP POINT — POS & Kitchen Suite',
    description:
      'Aplikasi kasir POS, Kitchen Display System (KDS), pelacakan pesanan pelanggan, serta rekap omzet dan manajemen stok untuk warkop.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="font-sans antialiased bg-surface text-on-surface" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
