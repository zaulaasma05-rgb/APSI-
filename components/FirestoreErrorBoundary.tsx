'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export default class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Terjadi gangguan saat menyinkronkan database.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface flex items-center justify-center p-4">
          <div className="bg-surface-lowest border border-surface-highest rounded-2xl p-6 max-w-md w-full shadow-md flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-error-container text-error flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-base text-on-surface">
              Sinkronisasi Database Terganggu
            </h2>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Koneksi ke database WARKOP POINT mengalami kendala sementara. Silakan muat ulang halaman untuk menghubungkan kembali.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-1 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
