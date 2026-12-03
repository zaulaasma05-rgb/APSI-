'use client';

import React from 'react';
import {
  ArrowLeft,
  Clock,
  Utensils,
  Volume2,
  VolumeX,
  Store,
} from 'lucide-react';
import { TabKey } from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';

interface TopBarProps {
  activeTab: TabKey;
  isAuthorized: boolean;
  onBackToPortal: () => void;
}

const TAB_TITLES: Record<TabKey, string> = {
  pos: 'Kasir / Point of Sale',
  kds: 'Barista & Kitchen Display (KDS)',
  tracking: 'Layar Tracking Pesanan Customer',
  rekap: 'Hasil Penjualan & Performa Warkop',
};

export default function TopBar({
  activeTab,
  isAuthorized,
  onBackToPortal,
}: TopBarProps) {
  const {
    now,
    orders,
    buzzerEnabled,
    setBuzzerEnabled,
  } = useWarkop();

  const activeOrders = orders.filter((o) => o.status !== 'completed');

  const clockStr = new Date(now).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const showStaffControls = activeTab !== 'tracking' && isAuthorized;

  return (
    <header className="sticky top-0 h-16 bg-surface-lowest/95 backdrop-blur-md border-b border-surface-highest z-30 flex items-center justify-between px-4 lg:px-6 gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBackToPortal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-low hover:bg-surface-container border border-outline-variant/40 text-xs font-semibold text-on-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          aria-label="Kembali ke pilihan portal"
        >
          <ArrowLeft className="w-4 h-4 text-primary shrink-0" />
          <span>Kembali</span>
        </button>

        <div className="hidden sm:flex w-8 h-8 rounded-lg bg-primary text-on-primary items-center justify-center shrink-0">
          <Store className="w-4 h-4" />
        </div>

        <h1 className="font-display font-bold text-sm sm:text-lg text-on-surface truncate">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="hidden md:flex items-center gap-3 text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 font-medium text-on-surface tabular-nums">
            <Clock className="w-4 h-4 text-primary" />
            {clockStr} WIB
          </span>
          {showStaffControls && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-on-surface">
                <Utensils className="w-3.5 h-3.5 text-secondary" />
                <span className="tabular-nums">
                  {activeOrders.length} Antrean Aktif
                </span>
              </span>
            </>
          )}
        </div>

        {showStaffControls && (
          <button
            type="button"
            onClick={() => setBuzzerEnabled(!buzzerEnabled)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              buzzerEnabled
                ? 'bg-surface-low text-primary hover:bg-surface-container'
                : 'bg-surface-low text-outline hover:bg-surface-container'
            }`}
            title={buzzerEnabled ? 'Matikan suara bel dapur' : 'Aktifkan suara bel dapur'}
          >
            {buzzerEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{buzzerEnabled ? 'Bel Aktif' : 'Bel Senyap'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
