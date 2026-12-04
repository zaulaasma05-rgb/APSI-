'use client';

import React, { useState } from 'react';
import {
  Lock,
  Calculator,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  AlertCircle,
  ChefHat,
  User,
} from 'lucide-react';
import { useWarkop } from '@/context/WarkopContext';

interface CashierAuthGateProps {
  onBackToPortal?: () => void;
}

export default function CashierAuthGate({ onBackToPortal }: CashierAuthGateProps) {
  const { kasirAuthState, submitKasirCode, cashierName, setCashierName } = useWarkop();

  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isClaimMode = kasirAuthState === 'claim';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmed = code.trim();
    if (trimmed.length < 4) {
      setErrorMsg('Kode akses Kasir minimal 4 karakter.');
      return;
    }

    if (isClaimMode && trimmed !== confirmCode.trim()) {
      setErrorMsg('Konfirmasi kode tidak cocok.');
      return;
    }

    setSubmitting(true);
    const res = await submitKasirCode(isClaimMode ? 'claim' : 'login', trimmed);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Kode akses tidak valid.');
    } else {
      if (!cashierName.trim()) {
        setCashierName('Staf Kasir');
      }
      setCode('');
      setConfirmCode('');
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 lg:p-8">
      <div className="bg-surface-lowest border border-surface-highest rounded-2xl shadow-sm max-w-md w-full p-6 lg:p-8 flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="w-12 h-12 rounded-2xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center">
            {isClaimMode ? <KeyRound className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h2 className="font-display font-bold text-xl text-on-surface mt-1">
            {isClaimMode
              ? 'Atur Kode Akses Staf Kasir Pertama Kali'
              : 'Masuk Staf Kasir / POS'}
          </h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            {isClaimMode
              ? 'Buat kode rahasia khusus staf kasir agar pencatatan pesanan dan pembayaran tetap aman.'
              : 'Masukkan kode akses Staf Kasir untuk membuka layar POS, memproses pembayaran Cash/QRIS, dan memantau stok dapur.'}
          </p>
        </div>

        <div className="bg-surface-low rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-on-surface-variant">
          <ChefHat className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
          <span>
            Kasir dapat memantau secara real-time menu apa saja yang tersedia atau habis dari Dapur &amp; Barista.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold text-on-surface flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-primary" />
              <span>Nama Staf Kasir (Shift)</span>
            </span>
            <input
              type="text"
              value={cashierName}
              onChange={(e) => setCashierName(e.target.value)}
              placeholder="Misal: Rina, Kasir Pagi..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant/60 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-semibold text-on-surface">
              {isClaimMode ? 'Buat Kode Rahasia Kasir (min. 4 karakter)' : 'Kode Akses Staf Kasir'}
            </span>
            <div className="relative">
              <input
                type={showCode ? 'text' : 'password'}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Masukkan kode kasir..."
                autoComplete="off"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-surface-low border border-outline-variant/60 font-mono text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface"
                aria-label={showCode ? 'Sembunyikan kode' : 'Lihat kode'}
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          {isClaimMode && (
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="font-semibold text-on-surface">Ulangi Kode Kasir</span>
              <input
                type={showCode ? 'text' : 'password'}
                value={confirmCode}
                onChange={(e) => {
                  setConfirmCode(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Konfirmasi kode..."
                autoComplete="off"
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant/60 font-mono text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
          )}

          {errorMsg && (
            <p className="text-xs text-error font-medium flex items-center gap-1.5 bg-error-container/30 px-3 py-2 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || kasirAuthState === 'loading'}
            className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-container disabled:opacity-60 text-on-primary font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Calculator className="w-4 h-4" />
            <span>
              {submitting
                ? 'Memverifikasi...'
                : isClaimMode
                ? 'Simpan Kode & Buka Layar Kasir'
                : 'Buka Layar Kasir / POS'}
            </span>
          </button>
        </form>

        {onBackToPortal && (
          <button
            type="button"
            onClick={onBackToPortal}
            className="w-full py-2.5 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-low flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Tracking Pesanan</span>
          </button>
        )}
      </div>
    </div>
  );
}
