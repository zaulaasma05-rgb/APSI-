'use client';

import React from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import { Order } from '@/types/warkop';
import { formatRupiah, formatTimeWIB } from '@/lib/format';

interface ReceiptModalProps {
  order: Order | null;
  onClose: () => void;
}

export default function ReceiptModal({ order, onClose }: ReceiptModalProps) {
  if (!order) return null;

  const modeLabel =
    order.diningMode === 'dine-in'
      ? 'Dine-In (Makan di Tempat)'
      : order.diningMode === 'takeaway'
      ? 'Bungkus / Takeaway'
      : 'Ojol / Delivery';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-surface-container flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary">
            <CheckCircle2 className="w-5 h-5" />
            <h2 id="receipt-modal-title" className="font-display font-bold text-base">
              Nota Ringkas &amp; Antrean {order.id}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
            aria-label="Tutup modal struk"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          <div
            id="printable-receipt"
            className="bg-white border border-dashed border-outline-variant rounded-xl p-4 font-mono text-xs text-on-surface flex flex-col gap-3"
          >
            <div className="text-center border-b border-dashed border-outline-variant pb-3">
              <p className="font-display font-bold text-base tracking-tight">WARKOP POINT</p>
              <p className="text-[11px] text-on-surface-variant">
                Kopi Tubruk, Indomie Nyemek &amp; Nongkrong
              </p>
            </div>

            <div className="flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">No. Antrean</span>
                <span className="font-bold text-primary">{order.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Atas Nama Customer</span>
                <span className="font-bold">{order.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">ID Transaksi</span>
                <span>{order.trxId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Layanan</span>
                <span>{modeLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Waktu</span>
                <span>{formatTimeWIB(order.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Kasir</span>
                <span>{order.cashierName}</span>
              </div>
              {order.orderNote && (
                <div className="pt-1 mt-1 border-t border-dashed border-outline-variant/60 text-secondary">
                  Catatan Pesanan: {order.orderNote}
                </div>
              )}
            </div>

            <div className="border-t border-b border-dashed border-outline-variant py-2.5 flex flex-col gap-2">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex flex-col">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">
                      {item.quantity}x {item.name}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {formatRupiah(item.price * item.quantity)}
                    </span>
                  </div>
                  {item.note && (
                    <span className="text-[10px] text-secondary">Catatan: {item.note}</span>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Subtotal</span>
                <span className="tabular-nums">{formatRupiah(order.subtotal)}</span>
              </div>
              {order.tax > 0 && (
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">PB1 (10%)</span>
                  <span className="tabular-nums">{formatRupiah(order.tax)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-1 border-t border-surface-container">
                <span>TOTAL</span>
                <span className="tabular-nums text-primary">{formatRupiah(order.total)}</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-on-surface-variant">
                  Bayar ({order.paymentMethod === 'cash' ? 'Tunai' : 'QRIS'})
                </span>
                <span className="tabular-nums">{formatRupiah(order.cashReceived)}</span>
              </div>
              {order.paymentMethod === 'cash' && (
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Kembali</span>
                  <span className="tabular-nums font-bold">
                    {formatRupiah(order.cashChange)}
                  </span>
                </div>
              )}
            </div>

            <div className="text-center pt-2 border-t border-dashed border-outline-variant text-[10px] text-on-surface-variant">
              Pantau pesanan Anda di layar Tracking dengan nama {order.customerName} ({order.id})
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-surface-low border-t border-surface-container flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Struk</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-surface-lowest border border-outline-variant text-on-surface font-semibold text-xs hover:bg-surface-container transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
