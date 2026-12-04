'use client';

import React, { useMemo, useRef } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import { formatRupiah } from '@/lib/format';

interface QrisVisualProps {
  amount: number;
  reference: string;
  customQrisImage?: string | null;
  onUploadImage?: (dataUrl: string) => void;
  onRemoveImage?: () => void;
  onUploadError?: (message: string) => void;
}

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export default function QrisVisual({
  amount,
  reference,
  customQrisImage,
  onUploadImage,
  onRemoveImage,
  onUploadError,
}: QrisVisualProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Deterministic 15x15 QR-like fallback matrix when user hasn't uploaded their QRIS image
  const cells = useMemo(() => {
    const size = 15;
    const grid: boolean[][] = [];
    let seed = 0;
    for (let i = 0; i < reference.length; i++) {
      seed = (seed * 31 + reference.charCodeAt(i) + amount) % 999983;
    }

    const isFinder = (r: number, c: number) => {
      const topLeft = r < 4 && c < 4;
      const topRight = r < 4 && c >= size - 4;
      const bottomLeft = r >= size - 4 && c < 4;
      return topLeft || topRight || bottomLeft;
    };

    const finderCell = (r: number, c: number) => {
      const lr = r >= size - 4 ? r - (size - 4) : r;
      const lc = c >= size - 4 ? c - (size - 4) : c;
      if (lr === 0 || lr === 3 || lc === 0 || lc === 3) return true;
      if (lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2) return true;
      return false;
    };

    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        if (isFinder(r, c)) {
          row.push(finderCell(r, c));
        } else {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          row.push(seed % 100 < 48);
        }
      }
      grid.push(row);
    }
    return grid;
  }, [amount, reference]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onUploadError?.('Format gambar harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onUploadError?.('Ukuran gambar QRIS maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = reader.result;
      if (typeof rawDataUrl !== 'string' || !rawDataUrl.startsWith('data:image/')) {
        onUploadError?.('Gagal membaca file gambar QRIS.');
        return;
      }
      if (rawDataUrl.length <= 450000) {
        onUploadImage?.(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onUploadError?.('Gagal memproses gambar QRIS.');
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/webp', 0.88);
        if (compressed.length > 550000) {
          const fallbackJpeg = canvas.toDataURL('image/jpeg', 0.8);
          if (fallbackJpeg.length > 550000) {
            onUploadError?.('Ukuran gambar QRIS terlalu besar setelah dikompresi.');
            return;
          }
          onUploadImage?.(fallbackJpeg);
          return;
        }
        onUploadImage?.(compressed);
      };
      img.onerror = () => {
        onUploadError?.('Gagal memproses file gambar QRIS.');
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => {
      onUploadError?.('Gagal memuat file gambar QRIS.');
    };
    reader.readAsDataURL(file);
  };

  const safeCustomSrc =
    customQrisImage &&
    (customQrisImage.startsWith('data:image/png;') ||
      customQrisImage.startsWith('data:image/jpeg;') ||
      customQrisImage.startsWith('data:image/webp;'))
      ? customQrisImage
      : null;

  return (
    <div className="bg-white p-3 rounded-xl border border-outline-variant/40 flex flex-col items-center gap-2.5 shadow-xs">
      <div className="flex items-center justify-between w-full text-[11px] font-semibold text-on-surface-variant gap-2">
        <span>QRIS WARKOP POINT</span>
        <span className="font-mono text-primary truncate max-w-[140px]">{reference}</span>
      </div>

      {safeCustomSrc ? (
        <div className="w-full flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={safeCustomSrc}
            alt="Gambar QRIS Warkop"
            className="w-44 h-44 object-contain rounded-lg border border-surface-highest bg-white p-1"
          />
        </div>
      ) : (
        <div
          className="grid gap-[2px] p-2 bg-white rounded-lg border border-surface-highest"
          style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
          aria-label={`Kode QRIS untuk pembayaran ${formatRupiah(amount)}`}
        >
          {cells.flatMap((row, rIdx) =>
            row.map((filled, cIdx) => (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`w-2.5 h-2.5 rounded-[1px] ${
                  filled ? 'bg-on-surface' : 'bg-transparent'
                }`}
              />
            ))
          )}
        </div>
      )}

      <div className="text-center">
        <p className="text-xs text-on-surface-variant">Total Scan QRIS</p>
        <p className="font-display font-bold text-base text-primary tabular-nums">
          {formatRupiah(amount)}
        </p>
      </div>

      {onUploadImage && (
        <div className="w-full flex items-center gap-1.5 pt-1 border-t border-surface-container">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-surface-low hover:bg-surface-container text-on-surface text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-primary" />
            <span>{safeCustomSrc ? 'Ganti Gambar QRIS' : 'Upload Gambar QRIS'}</span>
          </button>
          {safeCustomSrc && onRemoveImage && (
            <button
              type="button"
              onClick={onRemoveImage}
              className="p-1.5 rounded-lg bg-error-container/40 hover:bg-error-container text-error transition-colors"
              title="Hapus gambar QRIS"
              aria-label="Hapus gambar QRIS"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
