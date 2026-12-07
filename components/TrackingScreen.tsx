'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Check,
  ChefHat,
  CheckCircle2,
  Clock,
  Star,
  Coffee,
  User,
  StickyNote,
} from 'lucide-react';
import { Order, OrderStatus } from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';
import { formatDurationParts, formatTimeWIB } from '@/lib/format';
import MenuVisual from './MenuVisual';

const STEPS: {
  key: Exclude<OrderStatus, 'ready'>;
  title: string;
  desc: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'pending',
    title: '1. Dalam Antrian',
    desc: 'Pesanan masuk ke antrean dapur',
    Icon: Clock,
  },
  {
    key: 'preparing',
    title: '2. Sedang Diproses',
    desc: 'Barista & dapur sedang menyiapkan',
    Icon: ChefHat,
  },
  {
    key: 'completed',
    title: '3. Selesai',
    desc: 'Selamat menikmati!',
    Icon: CheckCircle2,
  },
];

const STATUS_INDEX: Record<OrderStatus, number> = {
  pending: 0,
  preparing: 1,
  ready: 1,
  completed: 2,
};

const COMPLETED_TRACKING_TTL_MS = 5 * 60 * 1000;

export default function TrackingScreen() {
  const {
    orders,
    menuItems,
    now,
    submitFeedback,
    showToast,
  } = useWarkop();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const visibleOrders = useMemo(() => {
    return orders.filter((order) => {
      if (order.status !== 'completed') return true;
      const completedRef = order.completedAt ?? order.readyAt ?? order.createdAt;
      return now - completedRef < COMPLETED_TRACKING_TTL_MS;
    });
  }, [orders, now]);

  const activeAndRecentOrders = useMemo(() => {
    return [...visibleOrders].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8);
  }, [visibleOrders]);

  const trackedOrder = useMemo<Order | null>(() => {
    if (visibleOrders.length === 0) return null;
    const clean = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (clean) {
      const byId = visibleOrders.find((o) => o.id.toLowerCase().replace(/^#/, '') === clean);
      if (byId) return byId;
      const byCustomer = visibleOrders.find((o) =>
        o.customerName.toLowerCase().includes(clean)
      );
      if (byCustomer) return byCustomer;
      return null;
    }
    return (
      visibleOrders.find((o) => o.id === selectedOrderId) ||
      visibleOrders.find((o) => o.status !== 'completed') ||
      visibleOrders[0] ||
      null
    );
  }, [visibleOrders, searchQuery, selectedOrderId]);

  const handleSelectChip = (order: Order) => {
    setSelectedOrderId(order.id);
    setSearchQuery('');
    setFeedbackSent(false);
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedOrder) return;
    submitFeedback(
      trackedOrder.id,
      trackedOrder.customerName,
      rating,
      feedbackComment.trim()
    );
    setFeedbackSent(true);
    setFeedbackComment('');
    showToast(`Terima kasih atas rating ${rating} bintang untuk WARKOP POINT!`, 'success');
  };

  const currentStepIdx = trackedOrder ? STATUS_INDEX[trackedOrder.status] : 0;
  const progressPercent = [10, 50, 100][currentStepIdx] ?? 10;

  const getStatusHeadline = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return {
          title: 'Pesanan Dalam Antrian!',
          body: 'Pesanan atas nama Anda sudah tercatat dari kasir dan menunggu diproses barista/dapur.',
        };
      case 'preparing':
      case 'ready':
        return {
          title: 'Pesanan Sedang Diproses!',
          body: 'Barista & dapur sedang meracik pesanan Anda sesuai catatan. Mohon tunggu sejenak.',
        };
      case 'completed':
        return {
          title: 'Pesanan Selesai.',
          body: 'Selamat menikmati hidangan warkop! Terima kasih sudah memesan.',
        };
    }
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5 max-w-6xl mx-auto w-full">
      {/* Search Bar (without Scan QR Meja & without table names) */}
      <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col gap-3">
        <div className="flex items-center gap-2 bg-surface-low rounded-xl px-3.5 py-2.5">
          <Search className="w-4 h-4 text-primary shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari Nama Customer atau No. Pesanan (misal: Budi atau #001)..."
            className="bg-transparent w-full text-sm text-on-surface placeholder:text-outline focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-semibold text-on-surface-variant hover:text-primary px-2 py-1 rounded-lg"
            >
              Reset
            </button>
          )}
        </div>

        {/* Customer Name Quick Switcher (No table names) */}
        {activeAndRecentOrders.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {activeAndRecentOrders.map((ord) => {
              const isSelected = trackedOrder?.id === ord.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => handleSelectChip(ord)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-low text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {ord.customerName} · {ord.id}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {visibleOrders.length === 0 ? (
        <div className="bg-surface-lowest rounded-2xl p-12 border border-surface-highest text-center flex flex-col items-center gap-2">
          <Coffee className="w-10 h-10 text-primary" />
          <p className="font-display font-bold text-base text-on-surface">
            Belum ada pesanan aktif saat ini
          </p>
          <p className="text-xs text-on-surface-variant max-w-md">
            Setelah kasir mencatat pesanan atas nama Anda, progres antrean akan langsung muncul di halaman ini.
          </p>
        </div>
      ) : !trackedOrder ? (
        <div className="bg-surface-lowest rounded-2xl p-12 border border-surface-highest text-center">
          <p className="font-display font-bold text-base text-on-surface">
            Pesanan tidak ditemukan
          </p>
          <p className="text-xs text-on-surface-variant mt-1">
            Periksa kembali ejaan nama customer atau nomor pesanan di kolom pencarian.
          </p>
        </div>
      ) : (
        <>
          {/* Hero Visual Progress Tracker */}
          <div className="bg-surface-lowest rounded-2xl p-5 lg:p-6 border border-surface-highest shadow-xs flex flex-col gap-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-primary text-on-primary flex items-center justify-center font-display font-bold text-lg shrink-0">
                  {trackedOrder.customerName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display font-bold text-xl text-on-surface">
                      {trackedOrder.customerName}
                    </h2>
                    <span className="font-mono font-bold text-sm text-primary tabular-nums">
                      {trackedOrder.id}
                    </span>
                    <span className="text-xs font-semibold text-on-surface-variant">
                      ·{' '}
                      {trackedOrder.diningMode === 'dine-in'
                        ? 'Dine-In'
                        : trackedOrder.diningMode === 'takeaway'
                        ? 'Bungkus'
                        : 'Ojol'}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Dipesan pukul {formatTimeWIB(trackedOrder.createdAt)} · Kasir{' '}
                    {trackedOrder.cashierName}
                  </p>
                </div>
              </div>

              <div className="bg-secondary-fixed/50 text-on-secondary-fixed px-4 py-2.5 rounded-xl flex items-center gap-3 self-start md:self-auto">
                <Clock className="w-5 h-5 text-secondary shrink-0" />
                <div>
                  <p className="text-[11px] font-semibold text-secondary">Status Saat Ini</p>
                  <p className="font-display font-bold text-sm tabular-nums">
                    {trackedOrder.status === 'pending'
                      ? 'Dalam Antrian'
                      : trackedOrder.status === 'completed'
                      ? 'Selesai'
                      : 'Sedang Diproses'}
                    {trackedOrder.status !== 'completed' &&
                      ` · ${formatDurationParts(trackedOrder.createdAt, now).minutes} Menit`}
                  </p>
                </div>
              </div>
            </div>

            {/* 3-Stage Stepper & Progress Bar */}
            <div className="relative py-2">
              <div className="hidden sm:block absolute top-8 left-[16.666%] right-[16.666%] h-1.5 bg-surface-container rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-10">
                {STEPS.map((step, idx) => {
                  const isDone = idx < currentStepIdx;
                  const isCurrent = idx === currentStepIdx;
                  const IconComp = step.Icon;

                  return (
                    <div
                      key={step.key}
                      className={`flex sm:flex-col items-center gap-3 sm:text-center ${
                        idx > currentStepIdx ? 'opacity-45' : 'opacity-100'
                      }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center ring-4 ring-surface-lowest shrink-0 transition-all ${
                          isDone
                            ? 'bg-primary text-on-primary'
                            : isCurrent
                            ? step.key === 'completed'
                              ? 'bg-primary text-on-primary'
                              : 'bg-secondary-container text-on-secondary-fixed shadow-sm'
                            : 'bg-surface-high text-on-surface-variant'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-5 h-5" />
                        ) : (
                          <IconComp className="w-5 h-5" />
                        )}
                      </div>
                      <div className="flex flex-col sm:items-center">
                        <span
                          className={`text-sm font-bold ${
                            isCurrent
                              ? 'text-secondary'
                              : isDone
                              ? 'text-primary'
                              : 'text-on-surface'
                          }`}
                        >
                          {step.title}
                        </span>
                        <span className="text-xs text-on-surface-variant">{step.desc}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Friendly Status Callout */}
            <div className="bg-surface-low rounded-xl p-4 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-primary-fixed text-primary flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div className="text-sm text-on-surface">
                <p className="font-display font-bold text-primary">
                  {getStatusHeadline(trackedOrder.status).title}
                </p>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {getStatusHeadline(trackedOrder.status).body}
                </p>
              </div>
            </div>
          </div>

          {/* Main Grid: Tracking Pesanan Proses + Penilaian Layanan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left 7 Cols: Daftar Pesanan yang Sedang Diproses (Tanpa Harga) */}
            <div className="lg:col-span-7 bg-surface-lowest rounded-2xl p-5 border border-surface-highest shadow-xs flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-surface-container">
                <div>
                  <p className="text-[11px] font-semibold text-on-surface-variant">
                    Daftar Pesanan Diproses
                  </p>
                  <h3 className="font-display font-bold text-lg text-on-surface">
                    Atas Nama {trackedOrder.customerName} · {trackedOrder.id}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary px-3 py-1 rounded-lg text-xs font-bold shrink-0">
                  {trackedOrder.items.reduce((acc, item) => acc + item.quantity, 0)} Item
                </span>
              </div>

              {trackedOrder.orderNote && (
                <div className="bg-secondary-fixed/40 text-on-secondary-fixed rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2">
                  <StickyNote className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
                  <span>
                    <strong>Catatan Pesanan:</strong> {trackedOrder.orderNote}
                  </span>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                {trackedOrder.items.map((item, idx) => {
                  const matchedMenu = menuItems.find((m) => m.id === item.menuItemId);
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-surface-low/60"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <MenuVisual
                          tone={matchedMenu?.imageTone || 'coffee'}
                          available={true}
                          size="sm"
                          label={item.name}
                          imageUrl={matchedMenu?.imageUrl}
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-sm text-on-surface">
                            {item.name}
                          </span>
                          <span className="text-xs text-on-surface-variant tabular-nums">
                            Jumlah: {item.quantity}x
                          </span>
                          {item.note && (
                            <span className="text-[11px] font-medium text-primary mt-0.5">
                              Catatan: {item.note}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-primary bg-primary-fixed/50 px-2.5 py-1 rounded-lg shrink-0">
                        {trackedOrder.status === 'pending'
                          ? 'Menunggu'
                          : trackedOrder.status === 'completed'
                          ? 'Selesai'
                          : 'Diracik'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right 5 Cols: Penilaian Layanan Only (WiFi & Kebutuhan Cepat removed) */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <form
                onSubmit={handleFeedbackSubmit}
                className="bg-surface-lowest rounded-2xl p-5 border border-surface-highest shadow-xs flex flex-col gap-4"
              >
                <div>
                  <h3 className="font-display font-bold text-base text-on-surface">
                    Beri Penilaian Layanan
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Masukanmu membantu kru warkop menjaga racikan kopi &amp; pelayanan tetap prima
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      className="p-1 transition-transform hover:scale-110"
                      aria-label={`Beri ${starVal} bintang`}
                    >
                      <Star
                        className={`w-7 h-7 ${
                          starVal <= rating
                            ? 'fill-secondary-container text-secondary-container'
                            : 'text-outline-variant'
                        }`}
                      />
                    </button>
                  ))}
                </div>

                {feedbackSent ? (
                  <p className="text-xs font-semibold text-primary bg-primary-fixed/40 p-3 rounded-xl">
                    Terima kasih, {trackedOrder.customerName}! Penilaian untuk pesanan{' '}
                    {trackedOrder.id} sudah kami terima.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <textarea
                      rows={3}
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      placeholder="Tulis komentar atau kesan racikan kopi & makanan..."
                      className="w-full bg-surface-low px-3.5 py-2.5 rounded-xl text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold transition-colors"
                    >
                      Kirim Penilaian
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
