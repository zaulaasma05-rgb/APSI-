'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  Play,
  RotateCcw,
  Timer,
  UtensilsCrossed,
  Megaphone,
  Lock,
  Search,
  X,
  User,
  StickyNote,
} from 'lucide-react';
import { Order, OrderStatus } from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';
import { formatDurationParts, formatTimeWIB } from '@/lib/format';

type StationFilter = 'all' | 'barista' | 'kitchen';

export default function KdsScreen() {
  const {
    orders,
    menuItems,
    ingredients,
    now,
    isMenuItemAvailable,
    updateOrderStatus,
    toggleOrderItemDone,
    toggleMenuAvailability,
    toggleIngredientAvailability,
    lockBaristaSession,
    showToast,
  } = useWarkop();

  const [stationFilter, setStationFilter] = useState<StationFilter>('all');
  const [viewMode, setViewMode] = useState<'active' | 'completed'>('active');

  // Barista "Report Out-of-Stock to Cashier" modal state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTab, setReportTab] = useState<'menu' | 'ingredients'>('menu');
  const [reportSearch, setReportSearch] = useState('');
  const [reportNote, setReportNote] = useState('');

  const activeOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'completed')
        .sort((a, b) => a.createdAt - b.createdAt),
    [orders]
  );

  const completedOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'completed')
        .sort((a, b) => (b.completedAt || b.createdAt) - (a.completedAt || a.createdAt)),
    [orders]
  );

  const overdueCount = useMemo(
    () =>
      activeOrders.filter((o) => formatDurationParts(o.createdAt, now).totalMinutes >= 15)
        .length,
    [activeOrders, now]
  );

  const avgWaitMinutes = useMemo(() => {
    if (activeOrders.length === 0) return 0;
    const totalMins = activeOrders.reduce(
      (sum, o) => sum + formatDurationParts(o.createdAt, now).totalMinutes,
      0
    );
    return (totalMins / activeOrders.length).toFixed(1);
  }, [activeOrders, now]);

  const unavailableCount = useMemo(
    () => menuItems.filter((m) => !isMenuItemAvailable(m).available).length,
    [menuItems, isMenuItemAvailable]
  );

  const displayedOrders = useMemo(() => {
    const base = viewMode === 'active' ? activeOrders : completedOrders;
    if (stationFilter === 'all') return base;
    return base.filter((order) => order.items.some((item) => item.station === stationFilter));
  }, [viewMode, activeOrders, completedOrders, stationFilter]);

  const filteredReportMenus = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return menuItems.filter((m) => !q || m.name.toLowerCase().includes(q));
  }, [menuItems, reportSearch]);

  const filteredReportIngredients = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return ingredients.filter((i) => !q || i.name.toLowerCase().includes(q));
  }, [ingredients, reportSearch]);

  const handleAdvanceStatus = (order: Order) => {
    const map: Record<OrderStatus, { next: OrderStatus; label: string }> = {
      pending: {
        next: 'preparing',
        label: `Pesanan ${order.id} (${order.customerName}) sedang diproses`,
      },
      preparing: {
        next: 'ready',
        label: `Pesanan ${order.id} (${order.customerName}) siap diambil!`,
      },
      ready: {
        next: 'completed',
        label: `Pesanan ${order.id} (${order.customerName}) selesai`,
      },
      completed: { next: 'completed', label: '' },
    };
    const transition = map[order.status];
    if (order.status !== 'completed') {
      updateOrderStatus(order.id, transition.next);
      showToast(transition.label, 'success');
    }
  };

  const handleRevertStatus = (order: Order) => {
    const prevMap: Partial<Record<OrderStatus, OrderStatus>> = {
      preparing: 'pending',
      ready: 'preparing',
      completed: 'ready',
    };
    const prev = prevMap[order.status];
    if (prev) {
      updateOrderStatus(order.id, prev);
      showToast(`Status ${order.id} dikembalikan`, 'info');
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5 max-w-[1600px] mx-auto w-full">
      {/* Barista Quick Action Banner */}
      <div className="bg-surface-lowest rounded-2xl p-3.5 border border-surface-highest shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-on-surface">
              Sinkronisasi Dapur &amp; Kasir Aktif
            </p>
            <p className="text-[11px] text-on-surface-variant">
              Pesanan, nama pelanggan, dan catatan dari kasir otomatis masuk ke layar ini.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Megaphone className="w-4 h-4" />
            <span>Laporkan Menu Habis ({unavailableCount})</span>
          </button>
          <button
            type="button"
            onClick={lockBaristaSession}
            className="px-3 py-2 rounded-xl bg-surface-low hover:bg-surface-container text-on-surface-variant text-xs font-semibold flex items-center gap-1.5 transition-colors"
            title="Kunci layar Barista"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci</span>
          </button>
        </div>
      </div>

      {/* KPI Summary & Filter Bar */}
      <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div className="bg-surface-low px-4 py-3 rounded-xl flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-on-surface-variant">Antrean Aktif</p>
              <p className="font-display font-bold text-2xl text-primary tabular-nums">
                {activeOrders.length}{' '}
                <span className="text-xs font-medium text-on-surface-variant">Tiket</span>
              </p>
            </div>
          </div>

          <div className="bg-surface-low px-4 py-3 rounded-xl flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-secondary-fixed text-on-secondary-fixed flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-on-surface-variant">Rata-rata Tunggu</p>
              <p className="font-display font-bold text-2xl text-on-surface tabular-nums">
                {avgWaitMinutes}{' '}
                <span className="text-xs font-medium text-on-surface-variant">Menit</span>
              </p>
            </div>
          </div>

          <div
            className={`px-4 py-3 rounded-xl flex items-center gap-3 ${
              overdueCount > 0
                ? 'bg-error-container text-on-error-container'
                : 'bg-surface-low text-on-surface'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                overdueCount > 0 ? 'bg-error text-on-error' : 'bg-surface-container text-outline'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold">Lewat 15 Menit</p>
              <p className="font-display font-bold text-2xl tabular-nums">
                {overdueCount}{' '}
                <span className="text-xs font-medium">Prioritas</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex bg-surface-low p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setStationFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                stationFilter === 'all'
                  ? 'bg-surface-lowest text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setStationFilter('barista')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all whitespace-nowrap ${
                stationFilter === 'barista'
                  ? 'bg-surface-lowest text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Barista</span>
            </button>
            <button
              type="button"
              onClick={() => setStationFilter('kitchen')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all whitespace-nowrap ${
                stationFilter === 'kitchen'
                  ? 'bg-surface-lowest text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>Dapur</span>
            </button>
          </div>

          <div className="inline-flex bg-surface-low p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'active'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Antrean ({activeOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('completed')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                viewMode === 'completed'
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Selesai ({completedOrders.length})
            </button>
          </div>
        </div>
      </div>

      {/* Tickets Grid */}
      {displayedOrders.length === 0 ? (
        <div className="bg-surface-lowest rounded-2xl p-12 border border-surface-highest text-center flex flex-col items-center gap-2">
          <CheckCircle2 className="w-10 h-10 text-primary" />
          <h2 className="font-display font-bold text-base text-on-surface">
            {viewMode === 'active'
              ? 'Belum ada antrean pesanan dari Kasir'
              : 'Belum ada riwayat pesanan selesai'}
          </h2>
          <p className="text-xs text-on-surface-variant max-w-md">
            Pesanan, nama pelanggan, dan catatan yang disimpan dari layar Kasir akan otomatis muncul di sini secara berurutan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 items-start">
          {displayedOrders.map((order) => {
            const dur = formatDurationParts(order.createdAt, now);
            const isOverdue = order.status !== 'completed' && dur.totalMinutes >= 15;
            const isWarning =
              order.status !== 'completed' && dur.totalMinutes >= 10 && dur.totalMinutes < 15;

            const serviceLabel =
              order.diningMode === 'dine-in'
                ? 'Dine-In'
                : order.diningMode === 'takeaway'
                ? 'Bungkus'
                : 'Ojol';

            const statusBanner = isOverdue
              ? {
                  bg: 'bg-error text-on-error',
                  label: `TERLAMBAT > 15 MENIT · PRIORITAS`,
                }
              : order.status === 'pending'
              ? {
                  bg: 'bg-surface-high text-on-surface',
                  label: 'Dalam Antrian',
                }
              : order.status === 'preparing'
              ? {
                  bg: 'bg-secondary text-on-secondary',
                  label: 'Sedang Diproses',
                }
              : order.status === 'ready'
              ? {
                  bg: 'bg-primary text-on-primary',
                  label: 'Siap Diambil / Disajikan',
                }
              : {
                  bg: 'bg-surface-container text-on-surface-variant',
                  label: 'Selesai',
                };

            return (
              <article
                key={order.id}
                className={`bg-surface-lowest rounded-2xl border overflow-hidden flex flex-col justify-between transition-shadow ${
                  isOverdue
                    ? 'border-error shadow-md'
                    : 'border-surface-highest shadow-xs hover:shadow-sm'
                }`}
              >
                <div>
                  <div
                    className={`px-4 py-2 flex items-center justify-between gap-2 text-xs font-bold ${statusBanner.bg}`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {isOverdue && <AlertTriangle className="w-4 h-4 shrink-0" />}
                      <span className="truncate">{statusBanner.label}</span>
                    </span>
                    <span className="font-mono text-[11px] opacity-90 shrink-0 tabular-nums">
                      {formatTimeWIB(order.createdAt)}
                    </span>
                  </div>

                  <div className="p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold text-on-surface-variant">
                          Antrean {order.id}
                        </span>
                        <h3 className="font-display font-bold text-lg text-on-surface flex items-center gap-1.5 truncate">
                          <User className="w-4 h-4 text-primary shrink-0" />
                          <span className="truncate">{order.customerName}</span>
                        </h3>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="px-2.5 py-1 rounded-lg bg-surface-low text-on-surface font-display font-bold text-xs">
                          {serviceLabel}
                        </span>
                        {order.status !== 'completed' ? (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-mono font-bold tabular-nums ${
                              isOverdue
                                ? 'text-error'
                                : isWarning
                                ? 'text-secondary'
                                : 'text-primary'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {dur.minutes}m {String(dur.seconds).padStart(2, '0')}d
                          </span>
                        ) : (
                          <span className="text-[11px] text-on-surface-variant tabular-nums">
                            Selesai {order.completedAt ? formatTimeWIB(order.completedAt) : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {order.orderNote && (
                      <div className="bg-secondary-fixed/40 text-on-secondary-fixed rounded-xl px-3 py-2 text-xs flex items-start gap-2">
                        <StickyNote className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" />
                        <span>
                          <strong>Catatan:</strong> {order.orderNote}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5 pt-2 border-t border-surface-container">
                      {order.items.map((item, idx) => {
                        const isDimmedByFilter =
                          stationFilter !== 'all' && item.station !== stationFilter;
                        return (
                          <label
                            key={idx}
                            className={`flex items-start gap-2.5 p-2 rounded-xl cursor-pointer transition-colors ${
                              item.done
                                ? 'bg-surface-low/80 opacity-60'
                                : 'bg-surface-low/40 hover:bg-surface-low'
                            } ${isDimmedByFilter ? 'opacity-40' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => toggleOrderItemDone(order.id, idx)}
                              disabled={order.status === 'completed'}
                              className="mt-0.5 w-4 h-4 rounded accent-primary cursor-pointer shrink-0"
                            />
                            <div className="flex flex-col min-w-0 flex-1">
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-mono font-bold text-sm text-primary tabular-nums">
                                  {item.quantity}x
                                </span>
                                <span
                                  className={`font-semibold text-sm text-on-surface leading-snug ${
                                    item.done ? 'line-through' : ''
                                  }`}
                                >
                                  {item.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant mt-0.5">
                                <span>{item.station === 'barista' ? 'Barista' : 'Dapur'}</span>
                                {item.note && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-secondary font-semibold">
                                      {item.note}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-0 flex flex-col gap-2">
                  {order.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus(order)}
                      className="w-full py-2.5 px-4 rounded-xl bg-secondary hover:bg-secondary/90 text-on-secondary font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-4 h-4" />
                      <span>Proses Pesanan</span>
                    </button>
                  )}

                  {order.status === 'preparing' && (
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus(order)}
                      className="w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Siap Diambil</span>
                    </button>
                  )}

                  {order.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus(order)}
                      className="w-full py-2.5 px-4 rounded-xl bg-primary-fixed hover:bg-primary-fixed-dim text-on-primary-fixed font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Selesai</span>
                    </button>
                  )}

                  {order.status !== 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleRevertStatus(order)}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-surface-low hover:bg-surface-container text-on-surface-variant text-xs font-medium flex items-center justify-center gap-1 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Kembali ke Tahap Sebelumnya</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Barista Reports Out-of-Stock Menu / Ingredients to Cashier */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-surface-container flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Megaphone className="w-5 h-5 text-secondary" />
                <div>
                  <h3 className="font-display font-bold text-base text-on-surface">
                    Laporkan Menu / Bahan Habis ke Kasir
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Perubahan langsung mengunci menu di layar Kasir secara real-time
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-surface-container flex flex-col gap-3">
              <input
                type="text"
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="Catatan opsional untuk kasir (misal: Es batu habis, tunggu kiriman 30 mnt)..."
                className="w-full bg-surface-low px-3.5 py-2 rounded-xl text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary"
              />

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="inline-flex bg-surface-low p-1 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setReportTab('menu')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      reportTab === 'menu'
                        ? 'bg-surface-lowest text-primary shadow-xs'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Per Menu ({menuItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTab('ingredients')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      reportTab === 'ingredients'
                        ? 'bg-surface-lowest text-primary shadow-xs'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Bahan Baku ({ingredients.length})
                  </button>
                </div>

                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Cari nama menu atau bahan..."
                    className="w-full bg-surface-low pl-8 pr-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-2">
              {reportTab === 'menu' ? (
                filteredReportMenus.length === 0 ? (
                  <p className="text-xs text-on-surface-variant text-center py-6 bg-surface-low rounded-xl">
                    {menuItems.length === 0
                      ? 'Belum ada menu produk terdaftar.'
                      : 'Menu tidak ditemukan.'}
                  </p>
                ) : (
                  filteredReportMenus.map((m) => {
                    const st = isMenuItemAvailable(m);
                    return (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl flex items-center justify-between gap-3 ${
                          st.available ? 'bg-surface-low' : 'bg-error-container/25'
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`font-semibold text-sm truncate ${
                              st.available ? 'text-on-surface' : 'text-error'
                            }`}
                          >
                            {m.name}
                          </p>
                          <p className="text-[11px] text-on-surface-variant">
                            {m.station === 'barista' ? 'Barista' : 'Dapur'}
                            {!st.available && st.reason ? ` · ${st.reason}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            toggleMenuAvailability(m.id, 'Barista', reportNote);
                            showToast(
                              `Info dikirim ke Kasir: ${m.name} ${
                                m.available ? 'HABIS' : 'TERSEDIA'
                              }`,
                              m.available ? 'warning' : 'success'
                            );
                            setReportNote('');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors ${
                            m.available
                              ? 'bg-error-container text-on-error-container hover:bg-error hover:text-on-error'
                              : 'bg-primary text-on-primary hover:bg-primary-container'
                          }`}
                        >
                          {m.available ? 'Tandai Habis' : 'Aktifkan Lagi'}
                        </button>
                      </div>
                    );
                  })
                )
              ) : filteredReportIngredients.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-6 bg-surface-low rounded-xl">
                  Belum ada data bahan baku.
                </p>
              ) : (
                filteredReportIngredients.map((ing) => (
                    <div
                      key={ing.id}
                      className={`p-3 rounded-xl flex items-center justify-between gap-3 ${
                        ing.available ? 'bg-surface-low' : 'bg-error-container/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`font-semibold text-sm ${
                            ing.available ? 'text-on-surface' : 'text-error'
                          }`}
                        >
                          {ing.name}
                        </p>
                        <p className="text-[11px] text-on-surface-variant">{ing.stockNote}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          toggleIngredientAvailability(ing.id, 'Barista', reportNote);
                          showToast(
                            `Info dikirim ke Kasir: Bahan ${ing.name} ${
                              ing.available ? 'HABIS' : 'TERSEDIA'
                            }`,
                            ing.available ? 'warning' : 'success'
                          );
                          setReportNote('');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors ${
                          ing.available
                            ? 'bg-error-container text-on-error-container hover:bg-error hover:text-on-error'
                            : 'bg-primary text-on-primary hover:bg-primary-container'
                        }`}
                      >
                        {ing.available ? 'Tandai Habis' : 'Aktifkan Lagi'}
                      </button>
                    </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
