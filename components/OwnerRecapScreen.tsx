'use client';

import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Coffee,
  Banknote,
  QrCode,
  FileSpreadsheet,
  Search,
  ReceiptText,
  Plus,
  AlertTriangle,
  X,
  TrendingUp,
  Award,
  Lock,
  KeyRound,
  ExternalLink,
  RefreshCw,
  LogOut,
  CheckCircle2,
  Trash2,
  Download,
  ImagePlus,
  Pencil,
} from 'lucide-react';
import { MenuCategory, MenuStation, Order, PeriodFilter } from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';
import { formatDateWIB, formatRupiah, formatTimeWIB } from '@/lib/format';

interface OwnerRecapScreenProps {
  onOpenReceipt: (order: Order) => void;
}

export default function OwnerRecapScreen({ onOpenReceipt }: OwnerRecapScreenProps) {
  const {
    orders,
    menuItems,
    ingredients,
    feedbacks,
    now,
    isMenuItemAvailable,
    toggleMenuAvailability,
    toggleIngredientAvailability,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    lockOwnerSession,
    resetKasirCodeByOwner,
    resetBaristaCodeByOwner,
    resetOwnerCode,
    googleUser,
    googleAuthenticated,
    isGoogleLoggingIn,
    sheetProviderMode,
    signInWithGoogle,
    signOutGoogle,
    sheetConnection,
    isSheetBusy,
    createSalesSpreadsheet,
    connectExistingSpreadsheet,
    disconnectSheet,
    exportOrdersToSheet,
    showToast,
  } = useWarkop();

  const [period, setPeriod] = useState<PeriodFilter>('daily');
  const [txSearch, setTxSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'cash' | 'qris'>('all');
  const [stockTab, setStockTab] = useState<'menu' | 'ingredients'>('menu');
  const [stockSearch, setStockSearch] = useState('');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [existingSheetInput, setExistingSheetInput] = useState('');
  const [pendingSheetAction, setPendingSheetAction] = useState<
    | { type: 'create' }
    | { type: 'connect'; value: string }
    | { type: 'export-unsynced' }
    | { type: 'export-all' }
    | null
  >(null);
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuCategory, setNewMenuCategory] = useState<MenuCategory>('Kopi & Artisan');
  const [newMenuStation, setNewMenuStation] = useState<MenuStation>('barista');
  const [newMenuPrice, setNewMenuPrice] = useState('15000');
  const [newMenuImage, setNewMenuImage] = useState<string | undefined>(undefined);
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [isAddingMenu, setIsAddingMenu] = useState(false);

  // Strictly filter real Kasir orders by selected period
  const periodOrders = useMemo(() => {
    const refDate = new Date(now);
    const startOfToday = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate()
    ).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(refDate.getFullYear(), refDate.getMonth(), 1).getTime();

    return orders.filter((o) => {
      if (period === 'daily') return o.createdAt >= startOfToday;
      if (period === 'weekly') return o.createdAt >= startOfWeek;
      return o.createdAt >= startOfMonth;
    });
  }, [orders, period, now]);

  const periodMetrics = useMemo(() => {
    let revenue = 0;
    let cashRevenue = 0;
    let qrisRevenue = 0;
    let cupsSold = 0;
    let beverageCups = 0;
    let foodPortions = 0;

    periodOrders.forEach((o) => {
      revenue += o.total;
      if (o.paymentMethod === 'cash') cashRevenue += o.total;
      else qrisRevenue += o.total;

      o.items.forEach((it) => {
        cupsSold += it.quantity;
        if (it.station === 'barista') beverageCups += it.quantity;
        else foodPortions += it.quantity;
      });
    });

    return {
      revenue,
      cashRevenue,
      qrisRevenue,
      cupsSold,
      beverageCups,
      foodPortions,
      txCount: periodOrders.length,
    };
  }, [periodOrders]);

  // Top Selling Menu Performance derived strictly from Kasir orders
  const topMenus = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    periodOrders.forEach((o) => {
      o.items.forEach((it) => {
        const cur = map.get(it.name) || { name: it.name, qty: 0, revenue: 0 };
        cur.qty += it.quantity;
        cur.revenue += it.price * it.quantity;
        map.set(it.name, cur);
      });
    });
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  }, [periodOrders]);

  // Real hourly distribution from Kasir orders
  const hourlyBars = useMemo(() => {
    const buckets = [
      { label: '08', start: 0, end: 10, count: 0 },
      { label: '10', start: 10, end: 12, count: 0 },
      { label: '12', start: 12, end: 14, count: 0 },
      { label: '14', start: 14, end: 16, count: 0 },
      { label: '16', start: 16, end: 18, count: 0 },
      { label: '18', start: 18, end: 20, count: 0 },
      { label: '20', start: 20, end: 24, count: 0 },
    ];
    periodOrders.forEach((o) => {
      const hr = new Date(o.createdAt).getHours();
      const bucket = buckets.find((b) => hr >= b.start && hr < b.end);
      if (bucket) bucket.count += 1;
    });
    const maxCount = Math.max(...buckets.map((b) => b.count), 1);
    return buckets.map((b) => ({
      hour: `${b.label}:00`,
      count: b.count,
      pct: b.count === 0 ? 6 : Math.round((b.count / maxCount) * 100),
    }));
  }, [periodOrders]);

  const peakBucket = useMemo(() => {
    const sorted = [...hourlyBars].sort((a, b) => b.count - a.count);
    return sorted[0]?.count > 0 ? sorted[0].hour : 'Belum ada';
  }, [hourlyBars]);

  const avgRating = useMemo(() => {
    if (feedbacks.length === 0) return '—';
    const sum = feedbacks.reduce((acc, f) => acc + f.rating, 0);
    return `${(sum / feedbacks.length).toFixed(1)}/5.0`;
  }, [feedbacks]);

  const cashPct =
    periodMetrics.revenue > 0
      ? Math.round((periodMetrics.cashRevenue / periodMetrics.revenue) * 100)
      : 0;
  const qrisPct = periodMetrics.revenue > 0 ? 100 - cashPct : 0;
  const bevPct =
    periodMetrics.cupsSold > 0
      ? Math.round((periodMetrics.beverageCups / periodMetrics.cupsSold) * 100)
      : 0;
  const avgOrderValue =
    periodMetrics.txCount > 0 ? Math.round(periodMetrics.revenue / periodMetrics.txCount) : 0;

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return [...periodOrders]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((o) => {
        if (paymentFilter !== 'all' && o.paymentMethod !== paymentFilter) return false;
        if (!q) return true;
        const matchId = o.trxId.toLowerCase().includes(q) || o.id.toLowerCase().includes(q);
        const matchCustomer = o.customerName.toLowerCase().includes(q);
        const matchItem = o.items.some((it) => it.name.toLowerCase().includes(q));
        return matchId || matchCustomer || matchItem;
      });
  }, [periodOrders, txSearch, paymentFilter]);

  const filteredMenuStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return menuItems.filter((m) => !q || m.name.toLowerCase().includes(q));
  }, [menuItems, stockSearch]);

  const filteredIngredients = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return ingredients.filter((i) => !q || i.name.toLowerCase().includes(q));
  }, [ingredients, stockSearch]);

  const unavailableMenuCount = useMemo(
    () => menuItems.filter((m) => !isMenuItemAvailable(m).available).length,
    [menuItems, isMenuItemAvailable]
  );

  const filteredTotal = useMemo(
    () => filteredTransactions.reduce((sum, o) => sum + o.total, 0),
    [filteredTransactions]
  );

  const unsyncedFilteredTransactions = useMemo(
    () => filteredTransactions.filter((o) => !o.sheetSynced),
    [filteredTransactions]
  );

  const handleConfirmSheetAction = async () => {
    if (!pendingSheetAction) return;
    if (pendingSheetAction.type === 'create') {
      await createSalesSpreadsheet();
    } else if (pendingSheetAction.type === 'connect') {
      const connected = await connectExistingSpreadsheet(pendingSheetAction.value);
      if (connected) {
        setExistingSheetInput('');
      }
    } else if (pendingSheetAction.type === 'export-unsynced') {
      const res = await exportOrdersToSheet(unsyncedFilteredTransactions);
      if (res.ok) {
        showToast(
          res.count && res.count > 0
            ? `${res.count} transaksi baru berhasil dikirim ke Google Sheet.`
            : 'Semua transaksi di periode ini sudah tercatat di Google Sheet.',
          'success'
        );
      } else {
        showToast(res.error || 'Gagal mengirim ke Google Sheet.', 'warning');
      }
    } else if (pendingSheetAction.type === 'export-all') {
      const res = await exportOrdersToSheet(filteredTransactions);
      if (res.ok) {
        showToast(
          res.count && res.count > 0
            ? `${res.count} transaksi berhasil diekspor ke Google Sheet.`
            : 'Tidak ada transaksi untuk diekspor.',
          'success'
        );
      } else {
        showToast(res.error || 'Gagal mengekspor ke Google Sheet.', 'warning');
      }
    }
    setPendingSheetAction(null);
  };

  const handleMenuImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Pilih file gambar (JPG, PNG, atau WebP).', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        if (compressed.length > 550000) {
          showToast('Ukuran foto terlalu besar setelah dikompres. Pilih foto lain.', 'warning');
          return;
        }
        setNewMenuImage(compressed);
      };
      img.onerror = () => {
        showToast('Gagal membaca file gambar.', 'warning');
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const openAddMenuModal = () => {
    setEditingMenuId(null);
    setNewMenuName('');
    setNewMenuCategory('Kopi & Artisan');
    setNewMenuStation('barista');
    setNewMenuPrice('15000');
    setNewMenuImage(undefined);
    setAddModalOpen(true);
  };

  const openEditMenuModal = (item: (typeof menuItems)[number]) => {
    setEditingMenuId(item.id);
    setNewMenuName(item.name);
    setNewMenuCategory(item.category);
    setNewMenuStation(item.station);
    setNewMenuPrice(String(item.price));
    setNewMenuImage(item.imageUrl);
    setAddModalOpen(true);
  };

  const handleCreateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingMenu) return;
    const priceNum = Number(newMenuPrice);
    if (!newMenuName.trim() || !priceNum || priceNum <= 0) {
      showToast('Lengkapi nama menu dan harga yang valid.', 'warning');
      return;
    }
    const createdName = newMenuName.trim();
    setIsAddingMenu(true);
    try {
      if (editingMenuId) {
        await updateMenuItem(editingMenuId, {
          name: createdName,
          category: newMenuCategory,
          station: newMenuStation,
          price: priceNum,
          imageUrl: newMenuImage ?? null,
        });
        showToast(`Menu "${createdName}" berhasil diperbarui.`, 'success');
      } else {
        await addMenuItem({
          name: createdName,
          category: newMenuCategory,
          station: newMenuStation,
          price: priceNum,
          imageUrl: newMenuImage,
        });
        showToast(`Menu "${createdName}" ditambahkan ke daftar kasir.`, 'success');
      }
      setEditingMenuId(null);
      setNewMenuName('');
      setNewMenuPrice('15000');
      setNewMenuImage(undefined);
      setAddModalOpen(false);
    } catch {
      showToast('Gagal menyimpan menu ke database. Periksa koneksi internet.', 'warning');
    } finally {
      setIsAddingMenu(false);
    }
  };

  const maxTopQty = topMenus[0]?.qty || 1;

  const handleDownloadCsv = () => {
    if (filteredTransactions.length === 0) {
      showToast('Belum ada transaksi pada periode ini untuk diunduh.', 'warning');
      return;
    }

    const csvCell = (val: string | number) => {
      const str = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const dailyMap = new Map<
      string,
      { count: number; subtotal: number; tax: number; total: number }
    >();
    filteredTransactions.forEach((o) => {
      const dateKey = formatDateWIB(o.createdAt);
      const prev = dailyMap.get(dateKey) || { count: 0, subtotal: 0, tax: 0, total: 0 };
      dailyMap.set(dateKey, {
        count: prev.count + 1,
        subtotal: prev.subtotal + o.subtotal,
        tax: prev.tax + o.tax,
        total: prev.total + o.total,
      });
    });

    const lines: string[] = [
      ['REKAP HARIAN', 'Jumlah Transaksi', 'Subtotal', 'PB1 (10%)', 'Total Omzet']
        .map(csvCell)
        .join(','),
      ...Array.from(dailyMap.entries()).map(([date, s]) =>
        [date, s.count, s.subtotal, s.tax, s.total].map(csvCell).join(',')
      ),
      '',
      [
        'ID Transaksi',
        'No Antrean',
        'Tanggal Transaksi',
        'Waktu (WIB)',
        'Nama Customer & Layanan',
        'Daftar Item',
        'Subtotal',
        'PB1 (10%)',
        'Total',
        'Metode Bayar',
        'Kasir',
      ]
        .map(csvCell)
        .join(','),
      ...filteredTransactions.map((o) => {
        const modeLabel =
          o.diningMode === 'dine-in' ? 'Dine-In' : o.diningMode === 'takeaway' ? 'Bungkus' : 'Ojol';
        return [
          o.trxId,
          o.id,
          formatDateWIB(o.createdAt),
          formatTimeWIB(o.createdAt),
          `${o.customerName} (${modeLabel})`,
          o.items.map((it) => `${it.quantity}x ${it.name}`).join(', '),
          o.subtotal,
          o.tax,
          o.total,
          o.paymentMethod === 'cash' ? 'Tunai' : 'QRIS',
          o.cashierName,
        ]
          .map(csvCell)
          .join(',');
      }),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-warkop-point-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${filteredTransactions.length} transaksi berhasil diunduh (CSV).`, 'success');
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5 max-w-[1600px] mx-auto w-full">
      {/* Period Selector & Export Header */}
      <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-on-surface-variant">
            Rekap Data Langsung dari Kasir:
          </span>
          <div className="inline-flex bg-surface-low p-1 rounded-xl">
            {(
              [
                { key: 'daily', label: 'Harian (Hari Ini)' },
                { key: 'weekly', label: 'Mingguan (7 Hari)' },
                { key: 'monthly', label: 'Bulanan (Bulan Ini)' },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  period === p.key
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="px-3.5 py-2 rounded-xl bg-surface-low hover:bg-surface-container text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            title="Unduh rekap harian & detail transaksi (.csv) untuk Excel / Google Sheets"
          >
            <Download className="w-3.5 h-3.5 text-primary" />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setSheetModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>
              {sheetConnection ? 'Google Sheet · Terhubung' : 'Google Sheet'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-surface-low hover:bg-secondary-fixed/60 text-on-surface text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            title="Reset ulang kode login Barista & Owner"
          >
            <KeyRound className="w-3.5 h-3.5 text-secondary" />
            <span>Reset Kode Login</span>
          </button>
          <button
            type="button"
            onClick={lockOwnerSession}
            className="px-3.5 py-2 rounded-xl bg-surface-low hover:bg-error-container/30 text-on-surface-variant hover:text-error text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            title="Kunci laporan pribadi Owner"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Owner</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface-variant">
              Total Omzet {period === 'daily' ? 'Hari Ini' : period === 'weekly' ? '7 Hari' : 'Bulan Ini'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-surface-low text-primary flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="font-display font-bold text-2xl text-on-surface tabular-nums">
              {formatRupiah(periodMetrics.revenue)}
            </p>
            <p className="text-xs text-primary font-medium mt-1 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{periodMetrics.txCount} transaksi dari kasir</span>
            </p>
          </div>
        </div>

        <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface-variant">
              Cup / Porsi Terjual
            </span>
            <div className="w-8 h-8 rounded-lg bg-surface-low text-primary flex items-center justify-center">
              <Coffee className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="font-display font-bold text-2xl text-on-surface tabular-nums">
              {periodMetrics.cupsSold.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-medium text-on-surface-variant">Item</span>
            </p>
            <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden flex mt-2">
              <div className="bg-primary h-full" style={{ width: `${bevPct}%` }} />
              <div
                className="bg-secondary-container h-full"
                style={{ width: `${100 - bevPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-on-surface-variant mt-1 tabular-nums">
              <span>{periodMetrics.beverageCups} Minuman</span>
              <span>{periodMetrics.foodPortions} Makanan</span>
            </div>
          </div>
        </div>

        <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface-variant">
              Pembagian Cash vs QRIS
            </span>
            <div className="w-8 h-8 rounded-lg bg-surface-low text-primary flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-on-surface-variant">
                <QrCode className="w-3.5 h-3.5 text-primary" /> QRIS
              </span>
              <span className="font-bold text-on-surface tabular-nums">
                {formatRupiah(periodMetrics.qrisRevenue)} ({qrisPct}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-on-surface-variant">
                <Banknote className="w-3.5 h-3.5 text-secondary" /> Cash
              </span>
              <span className="font-bold text-on-surface tabular-nums">
                {formatRupiah(periodMetrics.cashRevenue)} ({cashPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden flex mt-0.5">
              <div className="bg-primary h-full" style={{ width: `${qrisPct}%` }} />
              <div className="bg-secondary h-full" style={{ width: `${cashPct}%` }} />
            </div>
          </div>
        </div>

        <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface-variant">
              Performa &amp; Rata-rata Order
            </span>
            <div className="w-8 h-8 rounded-lg bg-surface-low text-secondary flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="font-display font-bold text-2xl text-on-surface tabular-nums">
              {formatRupiah(avgOrderValue)}
            </p>
            <p className="text-xs text-on-surface-variant mt-1 tabular-nums">
              Rating Pelanggan: <span className="font-bold text-secondary">{avgRating}</span> · Stok Habis:{' '}
              <span className={unavailableMenuCount > 0 ? 'text-error font-bold' : 'text-primary font-bold'}>
                {unavailableMenuCount}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Full-Width Clean Transaction History Table */}
      <div className="bg-surface-lowest rounded-2xl p-4 lg:p-5 border border-surface-highest shadow-xs flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-surface-container">
          <div>
            <h2 className="font-display font-bold text-base text-on-surface">
              Tabel Riwayat Transaksi Kasir
            </h2>
            <p className="text-xs text-on-surface-variant">
              Seluruh transaksi yang dicatat oleh kasir otomatis tampil rapi dan siap dikirim ke Google Sheet
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Cari #TRX, customer, menu..."
                className="bg-surface-low pl-8 pr-3 py-1.5 rounded-lg text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary w-52"
              />
            </div>
            <div className="inline-flex bg-surface-low p-1 rounded-lg">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: 'cash', label: 'Cash' },
                  { key: 'qris', label: 'QRIS' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setPaymentFilter(f.key)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    paymentFilter === f.key
                      ? 'bg-surface-lowest text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-surface-container">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-low border-b border-surface-container text-on-surface-variant text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3 px-4 whitespace-nowrap">Transaksi</th>
                <th className="py-3 px-4 whitespace-nowrap">Waktu &amp; Kasir</th>
                <th className="py-3 px-4 whitespace-nowrap">Customer</th>
                <th className="py-3 px-4">Rincian Pesanan</th>
                <th className="py-3 px-4 whitespace-nowrap">Metode</th>
                <th className="py-3 px-4 whitespace-nowrap">Google Sheet</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Nominal</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container text-xs">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-on-surface-variant">
                    Belum ada transaksi dari layar Kasir yang cocok dengan filter ini.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((o) => (
                  <tr
                    key={o.trxId}
                    className="hover:bg-surface-low/60 transition-colors align-middle"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-bold text-primary block">{o.trxId}</span>
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        Antrean {o.id}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-on-surface tabular-nums block">
                        {formatDateWIB(o.createdAt)} · {formatTimeWIB(o.createdAt)}
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        {o.cashierName}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-semibold text-on-surface block">
                        {o.customerName}
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        {o.diningMode === 'dine-in'
                          ? 'Dine-In'
                          : o.diningMode === 'takeaway'
                          ? 'Bungkus'
                          : 'Ojol'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 min-w-[220px] max-w-md">
                      <p className="font-medium text-on-surface leading-relaxed">
                        {o.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                      </p>
                      {o.orderNote && (
                        <p className="text-[11px] text-secondary mt-0.5">
                          Catatan: {o.orderNote}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center text-[11px] font-bold px-2.5 py-1 rounded-md ${
                          o.paymentMethod === 'qris'
                            ? 'bg-primary-fixed text-on-primary-fixed'
                            : 'bg-secondary-fixed text-on-secondary-fixed'
                        }`}
                      >
                        {o.paymentMethod === 'qris' ? 'QRIS' : 'Tunai'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {o.sheetSynced ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tercatat</span>
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-on-surface-variant">
                          Belum dikirim
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-display font-bold text-sm text-on-surface tabular-nums whitespace-nowrap">
                      {formatRupiah(o.total)}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(o)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors text-[11px] font-semibold"
                        title="Lihat Struk"
                      >
                        <ReceiptText className="w-3.5 h-3.5" />
                        <span>Nota</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredTransactions.length > 0 && (
              <tfoot>
                <tr className="bg-surface-low border-t border-surface-container text-xs font-bold">
                  <td colSpan={6} className="py-3 px-4 text-on-surface-variant">
                    Total {filteredTransactions.length} Transaksi Ditampilkan
                  </td>
                  <td className="py-3 px-4 text-right font-display text-sm text-primary tabular-nums whitespace-nowrap">
                    {formatRupiah(filteredTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Bottom Split: Left Menu & Traffic Analytics (6 cols) + Right Stock Management (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 flex flex-col gap-5">
          {/* Top Performing Menus */}
          <div className="bg-surface-lowest rounded-2xl p-4 lg:p-5 border border-surface-highest shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-on-surface">
                Performa Menu Terlaris
              </h3>
              <span className="text-[11px] text-on-surface-variant">Data Kasir</span>
            </div>
            <div className="flex flex-col gap-2.5">
              {topMenus.length === 0 ? (
                <p className="text-xs text-on-surface-variant py-6 text-center">
                  Belum ada transaksi penjualan dari Kasir pada periode ini.
                </p>
              ) : (
                topMenus.map((tm, i) => (
                  <div key={tm.name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-on-surface truncate pr-2">
                        {i + 1}. {tm.name}
                      </span>
                      <span className="font-mono font-bold text-primary shrink-0 tabular-nums">
                        {tm.qty}x · {formatRupiah(tm.revenue)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-surface-low rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.round((tm.qty / maxTopQty) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Peak Hours */}
          <div className="bg-surface-lowest rounded-2xl p-4 lg:p-5 border border-surface-highest shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-on-surface">
                Trafik Jam Ramai Warkop
              </h3>
              <span className="text-[11px] text-on-surface-variant">Puncak: {peakBucket}</span>
            </div>
            <div className="h-28 flex items-end gap-2 pt-2">
              {hourlyBars.map((b) => (
                <div
                  key={b.hour}
                  className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                  title={`${b.hour}: ${b.count} transaksi`}
                >
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      b.count > 0 && b.pct >= 80
                        ? 'bg-primary'
                        : b.count > 0
                        ? 'bg-secondary-container'
                        : 'bg-surface-container'
                    }`}
                    style={{ height: `${b.pct}%` }}
                  />
                  <span className="text-[10px] font-mono text-on-surface-variant tabular-nums">
                    {b.hour.slice(0, 2)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT: Quick Stock Availability Toggles */}
        <div className="lg:col-span-6 bg-surface-lowest rounded-2xl p-4 lg:p-5 border border-surface-highest shadow-xs flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-surface-container">
            <div>
              <h2 className="font-display font-bold text-base text-on-surface">
                Manajemen Ketersediaan Menu &amp; Bahan
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Matikan sakelar saat stok habis agar kasir langsung melihat label Habis.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddMenuModal}
              className="px-3 py-1.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Menu Baru</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="inline-flex bg-surface-low p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setStockTab('menu')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  stockTab === 'menu'
                    ? 'bg-surface-lowest text-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Per Menu ({menuItems.length})
              </button>
              <button
                type="button"
                onClick={() => setStockTab('ingredients')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  stockTab === 'ingredients'
                    ? 'bg-surface-lowest text-primary shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Bahan Baku ({ingredients.length})
              </button>
            </div>

            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Cari menu atau bahan..."
                className="w-full bg-surface-low pl-8 pr-3 py-1.5 rounded-xl text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto pr-0.5">
            {stockTab === 'menu' ? (
              filteredMenuStock.length === 0 ? (
                <div className="p-8 rounded-xl bg-surface-low text-center flex flex-col items-center gap-2">
                  <p className="text-xs font-semibold text-on-surface">
                    {menuItems.length === 0
                      ? 'Belum ada menu produk terdaftar.'
                      : 'Menu tidak ditemukan.'}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Klik tombol &ldquo;Menu Baru&rdquo; di atas untuk menambahkan menu Anda.
                  </p>
                </div>
              ) : (
                filteredMenuStock.map((item) => {
                  const status = isMenuItemAvailable(item);
                  const blockedByIngredient = item.available && !status.available;

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                        status.available
                          ? 'bg-surface-low/70'
                          : 'bg-error-container/25'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span
                          className={`font-semibold text-sm truncate ${
                            status.available ? 'text-on-surface' : 'text-error'
                          }`}
                        >
                          {item.name}
                        </span>
                        <span className="text-[11px] text-on-surface-variant tabular-nums">
                          {item.category} · {formatRupiah(item.price)}
                          {blockedByIngredient && status.reason ? ` · ${status.reason}` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`text-[11px] font-bold ${
                            status.available ? 'text-primary' : 'text-error'
                          }`}
                        >
                          {status.available ? 'Tersedia' : 'Habis'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.available}
                          aria-label={`Ubah ketersediaan ${item.name}`}
                          onClick={() => {
                            toggleMenuAvailability(item.id, 'Owner');
                            showToast(
                              `${item.name} ditandai ${!item.available ? 'Tersedia' : 'Habis'}`,
                              'info'
                            );
                          }}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors relative ${
                            item.available ? 'bg-primary' : 'bg-surface-highest'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                              item.available ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditMenuModal(item)}
                          aria-label={`Edit menu ${item.name}`}
                          title={`Edit ${item.name}`}
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary-fixed/40 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteMenuItem(item.id);
                            showToast(`Menu "${item.name}" dihapus.`, 'info');
                          }}
                          aria-label={`Hapus menu ${item.name}`}
                          title={`Hapus ${item.name}`}
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )
            ) : filteredIngredients.length === 0 ? (
              <div className="p-8 rounded-xl bg-surface-low text-center">
                <p className="text-xs text-on-surface-variant">
                  Belum ada data bahan baku.
                </p>
              </div>
            ) : (
              filteredIngredients.map((ing) => {
                  const dependentMenus = menuItems.filter((m) =>
                    m.ingredientIds.includes(ing.id)
                  );
                  return (
                    <div
                      key={ing.id}
                      className={`p-3 rounded-xl flex flex-col gap-2 transition-colors ${
                        ing.available ? 'bg-surface-low/70' : 'bg-error-container/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex flex-col min-w-0">
                          <span
                            className={`font-semibold text-sm ${
                              ing.available ? 'text-on-surface' : 'text-error'
                            }`}
                          >
                            {ing.name}
                          </span>
                          <span className="text-[11px] text-on-surface-variant">
                            {ing.available ? ing.stockNote : 'Stok bahan ditandai habis'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={`text-[11px] font-bold ${
                              ing.available ? 'text-primary' : 'text-error'
                            }`}
                          >
                            {ing.available ? 'Tersedia' : 'Habis'}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ing.available}
                            aria-label={`Ubah stok ${ing.name}`}
                            onClick={() => {
                              toggleIngredientAvailability(ing.id, 'Owner');
                              showToast(
                                `Bahan ${ing.name} ditandai ${
                                  !ing.available ? 'Tersedia' : 'Habis'
                                }`,
                                'info'
                              );
                            }}
                            className={`w-11 h-6 rounded-full p-0.5 transition-colors relative ${
                              ing.available ? 'bg-primary' : 'bg-surface-highest'
                            }`}
                          >
                            <span
                              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                ing.available ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {!ing.available && dependentMenus.length > 0 && (
                        <div className="bg-white/80 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] text-error font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Menu otomatis nonaktif:{' '}
                            {dependentMenus.map((m) => m.name).join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
            )}
          </div>
        </div>
      </div>

      {/* Add Menu Item Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateMenu}
            className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-md p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-on-surface">
                {editingMenuId ? 'Edit Menu Kasir' : 'Tambah Menu Baru ke Kasir'}
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-on-surface">Nama Menu</span>
                <input
                  type="text"
                  required
                  value={newMenuName}
                  onChange={(e) => setNewMenuName(e.target.value)}
                  placeholder="Misal: Es Cokelat Klasik Warkop"
                  className="px-3 py-2 rounded-xl bg-surface-low border border-outline-variant/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-on-surface">Kategori</span>
                  <select
                    value={newMenuCategory}
                    onChange={(e) => setNewMenuCategory(e.target.value as MenuCategory)}
                    className="px-3 py-2 rounded-xl bg-surface-low border border-outline-variant/60 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="Kopi & Artisan">Kopi &amp; Artisan</option>
                    <option value="Indomie & Nasi">Indomie &amp; Nasi</option>
                    <option value="Camilan & Toast">Camilan &amp; Toast</option>
                    <option value="Teh & Dingin">Teh &amp; Dingin</option>
                    <option value="Wedangan">Wedangan</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-on-surface">Stasiun KDS</span>
                  <select
                    value={newMenuStation}
                    onChange={(e) => setNewMenuStation(e.target.value as MenuStation)}
                    className="px-3 py-2 rounded-xl bg-surface-low border border-outline-variant/60 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="barista">Barista (Minuman)</option>
                    <option value="kitchen">Dapur (Makanan)</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-semibold text-on-surface">Harga (Rp)</span>
                <input
                  type="number"
                  required
                  min={500}
                  step={500}
                  value={newMenuPrice}
                  onChange={(e) => setNewMenuPrice(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-surface-low border border-outline-variant/60 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="font-semibold text-on-surface">Foto Menu (Opsional)</span>
                {newMenuImage ? (
                  <div className="relative w-full h-32 rounded-xl overflow-hidden border border-outline-variant/60 bg-surface-low">
                    <img
                      src={newMenuImage}
                      alt="Preview foto menu"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setNewMenuImage(undefined)}
                      className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-on-surface/80 text-surface text-[11px] font-semibold hover:bg-error transition-colors"
                    >
                      Hapus Foto
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl border border-dashed border-outline-variant bg-surface-low hover:bg-surface-container cursor-pointer transition-colors">
                    <ImagePlus className="w-4 h-4 text-primary" />
                    <span className="text-xs font-semibold text-on-surface-variant">
                      Pilih Foto Menu (JPG/PNG/WebP)
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleMenuImageChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-surface-low text-on-surface-variant text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isAddingMenu}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold disabled:opacity-60"
              >
                {isAddingMenu
                  ? 'Menyimpan...'
                  : editingMenuId
                  ? 'Simpan Perubahan'
                  : 'Simpan Menu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Passcodes Modal */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-secondary" />
                <h3 className="font-display font-bold text-base text-on-surface">
                  Reset Ulang Kode Login
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              Pilih kode akses yang ingin direset ulang. Setelah direset, sesi lama langsung dikunci dan Anda dapat membuat kode rahasia baru saat masuk kembali ke portal terkait.
            </p>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={resetBusy}
                onClick={async () => {
                  setResetBusy(true);
                  const res = await resetKasirCodeByOwner();
                  setResetBusy(false);
                  if (!res.ok) showToast(res.error || 'Gagal mereset kode Kasir.', 'warning');
                  else setResetModalOpen(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-surface-low hover:bg-secondary-fixed text-on-surface text-xs font-semibold flex items-center justify-between transition-colors disabled:opacity-60"
              >
                <span>Reset Kode Login Staf Kasir</span>
                <span className="text-secondary font-bold">Reset</span>
              </button>

              <button
                type="button"
                disabled={resetBusy}
                onClick={async () => {
                  setResetBusy(true);
                  const res = await resetBaristaCodeByOwner();
                  setResetBusy(false);
                  if (!res.ok) showToast(res.error || 'Gagal mereset kode Barista.', 'warning');
                  else setResetModalOpen(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-surface-low hover:bg-secondary-fixed text-on-surface text-xs font-semibold flex items-center justify-between transition-colors disabled:opacity-60"
              >
                <span>Reset Kode Login Barista &amp; Dapur</span>
                <span className="text-secondary font-bold">Reset</span>
              </button>

              <button
                type="button"
                disabled={resetBusy}
                onClick={async () => {
                  setResetBusy(true);
                  const res = await resetOwnerCode();
                  setResetBusy(false);
                  if (!res.ok) showToast(res.error || 'Gagal mereset kode Owner.', 'warning');
                  else setResetModalOpen(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-surface-low hover:bg-secondary-fixed text-on-surface text-xs font-semibold flex items-center justify-between transition-colors disabled:opacity-60"
              >
                <span>Reset Kode Login Hasil Penjualan (Owner)</span>
                <span className="text-secondary font-bold">Reset</span>
              </button>

              <button
                type="button"
                disabled={resetBusy}
                onClick={async () => {
                  setResetBusy(true);
                  const r0 = await resetKasirCodeByOwner();
                  const r1 = await resetBaristaCodeByOwner();
                  const r2 = await resetOwnerCode();
                  setResetBusy(false);
                  if (!r0.ok || !r1.ok || !r2.ok) {
                    showToast(
                      r0.error || r1.error || r2.error || 'Sebagian reset gagal.',
                      'warning'
                    );
                  } else {
                    setResetModalOpen(false);
                  }
                }}
                className="w-full py-3 px-4 rounded-xl bg-error hover:bg-error/90 text-on-error text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>Reset Semua Kode (Kasir, Barista &amp; Owner)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Sheet Export & Connection Modal */}
      {sheetModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-primary" />
                <h3 className="font-display font-bold text-base text-on-surface">
                  Rekap Penjualan ke Google Sheet
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSheetModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!googleAuthenticated ? (
              <div className="flex flex-col gap-4">
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Masuk dengan akun Google Anda untuk membuat spreadsheet baru atau mengirim rekap transaksi penjualan langsung ke Google Sheet.
                </p>

                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={isGoogleLoggingIn}
                  className="w-full h-11 px-4 rounded-xl bg-white hover:bg-[#f8faff] active:bg-[#eef3fd] border border-[#747775] text-[#1f1f1f] font-medium text-sm flex items-center justify-center gap-3 shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span className="w-5 h-5 shrink-0 flex items-center justify-center">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      className="w-5 h-5 block"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </span>
                  <span>
                    {isGoogleLoggingIn ? 'Menghubungkan Google...' : 'Sign in with Google'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                <div className="bg-surface-low rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-on-surface truncate">
                      {googleUser?.displayName || 'Akun Google'}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      {googleUser?.email}
                    </p>
                  </div>
                  {sheetProviderMode ? (
                    <span className="px-2.5 py-1 rounded-lg bg-primary-fixed/50 text-primary font-bold text-[11px] shrink-0">
                      Akun Penyedia Aktif
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void signOutGoogle()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/30 font-semibold shrink-0 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                  )}
                </div>

                {sheetConnection ? (
                  <div className="flex flex-col gap-3">
                    <div className="bg-primary-fixed/35 border border-primary/20 rounded-xl p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-primary truncate">
                          {sheetConnection.title}
                        </p>
                        <p className="text-[11px] text-on-surface-variant truncate">
                          Tab: {sheetConnection.sheetTitle}
                        </p>
                      </div>
                      <a
                        href={sheetConnection.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-surface-lowest hover:bg-surface-container text-xs font-semibold text-primary flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka Sheet</span>
                      </a>
                    </div>

                    <button
                      type="button"
                      disabled={isSheetBusy || unsyncedFilteredTransactions.length === 0}
                      onClick={() => setPendingSheetAction({ type: 'export-unsynced' })}
                      className="w-full py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-container disabled:opacity-50 text-on-primary text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <RefreshCw className={`w-4 h-4 ${isSheetBusy ? 'animate-spin' : ''}`} />
                      <span>
                        Kirim Transaksi Baru ({unsyncedFilteredTransactions.length})
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isSheetBusy || filteredTransactions.length === 0}
                      onClick={() => setPendingSheetAction({ type: 'export-all' })}
                      className="w-full py-2.5 px-4 rounded-xl bg-surface-low hover:bg-surface-container disabled:opacity-50 text-on-surface text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-primary" />
                      <span>
                        Ekspor Semua Transaksi Periode Ini ({filteredTransactions.length})
                      </span>
                    </button>

                    {!sheetProviderMode && (
                      <div className="pt-2 border-t border-surface-container flex justify-between items-center text-xs">
                        <span className="text-on-surface-variant">Kelola koneksi sheet</span>
                        <button
                          type="button"
                          onClick={disconnectSheet}
                          className="text-error font-semibold hover:underline"
                        >
                          Putuskan / Ganti Sheet
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      disabled={isSheetBusy}
                      onClick={() => setPendingSheetAction({ type: 'create' })}
                      className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Buat Spreadsheet Baru (&ldquo;Rekap Penjualan WARKOP POINT&rdquo;)</span>
                    </button>

                    <div className="border-t border-surface-container pt-3 flex flex-col gap-2">
                      <label className="text-xs font-semibold text-on-surface">
                        Atau tempel URL / ID Spreadsheet yang sudah ada:
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={existingSheetInput}
                          onChange={(e) => setExistingSheetInput(e.target.value)}
                          placeholder="https://docs.google.com/spreadsheets/d/..."
                          className="flex-1 bg-surface-low px-3 py-2 rounded-xl text-xs border border-outline-variant/60 focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <button
                          type="button"
                          disabled={!existingSheetInput.trim() || isSheetBusy}
                          onClick={() =>
                            setPendingSheetAction({
                              type: 'connect',
                              value: existingSheetInput.trim(),
                            })
                          }
                          className="px-3.5 py-2 rounded-xl bg-surface-container hover:bg-surface-high text-xs font-semibold text-on-surface disabled:opacity-50"
                        >
                          Hubungkan
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog before writing to Google Sheets */}
      {pendingSheetAction && (
        <div
          className="fixed inset-0 z-[60] bg-on-surface/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-sm p-5 flex flex-col gap-4">
            <h3 className="font-display font-bold text-base text-on-surface">
              Konfirmasi Google Sheet
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {pendingSheetAction.type === 'create'
                ? 'Buat spreadsheet baru bernama "Rekap Penjualan WARKOP POINT" di akun Google Anda?'
                : pendingSheetAction.type === 'connect'
                ? 'Hubungkan laporan penjualan dengan Google Spreadsheet tersebut?'
                : pendingSheetAction.type === 'export-unsynced'
                ? `Kirim ${unsyncedFilteredTransactions.length} transaksi yang belum tercatat ke Google Sheet "${sheetConnection?.title}"?`
                : `Kirim seluruh ${filteredTransactions.length} transaksi pada filter saat ini ke Google Sheet "${sheetConnection?.title}"?`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSheetAction(null)}
                className="px-4 py-2 rounded-xl bg-surface-low text-on-surface-variant text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSheetBusy}
                onClick={() => void handleConfirmSheetAction()}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold"
              >
                {isSheetBusy ? 'Memproses...' : 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
