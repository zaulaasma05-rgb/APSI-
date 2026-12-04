'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  QrCode,
  Send,
  AlertCircle,
  CheckCircle2,
  ChefHat,
  MessageSquarePlus,
  Ban,
  Lock,
  X,
  ClipboardList,
  User,
  StickyNote,
} from 'lucide-react';
import {
  CartItem,
  DiningMode,
  MenuCategory,
  MenuItem,
  MenuStation,
  Order,
  PaymentMethod,
} from '@/types/warkop';
import { useWarkop } from '@/context/WarkopContext';
import { formatDurationParts, formatRupiah, formatTimeWIB } from '@/lib/format';
import MenuVisual from './MenuVisual';
import QrisVisual from './QrisVisual';

interface PosScreenProps {
  onOrderCreated: (order: Order) => void;
}

const CATEGORIES: ('Semua' | MenuCategory)[] = [
  'Semua',
  'Kopi & Artisan',
  'Indomie & Nasi',
  'Camilan & Toast',
  'Teh & Dingin',
  'Wedangan',
];

const QUICK_NOTES = ['Es sedikit', 'Less sugar', 'Manis', 'Pedas sedang', 'Telur 1/2 matang'];

export default function PosScreen({ onOrderCreated }: PosScreenProps) {
  const {
    menuItems,
    ingredients,
    orders,
    kitchenNotices,
    customQrisImage,
    setCustomQrisImage,
    now,
    isMenuItemAvailable,
    createOrder,
    addMenuItem,
    showToast,
    cashierName,
    lockKasirSession,
  } = useWarkop();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | MenuCategory>('Semua');
  const [diningMode, setDiningMode] = useState<DiningMode>('dine-in');
  const [customerName, setCustomerName] = useState('');
  const [customerError, setCustomerError] = useState('');
  const [orderNote, setOrderNote] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [applyTax, setApplyTax] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashInput, setCashInput] = useState<string>('');
  const [qrisConfirmed, setQrisConfirmed] = useState(false);

  // Kitchen availability modal
  const [kitchenModalOpen, setKitchenModalOpen] = useState(false);

  // Add Menu modal
  const [addMenuModalOpen, setAddMenuModalOpen] = useState(false);
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuCategory, setNewMenuCategory] = useState<MenuCategory>('Kopi & Artisan');
  const [newMenuStation, setNewMenuStation] = useState<MenuStation>('barista');
  const [newMenuPrice, setNewMenuPrice] = useState('15000');

  const handleCreateMenuFromPos = (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(newMenuPrice);
    if (!newMenuName.trim() || !Number.isFinite(priceNum) || priceNum <= 0) return;
    addMenuItem({
      name: newMenuName.trim(),
      category: newMenuCategory,
      station: newMenuStation,
      price: priceNum,
    });
    showToast(`Menu "${newMenuName.trim()}" ditambahkan ke daftar kasir.`, 'success');
    setNewMenuName('');
    setNewMenuPrice('15000');
    setAddMenuModalOpen(false);
  };

  const activeKdsTickets = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'completed')
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(0, 4),
    [orders]
  );

  const availableMenus = useMemo(
    () => menuItems.filter((m) => isMenuItemAvailable(m).available),
    [menuItems, isMenuItemAvailable]
  );
  const unavailableMenus = useMemo(
    () => menuItems.filter((m) => !isMenuItemAvailable(m).available),
    [menuItems, isMenuItemAvailable]
  );
  const latestNotice = kitchenNotices[0] || null;

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const matchesCat = selectedCategory === 'Semua' || item.category === selectedCategory;
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: menuItems.length };
    menuItems.forEach((m) => {
      counts[m.category] = (counts[m.category] || 0) + 1;
    });
    return counts;
  }, [menuItems]);

  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.price * item.quantity, 0),
    [cart]
  );
  const tax = applyTax ? Math.round(subtotal * 0.1) : 0;
  const total = subtotal + tax;

  const parsedCash = Number(cashInput.replace(/\D/g, '')) || 0;
  const cashChange = Math.max(0, parsedCash - total);
  const cashShortage = paymentMethod === 'cash' && total > 0 && parsedCash < total;

  const getCartQuantityForMenu = (menuId: string) =>
    cart.filter((c) => c.menuItemId === menuId).reduce((sum, c) => sum + c.quantity, 0);

  const handleAddToCart = (item: MenuItem) => {
    const status = isMenuItemAvailable(item);
    if (!status.available) {
      showToast(status.reason || `${item.name} sedang habis`, 'warning');
      return;
    }

    setCart((prev) => {
      const existingIdx = prev.findIndex((c) => c.menuItemId === item.id);
      if (existingIdx >= 0) {
        return prev.map((c, idx) =>
          idx === existingIdx ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          cartItemId: `cart-${item.id}-${Date.now()}`,
          menuItemId: item.id,
          name: item.name,
          price: item.price,
          quantity: 1,
          note: '',
          station: item.station,
        },
      ];
    });
  };

  const handleDecrementMenu = (menuId: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menuItemId === menuId);
      if (idx === -1) return prev;
      const target = prev[idx];
      if (target.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c));
    });
  };

  const handleUpdateCartQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartItemId === cartItemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const handleUpdateNote = (cartItemId: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.cartItemId === cartItemId ? { ...c, note } : c))
    );
  };

  const handleAppendQuickNote = (cartItemId: string, quick: string) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.cartItemId !== cartItemId) return c;
        const current = c.note.trim();
        if (!current) return { ...c, note: quick };
        if (current.toLowerCase().includes(quick.toLowerCase())) return c;
        return { ...c, note: `${current}, ${quick}` };
      })
    );
  };

  const handleSubmitOrder = () => {
    if (cart.length === 0) {
      showToast('Keranjang masih kosong. Pilih menu terlebih dahulu.', 'warning');
      return;
    }
    if (!customerName.trim()) {
      setCustomerError('Nama customer wajib diisi sebagai acuan antrean & tracking.');
      showToast('Isi nama customer terlebih dahulu!', 'warning');
      return;
    }
    if (paymentMethod === 'cash' && parsedCash < total) {
      showToast('Nominal uang tunai kurang dari total tagihan.', 'warning');
      return;
    }
    if (paymentMethod === 'qris' && !qrisConfirmed) {
      showToast('Konfirmasi pembayaran QRIS terlebih dahulu sebelum mengirim ke dapur.', 'warning');
      return;
    }

    const unavailableInCart = cart.find((c) => {
      const found = menuItems.find((m) => m.id === c.menuItemId);
      return found ? !isMenuItemAvailable(found).available : false;
    });
    if (unavailableInCart) {
      showToast(`Stok "${unavailableInCart.name}" baru saja habis.`, 'warning');
      return;
    }

    const created = createOrder({
      customerName: customerName.trim(),
      orderNote: orderNote.trim(),
      diningMode,
      cart,
      paymentMethod,
      cashReceived: paymentMethod === 'cash' ? parsedCash : total,
      applyTax,
      cashierName: cashierName.trim() || 'Staf Kasir',
    });

    setCart([]);
    setCustomerName('');
    setOrderNote('');
    setCustomerError('');
    setQrisConfirmed(false);
    setCashInput('');

    showToast(
      `Pesanan ${created.id} atas nama ${created.customerName} terkirim ke Barista!`,
      'success'
    );

    onOrderCreated(created);
  };

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-4 max-w-[1600px] mx-auto w-full">
      {/* Top Strip: Cashier Shift + Kitchen Menu Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Active Kasir Shift Bar */}
        <div className="lg:col-span-5 bg-surface-lowest rounded-2xl p-3.5 border border-surface-highest shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-on-surface truncate">
                {cashierName.trim() || 'Staf Kasir'}
              </p>
              <p className="text-[11px] text-on-surface-variant truncate">
                {orders.length} total pesanan tercatat · Sesi Kasir Aktif
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={lockKasirSession}
            className="px-3 py-1.5 rounded-lg bg-surface-low hover:bg-error-container/30 text-on-surface-variant hover:text-error text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
            title="Kunci layar Staf Kasir"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Kasir</span>
          </button>
        </div>

        {/* Kitchen & Barista Availability Info Strip */}
        <div className="lg:col-span-7 bg-surface-lowest rounded-2xl p-3.5 border border-surface-highest shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                unavailableMenus.length > 0
                  ? 'bg-secondary-fixed text-on-secondary-fixed'
                  : 'bg-primary-fixed text-on-primary-fixed'
              }`}
            >
              <ChefHat className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-on-surface">
                Info Menu Dapur: {availableMenus.length} Tersedia ·{' '}
                <span className={unavailableMenus.length > 0 ? 'text-error' : 'text-primary'}>
                  {unavailableMenus.length} Habis
                </span>
              </p>
              <p className="text-[11px] text-on-surface-variant truncate">
                {latestNotice
                  ? `${latestNotice.reporter}: ${latestNotice.note}`
                  : menuItems.length === 0
                  ? 'Belum ada menu terdaftar. Tambahkan menu baru untuk mulai berjualan.'
                  : 'Semua menu dapur dan barista siap dipesan.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setKitchenModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-surface-low hover:bg-surface-container text-xs font-semibold text-primary flex items-center gap-1 shrink-0 transition-colors"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Cek Dapur</span>
          </button>
        </div>
      </div>

      {/* Main POS Split: Left Catalog + Right Cart */}
      <div className="flex flex-col xl:flex-row gap-5 items-start">
        {/* LEFT / CENTER: Customer Name, Catalog & Kitchen Dock */}
        <div className="flex-1 w-full flex flex-col gap-4 min-w-0">
          {/* Customer Name & Order Mode Bar (replacing table number) */}
          <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="customer-name-input"
                  className="font-display font-bold text-sm text-on-surface flex items-center gap-1.5"
                >
                  <User className="w-4 h-4 text-primary" />
                  <span>Nama Customer</span>
                </label>
                <span className="text-[11px] font-semibold text-secondary">
                  · Wajib diisi (untuk Tracking Customer)
                </span>
              </div>

              <input
                id="customer-name-input"
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (e.target.value.trim()) setCustomerError('');
                }}
                placeholder="Ketik nama pelanggan (misal: Budi, Alya, Pak Andi)..."
                className={`w-full px-3.5 py-2 rounded-xl text-sm bg-surface-low border focus:outline-none focus:ring-2 focus:ring-primary text-on-surface placeholder:text-outline ${
                  customerError ? 'border-error ring-1 ring-error' : 'border-outline-variant/60'
                }`}
              />

              {customerError && (
                <p className="text-xs text-error font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{customerError}</span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5 shrink-0">
              <span className="text-[11px] font-semibold text-on-surface-variant">
                Jenis Layanan
              </span>
              <div className="inline-flex bg-surface-low p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDiningMode('dine-in')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    diningMode === 'dine-in'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Dine-In
                </button>
                <button
                  type="button"
                  onClick={() => setDiningMode('takeaway')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    diningMode === 'takeaway'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Bungkus
                </button>
                <button
                  type="button"
                  onClick={() => setDiningMode('ojol')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    diningMode === 'ojol'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Ojol
                </button>
              </div>
            </div>
          </div>

          {/* Search & Category Filter */}
          <div className="bg-surface-lowest rounded-2xl p-4 border border-surface-highest shadow-xs flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari menu yang sudah Anda tambahkan..."
                  className="w-full bg-surface-low pl-10 pr-4 py-2.5 rounded-xl text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
              <button
                type="button"
                onClick={() => setAddMenuModalOpen(true)}
                className="px-3.5 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Menu</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'bg-surface-low text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    {cat} ({categoryCounts[cat] || 0})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Menu Grid */}
          {menuItems.length === 0 ? (
            <div className="bg-surface-lowest rounded-2xl p-10 border border-surface-highest text-center flex flex-col items-center gap-2.5">
              <p className="font-display font-semibold text-base text-on-surface">
                Belum ada menu produk
              </p>
              <p className="text-xs text-on-surface-variant max-w-md">
                Daftar menu masih bersih. Klik tombol Tambah Menu di bawah (atau dari halaman Hasil Penjualan) untuk memasukkan menu WARKOP POINT sesuai keinginan Anda.
              </p>
              <button
                type="button"
                onClick={() => setAddMenuModalOpen(true)}
                className="mt-1 px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Menu Pertama</span>
              </button>
            </div>
          ) : filteredMenu.length === 0 ? (
            <div className="bg-surface-lowest rounded-2xl p-10 border border-surface-highest text-center flex flex-col items-center gap-2">
              <p className="font-display font-semibold text-base text-on-surface">
                Menu tidak ditemukan
              </p>
              <p className="text-xs text-on-surface-variant">
                Coba kata kunci lain atau pilih kategori &ldquo;Semua&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('Semua');
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold"
              >
                Tampilkan Semua Menu
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredMenu.map((item) => {
                const stockStatus = isMenuItemAvailable(item);
                const qtyInCart = getCartQuantityForMenu(item.id);
                const available = stockStatus.available;

                return (
                  <div
                    key={item.id}
                    className={`bg-surface-lowest rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-3 ${
                      !available
                        ? 'border-surface-highest opacity-75'
                        : qtyInCart > 0
                        ? 'border-primary/60 shadow-sm'
                        : 'border-surface-highest hover:border-outline-variant'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="relative">
                        <MenuVisual tone={item.imageTone} available={available} />
                        <div className="absolute top-2 left-2">
                          {available ? (
                            <span className="inline-flex items-center gap-1 bg-white/95 text-primary text-[11px] font-bold px-2 py-0.5 rounded-lg shadow-xs">
                              <CheckCircle2 className="w-3 h-3" />
                              Tersedia
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-error text-on-error text-[11px] font-bold px-2 py-0.5 rounded-lg shadow-xs">
                              <Ban className="w-3 h-3" />
                              Habis
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                          <span>{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.station === 'barista' ? 'Barista' : 'Dapur'}</span>
                        </div>
                        <h3 className="font-display font-semibold text-sm text-on-surface leading-snug line-clamp-2">
                          {item.name}
                        </h3>
                        <p className="font-display font-bold text-base text-primary tabular-nums mt-0.5">
                          {formatRupiah(item.price)}
                        </p>
                        {!available && stockStatus.reason && (
                          <p className="text-[11px] text-error font-medium mt-0.5">
                            {stockStatus.reason}
                          </p>
                        )}
                      </div>
                    </div>

                    {!available ? (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2 rounded-xl bg-surface-container text-outline text-xs font-semibold cursor-not-allowed"
                      >
                        Stok Habis
                      </button>
                    ) : qtyInCart > 0 ? (
                      <div className="flex items-center justify-between bg-surface-low rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => handleDecrementMenu(item.id)}
                          className="w-9 h-9 rounded-lg bg-surface-lowest text-on-surface hover:bg-surface-container flex items-center justify-center transition-colors shadow-xs"
                          aria-label={`Kurangi ${item.name}`}
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="font-display font-bold text-sm text-primary tabular-nums">
                          {qtyInCart}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddToCart(item)}
                          className="w-9 h-9 rounded-lg bg-primary hover:bg-primary-container text-on-primary flex items-center justify-center transition-colors shadow-xs"
                          aria-label={`Tambah ${item.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAddToCart(item)}
                        className="w-full py-2.5 rounded-xl bg-surface-low hover:bg-primary hover:text-on-primary text-primary font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah ke Keranjang</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Kitchen Queue Bar */}
          <div className="bg-surface-lowest rounded-2xl p-3.5 border border-surface-highest shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <ChefHat className="w-4 h-4 text-secondary" />
              <span className="text-xs font-bold text-on-surface">Antrean Dapur Saat Ini:</span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto flex-1 no-scrollbar">
              {activeKdsTickets.length === 0 ? (
                <span className="text-xs text-on-surface-variant">
                  Belum ada antrean aktif di dapur.
                </span>
              ) : (
                activeKdsTickets.map((t) => {
                  const dur = formatDurationParts(t.createdAt, now);
                  return (
                    <div
                      key={t.id}
                      className="bg-surface-low px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-xs shrink-0"
                    >
                      <span className="font-mono font-bold text-primary">{t.id}</span>
                      <span className="text-on-surface font-medium truncate max-w-[110px]">
                        {t.customerName}
                      </span>
                      <span className="text-[11px] font-semibold text-secondary tabular-nums">
                        {dur.minutes}m
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Order Summary Cart & Payment Panel */}
        <div className="w-full xl:w-[420px] shrink-0 bg-surface-lowest rounded-2xl border border-surface-highest shadow-sm p-4 lg:p-5 flex flex-col gap-4 xl:sticky xl:top-20">
          <div className="flex items-center justify-between pb-3 border-b border-surface-container">
            <div className="flex flex-col min-w-0">
              <h2 className="font-display font-bold text-base text-on-surface truncate">
                Keranjang · {customerName.trim() ? customerName.trim() : 'Atas Nama Customer'}
              </h2>
              <p className="text-xs text-on-surface-variant">
                {cart.reduce((sum, i) => sum + i.quantity, 0)} item dipilih ·{' '}
                {diningMode === 'dine-in'
                  ? 'Dine-In'
                  : diningMode === 'takeaway'
                  ? 'Bungkus'
                  : 'Ojol'}{' '}
                · Kasir {cashierName.trim() || 'Staf Kasir'}
              </p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="p-2 rounded-lg text-error hover:bg-error-container/40 transition-colors shrink-0"
                title="Kosongkan keranjang"
                aria-label="Kosongkan keranjang"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Atas Nama Customer & Catatan Pesanan inside Cart */}
          <div className="bg-surface-low rounded-xl p-3 flex flex-col gap-2.5">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-on-surface flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-primary" />
                <span>Atas Nama Customer (Acuan Tracking)</span>
              </span>
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (e.target.value.trim()) setCustomerError('');
                }}
                placeholder="Nama pelanggan..."
                className={`w-full px-3 py-1.5 rounded-lg bg-surface-lowest border text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary ${
                  customerError ? 'border-error' : 'border-outline-variant/60'
                }`}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-bold text-on-surface flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5 text-secondary" />
                <span>Catatan Pesanan (Opsional)</span>
              </span>
              <input
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Misal: Pisah es, minta sendok, tidak terlalu pedas..."
                className="w-full px-3 py-1.5 rounded-lg bg-surface-lowest border border-outline-variant/60 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </label>
          </div>

          <div className="flex flex-col gap-2.5 max-h-[260px] overflow-y-auto pr-0.5">
            {cart.length === 0 ? (
              <div className="py-7 text-center bg-surface-low rounded-xl px-4">
                <p className="text-sm font-semibold text-on-surface">Keranjang Kosong</p>
                <p className="text-xs text-on-surface-variant mt-1">
                  Klik menu di sebelah kiri untuk mencatat pesanan pelanggan.
                </p>
              </div>
            ) : (
              cart.map((item) => {
                const isEditingNote = editingNoteId === item.cartItemId;
                return (
                  <div
                    key={item.cartItemId}
                    className="bg-surface-low rounded-xl p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-mono font-bold text-sm text-primary tabular-nums">
                          {item.quantity}x
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-sm text-on-surface leading-snug">
                            {item.name}
                          </span>
                          <span className="text-xs text-on-surface-variant tabular-nums">
                            @ {formatRupiah(item.price)}
                          </span>
                        </div>
                      </div>
                      <span className="font-display font-bold text-sm text-on-surface tabular-nums shrink-0">
                        {formatRupiah(item.price * item.quantity)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingNoteId(isEditingNote ? null : item.cartItemId)
                        }
                        className={`text-[11px] font-medium px-2 py-1 rounded-lg flex items-center gap-1 transition-colors truncate max-w-[210px] ${
                          item.note
                            ? 'bg-secondary-fixed/60 text-on-secondary-fixed'
                            : 'bg-surface-lowest text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        <MessageSquarePlus className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {item.note ? item.note : 'Catatan item'}
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.cartItemId, -1)}
                          className="w-7 h-7 rounded-lg bg-surface-lowest text-on-surface hover:bg-surface-container flex items-center justify-center font-bold text-xs"
                          aria-label="Kurangi jumlah"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-mono font-bold text-xs tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.cartItemId, 1)}
                          className="w-7 h-7 rounded-lg bg-primary text-on-primary hover:bg-primary-container flex items-center justify-center font-bold text-xs"
                          aria-label="Tambah jumlah"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {isEditingNote && (
                      <div className="pt-1.5 border-t border-surface-container flex flex-col gap-1.5">
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) => handleUpdateNote(item.cartItemId, e.target.value)}
                          placeholder="Misal: es sedikit, manis, tanpa sayur..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-surface-lowest border border-outline-variant/60 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <div className="flex flex-wrap gap-1">
                          {QUICK_NOTES.map((qn) => (
                            <button
                              key={qn}
                              type="button"
                              onClick={() => handleAppendQuickNote(item.cartItemId, qn)}
                              className="px-2 py-0.5 rounded bg-surface-lowest hover:bg-primary/10 text-[10px] font-medium text-on-surface-variant hover:text-primary"
                            >
                              + {qn}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="bg-surface-low rounded-xl p-3.5 flex flex-col gap-1.5 text-xs">
            <div className="flex justify-between text-on-surface-variant">
              <span>Subtotal</span>
              <span className="font-semibold text-on-surface tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-on-surface-variant">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyTax}
                  onChange={(e) => setApplyTax(e.target.checked)}
                  className="rounded accent-primary"
                />
                <span>PB1 Restoran (10%)</span>
              </label>
              <span className="font-semibold text-on-surface tabular-nums">
                {formatRupiah(tax)}
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-2 mt-1 border-t border-surface-container">
              <span className="font-display font-bold text-sm text-on-surface">Total Tagihan</span>
              <span className="font-display font-bold text-2xl text-primary tabular-nums">
                {formatRupiah(total)}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-bold text-on-surface">Metode Pembayaran</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  paymentMethod === 'cash'
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface-low text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Cash / Tunai</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('qris')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  paymentMethod === 'qris'
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface-low text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <QrCode className="w-4 h-4" />
                <span>QRIS</span>
              </button>
            </div>

            {paymentMethod === 'cash' ? (
              <div className="bg-surface-low rounded-xl p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="cash-received-input"
                    className="text-xs font-medium text-on-surface-variant shrink-0"
                  >
                    Uang Diterima (Rp)
                  </label>
                  <input
                    id="cash-received-input"
                    type="number"
                    min={0}
                    step={500}
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    placeholder="0"
                    className="w-36 px-3 py-1.5 rounded-lg bg-surface-lowest border border-outline-variant/60 font-mono font-bold text-sm text-right text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashInput(String(total))}
                    className="py-1.5 px-1 rounded-lg bg-surface-lowest hover:bg-primary hover:text-on-primary text-[11px] font-semibold text-on-surface transition-colors tabular-nums"
                  >
                    Uang Pas
                  </button>
                  {[50000, 70000, 100000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCashInput(String(preset))}
                      className="py-1.5 px-1 rounded-lg bg-surface-lowest hover:bg-primary hover:text-on-primary text-[11px] font-semibold text-on-surface transition-colors tabular-nums"
                    >
                      {preset / 1000}rb
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-surface-container text-xs">
                  <span className="font-medium text-on-surface-variant">Kembalian</span>
                  {cashShortage ? (
                    <span className="font-bold text-error tabular-nums">
                      Kurang {formatRupiah(total - parsedCash)}
                    </span>
                  ) : (
                    <span className="font-display font-bold text-base text-secondary tabular-nums">
                      {formatRupiah(cashChange)}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-surface-low rounded-xl p-3 flex flex-col gap-2.5">
                <QrisVisual
                  amount={total}
                  reference={customerName.trim() ? customerName.trim() : 'CUSTOMER'}
                  customQrisImage={customQrisImage}
                  onUploadImage={(dataUrl) => {
                    setCustomQrisImage(dataUrl);
                    showToast('Gambar QRIS berhasil disimpan!', 'success');
                  }}
                  onRemoveImage={() => {
                    setCustomQrisImage(null);
                    showToast('Gambar QRIS dihapus, kembali ke QR standar.', 'info');
                  }}
                  onUploadError={(msg) => showToast(msg, 'warning')}
                />
                <button
                  type="button"
                  onClick={() => setQrisConfirmed((prev) => !prev)}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    qrisConfirmed
                      ? 'bg-primary-fixed text-on-primary-fixed'
                      : 'bg-surface-lowest border border-outline-variant text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {qrisConfirmed
                      ? 'Bukti Bayar QRIS Terkonfirmasi'
                      : 'Konfirmasi Bukti Bayar QRIS'}
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={cart.length === 0}
              className="w-full py-3.5 px-4 rounded-xl bg-primary hover:bg-primary-container disabled:bg-surface-container disabled:text-outline text-on-primary font-display font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99]"
            >
              <Send className="w-4 h-4" />
              <span>Simpan &amp; Kirim ke Antrean</span>
            </button>
          </div>
        </div>
      </div>

      {/* Kitchen Menu Availability Modal */}
      {kitchenModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-surface-container flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ChefHat className="w-5 h-5 text-primary" />
                <div>
                  <h3 className="font-display font-bold text-base text-on-surface">
                    Ketersediaan Menu &amp; Bahan Dapur (Real-Time)
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Status langsung dari Barista &amp; Dapur agar kasir tidak salah catat pesanan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKitchenModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-5">
              {kitchenNotices.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Laporan Terbaru dari Barista &amp; Dapur
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {kitchenNotices.slice(0, 4).map((notice) => (
                      <div
                        key={notice.id}
                        className={`p-3 rounded-xl flex items-center justify-between gap-2 text-xs ${
                          notice.status === 'habis'
                            ? 'bg-error-container/30 text-on-error-container'
                            : 'bg-primary-fixed/40 text-on-primary-fixed'
                        }`}
                      >
                        <div>
                          <span className="font-bold">{notice.itemName}</span>
                          <span className="mx-1.5">·</span>
                          <span>{notice.note}</span>
                        </div>
                        <span className="text-[11px] opacity-80 shrink-0 tabular-nums">
                          {formatTimeWIB(notice.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Status Menu ({availableMenus.length} Tersedia · {unavailableMenus.length} Habis)
                </h4>
                {menuItems.length === 0 ? (
                  <p className="text-xs text-on-surface-variant py-3 text-center bg-surface-low rounded-xl">
                    Belum ada menu produk yang ditambahkan.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {menuItems.map((m) => {
                      const st = isMenuItemAvailable(m);
                      return (
                        <div
                          key={m.id}
                          className={`p-3 rounded-xl flex items-center justify-between gap-2 text-xs ${
                            st.available ? 'bg-surface-low' : 'bg-error-container/25'
                          }`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`font-semibold truncate ${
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
                          <span
                            className={`font-bold shrink-0 ${
                              st.available ? 'text-primary' : 'text-error'
                            }`}
                          >
                            {st.available ? 'Tersedia' : 'Habis'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {ingredients.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Stok Bahan Baku Dapur &amp; Barista
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ingredients.map((ing) => (
                      <div
                        key={ing.id}
                        className="p-2.5 rounded-xl bg-surface-low flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium text-on-surface truncate">{ing.name}</span>
                        <span
                          className={`font-bold shrink-0 ${
                            ing.available ? 'text-primary' : 'text-error'
                          }`}
                        >
                          {ing.available ? 'Ada' : 'Habis'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Menu Item Modal from Kasir */}
      {addMenuModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateMenuFromPos}
            className="bg-surface-lowest rounded-2xl shadow-xl border border-surface-highest w-full max-w-md p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-on-surface">
                Tambah Menu Baru ke Kasir
              </h3>
              <button
                type="button"
                onClick={() => setAddMenuModalOpen(false)}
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
                  placeholder="Misal: Kopi Susu Warkop"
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
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddMenuModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-surface-low text-on-surface-variant text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold"
              >
                Simpan Menu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
