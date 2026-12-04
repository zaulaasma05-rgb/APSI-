'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Utensils,
  Volume2,
  VolumeX,
  Store,
  Menu,
  ChevronDown,
  Calculator,
  ChefHat,
  BarChart3,
  Lock,
  Unlock,
} from 'lucide-react';
import { TabKey } from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';
import { formatClockWIB } from '@/lib/format';

interface TopBarProps {
  activeTab: TabKey;
  isAuthorized: boolean;
  onSelectTab: (tab: TabKey) => void;
  onBackToTracking: () => void;
}

const TAB_TITLES: Record<TabKey, string> = {
  tracking: 'WARKOP POINT',
  pos: 'Kasir / Point of Sale',
  kds: 'Barista & Kitchen Display (KDS)',
  rekap: 'Hasil Penjualan & Performa Warkop',
};

export default function TopBar({
  activeTab,
  isAuthorized,
  onSelectTab,
  onBackToTracking,
}: TopBarProps) {
  const {
    hydrated,
    now,
    orders,
    buzzerEnabled,
    setBuzzerEnabled,
    kasirAuthenticated,
    baristaAuthenticated,
    ownerAuthenticated,
  } = useWarkop();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const activeOrders = orders.filter((o) => o.status !== 'completed');

  const clockStr = hydrated ? formatClockWIB(now) : '--:--:-- WIB';

  const isTrackingHome = activeTab === 'tracking';
  const showStaffControls = !isTrackingHome && isAuthorized;

  const staffMenus: {
    key: Exclude<TabKey, 'tracking'>;
    label: string;
    desc: string;
    unlocked: boolean;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: 'pos',
      label: 'Staf Kasir',
      desc: 'Catat pesanan & pembayaran',
      unlocked: kasirAuthenticated,
      Icon: Calculator,
    },
    {
      key: 'kds',
      label: 'Barista',
      desc: 'Antrean & ketersediaan menu',
      unlocked: baristaAuthenticated,
      Icon: ChefHat,
    },
    {
      key: 'rekap',
      label: 'Hasil Penjualan',
      desc: 'Omzet, Google Sheet & stok',
      unlocked: ownerAuthenticated,
      Icon: BarChart3,
    },
  ];

  return (
    <header className="sticky top-0 h-16 bg-surface-lowest/95 backdrop-blur-md border-b border-surface-highest z-30 flex items-center justify-between px-4 lg:px-6 gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {!isTrackingHome && (
          <button
            type="button"
            onClick={onBackToTracking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-low hover:bg-surface-container border border-outline-variant/40 text-xs font-semibold text-on-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Kembali ke Tracking Pesanan"
          >
            <ArrowLeft className="w-4 h-4 text-primary shrink-0" />
            <span>Kembali</span>
          </button>
        )}

        <div className="w-9 h-9 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
          <Store className="w-4 h-4" />
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display font-bold text-sm sm:text-lg text-on-surface truncate tracking-tight">
            {TAB_TITLES[activeTab]}
          </h1>
          {isTrackingHome && (
            <span className="hidden sm:inline-block text-xs font-medium text-on-surface-variant whitespace-nowrap">
              · Tracking Pesanan
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="hidden md:flex items-center gap-3 text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 font-medium text-on-surface tabular-nums">
            <Clock className="w-4 h-4 text-primary" />
            {clockStr}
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

        {isTrackingHome && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-low hover:bg-surface-container border border-outline-variant/50 text-xs font-semibold text-on-surface transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4 text-primary shrink-0" />
              <span>Menu Staf</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-on-surface-variant transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 bg-surface-lowest border border-surface-highest rounded-2xl shadow-lg p-1.5 flex flex-col gap-1 z-50"
              >
                <div className="px-3 py-1.5 border-b border-surface-container mb-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    Akses Internal Warkop
                  </p>
                </div>
                {staffMenus.map((item) => {
                  const IconComp = item.Icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectTab(item.key);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-surface-low flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-primary-fixed/60 text-primary flex items-center justify-center shrink-0">
                          <IconComp className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-on-surface truncate">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-on-surface-variant truncate">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                      {item.unlocked ? (
                        <Unlock className="w-3.5 h-3.5 text-primary shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-outline shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
