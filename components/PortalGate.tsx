'use client';

import React from 'react';
import {
  Store,
  Calculator,
  ChefHat,
  ReceiptText,
  BarChart3,
  Lock,
  Unlock,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { TabKey } from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';
import { formatRupiah } from '@/lib/format';

interface PortalGateProps {
  onEnterTab: (tab: TabKey) => void;
}

export default function PortalGate({ onEnterTab }: PortalGateProps) {
  const {
    kasirAuthenticated,
    baristaAuthenticated,
    ownerAuthenticated,
    orders,
    menuItems,
    isMenuItemAvailable,
    resetAppData,
  } = useWarkop();

  const activeQueueCount = orders.filter((o) => o.status !== 'completed').length;
  const availableCount = menuItems.filter((m) => isMenuItemAvailable(m).available).length;
  const todayRevenue = orders.reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-between">
      {/* Clean Top Bar */}
      <header className="border-b border-surface-highest bg-surface-lowest">
        <div className="max-w-6xl mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-lg text-primary tracking-tight whitespace-nowrap">
              WARKOP POINT
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-on-surface-variant whitespace-nowrap hidden sm:inline">
              Pilih Portal Akses Sesuai Peran
            </span>
            <button
              type="button"
              onClick={resetAppData}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-low hover:bg-surface-container text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors"
              title="Reset Data Aplikasi"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Data</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Portal Grid */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 lg:py-12">
        <div className="max-w-5xl w-full flex flex-col gap-8">
          <div className="text-center max-w-2xl mx-auto flex flex-col gap-2">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-on-surface tracking-tight text-balance">
              Selamat Datang di WARKOP POINT
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant">
              Silakan pilih portal akses sesuai peran Anda sebelum masuk ke layar kerja utama.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5">
            {/* 1. Staf Kasir / POS (Passcode Protected + Kitchen Availability) */}
            <div className="bg-surface-lowest border border-surface-highest rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-primary/50 transition-all shadow-xs">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
                    <Calculator className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    {kasirAuthenticated ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Terbuka</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Kode Akses Kasir</span>
                      </>
                    )}
                  </span>
                </div>

                <div>
                  <h2 className="font-display font-bold text-lg text-on-surface">
                    1. Staf Kasir / POS
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Khusus staf kasir. Catat pesanan pelanggan, proses pembayaran Cash/QRIS, dan pantau ketersediaan menu dari dapur secara real-time.
                  </p>
                </div>

                <div className="text-xs text-on-surface-variant bg-surface-low rounded-xl px-3 py-2 flex items-center justify-between">
                  <span>Info Dapur Saat Ini</span>
                  <span className="font-semibold text-primary tabular-nums">
                    {availableCount}/{menuItems.length} Menu Tersedia
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEnterTab('pos')}
                className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {kasirAuthenticated ? 'Buka Layar Kasir' : 'Masuk dengan Kode Kasir'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* 2. Barista & Dapur / KDS (Passcode Protected) */}
            <div className="bg-surface-lowest border border-surface-highest rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-secondary/60 transition-all shadow-xs">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center shrink-0">
                    <ChefHat className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary">
                    {baristaAuthenticated ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Terbuka</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Kode Rahasia Barista</span>
                      </>
                    )}
                  </span>
                </div>

                <div>
                  <h2 className="font-display font-bold text-lg text-on-surface">
                    2. Barista &amp; Dapur (KDS)
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Khusus staf barista &amp; dapur. Terima antrean pesanan dari kasir secara langsung dan laporkan menu atau bahan yang habis ke kasir.
                  </p>
                </div>

                <div className="text-xs text-on-surface-variant bg-surface-low rounded-xl px-3 py-2 flex items-center justify-between">
                  <span>Antrean Pesanan Aktif</span>
                  <span className="font-semibold text-secondary tabular-nums">
                    {activeQueueCount} Tiket Menunggu
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEnterTab('kds')}
                className="w-full py-3 px-4 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {baristaAuthenticated ? 'Buka Layar Barista' : 'Masuk dengan Kode Barista'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* 3. Customer Tracking (Tanpa Login) */}
            <div className="bg-surface-lowest border border-surface-highest rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-primary/50 transition-all shadow-xs">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-surface-container text-primary flex items-center justify-center shrink-0">
                    <ReceiptText className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    Tanpa Login · Bebas Akses
                  </span>
                </div>

                <div>
                  <h2 className="font-display font-bold text-lg text-on-surface">
                    3. Tracking Pesanan Customer
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Untuk pelanggan warkop. Pantau langsung sudah sampai mana makanan dan minuman Anda disiapkan tanpa perlu login atau password.
                  </p>
                </div>

                <div className="text-xs text-on-surface-variant bg-surface-low rounded-xl px-3 py-2 flex items-center justify-between">
                  <span>Cek Progres Pesanan</span>
                  <span className="font-semibold text-on-surface">Cari Nama Customer / No. Pesanan</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEnterTab('tracking')}
                className="w-full py-3 px-4 rounded-xl bg-surface-low hover:bg-primary hover:text-on-primary text-primary border border-primary/25 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>Pantau Status Pesanan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* 4. Performa & Penjualan Warkop (Owner Login Required) */}
            <div className="bg-surface-lowest border border-surface-highest rounded-2xl p-6 flex flex-col justify-between gap-5 hover:border-primary/50 transition-all shadow-xs">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-surface-container text-on-surface flex items-center justify-center shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                    {ownerAuthenticated ? (
                      <>
                        <Unlock className="w-3.5 h-3.5 text-primary" />
                        <span className="text-primary">Terbuka</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-on-surface-variant" />
                        <span className="text-on-surface-variant">Khusus Owner · Login</span>
                      </>
                    )}
                  </span>
                </div>

                <div>
                  <h2 className="font-display font-bold text-lg text-on-surface">
                    4. Hasil Penjualan &amp; Performa
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Khusus pemilik warkop. Lihat rekap omzet, pembagian tunai vs QRIS, simpan laporan ke Google Sheet, dan kelola stok warkop.
                  </p>
                </div>

                <div className="text-xs text-on-surface-variant bg-surface-low rounded-xl px-3 py-2 flex items-center justify-between">
                  <span>{ownerAuthenticated ? 'Omzet Hari Ini' : 'Akses Data Pribadi'}</span>
                  <span className="font-semibold text-primary tabular-nums">
                    {ownerAuthenticated ? formatRupiah(todayRevenue) : 'Terkunci (Login Owner)'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEnterTab('rekap')}
                className="w-full py-3 px-4 rounded-xl bg-on-surface hover:bg-on-surface/90 text-surface font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {ownerAuthenticated ? 'Buka Laporan Owner' : 'Masuk Owner (Login)'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
