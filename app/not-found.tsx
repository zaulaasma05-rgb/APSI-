import Link from 'next/link';
import { Store, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
      <div className="bg-surface-lowest border border-surface-highest rounded-2xl p-8 max-w-md w-full text-center flex flex-col items-center gap-4 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-primary text-on-primary flex items-center justify-center">
          <Store className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-display font-bold text-xl text-on-surface">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Alamat yang Anda buka tidak tersedia di WARKOP POINT.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Beranda</span>
        </Link>
      </div>
    </div>
  );
}
